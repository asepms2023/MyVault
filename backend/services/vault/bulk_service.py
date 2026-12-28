# =========================
# TINDAKAN UNTUK BANYAK BERKAS SEKALIGUS: pindah, hapus, pulihkan, hapus permanen, salin
# Satu berkas gagal tidak membatalkan yang lain; alasannya dikembalikan ke layar.
# =========================
from core.audit import write_audit
from core.database import sCOL_FILES, sCOL_FOLDERS
from core.errors import AppError
from core.i18n import tr
from core.sequence import next_seq
from core.timeutil import now_utc
from services.vault import item_service, trash_service
from services.vault.common import get_file, get_folder, new_link
from services.vault.name_service import find_same, free_name, replace_content

nMAX_COPY = 2000


def _each(pItems: list[tuple[str, int, str]], pWork) -> dict:
    nDone, aErrors = 0, []
    for sKind, iId, sConflict in pItems:
        try:
            pWork(sKind, iId, sConflict)
            nDone += 1
        except AppError as vError:
            sText = tr(vError.sCode, **vError.vArgs)
            if sText not in aErrors:
                aErrors.append(sText)
    if aErrors and not nDone:
        raise AppError(422, "BULK_FAILED", why=". ".join(aErrors))
    return {"Done": nDone, "Errors": aErrors}


def move(pDb, pUserId: int, pItems: list, pTargetId: int | None, pShared: str) -> dict:
    return _each(pItems, lambda k, i, c: item_service.move(pDb, pUserId, k, i, pTargetId, pShared, c))


def trash(pDb, pUserId: int, pItems: list) -> dict:
    aLinks = set()  # satu link bisa memuat beberapa berkas, jadi dihitung sekali
    vOut = _each(pItems, lambda k, i, _: aLinks.update(trash_service.trash(pDb, pUserId, k, i)))
    return {**vOut, "Links": sorted(aLinks)}


def restore(pDb, pUserId: int, pItems: list) -> dict:
    return _each(pItems, lambda k, i, _: trash_service.restore(pDb, pUserId, k, i))


def purge(pDb, pUserId: int, pItems: list) -> dict:
    return _each(pItems, lambda k, i, _: trash_service.purge(pDb, pUserId, k, i))


# =========================
# SALIN: data file baru yang menunjuk objek B2 yang sama, jadi tidak menambah kuota.
# Objek baru dihapus dari B2 setelah tidak ada satu pun data file yang memakainya (file_service.remove_objects).
# =========================
def copy(pDb, pUserId: int, pItems: list, pTargetId: int | None, pShared: str) -> dict:
    if pTargetId:
        pShared = get_folder(pDb, pUserId, pTargetId)["BSHARED"]
    vCount = {"n": 0}
    return _each(pItems, lambda k, i, c: _copy_one(pDb, pUserId, k, i, pTargetId, pShared, vCount, c))


def _fresh(pUserId: int, pShared: str) -> dict:
    dNow = now_utc()
    return {"IUSERID": pUserId, "BSHARED": pShared, "VLINKCD": new_link(), "VSTATUS": "ACTIVE", "VTRASHKEY": None,
            "DTRASHED": None, "DCREATED": dNow, "DUPDATED": dNow}


def _copy_file(pDb, pUserId: int, pFile: dict, pFolderId: int | None, pShared: str, pName: str) -> None:
    pDb[sCOL_FILES].insert_one({
        **{k: v for k, v in pFile.items() if k not in ("_id", "ITRASHBY")}, **_fresh(pUserId, pShared),
        "IFILEID": next_seq(pDb, "SE_MSTFILES"), "IFOLDERID": pFolderId, "VFILENM": pName,
    })


def _copy_one(pDb, pUserId: int, pKind: str, pId: int, pTargetId: int | None, pShared: str, pCount: dict,
              pConflict: str) -> None:
    if pKind == "FILE":
        vFile = get_file(pDb, pUserId, pId)
        # Menyalin di tempat yang sama selalu membuat file baru
        vSame = find_same(pDb, "FILE", pUserId, pTargetId, pShared, vFile["VFILENM"], pId) if pConflict == "replace" else None
        if vSame and replace_content(pDb, pUserId, vSame, vFile):
            return
        _copy_file(pDb, pUserId, vFile, pTargetId, pShared,
                   free_name(pDb, "FILE", pUserId, pTargetId, pShared, vFile["VFILENM"]))
        write_audit(pDb, pUserId, "COPIED", "FILE", pId, {"Name": vFile["VFILENM"]}, pShared)
        return

    vTop = get_folder(pDb, pUserId, pId)
    # Susunan folder dibaca LENGKAP dulu, sehingga menyalin folder ke dalam dirinya sendiri tidak berputar terus
    aTree, aLevel = [vTop], [pId]
    while aLevel:
        aNext = list(pDb[sCOL_FOLDERS].find({"IPARENTID": {"$in": aLevel}, "VSTATUS": "ACTIVE"}))
        aTree += aNext
        aLevel = [v["IFOLDERID"] for v in aNext]
    aFiles = list(pDb[sCOL_FILES].find({"IFOLDERID": {"$in": [v["IFOLDERID"] for v in aTree]}, "VSTATUS": "ACTIVE"}))
    pCount["n"] += len(aTree) + len(aFiles)
    if pCount["n"] > nMAX_COPY:
        raise AppError(422, "COPY_TOO_MANY")

    sTop = free_name(pDb, "FOLDER", pUserId, pTargetId, pShared, vTop["VFOLDNM"])
    vNew = {}
    for vFolder in aTree:  # induk selalu lebih dulu daripada isinya
        iNew = next_seq(pDb, "SE_MSTFOLDERS")
        bTop = vFolder["IFOLDERID"] == pId
        pDb[sCOL_FOLDERS].insert_one({
            **{k: v for k, v in vFolder.items() if k not in ("_id", "ITRASHBY")}, **_fresh(pUserId, pShared),
            "IFOLDERID": iNew, "IPARENTID": pTargetId if bTop else vNew[vFolder["IPARENTID"]],
            "VFOLDNM": sTop if bTop else vFolder["VFOLDNM"],
        })
        vNew[vFolder["IFOLDERID"]] = iNew
    for vFile in aFiles:
        _copy_file(pDb, pUserId, vFile, vNew[vFile["IFOLDERID"]], pShared, vFile["VFILENM"])
    write_audit(pDb, pUserId, "COPIED", "FOLDER", pId, {"Name": vTop["VFOLDNM"]}, pShared)
