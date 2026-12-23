# =========================
# BAGIKAN, SISI PENERIMA (tanpa akun). Waktu dan izin dicek pada SETIAP permintaan.
# =========================
from datetime import timedelta
from html import escape

from core import objectstore
from core.database import sCOL_FILES, sCOL_SHARES, sCOL_USERS
from core.errors import AppError
from core.i18n import tr
from core.mailer import try_send
from core.settings import get_settings
from core.timeutil import now_utc
from services.auth.mail_prefs import wants
from services.auth.user_common import clean_email
from services.notice.notice_service import notify
from services.share.common import settle_expired, share_files, token_hash
from services.vault.common import file_key, vTYPES

nSAME_VISIT_MINUTES = 10


def _find(pDb, pToken: str) -> dict:
    vRule = {"VTOKENHASH": token_hash(pToken)}
    settle_expired(pDb, vRule)
    vShare = pDb[sCOL_SHARES].find_one(vRule)
    if not vShare:
        raise AppError(404, "SHARE_MISSING")
    return vShare


def _active(pDb, pToken: str) -> dict:
    vShare = _find(pDb, pToken)
    if vShare["VSTATUS"] != "ACTIVE":
        raise AppError(410, "SHARE_OVER")
    return vShare


def _show(pFile: dict) -> dict:
    """Hanya yang perlu diketahui penerima: tanpa nomor file, catatan, atau tanda sensitif."""
    vOut = {"Code": pFile["VLINKCD"], "Name": pFile["VFILENM"], "Path": pFile["VPATH"], "Kind": pFile["VKIND"],
            "Ext": pFile["VEXT"], "Size": pFile["NSIZE"]}
    if pFile.get("VTHUMBKEY"):
        vOut["Thumb"] = {"Url": objectstore.get_url(pFile["VTHUMBKEY"]), "Key": file_key(pFile)}
    return vOut


def _accent(pDb, pShare: dict) -> str | None:
    """Warna halaman penerima mengikuti pengirim, kecuali pengirim mematikannya di Pengaturan."""
    vUser = pDb[sCOL_USERS].find_one({"IUSERID": pShare["IUSERID"]}, {"VACCENT": 1, "BSHARECOLOR": 1}) or {}
    return None if vUser.get("BSHARECOLOR") == "N" else vUser.get("VACCENT")


def open_share(pDb, pToken: str, pViewerId: int | None) -> dict:
    vShare = _find(pDb, pToken)
    if vShare["VSTATUS"] != "ACTIVE":
        sAsk = "NO" if vShare["VENDREASON"] != "EXPIRED" else {None: "CAN", "PENDING": "SENT"}.get(vShare["VREQSTAT"], "NO")
        return {"State": "ENDED", "Ask": sAsk, "Accent": _accent(pDb, vShare)}
    if pViewerId != vShare["IUSERID"]:  # pemilik yang mengecek linknya sendiri tidak dihitung
        dNow = now_utc()
        vRule = {"ISHAREID": vShare["ISHAREID"],
                 "$or": [{"DLASTOPEN": None}, {"DLASTOPEN": {"$lt": dNow - timedelta(minutes=nSAME_VISIT_MINUTES)}}]}
        pDb[sCOL_SHARES].update_one(vRule, {"$inc": {"NOPENED": 1}, "$set": {"DLASTOPEN": dNow}})
        # notifikasi cukup sekali per link; jumlah kunjungan berikutnya terlihat di halaman Dibagikan
        vFirst = {"ISHAREID": vShare["ISHAREID"], "DFIRSTOPEN": None}
        if pDb[sCOL_SHARES].update_one(vFirst, {"$set": {"DFIRSTOPEN": dNow}}).modified_count:
            notify(pDb, vShare["IUSERID"], "SHARE_FIRST", vShare["VTITLE"], vShare["ISHAREID"])
    return {"State": "ACTIVE", "Accent": _accent(pDb, vShare), "Title": vShare["VTITLE"], "By": vShare["VNAME"], "Expires": vShare["DEXPIRES"],
            "Files": [_show(v) for v in share_files(pDb, vShare["ISHAREID"], True)]}


def open_file(pDb, pToken: str, pCode: str, pViewerId: int | None) -> dict:
    vShare = _active(pDb, pToken)
    vRule = {"ISHAREID": vShare["ISHAREID"], "VSTATUS": "SHARE", "BALLOW": "Y", "VLINKCD": pCode}
    vFile = pDb[sCOL_FILES].find_one(vRule)
    if not vFile:
        raise AppError(404, "NOT_FOUND")
    if pViewerId != vShare["IUSERID"]:
        pDb[sCOL_FILES].update_one({"IFILEID": vFile["IFILEID"]}, {"$inc": {"NVIEW": 1}})
    return {**_show(vFile), "Mime": vTYPES[vFile["VEXT"]][1], "Url": objectstore.get_url(vFile["VOBJKEY"]), "Key": file_key(vFile)}


def downloaded(pDb, pToken: str, pCode: str, pViewerId: int | None) -> None:
    """Dicatat saat tombol unduh ditekan. pCode kosong = semua file sekaligus (ZIP)."""
    vShare = _active(pDb, pToken)
    if pViewerId == vShare["IUSERID"]:
        return
    vRule = {"ISHAREID": vShare["ISHAREID"], "VSTATUS": "SHARE", "BALLOW": "Y", **({"VLINKCD": pCode} if pCode else {})}
    vFile = pDb[sCOL_FILES].find_one(vRule)
    if not vFile:
        raise AppError(404, "NOT_FOUND")
    pDb[sCOL_FILES].update_many(vRule, {"$inc": {"NDOWN": 1}})
    sItem = "/".join(s for s in (vFile["VPATH"], vFile["VFILENM"]) if s) if pCode else ""  # nama sama di folder lain tetap terpisah
    notify(pDb, vShare["IUSERID"], "SHARE_DOWNLOADED", vShare["VTITLE"], vShare["ISHAREID"], 60, sItem)


def ask_more(pDb, pToken: str, pEmail: str) -> None:
    """Satu permintaan per link. Penerima cukup menekan tombol; email hanya bila ingin dikabari."""
    vShare = _find(pDb, pToken)
    sEmail = clean_email(pEmail) if pEmail.strip() else None
    vDone = pDb[sCOL_SHARES].update_one(
        {"ISHAREID": vShare["ISHAREID"], "VSTATUS": "TRASH", "VENDREASON": "EXPIRED", "VREQSTAT": None},
        {"$set": {"VREQSTAT": "PENDING", "DREQUESTED": now_utc(), "VREQEMAIL": sEmail}})
    if not vDone.matched_count:
        raise AppError(409, "SHARE_ASKED")
    notify(pDb, vShare["IUSERID"], "SHARE_ASKED", vShare["VTITLE"], vShare["ISHAREID"])
    vUser = pDb[sCOL_USERS].find_one({"IUSERID": vShare["IUSERID"], "BACTIVE": "Y"})
    if vUser and wants(vUser, "SHAREREQ"):
        sLang, sUrl = vUser.get("VLANG"), f"{get_settings().FRONTEND_ORIGIN.rstrip('/')}/shares"
        sBody = tr("MAIL_ASK_BODY", sLang, title=vShare["VTITLE"])
        try_send(vUser["VEMAILPRI"], tr("MAIL_ASK_SUBJECT", sLang, title=vShare["VTITLE"]), f"{sBody}\n\n{sUrl}\n",
                 f"<p>{escape(sBody)}</p><p><a href='{escape(sUrl)}'>{escape(sUrl)}</a></p>")
