# =========================
# FUNGSI BERSAMA AKUN: cari user, cek password dengan batas percobaan, validasi isian
# =========================
import re
from datetime import timedelta

from pymongo import ReturnDocument

from core.audit import write_audit
from core.database import sCOL_USERS
from core.errors import AppError
from core.security import check_password_policy, verify_secret
from core.settings import get_settings
from core.timeutil import now_utc
from services.auth.accent import safe_accent
from services.auth.mail_prefs import mail_settings

nMAX_FAIL = 5
nLOCK_MINUTES = 15
_reUSERNAME = re.compile(r"^[a-z0-9_.]{3,30}$")
_reEMAIL = re.compile(r"^[^@\s<>\"']+@[^@\s<>\"']+\.[A-Za-z]{2,}$")


def public_user(pUser: dict) -> dict:
    return {
        "UserId": pUser["IUSERID"],
        "Username": pUser["VUSERNAME"],
        "DisplayName": pUser["VDISPNAME"],
        "EmailPrimary": pUser["VEMAILPRI"],
        "EmailSecondary": pUser.get("VEMAILSEC"),
        "HasPin": bool(pUser.get("VPINHASH")),
        "Theme": pUser.get("VTHEME") or "LIGHT",
        "Lang": pUser.get("VLANG") or "ID",
        "Mails": mail_settings(pUser),
        "ShareColor": pUser.get("BSHARECOLOR") != "N",
        "BaseUrl": get_settings().PUBLIC_BASE_URL,
        "Accent": safe_accent(pUser.get("VACCENT")),
    }


# =========================
# VALIDASI ISIAN
# =========================
def clean_email(pEmail: str) -> str:
    sEmail = pEmail.strip().lower()
    if len(sEmail) > 150 or not _reEMAIL.match(sEmail):
        raise AppError(422, "EMAIL_INVALID")
    return sEmail


def clean_username(pUsername: str) -> str:
    sUsername = pUsername.strip().lower()
    if not _reUSERNAME.match(sUsername):
        raise AppError(422, "USERNAME_INVALID")
    return sUsername


def clean_name(pName: str) -> str:
    sName = " ".join(pName.split())
    if not 1 <= len(sName) <= 50:
        raise AppError(422, "NAME_INVALID")
    return sName


def require_strong_password(pPassword: str, pUsername: str) -> None:
    aErrors = check_password_policy(pPassword, pUsername)
    if aErrors:
        raise AppError(422, aErrors[0], {"Errors": aErrors})


# =========================
# PENCARIAN
# =========================
def find_by_identity(pDb, pIdentity: str) -> dict | None:
    sKey = pIdentity.strip().lower()
    return pDb[sCOL_USERS].find_one({
        "BACTIVE": "Y", "$or": [{"VUSERNAME": sKey}, {"VEMAILPRI": sKey}, {"VEMAILSEC": sKey}],
    }) if sKey else None


def find_by_email(pDb, pEmail: str) -> dict | None:
    return pDb[sCOL_USERS].find_one({"BACTIVE": "Y", "$or": [{"VEMAILPRI": pEmail}, {"VEMAILSEC": pEmail}]})


# =========================
# CEK PASSWORD: 5 kali salah -> terkunci 15 menit (login & semua konfirmasi password)
# =========================
def confirm_password(pDb, pUser: dict, pPassword: str, pErrorCode: str = "PW_WRONG", pHttp: int = 400) -> None:
    dNow = now_utc()
    vFilter = {"IUSERID": pUser["IUSERID"]}
    # Kunci yang sudah lewat waktunya dibuka dulu
    pDb[sCOL_USERS].update_one({**vFilter, "DLOCKUNTIL": {"$lte": dNow}},
                               {"$set": {"DLOCKUNTIL": None, "IFAILCNT": 0}})
    # Jatah percobaan dipotong SEBELUM password dicek (aman dari request bersamaan)
    vNow = pDb[sCOL_USERS].find_one_and_update(
        {**vFilter, "DLOCKUNTIL": None, "IFAILCNT": {"$lt": nMAX_FAIL}}, {"$inc": {"IFAILCNT": 1}},
        return_document=ReturnDocument.AFTER,
    )
    if not vNow:
        _raise_locked(pDb, vFilter)
    if verify_secret(pPassword, vNow["VPASSHASH"]):
        pDb[sCOL_USERS].update_one(vFilter, {"$set": {"IFAILCNT": 0, "DLOCKUNTIL": None}})
        return
    if vNow["IFAILCNT"] >= nMAX_FAIL:
        pDb[sCOL_USERS].update_one(vFilter, {"$set": {"DLOCKUNTIL": dNow + timedelta(minutes=nLOCK_MINUTES)}})
        write_audit(pDb, pUser["IUSERID"], "PASSWORD_LOCKED", "USER", pUser["IUSERID"])
        _raise_locked(pDb, vFilter)
    raise AppError(pHttp, pErrorCode)


def _raise_locked(pDb, pFilter: dict) -> None:
    dUntil = (pDb[sCOL_USERS].find_one(pFilter) or {}).get("DLOCKUNTIL")
    nSeconds = int((dUntil - now_utc()).total_seconds()) if dUntil else 60
    raise AppError(423, "LOGIN_LOCKED", {"RetryAfter": max(nSeconds, 1)}, n=max(1, -(-nSeconds // 60)))
