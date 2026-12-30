# =========================
# PERANGKAT & SESI (MYVVAVLT_MSTDEVICES)
# Setiap login = satu baris perangkat. BTRUSTED = "Y" -> boleh membuka dengan PIN.
# Baris yang tidak dipakai dihapus otomatis oleh MongoDB (TTL pada DEXPIRES).
# =========================
import hmac
import re
from datetime import timedelta

from pymongo import ReturnDocument

from core.audit import write_audit
from core.database import sCOL_DEVICES, sCOL_USERS
from core.errors import AppError
from core.mailer import try_send
from core.mailtext import mail_text
from core.security import create_session_token, keyed_hash, new_jti, new_token, nTRUST_DAYS, verify_pin
from core.sequence import next_seq
from core.timeutil import now_utc
from services.auth.mail_prefs import wants
from services.notice.notice_service import notify

nPIN_MAX_FAIL = 5
nUNTRUSTED_HOURS = 12


def device_name(pAgent: str) -> str:
    aOs = [("iPhone", "iPhone"), ("iPad", "iPad"), ("Android", "Android"), ("Windows", "Windows"),
           ("Mac OS X", "Mac"), ("Linux", "Linux")]
    aBrowser = [(r"Edg", "Edge"), (r"SamsungBrowser", "Samsung Internet"), (r"OPR|Opera", "Opera"),
                (r"Firefox|FxiOS", "Firefox"), (r"Chrome|CriOS", "Chrome"), (r"Safari", "Safari")]
    sOs = next((sName for sKey, sName in aOs if sKey in pAgent), "")
    sBrowser = next((sName for sKey, sName in aBrowser if re.search(sKey, pAgent)), "")
    return " · ".join(s for s in (sOs, sBrowser) if s) or "Browser"


def find_trusted(pDb, pDeviceToken: str | None) -> dict | None:
    if not pDeviceToken:
        return None
    return pDb[sCOL_DEVICES].find_one({
        "VTOKENHASH": keyed_hash("DEVICE", pDeviceToken), "BTRUSTED": "Y", "BACTIVE": "Y",
        "DEXPIRES": {"$gt": now_utc()},
    })


# =========================
# SESI
# =========================
def start_session(pDb, pUser: dict, pDeviceToken: str | None, pAgent: str) -> tuple[str, bool]:
    """Dipanggil setelah password benar. Mengembalikan (token sesi, perangkat tepercaya?)."""
    dNow = now_utc()
    sJti = new_jti()
    vDevice = find_trusted(pDb, pDeviceToken)
    if vDevice and vDevice["IUSERID"] == pUser["IUSERID"]:
        pDb[sCOL_DEVICES].update_one({"IDEVICEID": vDevice["IDEVICEID"]}, {"$set": {
            "VACTIVEJTI": sJti, "IPINFAIL": 0, "DLASTUSED": dNow, "DEXPIRES": dNow + timedelta(days=nTRUST_DAYS),
        }})
        return create_session_token(pUser["IUSERID"], vDevice["IDEVICEID"], sJti), True

    iDeviceId = next_seq(pDb, "SE_MSTDEVICES")
    pDb[sCOL_DEVICES].insert_one({
        "IDEVICEID": iDeviceId,
        "IUSERID": pUser["IUSERID"],
        "VDEVNM": device_name(pAgent),
        "VTOKENHASH": None,
        "VACTIVEJTI": sJti,
        "BTRUSTED": "N",
        "IPINFAIL": 0,
        "BACTIVE": "Y",
        "DLASTUSED": dNow,
        "DEXPIRES": dNow + timedelta(hours=nUNTRUSTED_HOURS),
        "DCREATED": dNow,
    })
    return create_session_token(pUser["IUSERID"], iDeviceId, sJti), False


def end_session(pDb, pDevice: dict, pForget: bool) -> None:
    """Kunci layar: sesi ditutup, perangkat tetap tepercaya. Keluar: perangkat ikut dilupakan."""
    vSet = {"VACTIVEJTI": None}
    if pForget or pDevice["BTRUSTED"] != "Y":
        vSet.update({"BACTIVE": "N", "BTRUSTED": "N", "VTOKENHASH": None})
    pDb[sCOL_DEVICES].update_one({"IDEVICEID": pDevice["IDEVICEID"]}, {"$set": vSet})


# =========================
# PERCAYAI PERANGKAT INI (PIN sudah dicek)
# =========================
def known_mark(pUser: dict) -> str:
    """Tanda bahwa browser ini pernah dipercaya akun ini. Hanya dipakai untuk memutuskan perlu tidaknya email,
    BUKAN untuk masuk. Berubah saat password diganti, jadi sesudahnya semua browser dianggap baru lagi."""
    return keyed_hash("KNOWN", f"{pUser['IUSERID']}:{pUser['VPASSHASH']}")


def trust_device(pDb, pUser: dict, pDevice: dict, pMark: str | None = None) -> str:
    sToken = new_token()
    pDb[sCOL_DEVICES].update_one({"IDEVICEID": pDevice["IDEVICEID"]}, {"$set": {
        "BTRUSTED": "Y", "VTOKENHASH": keyed_hash("DEVICE", sToken), "IPINFAIL": 0,
        "DEXPIRES": now_utc() + timedelta(days=nTRUST_DAYS),
    }})
    write_audit(pDb, pUser["IUSERID"], "DEVICE_TRUSTED", "DEVICE", pDevice["IDEVICEID"], {"Name": pDevice["VDEVNM"]})
    bKnown = hmac.compare_digest(pMark or "", known_mark(pUser))
    if bKnown:
        return sToken
    notify(pDb, pUser["IUSERID"], "DEVICE", pDevice["VDEVNM"])
    if not wants(pUser, "DEVICE"):
        return sToken
    try_send(pUser["VEMAILPRI"], *mail_text("MAIL_DEV_SUBJECT", "MAIL_DEV_BODY", {"dev": pDevice["VDEVNM"]}))
    return sToken


def check_pin(pDb, pUser: dict, pDevice: dict, pPin: str) -> None:
    """Benar: pemanggil wajib mengembalikan IPINFAIL ke 0. Salah 5 kali -> perangkat tidak lagi tepercaya dan sesinya ditutup."""
    vFilter = {"IDEVICEID": pDevice["IDEVICEID"], "BACTIVE": "Y"}
    # Jatah percobaan dipotong SEBELUM PIN dicek (aman dari request bersamaan)
    vNow = pDb[sCOL_DEVICES].find_one_and_update(
        {**vFilter, "IPINFAIL": {"$lt": nPIN_MAX_FAIL}}, {"$inc": {"IPINFAIL": 1}},
        return_document=ReturnDocument.AFTER,
    )
    if vNow and verify_pin(pUser["IUSERID"], pPin, pUser.get("VPINHASH")):
        return
    nLeft = nPIN_MAX_FAIL - (vNow["IPINFAIL"] if vNow else nPIN_MAX_FAIL)
    if nLeft <= 0:
        end_session(pDb, pDevice, True)
        write_audit(pDb, pUser["IUSERID"], "PIN_LOCKED", "DEVICE", pDevice["IDEVICEID"])
        raise AppError(423, "PIN_LOCKED")
    raise AppError(400, "PIN_WRONG", {"AttemptsLeft": nLeft}, n=nLeft)


def unlock(pDb, pDeviceToken: str | None, pPin: str) -> tuple[dict, str]:
    vDevice = find_trusted(pDb, pDeviceToken)
    vUser = pDb[sCOL_USERS].find_one({"IUSERID": vDevice["IUSERID"], "BACTIVE": "Y"}) if vDevice else None
    if not vUser:
        raise AppError(423, "DEVICE_UNKNOWN")
    check_pin(pDb, vUser, vDevice, pPin)
    return vUser, open_session(pDb, vDevice)


def open_session(pDb, vDevice: dict) -> str:
    """Setelah PIN atau sidik jari benar."""
    dNow = now_utc()
    sJti = new_jti()
    vDone = pDb[sCOL_DEVICES].update_one(
        {"IDEVICEID": vDevice["IDEVICEID"], "BTRUSTED": "Y", "BACTIVE": "Y"},
        {"$set": {"VACTIVEJTI": sJti, "IPINFAIL": 0, "DLASTUSED": dNow,
                  "DEXPIRES": dNow + timedelta(days=nTRUST_DAYS)}},
    )
    if not vDone.matched_count:  # dicabut tepat saat PIN sedang dicek
        raise AppError(423, "DEVICE_UNKNOWN")
    return create_session_token(vDevice["IUSERID"], vDevice["IDEVICEID"], sJti)


# =========================
# DAFTAR & CABUT PERANGKAT (hanya milik sendiri)
# =========================
def list_devices(pDb, pUserId: int, pCurrentId: int) -> list[dict]:
    vCursor = pDb[sCOL_DEVICES].find({
        "IUSERID": pUserId, "BACTIVE": "Y", "DEXPIRES": {"$gt": now_utc()},
        "$or": [{"BTRUSTED": "Y"}, {"VACTIVEJTI": {"$ne": None}}],
    }).sort("DLASTUSED", -1)
    aOut = [{
        "DeviceId": v["IDEVICEID"], "Name": v["VDEVNM"], "Trusted": v["BTRUSTED"] == "Y",
        "Current": v["IDEVICEID"] == pCurrentId, "LastUsed": v["DLASTUSED"], "Added": v["DCREATED"],
        "Passkey": v["BTRUSTED"] == "Y" and bool(v.get("VPKCRED")),
    } for v in vCursor]
    return sorted(aOut, key=lambda x: not x["Current"])


def revoke(pDb, pUserId: int, pDeviceId: int | None = None, pExceptId: int | None = None) -> int:
    """pDeviceId = satu perangkat; tanpa pDeviceId = semua, kecuali pExceptId bila diisi."""
    vFilter = {"IUSERID": pUserId, "BACTIVE": "Y"}
    if pDeviceId is not None:
        vFilter["IDEVICEID"] = pDeviceId
    elif pExceptId is not None:
        vFilter["IDEVICEID"] = {"$ne": pExceptId}
    nCount = pDb[sCOL_DEVICES].update_many(vFilter, {"$set": {
        "BACTIVE": "N", "BTRUSTED": "N", "VTOKENHASH": None, "VACTIVEJTI": None,
    }}).modified_count
    if nCount:
        write_audit(pDb, pUserId, "DEVICE_REVOKED", "DEVICE", pDeviceId, {"Count": nCount})
    return nCount
