# =========================
# SAMPAH (30 hari): SATU-SATUNYA jalan menghapus data. Keluar dari Sampah = hilang dari database dan B2.
# File yang masuk Sampah langsung hilang dari semua link bagikan (share/common.py), dan kembali bila dipulihkan.
# Satu kali hapus = satu VTRASHKEY. Folder dan seluruh isinya memakai kunci yang sama, sehingga pulih bersama.
# =========================
from datetime import timedelta

from core.audit import write_audit
from core.database import sCOL_FILES, sCOL_FOLDERS, sCOL_WARRANTIES
from core.errors import AppError
from core.timeutil import now_utc
from services.notice.notice_service import notify_others
from services.share import share_service
from services.share.common import copies_of, deleted_ids
from services.vault import log_trash
from services.vault.common import add_where, descendants, get_file, get_folder, show_file, show_folder, user_names, visible
from services.vault.file_service import remove_objects
from services.vault.name_service import free_name
from services.warranty import warranty_service

nTRASH_DAYS = 30


def _key(pKind: str, pId: int) -> str:
    return f"{pKind}:{pId}"


def trash(pDb, pUserId: int, pKind: str, pId: int) -> list[int]:
    """Hasilnya link aktif yang ikut kehilangan file ini."""
    if pKind in log_trash.vLOGS:
        if not log_trash.trash(pDb, pUserId, pKind, {log_trash.vLOGS[pKind][1]: pId})["Done"]:
            raise AppError(404, "NOT_FOUND")
        return []
    if pKind in ("SHARE", "WARRANTY"):
        (share_service if pKind == "SHARE" else warranty_service).trash(pDb, pUserId, pId)
        return []
    vSet = {"VSTATUS": "TRASH", "VTRASHKEY": _key(pKind, pId), "DTRASHED": now_utc(), "ITRASHBY": pUserId}
    if pKind == "FILE":
        vItem = get_file(pDb, pUserId, pId)
        aFiles = [vItem]
        pDb[sCOL_FILES].update_one({"IFILEID": pId}, {"$set": vSet})
        sName = vItem["VFILENM"]
    else:
        vItem = get_folder(pDb, pUserId, pId)
        aIds = [pId, *descendants(pDb, pId)]
        aFiles = list(pDb[sCOL_FILES].find({"IFOLDERID": {"$in": aIds}, "VSTATUS": "ACTIVE"}, {"IFILEID": 1, "VOBJKEY": 1}))
        pDb[sCOL_FILES].update_many({"IFOLDERID": {"$in": aIds}, "VSTATUS": "ACTIVE"}, {"$set": vSet})
        pDb[sCOL_FOLDERS].update_many({"IFOLDERID": {"$in": aIds}, "VSTATUS": "ACTIVE"}, {"$set": vSet})
        sName = vItem["VFOLDNM"]
    write_audit(pDb, pUserId, "TRASHED", pKind, pId, {"Name": sName}, vItem["BSHARED"])
    if vItem["BSHARED"] == "Y":
        notify_others(pDb, pUserId, "PARTNER_TRASHED", sName)
    return share_service.open_links(pDb, aFiles)


def _top(pDb, pUserId: int, pKind: str, pId: int) -> dict:
    vItem = (get_file if pKind == "FILE" else get_folder)(pDb, pUserId, pId, "TRASH")
    if vItem["VTRASHKEY"] != _key(pKind, pId):
        raise AppError(404, "NOT_FOUND")
    return vItem


def list_trash(pDb, pUserId: int) -> list[dict]:
    vNames = user_names(pDb)
    vRule = {"VSTATUS": "TRASH", **visible(pUserId)}
    aOut, vCount = [], {}
    for sCol in (sCOL_FOLDERS, sCOL_FILES):  # jumlah isi tiap kali hapus
        for v in pDb[sCol].aggregate([{"$match": vRule}, {"$group": {"_id": "$VTRASHKEY", "n": {"$sum": 1}}}]):
            vCount[v["_id"]] = vCount.get(v["_id"], 0) + v["n"]
    for sKind, sCol, sId, fnShow in (("FOLDER", sCOL_FOLDERS, "IFOLDERID", show_folder), ("FILE", sCOL_FILES, "IFILEID", show_file)):
        for v in pDb[sCol].find(vRule):
            if v["VTRASHKEY"] != _key(sKind, v[sId]):
                continue  # isi folder yang ikut terhapus tidak ditampilkan sendiri
            nLeft = nTRASH_DAYS - (now_utc() - v["DTRASHED"]).days
            vMore = {"Count": vCount[v["VTRASHKEY"]] - 1} if sKind == "FOLDER" else {}
            aOut.append({**fnShow(v, vNames), **vMore, "Type": sKind, "Trashed": v["DTRASHED"], "By": vNames.get(v["ITRASHBY"], ""),
                         "DaysLeft": max(nLeft, 0)})
    add_where(pDb, aOut)
    _add_warranty(pDb, aOut)
    aOut += log_trash.list_trash(pDb, pUserId, nTRASH_DAYS, vNames)
    aOut += share_service.list_trash(pDb, pUserId) + warranty_service.list_trash(pDb, pUserId)
    return sorted(aOut, key=lambda x: x["Trashed"], reverse=True)


def _add_warranty(pDb, pItems: list[dict]) -> None:
    """File yang dihapus dari sebuah garansi: tulis nama barangnya sebagai asal."""
    vOf = {v["IFILEID"]: v["IWARRANTYID"] for v in pDb[sCOL_FILES].find(
        {"IFILEID": {"$in": [v["Id"] for v in pItems if v["Type"] == "FILE"]}, "IWARRANTYID": {"$ne": None}}, {"IFILEID": 1, "IWARRANTYID": 1})}
    vNames = {v["IWARRANTYID"]: v["VNAME"] for v in pDb[sCOL_WARRANTIES].find({"IWARRANTYID": {"$in": list(vOf.values())}})}
    for v in pItems:
        if v["Type"] == "FILE" and v["Id"] in vOf:
            v["Warranty"] = vNames.get(vOf[v["Id"]], "")


def restore(pDb, pUserId: int, pKind: str, pId: int) -> None:
    if pKind in log_trash.vLOGS:
        return log_trash.restore(pDb, pUserId, pKind, pId)
    if pKind == "SHARE":
        return share_service.restore(pDb, pUserId, pId)
    if pKind == "WARRANTY":
        return warranty_service.restore(pDb, pUserId, pId)
    vItem = _top(pDb, pUserId, pKind, pId)
    if vItem.get("IWARRANTYID"):
        return warranty_service.restore_file(pDb, pUserId, vItem)
    sParent, sCol, sId = ("IFOLDERID", sCOL_FILES, "IFILEID") if pKind == "FILE" else ("IPARENTID", sCOL_FOLDERS, "IFOLDERID")
    vParent = pDb[sCOL_FOLDERS].find_one({"IFOLDERID": vItem[sParent], "VSTATUS": "ACTIVE"}) if vItem[sParent] else None
    # Folder asal sudah tidak ada atau pindah ruang: kembali ke halaman utama ruangnya
    iParent = vItem[sParent] if vParent and vParent["BSHARED"] == vItem["BSHARED"] else None
    sField = "VFILENM" if pKind == "FILE" else "VFOLDNM"
    sName = free_name(pDb, pKind, vItem["IUSERID"], iParent, vItem["BSHARED"], vItem[sField], pId)
    pDb[sCol].update_one({sId: pId}, {"$set": {sParent: iParent, sField: sName}})
    vSet = {"$set": {"VSTATUS": "ACTIVE", "VTRASHKEY": None, "DTRASHED": None}, "$unset": {"ITRASHBY": ""}}
    for sTable in (sCOL_FOLDERS, sCOL_FILES):
        pDb[sTable].update_many({"VTRASHKEY": _key(pKind, pId)}, vSet)
    write_audit(pDb, pUserId, "RESTORED", pKind, pId, {"Name": sName}, vItem["BSHARED"])


def _dead_copies(pDb, pFiles: list[dict]) -> list[dict]:
    aCopies = copies_of(pDb, pFiles)
    aGone = deleted_ids(pDb, aCopies)  # link lama: objek yang sama bisa masih dipakai file lain yang aktif
    return [v for v in aCopies if v["IFILEID"] in aGone]


def _purge_key(pDb, pKey: str) -> bool:
    aFiles = list(pDb[sCOL_FILES].find({"VTRASHKEY": pKey, "VSTATUS": "TRASH"}))
    # Salinan di link dihapus lebih dulu: selama salinannya ada, isinya tidak akan hilang dari B2
    aCopies = _dead_copies(pDb, aFiles)
    if remove_objects(pDb, aCopies) < len(aCopies):
        return False
    if remove_objects(pDb, aFiles) < len(aFiles):
        return False  # sebagian gagal: folder dipertahankan supaya bisa dicoba lagi
    pDb[sCOL_FOLDERS].delete_many({"VTRASHKEY": pKey, "VSTATUS": "TRASH"})
    return True


def purge(pDb, pUserId: int, pKind: str, pId: int) -> None:
    if pKind in log_trash.vLOGS:
        return log_trash.purge(pDb, pUserId, pKind, pId)
    if pKind == "SHARE":
        return share_service.purge(pDb, pUserId, pId)
    if pKind == "WARRANTY":
        return warranty_service.purge(pDb, pUserId, pId)
    vItem = _top(pDb, pUserId, pKind, pId)
    if not _purge_key(pDb, vItem["VTRASHKEY"]):
        raise AppError(503, "STORAGE_DOWN")
    write_audit(pDb, pUserId, "PURGED", pKind, pId, {"Name": vItem.get("VFILENM") or vItem.get("VFOLDNM")}, vItem["BSHARED"])


def purge_expired(pDb) -> int:
    dBefore = now_utc() - timedelta(days=nTRASH_DAYS)
    log_trash.purge_expired(pDb, dBefore)
    vRule = {"VSTATUS": "TRASH", "DTRASHED": {"$lt": dBefore}}
    aKeys = set(pDb[sCOL_FILES].distinct("VTRASHKEY", vRule)) | set(pDb[sCOL_FOLDERS].distinct("VTRASHKEY", vRule))
    return sum(_purge_key(pDb, sKey) for sKey in aKeys) + warranty_service.purge_expired(pDb, dBefore)
