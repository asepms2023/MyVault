# =========================
# KEAMANAN: aturan password & PIN, hash, JWT sesi, cookie
# =========================
import hashlib
import hmac
import re
import secrets
import uuid
from datetime import timedelta

import bcrypt
import jwt

from core.settings import get_settings
from core.timeutil import now_utc

sCOOKIE_SESSION = "MYV_SESSION"
sCOOKIE_DEVICE = "MYV_DEVICE"
nSESSION_MINUTES = 6         # layar terkunci di menit ke-5; server memberi kelonggaran 1 menit
nRENEW_AFTER_SECONDS = 45    # sesi diperpanjang bila token berumur > 45 detik
nTRUST_DAYS = 180            # perangkat tepercaya yang tidak dipakai 180 hari harus login password lagi

# =========================
# PASSWORD: 8-64 karakter, wajib huruf + angka + simbol @ _ - ! . $ # &
# =========================
sSYMBOLS = "@_-!.$#&"
_reALLOWED = re.compile(r"^[A-Za-z0-9@_\-!.$#&]+$")
_reREPEAT = re.compile(r"(.)\1{3,}")
aCOMMON = ("password", "qwerty", "admin123", "12345678", "rahasia", "myvault", "simpanaa", "sayang123", "bismillah")


def check_password_policy(pPassword: str, pUsername: str = "") -> list[str]:
    """Mengembalikan daftar kode pelanggaran (kosong = valid)."""
    aErrors = []
    if not 8 <= len(pPassword) <= 64:
        aErrors.append("PW_LENGTH")
    if not re.search(r"[A-Za-z]", pPassword) or not re.search(r"[0-9]", pPassword):
        aErrors.append("PW_LETTER_NUMBER")
    if not any(sChar in sSYMBOLS for sChar in pPassword):
        aErrors.append("PW_SYMBOL")
    if pPassword and not _reALLOWED.match(pPassword):
        aErrors.append("PW_CHARS")
    sLower = pPassword.lower()
    bHasName = len(pUsername) >= 3 and pUsername.lower() in sLower
    if _reREPEAT.search(pPassword) or bHasName or any(sWord in sLower for sWord in aCOMMON):
        aErrors.append("PW_WEAK")
    return aErrors


def is_pin_valid(pPin: str) -> bool:
    """6 digit; angka kembar (111111) dan berurutan (123456 / 654321) ditolak."""
    if not re.fullmatch(r"[0-9]{6}", pPin):
        return False
    return len(set(pPin)) > 1 and pPin not in "01234567890" and pPin not in "09876543210"


# =========================
# HASH
# =========================
def hash_secret(pPlain: str, pRounds: int = 12) -> str:
    return bcrypt.hashpw(pPlain.encode("utf-8"), bcrypt.gensalt(rounds=pRounds)).decode("utf-8")


def verify_secret(pPlain: str, pHash: str | None) -> bool:
    if not pHash:
        return False
    try:
        return bcrypt.checkpw(pPlain.encode("utf-8"), pHash.encode("utf-8"))
    except ValueError:
        return False


# Dipakai saat username tidak ditemukan, agar lama respons sama dengan password salah
sDUMMY_HASH = "$2b$12$/Ef072diipn1fXwIxiivTOgDT2JKAEX2ploWfyoge1srlJNcpdq.a"


def keyed_hash(pPurpose: str, pValue: str) -> str:
    """HMAC dengan kunci server: kode pendek (OTP/PIN) tidak bisa ditebak dari isi database saja."""
    sKey = f"{pPurpose}:{get_settings().JWT_SECRET_KEY}"
    return hmac.new(sKey.encode("utf-8"), pValue.encode("utf-8"), hashlib.sha256).hexdigest()


def hash_pin(pUserId: int, pPin: str) -> str:
    # Cukup 10 putaran: PIN sudah dilindungi kunci server dan batas 5 kali salah
    return hash_secret(keyed_hash("PIN", f"{pUserId}:{pPin}"), 10)


def verify_pin(pUserId: int, pPin: str, pHash: str | None) -> bool:
    return verify_secret(keyed_hash("PIN", f"{pUserId}:{pPin}"), pHash)


def generate_otp() -> str:
    return f"{secrets.randbelow(1_000_000):06d}"


def new_token() -> str:
    return secrets.token_urlsafe(32)


def new_jti() -> str:
    return str(uuid.uuid4())


# =========================
# JWT SESI (terikat ke satu perangkat)
# =========================
def create_session_token(pUserId: int, pDeviceId: int, pJti: str) -> str:
    dNow = now_utc()
    return jwt.encode({
        "sub": str(pUserId),
        "did": pDeviceId,
        "jti": pJti,
        "iat": int(dNow.timestamp()),
        "exp": int((dNow + timedelta(minutes=nSESSION_MINUTES)).timestamp()),
    }, get_settings().JWT_SECRET_KEY, algorithm="HS256")


def decode_session_token(pToken: str) -> dict | None:
    try:
        return jwt.decode(pToken, get_settings().JWT_SECRET_KEY, algorithms=["HS256"],
                          options={"require": ["exp", "sub", "jti"]})
    except jwt.InvalidTokenError:
        return None


# =========================
# COOKIE (httpOnly: tidak bisa dibaca JavaScript)
# =========================
def _cookie(pName: str, pMaxAge: int) -> dict:
    return {
        "key": pName,
        "httponly": True,
        "secure": get_settings().APP_ENV == "production",
        "samesite": "strict",
        "path": "/",
        "max_age": pMaxAge,
    }


def session_cookie() -> dict:
    return _cookie(sCOOKIE_SESSION, nSESSION_MINUTES * 60)


def known_cookie(pUserId: int) -> dict:
    """Tetap ada setelah Keluar, supaya masuk lagi di browser yang sama tidak mengirim email perangkat baru."""
    return {**device_cookie(), "key": f"MYV_KNOWN_{pUserId}", "max_age": 365 * 86400}


def device_cookie() -> dict:
    return _cookie(sCOOKIE_DEVICE, nTRUST_DAYS * 86400)
