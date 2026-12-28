# =========================
# ATURAN BERSAMA BERKAS: siapa boleh melihat apa, bentuk data untuk layar, jenis file
# =========================
import re
import secrets

from core import cipher, objectstore
from core.database import sCOL_FILES, sCOL_FOLDERS, sCOL_USERS, sCOL_WARRANTIES
from core.errors import AppError

nMAX_BYTES = 25 * 1024 * 1024
vTYPES = {
    "pdf": ("PDF", "application/pdf"),
    "jpg": ("IMAGE", "image/jpeg"), "jpeg": ("IMAGE", "image/jpeg"), "png": ("IMAGE", "image/png"),
    "webp": ("IMAGE", "image/webp"), "heic": ("IMAGE", "image/heic"), "heif": ("IMAGE", "image/heif"),
    "doc": ("DOC", "application/msword"),
    "docx": ("DOC", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
    "xls": ("DOC", "application/vnd.ms-excel"),
    "xlsx": ("DOC", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
    "ppt": ("DOC", "application/vnd.ms-powerpoint"),
    "pptx": ("DOC", "application/vnd.openxmlformats-officedocument.presentationml.presentation"),
    "txt": ("DOC", "text/plain"), "log": ("DOC", "text/plain"), "csv": ("DOC", "text/csv"),
}


def new_link() -> str:
    return secrets.token_urlsafe(18)


def visible(pUserId: int) -> dict:
    """Berkas sendiri + semua Berkas Bersama. Dipakai di SETIAP pencarian berkas."""
    return {"$or": [{"IUSERID": pUserId, "BSHARED": "N"}, {"BSHARED": "Y"}]}


def in_space(pUserId: int, pShared: str) -> dict:
    return {"BSHARED": "Y"} if pShared == "Y" else {"BSHARED": "N", "IUSERID": pUserId}


def get_folder(pDb, pUserId: int, pFolderId: int, pStatus: str = "ACTIVE") -> dict:
    vFolder = pDb[sCOL_FOLDERS].find_one({"IFOLDERID": pFolderId, "VSTATUS": pStatus, **visible(pUserId)})
    if not vFolder:
        raise AppError(404, "NOT_FOUND")
    return vFolder


def get_file(pDb, pUserId: int, pFileId: int, pStatus: str = "ACTIVE") -> dict:
    vFile = pDb[sCOL_FILES].find_one({"IFILEID": pFileId, "VSTATUS": pStatus, **visible(pUserId)})
    if not vFile:
        raise AppError(404, "NOT_FOUND")
    return vFile


def get_warranty(pDb, pUserId: int, pId: int, pStatus: str = "ACTIVE") -> dict:
    vItem = pDb[sCOL_WARRANTIES].find_one({"IWARRANTYID": pId, "VSTATUS": pStatus, **visible(pUserId)})
    if not vItem:
        raise AppError(404, "NOT_FOUND")
    return vItem


def readable_file(pDb, pUserId: int, pFileId: int) -> dict:
    """File di Berkas, atau file garansi yang barangnya tidak sedang di Sampah."""
    vFile = pDb[sCOL_FILES].find_one({"IFILEID": pFileId, "VSTATUS": "WARRANTY"}, {"IWARRANTYID": 1})
    if not vFile:
        return get_file(pDb, pUserId, pFileId)
    get_warranty(pDb, pUserId, vFile["IWARRANTYID"])
    return get_file(pDb, pUserId, pFileId, "WARRANTY")


# =========================
# NAMA
# =========================
def _clean(pName: str, pMax: int, pCode: str) -> str:
    sName = " ".join(re.sub(r'[\x00-\x1f\x7f/\\]', " ", pName).split())
    if not 1 <= len(sName) <= pMax:
        raise AppError(422, pCode)
    return sName


def clean_folder_name(pName: str) -> str:
    return _clean(pName, 120, "FOLDER_NAME")


def clean_file_name(pName: str) -> str:
    return _clean(pName, 200, "FILE_NAME")


def extension(pName: str) -> str:
    sExt = pName.rpartition(".")[2].lower() if "." in pName else ""
    if sExt not in vTYPES:
        raise AppError(422, "FILE_TYPE")
    return sExt


# =========================
# BENTUK DATA UNTUK LAYAR
# =========================
def user_names(pDb) -> dict:
    return {v["IUSERID"]: v["VDISPNAME"] for v in pDb[sCOL_USERS].find({}, {"IUSERID": 1, "VDISPNAME": 1})}


def show_folder(pFolder: dict, pNames: dict) -> dict:
    return {
        "Id": pFolder["IFOLDERID"], "Name": pFolder["VFOLDNM"], "Note": pFolder.get("VNOTE") or "",
        "ParentId": pFolder["IPARENTID"], "Shared": pFolder["BSHARED"] == "Y", "Link": pFolder["VLINKCD"],
        "Owner": pNames.get(pFolder["IUSERID"], ""), "Updated": pFolder["DUPDATED"],
    }


def show_file(pFile: dict, pNames: dict, pThumb: bool = True) -> dict:
    vOut = {
        "Id": pFile["IFILEID"], "Name": pFile["VFILENM"], "Note": pFile.get("VNOTE") or "",
        "FolderId": pFile["IFOLDERID"], "Shared": pFile["BSHARED"] == "Y", "Link": pFile["VLINKCD"],
        "Kind": pFile["VKIND"], "Ext": pFile["VEXT"], "Size": pFile["NSIZE"], "Sensitive": pFile["BSENSITIVE"] == "Y",
        "Owner": pNames.get(pFile["IUSERID"], ""), "Updated": pFile["DUPDATED"], "WarrantyId": pFile.get("IWARRANTYID"),
    }
    if vOut["WarrantyId"]:
        vOut["DocType"] = pFile.get("VDOCTYPE") or "OTHER"
    if pThumb and pFile.get("VTHUMBKEY"):
        vOut["Thumb"] = {"Url": objectstore.get_url(pFile["VTHUMBKEY"]), "Key": file_key(pFile)}
    return vOut


def add_where(pDb, pItems: list[dict]) -> None:
    """Nama folder tempat berkas berada (kosong = halaman utama)."""
    aIds = {i for v in pItems if (i := v.get("FolderId") or v.get("ParentId"))}
    vWhere = {v["IFOLDERID"]: v["VFOLDNM"] for v in pDb[sCOL_FOLDERS].find({"IFOLDERID": {"$in": list(aIds)}})}
    for v in pItems:
        v["Where"] = vWhere.get(v.get("FolderId") or v.get("ParentId"), "")


def file_key(pFile: dict) -> str:
    return cipher.unwrap_key(pFile["VKEYENC"], pFile["VOBJKEY"])


def breadcrumbs(pDb, pFolder: dict | None) -> list[dict]:
    aPath = []
    while pFolder and len(aPath) < 50:
        aPath.append({"Id": pFolder["IFOLDERID"], "Name": pFolder["VFOLDNM"]})
        pFolder = pDb[sCOL_FOLDERS].find_one({"IFOLDERID": pFolder["IPARENTID"]}) if pFolder["IPARENTID"] else None
    return aPath[::-1]


def descendants(pDb, pFolderId: int) -> list[int]:
    """Semua subfolder aktif di dalam sebuah folder (tidak termasuk folder itu sendiri)."""
    aAll, aLevel = [], [pFolderId]
    while aLevel:
        aLevel = [v["IFOLDERID"] for v in pDb[sCOL_FOLDERS].find(
            {"IPARENTID": {"$in": aLevel}, "VSTATUS": "ACTIVE"}, {"IFOLDERID": 1})]
        aAll += aLevel
    return aAll
