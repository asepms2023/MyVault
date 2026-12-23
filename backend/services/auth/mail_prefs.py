# =========================
# EMAIL PEMBERITAHUAN YANG BISA DIMATIKAN (disimpan per akun di AMAILOFF)
# Kode OTP dan "password diganti lewat kode email" selalu dikirim, jadi tidak ada di sini.
# Email baru yang bisa dimatikan: tambahkan kodenya di aMAILS, lalu cek wants() sebelum mengirim.
# =========================
from core.audit import write_audit
from core.database import sCOL_USERS
from core.timeutil import now_utc

aMAILS = ("DEVICE", "STORAGE", "BACKUP", "SHAREREQ", "SHAREEND", "SHARELONG")
aOFF_AT_FIRST = ("SHARELONG",)  # mati secara bawaan; yang dinyalakan dicatat di AMAILON


def wants(pUser: dict, pMail: str) -> bool:
    if pMail in aOFF_AT_FIRST:
        return pMail in (pUser.get("AMAILON") or [])
    return pMail not in (pUser.get("AMAILOFF") or [])


def mail_settings(pUser: dict) -> dict:
    return {s: wants(pUser, s) for s in aMAILS}


def save(pDb, pUser: dict, pMail: str, pOn: bool) -> dict:
    bOffFirst = pMail in aOFF_AT_FIRST
    sStep = "$addToSet" if pOn == bOffFirst else "$pull"
    vDone = pDb[sCOL_USERS].update_one({"IUSERID": pUser["IUSERID"]},
                                       {sStep: {"AMAILON" if bOffFirst else "AMAILOFF": pMail}, "$set": {"DUPDATED": now_utc()}})
    if vDone.modified_count and wants(pUser, pMail) != pOn:
        write_audit(pDb, pUser["IUSERID"], "MAIL_ON" if pOn else "MAIL_OFF", "USER", pUser["IUSERID"])
    return pDb[sCOL_USERS].find_one({"IUSERID": pUser["IUSERID"]})
