# =========================
# PENGATURAN AKUN: profil, tampilan, password, PIN, email kedua
# =========================
from pymongo.errors import DuplicateKeyError

from core.audit import write_audit
from core.database import sCOL_USERS
from core.errors import AppError
from core.i18n import norm_lang
from core.security import hash_pin, hash_secret, is_pin_valid
from core.timeutil import now_utc
from services.auth import device_service, otp_service
from services.auth.accent import safe_accent
from services.auth.user_common import (
    clean_email, clean_name, clean_username, confirm_password, find_by_email, require_strong_password,
)


def _save(pDb, pUser: dict, pSet: dict) -> dict:
    try:
        pDb[sCOL_USERS].update_one({"IUSERID": pUser["IUSERID"]}, {"$set": {**pSet, "DUPDATED": now_utc()}})
    except DuplicateKeyError as vError:
        sKey = str((vError.details or {}).get("keyPattern", ""))
        raise AppError(409, "USERNAME_TAKEN" if "VUSERNAME" in sKey else "EMAIL_TAKEN") from vError
    return pDb[sCOL_USERS].find_one({"IUSERID": pUser["IUSERID"]})


def update_profile(pDb, pUser: dict, pName: str, pUsername: str, pPassword: str) -> dict:
    vSet = {"VDISPNAME": clean_name(pName)}
    sUsername = clean_username(pUsername)
    if sUsername != pUser["VUSERNAME"]:  # username = identitas login -> wajib password
        confirm_password(pDb, pUser, pPassword)
        vSet["VUSERNAME"] = sUsername
    vNew = _save(pDb, pUser, vSet)
    write_audit(pDb, pUser["IUSERID"], "PROFILE_UPDATED", "USER", pUser["IUSERID"])
    return vNew


def update_preferences(pDb, pUser: dict, pTheme: str, pLang: str, pAccent: str) -> dict:
    return _save(pDb, pUser, {"VTHEME": "DARK" if pTheme == "DARK" else "LIGHT", "VLANG": norm_lang(pLang),
                              "VACCENT": safe_accent(pAccent)})


def set_share_color(pDb, pUser: dict, pOn: bool) -> dict:
    return _save(pDb, pUser, {"BSHARECOLOR": "Y" if pOn else "N"})


def change_password(pDb, pUser: dict, pDeviceId: int, pCurrent: str, pNew: str) -> None:
    confirm_password(pDb, pUser, pCurrent)
    require_strong_password(pNew, pUser["VUSERNAME"])
    if pNew == pCurrent:
        raise AppError(422, "PW_SAME")
    _save(pDb, pUser, {"VPASSHASH": hash_secret(pNew)})
    device_service.revoke(pDb, pUser["IUSERID"], pExceptId=pDeviceId)  # perangkat lain dikeluarkan
    write_audit(pDb, pUser["IUSERID"], "PASSWORD_CHANGED", "USER", pUser["IUSERID"])


# =========================
# PIN
# =========================
def set_pin(pDb, pUser: dict, pPin: str, pPassword: str) -> dict:
    """Buat PIN pertama (tanpa password) atau ganti PIN (wajib password)."""
    if pUser.get("VPINHASH"):
        confirm_password(pDb, pUser, pPassword)
    if not is_pin_valid(pPin):
        raise AppError(422, "PIN_WEAK")
    vNew = _save(pDb, pUser, {"VPINHASH": hash_pin(pUser["IUSERID"], pPin)})
    write_audit(pDb, pUser["IUSERID"], "PIN_SET", "USER", pUser["IUSERID"])
    return vNew


# =========================
# EMAIL KEDUA: baru disimpan setelah OTP benar
# =========================
def request_email2(pDb, pUser: dict, pEmail: str, pPassword: str) -> dict:
    sEmail = clean_email(pEmail)
    confirm_password(pDb, pUser, pPassword)
    if find_by_email(pDb, sEmail):
        raise AppError(409, "EMAIL_TAKEN")
    return otp_service.send_otp(pDb, "EMAIL2", sEmail, pUser.get("VLANG"), pUser["IUSERID"])


def verify_email2(pDb, pUser: dict, pEmail: str, pOtp: str) -> dict:
    sEmail = clean_email(pEmail)
    otp_service.check_otp(pDb, "EMAIL2", sEmail, pOtp, pUser["IUSERID"])
    if find_by_email(pDb, sEmail):
        raise AppError(409, "EMAIL_TAKEN")
    vNew = _save(pDb, pUser, {"VEMAILSEC": sEmail})
    write_audit(pDb, pUser["IUSERID"], "EMAIL2_ADDED", "USER", pUser["IUSERID"])
    return vNew


def remove_email2(pDb, pUser: dict, pPassword: str) -> dict:
    confirm_password(pDb, pUser, pPassword)
    pDb[sCOL_USERS].update_one({"IUSERID": pUser["IUSERID"]}, {"$unset": {"VEMAILSEC": ""}})
    write_audit(pDb, pUser["IUSERID"], "EMAIL2_REMOVED", "USER", pUser["IUSERID"])
    return pDb[sCOL_USERS].find_one({"IUSERID": pUser["IUSERID"]})
