# =========================
# NAMA SAMA DI SATU FOLDER
# keep    : nama baru diberi angka, "KTP.jpg" -> "KTP (1).jpg"
# replace : isi file lama diganti. Link, QR, catatan, dan tanda sensitifnya tetap; versi lama masuk Sampah.
#           Link bagikan yang memuat file itu ikut memperlihatkan isi baru.
# Huruf besar dan kecil dianggap sama, seperti di Windows.
# =========================
from core.audit import write_audit
from core.database import sCOL_FILES, sCOL_FOLDERS
from core.errors import AppError
from core.sequence import next_seq
from core.timeutil import now_utc
from services.share.common import follow_new, link_ids
from services.vault.common import get_folder, in_space, new_link

aCONTENT = ("IUSERID", "VEXT", "VKIND", "NSIZE", "VSTORCD", "VOBJKEY", "VTHUMBKEY", "VKEYENC")
vPLACE = {"FILE": (sCOL_FILES, "IFILEID", "VFILENM", "IFOLDERID"), "FOLDER": (sCOL_FOLDERS, "IFOLDERID", "VFOLDNM", "IPARENTID")}


def _rule(pKind: str, pUserId: int, pFolderId: int | None, pShared: str) -> dict:
    return {vPLACE[pKind][3]: pFolderId, **(in_space(pUserId, pShared) if not pFolderId else {})}


def find_same(pDb, pKind: str, pUserId: int, pFolderId: int | None, pShared: str, pName: str, pExceptId: int = 0) -> dict | None:
    sCol, sId, sName, _ = vPLACE[pKind]
    vRule = {**_rule(pKind, pUserId, pFolderId, pShared), "VSTATUS": "ACTIVE", sId: {"$ne": pExceptId}}
    return next((v for v in pDb[sCol].find(vRule) if v[sName].lower() == pName.lower()), None)


def free_name(pDb, pKind: str, pUserId: int, pFolderId: int | None, pShared: str, pName: str, pExceptId: int = 0) -> str:
    sCol, sId, sName, _ = vPLACE[pKind]
    vRule = {**_rule(pKind, pUserId, pFolderId, pShared), "VSTATUS": {"$in": ["ACTIVE", "PENDING"]}, sId: {"$ne": pExceptId}}
    aTaken = {v[sName].lower() for v in pDb[sCol].find(vRule, {sName: 1})}
    if pName.lower() not in aTaken:
        return pName
    sBase, sDot, sExt = pName.rpartition(".") if pKind == "FILE" else (pName, "", "")
    sBase = sBase[:185] if pKind == "FILE" else sBase[:110]
    n = 1
    while (sNew := f"{sBase} ({n}){sDot}{sExt}").lower() in aTaken:
        n += 1
    return sNew


def require_free(pDb, pKind: str, pUserId: int, pFolderId: int | None, pShared: str, pName: str, pExceptId: int = 0) -> None:
    if find_same(pDb, pKind, pUserId, pFolderId, pShared, pName, pExceptId):
        raise AppError(409, "NAME_TAKEN")


def list_names(pDb, pUserId: int, pFolderId: int | None, pShared: str) -> dict:
    """Daftar nama di satu folder, dipakai layar untuk bertanya sebelum mengunggah, menyalin, atau memindahkan."""
    if pFolderId:
        pShared = get_folder(pDb, pUserId, pFolderId)["BSHARED"]
    vOut = {}
    for sKind, sKey in (("FOLDER", "Folders"), ("FILE", "Files")):
        sCol, sId, sName, _ = vPLACE[sKind]
        aRows = list(pDb[sCol].find({**_rule(sKind, pUserId, pFolderId, pShared), "VSTATUS": "ACTIVE"}))
        vLinks = link_ids(pDb, aRows) if sKind == "FILE" else {}
        vOut[sKey] = [{"Id": v[sId], "Name": v[sName], "Size": v.get("NSIZE"), "Updated": v["DUPDATED"],
                       "Links": len(vLinks.get(v[sId], ()))} for v in aRows]
    return vOut


# =========================
# GANTI ISI FILE. Urutannya aman bila terputus di tengah: versi lama dicatat dulu di Sampah,
# dan objek B2 hanya dihapus bila tidak dipakai data file mana pun (file_service.remove_objects).
# =========================
def replace_content(pDb, pUserId: int, pOld: dict, pNew: dict) -> dict | None:
    """pNew = data file pembawa isi baru. None bila file lama sudah berubah atau terhapus."""
    dNow = now_utc()
    iTrashId = next_seq(pDb, "SE_MSTFILES")
    pDb[sCOL_FILES].insert_one({
        **{k: v for k, v in pOld.items() if k != "_id"}, "IFILEID": iTrashId, "VLINKCD": new_link(),
        "VSTATUS": "TRASH", "VTRASHKEY": f"FILE:{iTrashId}", "DTRASHED": dNow, "ITRASHBY": pUserId,
    })
    vSet = {**{k: pNew[k] for k in aCONTENT}, "IUSERID": pUserId, "DUPDATED": dNow}
    vRule = {"IFILEID": pOld["IFILEID"], "VSTATUS": "ACTIVE", "VOBJKEY": pOld["VOBJKEY"]}
    if not pDb[sCOL_FILES].update_one(vRule, {"$set": vSet}).matched_count:
        pDb[sCOL_FILES].delete_one({"IFILEID": iTrashId})
        return None
    follow_new(pDb, pOld, vSet, pOld["IFILEID"])
    write_audit(pDb, pUserId, "REPLACED", "FILE", pOld["IFILEID"], {"Name": pOld["VFILENM"]}, pOld["BSHARED"])
    return {**pOld, **vSet}
