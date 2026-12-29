# =========================
# UNGGAH & BUKA FILE
# Alur unggah: init (dapat kunci + alamat unggah) -> browser mengenkripsi & mengirim ke B2 -> complete (dicek)
# =========================
import base64
import secrets
from datetime import timedelta

from core import cipher, objectstore
from core.audit import write_audit
from core.database import sCOL_AUDITS, sCOL_FILES
from core.errors import AppError
from core.sequence import next_seq
from core.timeutil import now_utc
from services.vault.common import (
    breadcrumbs, clean_file_name, extension, file_key, get_file, get_folder, get_warranty, new_link, nMAX_BYTES, readable_file, show_file, user_names,
    vTYPES,
)
from services.vault.name_service import find_same, free_name, replace_content
from services.vault.storage_service import require_space

sSTORE = "B2-1"  # lokasi bucket; bucket tambahan kelak memakai kode lain
nTHUMB_MAX = 300 * 1024
nMAX_WARRANTY = 30  # file per barang garansi


def init_upload(pDb, pUserId: int, pName: str, pSize: int, pFolderId: int | None, pShared: str, pThumb: bool,
                pConflict: str = "keep", pWarrantyId: int | None = None,
                pDocType: str = "OTHER") -> dict:
    sName = clean_file_name(pName)
    sExt = extension(sName)
    if not 1 <= pSize <= nMAX_BYTES:
        raise AppError(422, "FILE_SIZE")
    if pWarrantyId:
        pFolderId, pShared = None, get_warranty(pDb, pUserId, pWarrantyId)["BSHARED"]
    elif pFolderId:
        pShared = get_folder(pDb, pUserId, pFolderId)["BSHARED"]
    require_space(pDb, pSize)
    cipher.guard_master(pDb)

    vSame = find_same(pDb, "FILE", pUserId, pFolderId, pShared, sName) if pConflict == "replace" and not pWarrantyId else None
    if not vSame and not pWarrantyId:
        sName = free_name(pDb, "FILE", pUserId, pFolderId, pShared, sName)

    sObjKey = f"f/{secrets.token_hex(20)}"  # nama acak: B2 tidak pernah tahu nama file asli
    sThumbKey = f"{sObjKey}.t" if pThumb else None
    bKey = cipher.new_file_key()
    dNow = now_utc()
    iFileId = next_seq(pDb, "SE_MSTFILES")
    pDb[sCOL_FILES].insert_one({
        "IFILEID": iFileId, "IUSERID": pUserId, "BSHARED": pShared, "IFOLDERID": pFolderId,
        "VFILENM": sName, "VNOTE": "", "VEXT": sExt, "VKIND": vTYPES[sExt][0], "NSIZE": pSize,
        "VSTORCD": sSTORE, "VOBJKEY": sObjKey, "VTHUMBKEY": sThumbKey, "VKEYENC": cipher.wrap_key(bKey, sObjKey),
        "BSENSITIVE": "N", "VLINKCD": new_link(), "IREPLACEID": vSame["IFILEID"] if vSame else None,
        "VSTATUS": "PENDING", "VTRASHKEY": None, "DTRASHED": None, "DCREATED": dNow, "DUPDATED": dNow,
        **({"IWARRANTYID": pWarrantyId, "VDOCTYPE": pDocType} if pWarrantyId else {}),
    })
    if pWarrantyId:
        _check_limit(pDb, pWarrantyId, iFileId)
    return {
        "Id": iFileId, "Key": base64.b64encode(bKey).decode(), "Url": objectstore.put_url(sObjKey),
        "ThumbUrl": objectstore.put_url(sThumbKey) if sThumbKey else None,
    }


def _check_limit(pDb, pWarrantyId: int, pFileId: int) -> None:
    """Dihitung SESUDAH dicatat, dan sekali lagi saat selesai, supaya unggahan bersamaan tidak bisa melewati batas."""
    vSame = {"IWARRANTYID": pWarrantyId, "VSTATUS": {"$in": ["WARRANTY", "PENDING"]}, "IFILEID": {"$lte": pFileId}}
    if pDb[sCOL_FILES].count_documents(vSame) > nMAX_WARRANTY:
        remove_objects(pDb, list(pDb[sCOL_FILES].find({"IFILEID": pFileId})))
        raise AppError(422, "WARRANTY_FILES", n=nMAX_WARRANTY)


def complete_upload(pDb, pUserId: int, pFileId: int) -> dict:
    vFile = get_file(pDb, pUserId, pFileId, "PENDING")
    if vFile["IUSERID"] != pUserId:
        raise AppError(404, "NOT_FOUND")
    iWarranty = vFile.get("IWARRANTYID")
    if iWarranty:
        vFile["BSHARED"] = get_warranty(pDb, pUserId, iWarranty)["BSHARED"]  # bisa berubah atau dihapus selama unggahan
        _check_limit(pDb, iWarranty, pFileId)
    # Ukuran di B2 harus persis = ukuran asli + tambahan enkripsi
    if objectstore.object_size(vFile["VOBJKEY"]) != vFile["NSIZE"] + cipher.nOVERHEAD:
        raise AppError(422, "UPLOAD_MISSING")
    vSet = {"VSTATUS": "WARRANTY" if iWarranty else "ACTIVE", "BSHARED": vFile["BSHARED"], "IREPLACEID": None, "DUPDATED": now_utc()}
    if vFile["VTHUMBKEY"]:
        nThumb = objectstore.object_size(vFile["VTHUMBKEY"])
        if not nThumb or nThumb > nTHUMB_MAX:  # gambar kecil gagal: file utama tetap sah
            vSet["VTHUMBKEY"] = None
            if nThumb:
                objectstore.delete_object(vFile["VTHUMBKEY"])
    if vFile.get("IREPLACEID"):
        vOld = pDb[sCOL_FILES].find_one({"IFILEID": vFile["IREPLACEID"], "VSTATUS": "ACTIVE"})
        vNew = replace_content(pDb, pUserId, vOld, {**vFile, **vSet}) if vOld else None
        if vNew:
            pDb[sCOL_FILES].delete_one({"IFILEID": pFileId})  # hanya datanya; isinya sekarang milik file lama
            return show_file(vNew, user_names(pDb))
        # File lama keburu dihapus atau berubah: simpan sebagai file biasa
        vSet["VFILENM"] = free_name(pDb, "FILE", pUserId, vFile["IFOLDERID"], vFile["BSHARED"], vFile["VFILENM"], pFileId)
    vFile = {**vFile, **vSet}
    pDb[sCOL_FILES].update_one({"IFILEID": pFileId}, {"$set": vSet})
    write_audit(pDb, pUserId, "UPLOADED", "FILE", pFileId, {"Name": vFile["VFILENM"]}, vFile["BSHARED"])
    return show_file(vFile, user_names(pDb))


def abort_upload(pDb, pUserId: int, pFileId: int) -> None:
    vFile = pDb[sCOL_FILES].find_one({"IFILEID": pFileId, "IUSERID": pUserId, "VSTATUS": "PENDING"})
    if vFile:
        remove_objects(pDb, [vFile])


# =========================
# BUKA & UNDUH
# =========================
def open_file(pDb, pUserId: int, pFileId: int) -> dict:
    vFile = readable_file(pDb, pUserId, pFileId)
    vFolder = get_folder(pDb, pUserId, vFile["IFOLDERID"]) if vFile["IFOLDERID"] else None
    # Dibuka berkali-kali dalam 10 menit dicatat sekali saja
    vRecent = {"IACTORID": pUserId, "VACTION": "OPENED", "IENTITYID": pFileId, "DLOGDT": {"$gt": now_utc() - timedelta(minutes=10)}}
    if not pDb[sCOL_AUDITS].find_one(vRecent):
        write_audit(pDb, pUserId, "OPENED", "FILE", pFileId, {"Name": vFile["VFILENM"]}, vFile["BSHARED"])
    return {
        **show_file(vFile, user_names(pDb), False), "Mime": vTYPES[vFile["VEXT"]][1],
        "Url": objectstore.get_url(vFile["VOBJKEY"]), "Key": file_key(vFile), "Path": breadcrumbs(pDb, vFolder),
    }


def mark_downloaded(pDb, pUserId: int, pFileId: int) -> None:
    vFile = readable_file(pDb, pUserId, pFileId)
    write_audit(pDb, pUserId, "DOWNLOADED", "FILE", pFileId, {"Name": vFile["VFILENM"]}, vFile["BSHARED"])


# =========================
# HAPUS PERMANEN
# =========================
def remove_objects(pDb, pFiles: list[dict]) -> int:
    """Objek di B2 dihapus hanya bila tidak dipakai data file lain (salinan Bagikan memakai objek yang sama)."""
    nDone = 0
    for vFile in pFiles:
        if vFile["VSTATUS"] == "SHARE":  # salinan ber-watermark ikut pergi bersama file di link-nya
            aMarks = list(pDb[sCOL_FILES].find({"ISHAREID": vFile["ISHAREID"], "IMARKOF": vFile["IFILEID"]}))
            if remove_objects(pDb, aMarks) < len(aMarks):
                continue
        vOther = {"VOBJKEY": vFile["VOBJKEY"], "IFILEID": {"$ne": vFile["IFILEID"]}}
        if not pDb[sCOL_FILES].find_one(vOther):
            aKeys = [vFile["VOBJKEY"], *([vFile["VTHUMBKEY"]] if vFile.get("VTHUMBKEY") else [])]
            if not all([objectstore.delete_object(s) for s in aKeys]):
                continue  # B2 gagal dihubungi: datanya dibiarkan agar dicoba lagi, bukan jadi file yatim
        pDb[sCOL_FILES].delete_one({"IFILEID": vFile["IFILEID"]})
        nDone += 1
    return nDone
