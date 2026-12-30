# =========================
# ATURAN BERSAMA FITUR BAGIKAN (MYVVAVLT_MSTSHARES)
# - Isi link disimpan di MSTFILES dengan VSTATUS "SHARE" dan ISHAREID. Status ini membuatnya tidak pernah muncul di
#   Berkas Saya, pencarian, atau Sampah, tetapi tetap dihitung oleh remove_objects (objek B2 dipakai bersama aslinya).
# - ISRCID = file asli di Berkas. File asli masuk Sampah atau hilang: penerima langsung tidak bisa membukanya. Dipulihkan: kembali.
#   File asli diganti isinya: link ikut memperlihatkan versi baru (follow_new).
# - ACTIVE = bisa dibuka. TRASH = berakhir (EXPIRED) atau dihapus pemilik (DELETED), 30 hari. Dihapus permanen = datanya tidak ada lagi.
# =========================
import base64
from datetime import datetime, timedelta

from core import cipher
from core.database import sCOL_FILES, sCOL_SHARES
from core.errors import AppError
from core.i18n import tr
from core.security import keyed_hash
from core.settings import get_settings
from core.timeutil import now_utc, to_wib
from services.notice.notice_service import notify

nMAX_FILES = 100
nMAX_DAYS = 365


def token_hash(pToken: str) -> str:
    return keyed_hash("SHARE", pToken)


def share_token(pShare: dict) -> str:
    """Token asli dibuka dengan MASTER_KEY; isi database saja tidak cukup untuk membuka link."""
    bRaw = base64.b64decode(cipher.unwrap_key(pShare["VTOKENENC"], f"share:{pShare['ISHAREID']}"))
    return base64.urlsafe_b64encode(bRaw).decode().rstrip("=")


def share_url(pShare: dict) -> str:
    return f"{get_settings().public_url()}/s/{share_token(pShare)}"


def end_date(pDays: int | None) -> datetime | None:
    if pDays is None:
        return None
    if not 1 <= pDays <= nMAX_DAYS:
        raise AppError(422, "SHARE_DAYS")
    return now_utc() + timedelta(days=pDays)


def settle_expired(pDb, pRule: dict | None = None) -> None:
    """Link yang lewat waktunya dipindah ke Sampah. Akses sendiri sudah ditolak sejak detik berakhirnya."""
    vRule = {"VSTATUS": "ACTIVE", "DEXPIRES": {"$ne": None, "$lte": now_utc()}}
    for v in list(pDb[sCOL_SHARES].find({**(pRule or {}), **vRule})):
        vSet = {"VSTATUS": "TRASH", "VENDREASON": "EXPIRED", "DTRASHED": v["DEXPIRES"]}
        # Aturannya diulang di sini supaya dua permintaan bersamaan hanya membuat satu notifikasi
        if pDb[sCOL_SHARES].update_one({"ISHAREID": v["ISHAREID"], **vRule}, {"$set": vSet}).modified_count:
            notify(pDb, v["IUSERID"], "SHARE_ENDED", v["VTITLE"], v["ISHAREID"])


def deleted_ids(pDb, pFiles: list[dict]) -> set[int]:
    """Nomor file di link yang file aslinya sudah dihapus. Link lama tanpa ISRCID dicocokkan lewat objek B2-nya."""
    def alive(pField: str, pValues: list) -> set:
        return set(pDb[sCOL_FILES].distinct(pField, {pField: {"$in": pValues}, "VSTATUS": "ACTIVE"})) if pValues else set()

    aIds = alive("IFILEID", [v["ISRCID"] for v in pFiles if v.get("ISRCID")])
    aKeys = alive("VOBJKEY", [v["VOBJKEY"] for v in pFiles if not v.get("ISRCID")])
    return {v["IFILEID"] for v in pFiles if (v["ISRCID"] not in aIds if v.get("ISRCID") else v["VOBJKEY"] not in aKeys)}


def copies_of(pDb, pFiles: list[dict]) -> list[dict]:
    """Semua salinan di link dari file-file asli ini."""
    if not pFiles:
        return []
    return list(pDb[sCOL_FILES].find({"VSTATUS": "SHARE", "$or": [
        {"ISRCID": {"$in": [v["IFILEID"] for v in pFiles]}},
        {"ISRCID": None, "VOBJKEY": {"$in": [v["VOBJKEY"] for v in pFiles]}}]}))


def link_ids(pDb, pFiles: list[dict]) -> dict[int, set[int]]:
    """Untuk tiap file asli: link yang masih bisa dibuka dan memperlihatkannya."""
    aCopies = [v for v in copies_of(pDb, pFiles) if v["BALLOW"] == "Y"]
    if not aCopies:
        return {}
    vRule = {"ISHAREID": {"$in": [v["ISHAREID"] for v in aCopies]}}
    settle_expired(pDb, vRule)
    aLive = set(pDb[sCOL_SHARES].distinct("ISHAREID", {**vRule, "VSTATUS": "ACTIVE"}))
    return {f["IFILEID"]: {v["ISHAREID"] for v in aCopies if v["ISHAREID"] in aLive and
                           (v["ISRCID"] == f["IFILEID"] if v.get("ISRCID") else v["VOBJKEY"] == f["VOBJKEY"])} for f in pFiles}


def follow_new(pDb, pOld: dict, pNew: dict, pSrcId: int) -> None:
    """File asli diganti: salinannya di semua link memakai isi baru. Alamat link, nama, dan centangnya tetap."""
    aIds = [v["IFILEID"] for v in copies_of(pDb, [pOld])]
    if aIds:
        pDb[sCOL_FILES].update_many({"IFILEID": {"$in": aIds}, "VSTATUS": "SHARE"}, {"$set": {
            **{k: pNew[k] for k in ("VEXT", "VKIND", "NSIZE", "VSTORCD", "VOBJKEY", "VTHUMBKEY", "VKEYENC")},
            "ISRCID": pSrcId, "DUPDATED": now_utc()}})


# =========================
# WATERMARK (dibuat mark_service). Di sini hanya memilih apa yang boleh dilihat penerima.
# =========================
def can_mark(pFile: dict) -> bool:
    return pFile["VKIND"] in ("PDF", "IMAGE")


def ready_marks(pDb, pFiles: list[dict]) -> dict[int, dict]:
    """Salinan bertanda yang sah: dibuat dari isi file yang SEKARANG dan memakai tulisan yang SEKARANG."""
    vNeed = {v["IFILEID"]: v for v in pFiles if v.get("VWMARK")}
    if not vNeed:
        return {}
    vRule = {"ISHAREID": {"$in": list({v["ISHAREID"] for v in vNeed.values()})}, "VSTATUS": "MARK"}
    return {m["IMARKOF"]: m for m in pDb[sCOL_FILES].find(vRule) if m["IMARKOF"] in vNeed
            and m["VMARKSRC"] == vNeed[m["IMARKOF"]]["VOBJKEY"] and m["VWMARK"] == vNeed[m["IMARKOF"]]["VWMARK"]}


def _with_mark(pFile: dict, pMark: dict) -> dict:
    sName = pFile["VFILENM"]
    if pMark["VEXT"] != pFile["VEXT"]:
        sName = f"{sName.rpartition('.')[0]}.{pMark['VEXT']}"
    return {**pFile, **{k: pMark[k] for k in ("VEXT", "VKIND", "NSIZE", "VOBJKEY", "VTHUMBKEY", "VKEYENC")}, "VFILENM": sName}


def share_files(pDb, pShareId: int, pOnlyShown: bool = False) -> list[dict]:
    """pOnlyShown = hanya yang boleh dilihat penerima: dicentang pemilik, file aslinya belum dihapus, dan
    bila memakai watermark: isinya salinan bertanda. Salinan itu belum ada = filenya tidak ikut."""
    aFiles = list(pDb[sCOL_FILES].find({"ISHAREID": pShareId, "VSTATUS": "SHARE", **({"BALLOW": "Y"} if pOnlyShown else {})}))
    if pOnlyShown:
        aGone = deleted_ids(pDb, aFiles)
        vMarks = ready_marks(pDb, aFiles)
        aFiles = [_with_mark(v, vMarks[v["IFILEID"]]) if v.get("VWMARK") else v for v in aFiles
                  if v["IFILEID"] not in aGone and (not v.get("VWMARK") or v["IFILEID"] in vMarks)]
    return sorted(aFiles, key=lambda v: (v["VPATH"].lower(), v["VFILENM"].lower()))


def date_text(pDate: datetime | None, pLang: str | None) -> str:
    if not pDate:
        return tr("SHARE_NOLIMIT", pLang)
    aMonths = tr("MONTHS", pLang).split(",")
    dLocal = to_wib(pDate)
    return f"{dLocal.day} {aMonths[dLocal.month - 1]} {dLocal.year}"
