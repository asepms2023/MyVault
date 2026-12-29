# =========================
# WATERMARK DI LINK BAGIKAN
# - Dibuat di browser pemilik (server tidak pernah membaca isi file), lalu dikirim sebagai file terenkripsi tersendiri.
# - Disimpan di MSTFILES dengan VSTATUS "MARK" dan IMARKOF = nomor file di link. File asli dan link lain tidak tersentuh.
# - VWMARK pada file di link = tulisan yang WAJIB ada. Selama salinan bertandanya belum ada atau sudah usang (file diganti,
#   tulisan diubah), file itu tidak diperlihatkan sama sekali. Penerima tidak pernah jatuh ke file aslinya.
# =========================
import base64
import re
import secrets

from core import cipher, objectstore
from core.audit import write_audit
from core.database import sCOL_FILES, sCOL_SHARES
from core.errors import AppError
from core.sequence import next_seq
from core.timeutil import now_utc
from services.share.common import can_mark, deleted_ids, ready_marks, settle_expired
from services.vault.common import file_key, new_link, nMAX_BYTES, vTYPES
from services.vault.file_service import nTHUMB_MAX, remove_objects, sSTORE
from services.vault.storage_service import require_space

nMAX_TEXT = 120


def clean_text(pText: str) -> str:
    return " ".join(re.sub(r"[\x00-\x1f\x7f]", " ", pText).split())[:nMAX_TEXT]


def _marks(pDb, pFile: dict) -> list[dict]:
    return list(pDb[sCOL_FILES].find({"ISHAREID": pFile["ISHAREID"], "IMARKOF": pFile["IFILEID"]}))


def set_mark(pDb, pUserId: int, pFile: dict, pText: str) -> None:
    """pText kosong = watermark dilepas dan penerima mendapat file asli."""
    sText = clean_text(pText)
    if sText and not can_mark(pFile):
        raise AppError(422, "MARK_TYPE")
    if sText == (pFile.get("VWMARK") or ""):
        return
    pDb[sCOL_FILES].update_one({"IFILEID": pFile["IFILEID"]}, {"$set": {"VWMARK": sText or None}})
    if not sText:
        remove_objects(pDb, _marks(pDb, pFile))
    write_audit(pDb, pUserId, "SHARE_MARKED" if sText else "SHARE_UNMARKED", "SHARE", pFile["ISHAREID"], {"Name": pFile["VFILENM"]})


def waiting(pDb, pUserId: int) -> list[dict]:
    """File di link aktif yang watermark-nya belum dibuat; dikerjakan browser pemilik saat aplikasi terbuka."""
    aFiles = list(pDb[sCOL_FILES].find({"IUSERID": pUserId, "VSTATUS": "SHARE", "VWMARK": {"$nin": [None, ""]}}))
    if not aFiles:
        return []
    settle_expired(pDb, {"IUSERID": pUserId})
    aLive = set(pDb[sCOL_SHARES].distinct("ISHAREID", {"IUSERID": pUserId, "VSTATUS": "ACTIVE"}))
    aGone, vReady = deleted_ids(pDb, aFiles), ready_marks(pDb, aFiles)
    return [{"ShareId": v["ISHAREID"], "Id": v["IFILEID"], "Name": v["VFILENM"]} for v in aFiles
            if v["ISHAREID"] in aLive and v["IFILEID"] not in aGone and v["IFILEID"] not in vReady]


def source(pFile: dict) -> dict:
    if not pFile.get("VWMARK"):
        raise AppError(409, "MARK_CHANGED")
    return {"Url": objectstore.get_url(pFile["VOBJKEY"]), "Key": file_key(pFile), "Mime": vTYPES[pFile["VEXT"]][1],
            "Kind": pFile["VKIND"], "Text": pFile["VWMARK"], "Of": pFile["VOBJKEY"]}


def start(pDb, pUserId: int, pFile: dict, pSize: int, pThumb: bool, pOf: str, pText: str) -> dict:
    if not 1 <= pSize <= nMAX_BYTES:
        raise AppError(422, "MARK_SIZE")
    if pOf != pFile["VOBJKEY"] or pText != pFile.get("VWMARK"):  # diganti selama watermark dibuat
        raise AppError(409, "MARK_CHANGED")
    require_space(pDb, pSize)
    cipher.guard_master(pDb)
    sObjKey, bKey, dNow = f"f/{secrets.token_hex(20)}", cipher.new_file_key(), now_utc()
    sThumbKey, iId = f"{sObjKey}.t" if pThumb else None, next_seq(pDb, "SE_MSTFILES")
    sExt = "pdf" if pFile["VKIND"] == "PDF" else "jpg"
    pDb[sCOL_FILES].insert_one({
        "IFILEID": iId, "IUSERID": pUserId, "BSHARED": "N", "IFOLDERID": None, "VFILENM": pFile["VFILENM"], "VNOTE": "",
        "VEXT": sExt, "VKIND": pFile["VKIND"], "NSIZE": pSize, "VSTORCD": sSTORE, "VOBJKEY": sObjKey, "VTHUMBKEY": sThumbKey,
        "VKEYENC": cipher.wrap_key(bKey, sObjKey), "BSENSITIVE": "N", "VLINKCD": new_link(), "VSTATUS": "MARKING", "VTRASHKEY": None,
        "DTRASHED": None, "DCREATED": dNow, "DUPDATED": dNow,
        "ISHAREID": pFile["ISHAREID"], "IMARKOF": pFile["IFILEID"], "VMARKSRC": pOf, "VWMARK": pText,
    })
    return {"Id": iId, "Key": base64.b64encode(bKey).decode(), "Url": objectstore.put_url(sObjKey),
            "ThumbUrl": objectstore.put_url(sThumbKey) if sThumbKey else None}


def complete(pDb, pFile: dict, pMarkId: int) -> None:
    vMark = pDb[sCOL_FILES].find_one({"IFILEID": pMarkId, "IMARKOF": pFile["IFILEID"], "VSTATUS": "MARKING"})
    if not vMark:
        raise AppError(404, "NOT_FOUND")
    if objectstore.object_size(vMark["VOBJKEY"]) != vMark["NSIZE"] + cipher.nOVERHEAD:
        raise AppError(422, "UPLOAD_MISSING")
    vSet = {"VSTATUS": "MARK", "DUPDATED": now_utc()}
    if vMark["VTHUMBKEY"] and not 0 < (objectstore.object_size(vMark["VTHUMBKEY"]) or 0) <= nTHUMB_MAX:
        objectstore.delete_object(vMark["VTHUMBKEY"])
        vSet["VTHUMBKEY"] = None
    pDb[sCOL_FILES].update_one({"IFILEID": pMarkId}, {"$set": vSet})
    remove_objects(pDb, [v for v in _marks(pDb, pFile) if v["IFILEID"] < pMarkId])  # versi sebelumnya
