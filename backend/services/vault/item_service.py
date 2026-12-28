# =========================
# MENGUBAH BERKAS: buat folder, ganti nama, catatan, tanda sensitif, pindah
# =========================
from core.audit import write_audit
from core.database import sCOL_FILES, sCOL_FOLDERS
from core.errors import AppError
from core.sequence import next_seq
from core.timeutil import now_utc
from services.share.common import follow_new
from services.vault import trash_service
from services.vault.common import (
    clean_file_name, clean_folder_name, descendants, get_file, get_folder, new_link, show_file, show_folder, user_names,
)
from services.vault.name_service import find_same, free_name, require_free


def create_folder(pDb, pUserId: int, pName: str, pParentId: int | None, pShared: str, pKeep: bool = False) -> dict:
    sName = clean_folder_name(pName)
    if pParentId:
        pShared = get_folder(pDb, pUserId, pParentId)["BSHARED"]  # subfolder selalu ikut ruang induknya
    if pKeep:  # unggah folder: nama yang sama diberi angka
        sName = free_name(pDb, "FOLDER", pUserId, pParentId, pShared, sName)
    require_free(pDb, "FOLDER", pUserId, pParentId, pShared, sName)
    dNow = now_utc()
    vFolder = {
        "IFOLDERID": next_seq(pDb, "SE_MSTFOLDERS"), "IUSERID": pUserId, "BSHARED": pShared, "IPARENTID": pParentId,
        "VFOLDNM": sName, "VNOTE": "", "VFOLDTYPE": "GENERAL", "VLINKCD": new_link(),
        "VSTATUS": "ACTIVE", "VTRASHKEY": None, "DTRASHED": None, "DCREATED": dNow, "DUPDATED": dNow,
    }
    pDb[sCOL_FOLDERS].insert_one(vFolder)
    write_audit(pDb, pUserId, "FOLDER_CREATED", "FOLDER", vFolder["IFOLDERID"], {"Name": sName}, pShared)
    return show_folder(vFolder, user_names(pDb))


def update_folder(pDb, pUserId: int, pFolderId: int, pName: str, pNote: str) -> dict:
    vFolder = get_folder(pDb, pUserId, pFolderId)
    vSet = {"VFOLDNM": clean_folder_name(pName), "VNOTE": pNote.strip()[:2000], "DUPDATED": now_utc()}
    if vSet["VFOLDNM"] != vFolder["VFOLDNM"]:
        require_free(pDb, "FOLDER", vFolder["IUSERID"], vFolder["IPARENTID"], vFolder["BSHARED"], vSet["VFOLDNM"], pFolderId)
    pDb[sCOL_FOLDERS].update_one({"IFOLDERID": pFolderId}, {"$set": vSet})
    if vSet["VFOLDNM"] != vFolder["VFOLDNM"]:
        write_audit(pDb, pUserId, "RENAMED", "FOLDER", pFolderId, {"Name": vSet["VFOLDNM"], "Old": vFolder["VFOLDNM"]},
                    vFolder["BSHARED"])
    return show_folder({**vFolder, **vSet}, user_names(pDb))


def update_file(pDb, pUserId: int, pFileId: int, pName: str, pNote: str, pSensitive: bool) -> dict:
    vFile = get_file(pDb, pUserId, pFileId)
    sName = clean_file_name(pName)
    if not sName.lower().endswith("." + vFile["VEXT"]):  # akhiran asli dipertahankan
        sName = clean_file_name(f"{sName}.{vFile['VEXT']}")
    if sName != vFile["VFILENM"]:
        require_free(pDb, "FILE", vFile["IUSERID"], vFile["IFOLDERID"], vFile["BSHARED"], sName, pFileId)
    vSet = {"VFILENM": sName, "VNOTE": pNote.strip()[:2000], "BSENSITIVE": "Y" if pSensitive else "N", "DUPDATED": now_utc()}
    pDb[sCOL_FILES].update_one({"IFILEID": pFileId}, {"$set": vSet})
    if sName != vFile["VFILENM"]:
        write_audit(pDb, pUserId, "RENAMED", "FILE", pFileId, {"Name": sName, "Old": vFile["VFILENM"]}, vFile["BSHARED"])
    return show_file({**vFile, **vSet}, user_names(pDb), False)


# =========================
# PINDAH
# =========================
def move(pDb, pUserId: int, pKind: str, pId: int, pTargetId: int | None, pShared: str,
         pConflict: str = "keep") -> None:
    if pTargetId:
        pShared = get_folder(pDb, pUserId, pTargetId)["BSHARED"]
    vSet = {"BSHARED": pShared, "DUPDATED": now_utc()}

    if pKind == "FILE":
        vItem = get_file(pDb, pUserId, pId)
        if vItem["BSHARED"] == "Y" and pShared == "N" and vItem["IUSERID"] != pUserId:
            raise AppError(403, "MOVE_OTHERS")
        sName = vItem["VFILENM"]
        vSame = find_same(pDb, "FILE", pUserId, pTargetId, pShared, sName, pId) if pConflict == "replace" else None
        if vSame:
            follow_new(pDb, vSame, vItem, pId)  # dulu: link ikut file yang menggantikan, bukan kehilangan isinya
            trash_service.trash(pDb, pUserId, "FILE", vSame["IFILEID"])
        sName = free_name(pDb, "FILE", pUserId, pTargetId, pShared, sName, pId)
        pDb[sCOL_FILES].update_one({"IFILEID": pId}, {"$set": {**vSet, "IFOLDERID": pTargetId, "VFILENM": sName}})
    else:
        vItem = get_folder(pDb, pUserId, pId)
        aInside = descendants(pDb, pId)
        if pTargetId in (pId, *aInside):
            raise AppError(422, "MOVE_INSIDE")
        if vItem["BSHARED"] != pShared:
            vFolders = {"IFOLDERID": {"$in": [pId, *aInside]}}
            vFiles = {"IFOLDERID": {"$in": [pId, *aInside]}, "VSTATUS": {"$in": ["ACTIVE", "PENDING"]}}
            if pShared == "N":  # keluar dari Berkas Bersama: hanya bila seluruh isinya milik sendiri
                vOther = {"IUSERID": {"$ne": pUserId}}
                if pDb[sCOL_FOLDERS].find_one({**vFolders, **vOther}) or pDb[sCOL_FILES].find_one({**vFiles, **vOther}):
                    raise AppError(403, "MOVE_OTHERS")
            pDb[sCOL_FOLDERS].update_many(vFolders, {"$set": {"BSHARED": pShared}})
            pDb[sCOL_FILES].update_many(vFiles, {"$set": {"BSHARED": pShared}})
        sName = free_name(pDb, "FOLDER", pUserId, pTargetId, pShared, vItem["VFOLDNM"], pId)
        pDb[sCOL_FOLDERS].update_one({"IFOLDERID": pId}, {"$set": {**vSet, "IPARENTID": pTargetId, "VFOLDNM": sName}})
    bShared = "Y" if "Y" in (vItem["BSHARED"], pShared) else "N"
    write_audit(pDb, pUserId, "MOVED", pKind, pId, {"Name": sName}, bShared)
