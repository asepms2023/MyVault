# =========================
# OTP 6 DIGIT VIA EMAIL (MYVVAVLT_TXNOTPS)
# Dipakai untuk: REGISTER (daftar), RESET (lupa password), EMAIL2 (tambah email kedua), RESTORE (memulihkan cadangan)
# - Berlaku 5 menit, maksimal 3 kali salah per kode
# - Jeda kirim ulang 60 detik, maksimal 10 kode per email per 24 jam
# =========================
import hmac
from datetime import timedelta
from html import escape

from pymongo import ReturnDocument

from core.database import sCOL_OTPS
from core.errors import AppError
from core.i18n import tr
from core.mailer import send_mail
from core.security import generate_otp, keyed_hash, new_token
from core.sequence import next_seq
from core.timeutil import now_utc

nVALID_MINUTES = 5
nRESEND_SECONDS = 60
nMAX_FAIL = 3
nMAX_PER_DAY = 10
nTICKET_MINUTES = 10


def _hash(pOtpId: int, pOtp: str) -> str:
    return keyed_hash("OTP", f"{pOtpId}:{pOtp}")


def send_otp(pDb, pPurpose: str, pEmail: str, pLang: str, pUserId: int | None = None,
             pPayload: dict | None = None) -> dict:
    dNow = now_utc()
    aRecent = list(pDb[sCOL_OTPS].find(
        {"VEMAIL": pEmail, "DCREATED": {"$gt": dNow - timedelta(days=1)}}, {"DCREATED": 1},
    ).sort("DCREATED", -1))
    if aRecent:
        nElapsed = (dNow - aRecent[0]["DCREATED"]).total_seconds()
        if nElapsed < nRESEND_SECONDS:
            nWait = int(nRESEND_SECONDS - nElapsed) + 1
            raise AppError(429, "OTP_WAIT", {"RetryAfter": nWait}, n=nWait)
    if len(aRecent) >= nMAX_PER_DAY:
        raise AppError(429, "OTP_LIMIT")

    # Kode lama untuk tujuan yang sama dibatalkan
    pDb[sCOL_OTPS].update_many({"VEMAIL": pEmail, "VPURPOSE": pPurpose, "BUSED": "N"}, {"$set": {"BUSED": "Y"}})

    iOtpId = next_seq(pDb, "SE_TXNOTPS")
    sOtp = generate_otp()
    pDb[sCOL_OTPS].insert_one({
        "IOTPID": iOtpId,
        "IUSERID": pUserId,
        "VPURPOSE": pPurpose,
        "VEMAIL": pEmail,
        "VOTPHASH": _hash(iOtpId, sOtp),
        "IFAILCNT": 0,
        "BUSED": "N",
        "BVERIFIED": "N",
        "VTICKETHASH": None,
        "APAYLOAD": pPayload,
        "DEXPIRES": dNow + timedelta(minutes=nVALID_MINUTES),
        "DCREATED": dNow,
    })
    sBody = tr(f"MAIL_OTP_{pPurpose}", pLang)
    sFoot = tr("MAIL_OTP_FOOT", pLang, n=nVALID_MINUTES)
    send_mail(
        pEmail, tr("MAIL_OTP_SUBJECT", pLang, otp=sOtp), f"{sBody}\n\n{sOtp}\n\n{sFoot}\n",
        f"<p>{escape(sBody)}</p><p style='font-size:32px;font-weight:bold;letter-spacing:8px'>{sOtp}</p>"
        f"<p style='color:#555'>{escape(sFoot)}</p>",
    )
    return timing()


def timing() -> dict:
    return {"ValidSeconds": nVALID_MINUTES * 60, "ResendSeconds": nRESEND_SECONDS}


def check_otp(pDb, pPurpose: str, pEmail: str, pOtp: str, pUserId: int | None = None) -> dict:
    """Kode benar -> dokumen OTP dikembalikan dan kodenya hangus."""
    vFilter = {"VEMAIL": pEmail, "VPURPOSE": pPurpose, "BUSED": "N", "BVERIFIED": "N",
               "DEXPIRES": {"$gt": now_utc()}, "IFAILCNT": {"$lt": nMAX_FAIL}}
    if pUserId is not None:
        vFilter["IUSERID"] = pUserId
    # Jatah percobaan dipotong SEBELUM dicek, agar request bersamaan tidak bisa melewati batas
    vOtp = pDb[sCOL_OTPS].find_one_and_update(
        vFilter, {"$inc": {"IFAILCNT": 1}}, sort=[("DCREATED", -1)], return_document=ReturnDocument.AFTER,
    )
    if not vOtp or not hmac.compare_digest(vOtp["VOTPHASH"], _hash(vOtp["IOTPID"], pOtp)):
        raise AppError(400, "OTP_INVALID")
    vDone = pDb[sCOL_OTPS].find_one_and_update(
        {"IOTPID": vOtp["IOTPID"], "BVERIFIED": "N"}, {"$set": {"BVERIFIED": "Y"}},
    )
    if not vDone:
        raise AppError(400, "OTP_INVALID")
    return vOtp


# =========================
# TIKET: bukti kode sudah benar, dipakai untuk langkah berikutnya (password baru)
# =========================
def issue_ticket(pDb, pOtpId: int) -> str:
    sTicket = new_token()
    pDb[sCOL_OTPS].update_one({"IOTPID": pOtpId}, {"$set": {
        "VTICKETHASH": keyed_hash("TICKET", sTicket),
        "DEXPIRES": now_utc() + timedelta(minutes=nTICKET_MINUTES),
    }})
    return sTicket


def _ticket_filter(pPurpose: str, pTicket: str) -> dict:
    return {"VTICKETHASH": keyed_hash("TICKET", pTicket), "VPURPOSE": pPurpose,
            "BVERIFIED": "Y", "BUSED": "N", "DEXPIRES": {"$gt": now_utc()}}


def peek_ticket(pDb, pPurpose: str, pTicket: str) -> dict:
    vOtp = pDb[sCOL_OTPS].find_one(_ticket_filter(pPurpose, pTicket))
    if not vOtp:
        raise AppError(400, "RESET_EXPIRED")
    return vOtp


def use_ticket(pDb, pPurpose: str, pTicket: str) -> dict:
    vOtp = pDb[sCOL_OTPS].find_one_and_update(_ticket_filter(pPurpose, pTicket), {"$set": {"BUSED": "Y"}})
    if not vOtp:
        raise AppError(400, "RESET_EXPIRED")
    return vOtp
