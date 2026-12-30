# =========================
# NOTIFIKASI DI DALAM APLIKASI (MYVVAVLT_TXNNOTICES), dihapus otomatis setelah 30 hari
# Jenis yang dimatikan untuk aplikasi di Pengaturan > Notifikasi tidak ditulis. Garansi sudah disaring di services/warranty/remind.py.
# Jenis (teksnya di layar: n<JENIS>): SHARE_FIRST, SHARE_OPENED (hanya data lama), SHARE_DOWNLOADED, SHARE_ASKED, SHARE_ENDING,
# SHARE_ENDED, WARRANTY, DEVICE, BACKUP_FAILED, BACKUP_RESTORED, STORAGE, PARTNER_TRASHED
# =========================
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from core.background import defer
from core.database import sCOL_NOTICES, sCOL_USERS
from core.sequence import next_seq
from core.settings import get_settings
from core.timeutil import now_utc
from services.auth.mail_prefs import ways

nKEEP_DAYS = 30
# Jenis notifikasi -> baris di matrix Pengaturan. Yang tidak ada di sini selalu ditulis.
vPREF = {"SHARE_FIRST": "SHAREOPEN", "SHARE_DOWNLOADED": "SHAREOPEN", "SHARE_ASKED": "SHAREREQ", "SHARE_ENDING": "SHAREEND",
         "SHARE_ENDED": "SHAREEND", "DEVICE": "DEVICE", "STORAGE": "STORAGE", "BACKUP_FAILED": "BACKUP", "PARTNER_TRASHED": "PARTNER"}


# pMerge = menit. Kejadian yang SAMA (jenis, link, dan file yang sama) dan belum dibaca digabung menjadi satu.
# File yang berbeda selalu mendapat baris sendiri. Khusus PARTNER_TRASHED digabung per pelaku dan ditulis jumlahnya.
def notify(pDb, pUserId: int, pKind: str, pName: str = "", pRefId: int | None = None, pMerge: int = 0, pItem: str = "",
           pBy: str = "") -> None:
    """Ditulis setelah jawaban dikirim. pItem: nama file; pBy: nama pelaku."""
    defer(_write, pDb, pUserId, pKind, pName, pRefId, pMerge, pItem, pBy)


def notify_others(pDb, pActor: int, pKind: str, pName: str) -> None:
    """Kabar untuk semua akun lain, misalnya saat berkas bersama dihapus."""
    aUsers = list(pDb[sCOL_USERS].find({"BACTIVE": "Y"}, {"IUSERID": 1, "VDISPNAME": 1}))
    sBy = next((v["VDISPNAME"] for v in aUsers if v["IUSERID"] == pActor), "")
    for vUser in aUsers:
        if vUser["IUSERID"] != pActor:
            notify(pDb, vUser["IUSERID"], pKind, pName, pMerge=10, pBy=sBy)


def _write(pDb, pUserId, pKind, pName, pRefId, pMerge, pItem, pBy) -> None:
    if pKind in vPREF:
        vUser = pDb[sCOL_USERS].find_one({"IUSERID": pUserId})
        if vUser and not ways(vUser, vPREF[pKind])["App"]:
            return
    dNow = now_utc()
    if pMerge:
        vRule = {"IUSERID": pUserId, "VKIND": pKind, "IREFID": pRefId, "VBY": pBy, "VITEM": pItem, "BREAD": "N",
                 "DCREATED": {"$gt": dNow - timedelta(minutes=pMerge)}}
        vChange = {"$inc": {"NCOUNT": 1}, "$set": {"VNAME": pName, "DCREATED": dNow}}
        if pDb[sCOL_NOTICES].update_one(vRule, vChange).matched_count:
            return
    pDb[sCOL_NOTICES].insert_one({
        "INOTICEID": next_seq(pDb, "SE_TXNNOTICES"), "IUSERID": pUserId, "VKIND": pKind, "VNAME": pName, "VITEM": pItem,
        "VBY": pBy, "IREFID": pRefId, "NCOUNT": 1, "BREAD": "N", "DCREATED": dNow,
    })


def _month_start() -> datetime:
    dLocal = now_utc().astimezone(ZoneInfo(get_settings().APP_TIMEZONE))
    return dLocal.replace(day=1, hour=0, minute=0, second=0, microsecond=0)


def _tab(pTab: str) -> dict:
    return {} if pTab == "all" else {"BREAD": "N" if pTab == "new" else "Y"}


def list_notices(pDb, pUserId: int, pTab: str = "all", pPage: int = 1, pSize: int = 20) -> dict:
    vMine = {"IUSERID": pUserId}
    vRule = {**vMine, **_tab(pTab)}
    vCol = pDb[sCOL_NOTICES]
    nAll, nNew = vCol.count_documents(vMine), unread(pDb, pUserId)
    nTotal = {"all": nAll, "new": nNew, "read": nAll - nNew}[pTab]
    nPage = min(max(pPage, 1), max((nTotal + pSize - 1) // pSize, 1))  # halaman terakhir bila isinya sudah berkurang
    aRows = vCol.find(vRule).sort([("DCREATED", -1), ("INOTICEID", -1)]).skip((nPage - 1) * pSize).limit(pSize)
    vTop = vCol.find_one(vMine, {"INOTICEID": 1}, sort=[("INOTICEID", -1)])
    return {
        "Top": vTop["INOTICEID"] if vTop else 0,
        "Items": [{"Id": v["INOTICEID"], "Kind": v["VKIND"], "Name": v["VNAME"], "Item": v.get("VITEM", ""), "By": v.get("VBY", ""),
                   "RefId": v["IREFID"], "Count": v["NCOUNT"], "Read": v["BREAD"] == "Y", "At": v["DCREATED"]} for v in aRows],
        "Page": nPage, "Pages": max((nTotal + pSize - 1) // pSize, 1),
        "Counts": {"all": nAll, "new": nNew, "read": nAll - nNew,
                   "old": vCol.count_documents({**vMine, "DCREATED": {"$lt": _month_start()}})},
    }


def unread(pDb, pUserId: int) -> int:
    return pDb[sCOL_NOTICES].count_documents({"IUSERID": pUserId, "BREAD": "N"})


def mark(pDb, pUserId: int, pIds: list[int] | None, pRead: bool) -> None:
    """pIds kosong = semua."""
    vRule = {"IUSERID": pUserId, **({"INOTICEID": {"$in": pIds}} if pIds else {})}
    pDb[sCOL_NOTICES].update_many(vRule, {"$set": {"BREAD": "Y" if pRead else "N"}})


def remove(pDb, pUserId: int, pIds: list[int], pOld: bool, pTab: str = "", pUpTo: int = 0) -> int:
    """pOld: semua dari bulan-bulan sebelum bulan ini. pTab: seluruh isi tab sampai nomor pUpTo. Selain itu: yang ada di pIds."""
    if pOld:
        vRule = {"DCREATED": {"$lt": _month_start()}}
    else:
        vRule = {**_tab(pTab), "INOTICEID": {"$lte": pUpTo}} if pTab else {"INOTICEID": {"$in": pIds}}
    return pDb[sCOL_NOTICES].delete_many({"IUSERID": pUserId, **vRule}).deleted_count


def purge_old(pDb) -> None:
    pDb[sCOL_NOTICES].delete_many({"DCREATED": {"$lt": now_utc() - timedelta(days=nKEEP_DAYS)}})
