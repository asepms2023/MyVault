# =========================
# KUNCI FILE
# Setiap file punya kunci acak sendiri (AES-256). Kunci itu dienkripsi lagi dengan MASTER_KEY sebelum disimpan.
# File dienkripsi & dibuka di browser, jadi B2 hanya pernah menerima isi yang sudah teracak.
# =========================
import base64
import hashlib
import hmac
import secrets

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from core.errors import AppError
from core.settings import get_settings, sAPP

nOVERHEAD = 28  # tambahan ukuran file terenkripsi: 12 byte IV + 16 byte penanda keutuhan


def _master() -> AESGCM:
    sKey = get_settings().MASTER_KEY
    if not sKey:
        raise AppError(503, "STORAGE_UNSET")
    return AESGCM(base64.b64decode(sKey))


def guard_master(pDb) -> None:
    """Sidik MASTER_KEY dicatat saat pertama dipakai. Kunci berbeda ditolak agar file tidak tercampur dua kunci."""
    _master()
    sPrint = hmac.new(base64.b64decode(get_settings().MASTER_KEY), b"myvault", hashlib.sha256).hexdigest()
    vCol = pDb[f"{sAPP}_MSTCONFIGS"]
    vCol.update_one({"ICONFIGID": 0, "VMASTERCHK": {"$exists": False}}, {"$set": {"VMASTERCHK": sPrint}})
    if (vCol.find_one({"ICONFIGID": 0}) or {}).get("VMASTERCHK") != sPrint:
        raise AppError(503, "MASTER_CHANGED")


# =========================
# CADANGAN DATABASE: dikunci langsung dengan MASTER_KEY
# =========================
_bBACKUP = b"myvault-backup-1"


def seal_backup(pData: bytes) -> bytes:
    bIv = secrets.token_bytes(12)
    return bIv + _master().encrypt(bIv, pData, _bBACKUP)


def open_backup(pData: bytes) -> bytes:
    try:
        return _master().decrypt(pData[:12], pData[12:], _bBACKUP)
    except (InvalidTag, ValueError) as vError:
        raise AppError(422, "BACKUP_BROKEN") from vError


def new_file_key() -> bytes:
    return secrets.token_bytes(32)


def wrap_key(pKey: bytes, pObjKey: str) -> str:
    """Nama objek ikut dikunci: kunci satu file tidak bisa dipasangkan ke file lain."""
    bIv = secrets.token_bytes(12)
    return base64.b64encode(bIv + _master().encrypt(bIv, pKey, pObjKey.encode())).decode()


def unwrap_key(pWrapped: str, pObjKey: str) -> str:
    """Mengembalikan kunci file dalam base64 untuk dipakai browser."""
    bRaw = base64.b64decode(pWrapped)
    try:
        return base64.b64encode(_master().decrypt(bRaw[:12], bRaw[12:], pObjKey.encode())).decode()
    except InvalidTag as vError:  # MASTER_KEY berbeda dari saat file diunggah
        raise AppError(503, "MASTER_CHANGED") from vError
