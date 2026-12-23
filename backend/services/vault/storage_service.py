# =========================
# PEMAKAIAN PENYIMPANAN: B2 (isi file) & MongoDB (data file)
# =========================
from core import objectstore
from core.database import sCOL_FILES
from core.errors import AppError

nB2_LIMIT = 10_000_000_000        # jatah gratis B2: 10 GB
nDB_LIMIT = 512 * 1024 * 1024     # jatah gratis Atlas: 512 MB
nSTOP_PCT = 98


def _b2_used(pDb, pMatch: dict | None = None) -> int:
    # Dikelompokkan per objek: salinan yang memakai objek sama hanya dihitung sekali
    aSum = list(pDb[sCOL_FILES].aggregate([
        {"$match": pMatch or {}},
        {"$group": {"_id": "$VOBJKEY", "n": {"$first": "$NSIZE"}}},
        {"$group": {"_id": None, "n": {"$sum": "$n"}, "c": {"$sum": 1}}},
    ]))
    return int(aSum[0]["n"]) if aSum else 0


def require_space(pDb, pSize: int) -> None:
    if _b2_used(pDb) + pSize > nB2_LIMIT * nSTOP_PCT / 100:
        raise AppError(507, "STORAGE_FULL")


def usage(pDb) -> dict:
    """Gabungan semua akun, karena jatah gratisnya dipakai bersama."""
    vStats = pDb.command("dbStats")
    nData, nIndex = int(vStats.get("dataSize", 0)), int(vStats.get("indexSize", 0))
    nDb, nB2 = nData + nIndex, _b2_used(pDb)
    vActive = {"VSTATUS": {"$ne": "TRASH"}}
    vKinds = {s: _b2_used(pDb, {**vActive, "VKIND": s}) for s in ("PDF", "IMAGE", "DOC")}
    return {
        "Files": {"Used": nB2, "Limit": nB2_LIMIT, "Pct": round(nB2 * 100 / nB2_LIMIT, 2), "Kinds": vKinds,
                  "Trash": nB2 - _b2_used(pDb, vActive),  # objek yang juga dipakai file aktif tidak dihitung di Sampah
                  "Count": pDb[sCOL_FILES].count_documents({"VSTATUS": "ACTIVE"}),
                  "TrashCount": pDb[sCOL_FILES].count_documents({"VSTATUS": "TRASH"})},
        "Database": {"Used": nDb, "Limit": nDB_LIMIT, "Pct": round(nDb * 100 / nDB_LIMIT, 2), "Data": nData, "Index": nIndex},
    }


def file_store_online() -> bool:
    """Benar-benar menghubungi B2: objek yang tidak ada dijawab 404, artinya alamat, kunci, dan bucket berfungsi."""
    try:
        objectstore.object_size("status/cek")
        return True
    except AppError:
        return False
