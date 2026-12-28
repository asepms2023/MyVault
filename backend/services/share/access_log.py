# =========================
# RIWAYAT AKSES LINK (MYVVAVLT_LOGSHARES): kapan dibuka, dilihat, diunduh, dan jenis perangkatnya.
# Alamat IP TIDAK disimpan. Terhapus otomatis setelah 90 hari, atau saat link dihapus permanen.
# =========================
from datetime import timedelta
from functools import lru_cache

from core.background import defer
from core.database import get_db, sCOL_LOGSHARES
from core.timeutil import now_utc
from services.auth.device_service import device_name

nKEEP_DAYS, nSAME_MINUTES, nMAX_ROWS = 90, 10, 500


@lru_cache
def _ready(pDbName: str) -> bool:
    """Index dibuat sendiri saat pertama dipakai, supaya database online tidak perlu perintah tambahan."""
    vCol = get_db()[sCOL_LOGSHARES]
    vCol.create_index([("DLOGDT", 1)], name="IX_LOGSHARES_VAVLT_1", expireAfterSeconds=nKEEP_DAYS * 86400)
    vCol.create_index([("ISHAREID", 1), ("DLOGDT", -1)], name="IX_LOGSHARES_VAVLT_2")
    return True


def write(pDb, pShareId: int, pEvent: str, pAgent: str, pItem: str = "") -> None:
    defer(_insert, pDb, pShareId, pEvent, device_name(pAgent), pItem[:300])


def _insert(pDb, pShareId: int, pEvent: str, pDevice: str, pItem: str) -> None:
    _ready(pDb.name)
    dNow = now_utc()
    vRow = {"ISHAREID": pShareId, "VEVENT": pEvent, "VITEM": pItem, "VDEVNM": pDevice}
    # Kejadian yang sama dalam 10 menit hanya dicatat sekali: memuat ulang halaman tidak memenuhi riwayat
    if not pDb[sCOL_LOGSHARES].find_one({**vRow, "DLOGDT": {"$gt": dNow - timedelta(minutes=nSAME_MINUTES)}}):
        pDb[sCOL_LOGSHARES].insert_one({**vRow, "DLOGDT": dNow})


def rows(pDb, pShareId: int) -> list[dict]:
    return [{"Id": str(v["_id"]), "At": v["DLOGDT"], "Event": v["VEVENT"], "Item": v["VITEM"], "Device": v["VDEVNM"]}
            for v in pDb[sCOL_LOGSHARES].find({"ISHAREID": pShareId}).sort("DLOGDT", -1).limit(nMAX_ROWS)]


def forget(pDb, pShareId: int) -> None:
    pDb[sCOL_LOGSHARES].delete_many({"ISHAREID": pShareId})
