# =========================
# MENCEGAH TEBAK AKUN (MYVVAVLT_TXNGUARDS)
# Username atau email yang tidak punya akun diperlakukan persis seperti yang punya: 5 kali salah -> terkunci 15 menit.
# Tanpa ini, orang luar bisa tahu akun mana yang ada dari pesan "terkunci". Isiannya disimpan sebagai sidik, bukan teks asli.
# =========================
from datetime import timedelta
from functools import lru_cache

from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from core.database import get_db, sCOL_GUARDS
from core.errors import AppError
from core.security import keyed_hash, sDUMMY_HASH, verify_secret
from core.timeutil import now_utc

nMAX_ROWS = 20_000  # penyerang tidak bisa memenuhi database dengan nama acak


@lru_cache
def _ready(pDbName: str) -> bool:
    """Index dibuat sendiri saat pertama dipakai, supaya database online tidak perlu perintah tambahan."""
    vCol = get_db()[sCOL_GUARDS]
    vCol.create_index([("VKEY", 1)], name="XVAGUARD_PK", unique=True)
    vCol.create_index([("DEXPIRES", 1)], name="IX_TXNGUARDS_VAVLT_1", expireAfterSeconds=0)
    return True


def fail_unknown(pDb, pIdentity: str, pPassword: str, pMax: int, pMinutes: int) -> None:
    """Selalu gagal, dengan jawaban dan lama kerja yang sama seperti akun sungguhan."""
    _ready(pDb.name)
    dNow, vCol = now_utc(), pDb[sCOL_GUARDS]
    vKey = {"VKEY": keyed_hash("GUARD", pIdentity.strip().lower())}
    vCol.delete_one({**vKey, "DEXPIRES": {"$lte": dNow}})
    vNow = vCol.find_one(vKey)
    if vNow and vNow["IFAILCNT"] >= pMax:
        _locked(vNow["DEXPIRES"])
    verify_secret(pPassword, sDUMMY_HASH)
    if vNow or vCol.estimated_document_count() < nMAX_ROWS:
        try:
            vNow = vCol.find_one_and_update(vKey, {"$inc": {"IFAILCNT": 1}, "$setOnInsert": {"DEXPIRES": dNow + timedelta(days=1)}},
                                            upsert=True, return_document=ReturnDocument.AFTER)
        except DuplicateKeyError:
            vNow = None
        if vNow and vNow["IFAILCNT"] >= pMax:
            dUntil = dNow + timedelta(minutes=pMinutes)
            vCol.update_one(vKey, {"$set": {"DEXPIRES": dUntil}})
            _locked(dUntil)
    raise AppError(401, "LOGIN_FAILED")


def _locked(pUntil) -> None:
    nSeconds = max(1, int((pUntil - now_utc()).total_seconds()))
    raise AppError(423, "LOGIN_LOCKED", {"RetryAfter": nSeconds}, n=max(1, -(-nSeconds // 60)))
