# =========================
# REGISTRASI, LOGIN, LUPA PASSWORD
# =========================
import logging
import time

from pymongo.errors import DuplicateKeyError

from core.audit import write_audit
from core.database import sCOL_OTPS, sCOL_USERS
from core.errors import AppError
from core.i18n import norm_lang
from core.mailer import try_send
from core.mailtext import mail_text
from core.security import hash_secret
from core.sequence import next_seq
from core.settings import get_settings
from core.timeutil import now_utc
from services.auth import device_service, guard_service, otp_service
from services.auth.user_common import (
    clean_email, clean_name, clean_username, confirm_password, find_by_email, find_by_identity,
    nLOCK_MINUTES, nMAX_FAIL, require_strong_password,
)

vLog = logging.getLogger("myvvavlt")
nFORGOT_SECONDS = 3.5  # lama jawaban "lupa password" disamakan, karena mengirim email makan waktu


# =========================
# REGISTRASI: hanya email di ALLOWED_EMAILS, jumlah akun tidak dibatasi. Data disimpan di TXNOTPS dulu, akun baru dibuat setelah OTP benar
# =========================
def is_registration_open(pDb) -> bool:
    """Tombol Daftar tampil selama masih ada email yang diizinkan dan belum punya akun."""
    aUsed = {s for v in pDb[sCOL_USERS].find({}, {"VEMAILPRI": 1, "VEMAILSEC": 1}) for s in (v["VEMAILPRI"], v.get("VEMAILSEC"))}
    return any(s not in aUsed for s in get_settings().allowed_emails())


def register(pDb, pUsername: str, pName: str, pEmail: str, pPassword: str, pLang: str) -> dict:
    sEmail = clean_email(pEmail)
    sUsername = clean_username(pUsername)
    sName = clean_name(pName)
    if not is_registration_open(pDb) or sEmail not in get_settings().allowed_emails():
        raise AppError(403, "REG_NOT_ALLOWED")
    require_strong_password(pPassword, sUsername)
    if find_by_email(pDb, sEmail):
        raise AppError(409, "EMAIL_TAKEN")
    if pDb[sCOL_USERS].find_one({"VUSERNAME": sUsername}):
        raise AppError(409, "USERNAME_TAKEN")
    sLang = norm_lang(pLang)
    return otp_service.send_otp(pDb, "REGISTER", sEmail, sLang, pPayload={
        "VUSERNAME": sUsername, "VDISPNAME": sName, "VPASSHASH": hash_secret(pPassword), "VLANG": sLang,
    })


def finish_register(pDb, pEmail: str, pOtp: str) -> dict:
    sEmail = clean_email(pEmail)
    vOtp = otp_service.check_otp(pDb, "REGISTER", sEmail, pOtp)
    if find_by_email(pDb, sEmail):
        raise AppError(409, "EMAIL_TAKEN")
    dNow = now_utc()
    vUser = {
        "IUSERID": next_seq(pDb, "SE_MSTUSERS"),
        **vOtp["APAYLOAD"],
        "VEMAILPRI": sEmail,
        "VPINHASH": None,
        "IFAILCNT": 0,
        "DLOCKUNTIL": None,
        "VTHEME": "LIGHT",
        "BACTIVE": "Y",
        "DCREATED": dNow,
        "DUPDATED": dNow,
    }
    try:
        pDb[sCOL_USERS].insert_one(vUser)
    except DuplicateKeyError as vError:
        sKey = str((vError.details or {}).get("keyPattern", ""))
        raise AppError(409, "USERNAME_TAKEN" if "VUSERNAME" in sKey else "EMAIL_TAKEN") from vError
    pDb[sCOL_OTPS].update_one({"IOTPID": vOtp["IOTPID"]}, {"$unset": {"APAYLOAD": ""}})
    write_audit(pDb, vUser["IUSERID"], "REGISTERED", "USER", vUser["IUSERID"])
    return vUser


# =========================
# LOGIN: username, email pertama, atau email kedua
# =========================
def login(pDb, pIdentity: str, pPassword: str) -> dict:
    vUser = find_by_identity(pDb, pIdentity)
    if not vUser:
        guard_service.fail_unknown(pDb, pIdentity, pPassword, nMAX_FAIL, nLOCK_MINUTES)
    confirm_password(pDb, vUser, pPassword, "LOGIN_FAILED", 401)
    write_audit(pDb, vUser["IUSERID"], "LOGIN", "USER", vUser["IUSERID"])
    return vUser


# =========================
# LUPA PASSWORD: email -> OTP -> password baru
# =========================
def forgot(pDb, pEmail: str) -> dict:
    sEmail = clean_email(pEmail)
    vUser, nStart = find_by_email(pDb, sEmail), time.monotonic()
    # Jawaban dan jeda kirim ulang sama untuk email terdaftar, tidak terdaftar, dan email yang gagal terkirim
    if vUser:
        try:
            otp_service.send_otp(pDb, "RESET", sEmail, vUser.get("VLANG"), vUser["IUSERID"])
            write_audit(pDb, vUser["IUSERID"], "RESET_REQUESTED", "USER", vUser["IUSERID"])
        except AppError as vError:
            if vError.sCode != "MAIL_FAILED":
                raise
            vLog.error("Mail | kode lupa password gagal dikirim")
    else:
        otp_service.pretend(pDb, "RESET", sEmail)
    if get_settings().APP_ENV == "production":
        time.sleep(max(0.0, nFORGOT_SECONDS - (time.monotonic() - nStart)))
    return otp_service.timing()


def verify_reset(pDb, pEmail: str, pOtp: str) -> str:
    vOtp = otp_service.check_otp(pDb, "RESET", clean_email(pEmail), pOtp)
    return otp_service.issue_ticket(pDb, vOtp["IOTPID"])


def reset_password(pDb, pTicket: str, pPassword: str) -> None:
    vOtp = otp_service.peek_ticket(pDb, "RESET", pTicket)
    vUser = pDb[sCOL_USERS].find_one({"IUSERID": vOtp["IUSERID"], "BACTIVE": "Y"})
    if not vUser:
        raise AppError(400, "RESET_EXPIRED")
    require_strong_password(pPassword, vUser["VUSERNAME"])
    otp_service.use_ticket(pDb, "RESET", pTicket)  # sekali pakai

    pDb[sCOL_USERS].update_one({"IUSERID": vUser["IUSERID"]}, {"$set": {
        "VPASSHASH": hash_secret(pPassword), "IFAILCNT": 0, "DLOCKUNTIL": None, "DUPDATED": now_utc(),
    }})
    device_service.revoke(pDb, vUser["IUSERID"])
    write_audit(pDb, vUser["IUSERID"], "PASSWORD_RESET", "USER", vUser["IUSERID"])
    for sTo in filter(None, (vUser["VEMAILPRI"], vUser.get("VEMAILSEC"))):
        try_send(sTo, *mail_text("MAIL_PW_SUBJECT", "MAIL_PW_BODY"))
