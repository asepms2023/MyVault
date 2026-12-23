# =========================
# MELIHAT BERKAS: isi folder, pencarian + filter, daftar folder tujuan, membuka link/QR
# =========================
import re
from datetime import datetime, timedelta

from core.database import sCOL_FILES, sCOL_FOLDERS
from core.errors import AppError
from services.vault.common import (
    breadcrumbs, get_folder, in_space, show_file, show_folder, user_names, visible,
)

nMAX_RESULTS = 1000


def _add_counts(pDb, pFolders: list[dict]) -> None:
    """Jumlah isi langsung setiap folder (folder dan file)."""
    aIds, vCount = [v["Id"] for v in pFolders], {}
    for sCol, sField in ((sCOL_FOLDERS, "IPARENTID"), (sCOL_FILES, "IFOLDERID")) if aIds else ():
        for v in pDb[sCol].aggregate([{"$match": {sField: {"$in": aIds}, "VSTATUS": "ACTIVE"}},
                                      {"$group": {"_id": f"${sField}", "n": {"$sum": 1}}}]):
            vCount[v["_id"]] = vCount.get(v["_id"], 0) + v["n"]
    for vFolder in pFolders:
        vFolder["Count"] = vCount.get(vFolder["Id"], 0)


def list_items(pDb, pUserId: int, pShared: str, pFolderId: int | None) -> dict:
    vFolder = get_folder(pDb, pUserId, pFolderId) if pFolderId else None
    vBase = {"VSTATUS": "ACTIVE", **(in_space(pUserId, pShared) if not vFolder else visible(pUserId))}
    vNames = user_names(pDb)
    aFolders = [show_folder(v, vNames) for v in pDb[sCOL_FOLDERS].find({**vBase, "IPARENTID": pFolderId})]
    _add_counts(pDb, aFolders)
    return {
        "Folder": show_folder(vFolder, vNames) if vFolder else None,
        "Path": breadcrumbs(pDb, vFolder),
        "Folders": aFolders,
        "Files": [show_file(v, vNames) for v in pDb[sCOL_FILES].find({**vBase, "IFOLDERID": pFolderId})],
    }


def search(pDb, pUserId: int, pText: str, pKind: str, pSensitive: bool,
           pFrom: datetime | None, pTo: datetime | None) -> dict:
    """Mencari di Berkas Saya dan Berkas Bersama sekaligus (nama dan catatan)."""
    vRule = {"VSTATUS": "ACTIVE", "$and": [visible(pUserId)]}
    vText = {"$regex": re.escape(pText.strip()), "$options": "i"} if pText.strip() else None
    vDate = {}
    if pFrom:
        vDate["$gte"] = pFrom
    if pTo:
        vDate["$lt"] = pTo + timedelta(days=1)
    if vDate:
        vRule["DUPDATED"] = vDate

    vFileRule = {**vRule, "$and": [*vRule["$and"], *([{"$or": [{"VFILENM": vText}, {"VNOTE": vText}]}] if vText else [])]}
    if pKind in ("PDF", "IMAGE", "DOC"):
        vFileRule["VKIND"] = pKind
    if pSensitive:
        vFileRule["BSENSITIVE"] = "Y"
    vNames = user_names(pDb)
    aFiles = [show_file(v, vNames) for v in pDb[sCOL_FILES].find(vFileRule).sort("DUPDATED", -1).limit(nMAX_RESULTS)]

    aFolders = []
    if not pKind and not pSensitive:  # filter jenis & sensitif hanya berlaku untuk file
        vFolderRule = {**vRule, "$and": [*vRule["$and"], *([{"$or": [{"VFOLDNM": vText}, {"VNOTE": vText}]}] if vText else [])]}
        aFolders = [show_folder(v, vNames) for v in pDb[sCOL_FOLDERS].find(vFolderRule).sort("DUPDATED", -1).limit(nMAX_RESULTS)]

    # Nama folder tempat hasil berada
    aIds = {x["FolderId"] for x in aFiles} | {x["ParentId"] for x in aFolders}
    vWhere = {v["IFOLDERID"]: v["VFOLDNM"] for v in pDb[sCOL_FOLDERS].find({"IFOLDERID": {"$in": [i for i in aIds if i]}})}
    for vItem in aFiles + aFolders:
        vItem["Where"] = vWhere.get(vItem.get("FolderId") or vItem.get("ParentId"), "")
    _add_counts(pDb, aFolders)
    return {"Folders": aFolders, "Files": aFiles, "Partial": max(len(aFolders), len(aFiles)) >= nMAX_RESULTS}


def folder_tree(pDb, pUserId: int) -> list[dict]:
    return [{"Id": v["IFOLDERID"], "Name": v["VFOLDNM"], "ParentId": v["IPARENTID"], "Shared": v["BSHARED"] == "Y"}
            for v in pDb[sCOL_FOLDERS].find({"VSTATUS": "ACTIVE", **visible(pUserId)}).sort("VFOLDNM", 1)]


def open_link(pDb, pUserId: int, pCode: str) -> dict:
    vRule = {"VLINKCD": pCode, "VSTATUS": "ACTIVE", **visible(pUserId)}
    vFolder = pDb[sCOL_FOLDERS].find_one(vRule)
    if vFolder:
        return {"Type": "FOLDER", "Id": vFolder["IFOLDERID"]}
    vFile = pDb[sCOL_FILES].find_one(vRule)
    if vFile:
        return {"Type": "FILE", "Id": vFile["IFILEID"]}
    raise AppError(404, "NOT_FOUND")
