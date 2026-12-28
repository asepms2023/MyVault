# =========================
# BAGIKAN, SISI PEMILIK: buat, lihat, ubah isi, ubah waktu, setujui atau tolak perpanjangan
# =========================
import base64
import secrets
from datetime import timedelta

from core import cipher
from core.audit import write_audit
from core.database import sCOL_FILES, sCOL_FOLDERS, sCOL_SHARES
from core.errors import AppError
from core.mailer import try_send
from core.mailtext import mail_text
from core.sequence import next_seq
from core.timeutil import now_utc
from services.share import access_log
from services.share.common import (
    copies_of, date_text, deleted_ids, end_date, nMAX_FILES, settle_expired, share_files, share_token, share_url, token_hash,
)
from services.vault.common import clean_file_name, get_file, get_folder, new_link, show_file, user_names
from services.vault.file_service import remove_objects

nTRASH_DAYS = 30


# =========================
# MENGUMPULKAN FILE DARI YANG DIPILIH (file dan folder beserta isinya)
# =========================
def collect(pDb, pUserId: int, pItems: list[tuple[str, int]]) -> list[tuple[dict, str]]:
    aOut, aSeen = [], set()

    def add(pFile: dict, pPath: str) -> None:
        if pFile["IFILEID"] not in aSeen:
            aSeen.add(pFile["IFILEID"])
            aOut.append((pFile, pPath))

    def walk(pFolderId: int, pPath: str) -> None:
        for v in pDb[sCOL_FILES].find({"IFOLDERID": pFolderId, "VSTATUS": "ACTIVE"}).sort("VFILENM", 1):
            add(v, pPath)
        for v in pDb[sCOL_FOLDERS].find({"IPARENTID": pFolderId, "VSTATUS": "ACTIVE"}).sort("VFOLDNM", 1):
            walk(v["IFOLDERID"], f"{pPath}/{v['VFOLDNM']}".strip("/"))

    for sKind, iId in pItems:
        if sKind == "FILE":
            add(get_file(pDb, pUserId, iId), "")
        else:
            vFolder = get_folder(pDb, pUserId, iId)
            walk(iId, "" if len(pItems) == 1 else vFolder["VFOLDNM"])  # satu folder: isinya langsung terlihat
    if not aOut:
        raise AppError(422, "SHARE_EMPTY")
    if len(aOut) > nMAX_FILES:
        raise AppError(422, "SHARE_MANY", n=nMAX_FILES)
    return aOut


def preview(pDb, pUserId: int, pItems: list) -> list[dict]:
    return [{"Id": f["IFILEID"], "Name": f["VFILENM"], "Path": sPath, "Size": f["NSIZE"], "Kind": f["VKIND"], "Ext": f["VEXT"],
             "Sensitive": f["BSENSITIVE"] == "Y"} for f, sPath in collect(pDb, pUserId, pItems)]


def _add_files(pDb, pUserId: int, pShareId: int, pFiles: list[tuple[dict, str]], pHidden: set[int]) -> None:
    """Nama & folder yang sama di dalam link diganti isinya, sehingga CV lama bisa diperbarui di link yang sama."""
    dNow = now_utc()
    vHave = {(v["VPATH"].lower(), v["VFILENM"].lower()): v for v in share_files(pDb, pShareId)}
    aOld, aTaken = [], set()
    for vFile, sPath in pFiles:
        sBase, _, sExt = vFile["VFILENM"].rpartition(".")
        sName, n = vFile["VFILENM"], 0
        while (vKey := (sPath.lower(), sName.lower())) in aTaken:  # dua file bernama sama dari folder berbeda
            n += 1
            sName = f"{sBase} ({n}).{sExt}"
        aTaken.add(vKey)
        if vKey in vHave:
            aOld.append(vHave[vKey])
        pDb[sCOL_FILES].insert_one({
            **{k: v for k, v in vFile.items() if k not in ("_id", "ITRASHBY", "VNOTE", "IREPLACEID")},
            "IFILEID": next_seq(pDb, "SE_MSTFILES"), "IUSERID": pUserId, "BSHARED": "N", "IFOLDERID": None, "VFILENM": sName,
            "VNOTE": "", "VLINKCD": new_link(), "VSTATUS": "SHARE", "VTRASHKEY": None, "DTRASHED": None,
            "ISHAREID": pShareId, "ISRCID": vFile["IFILEID"], "VPATH": sPath, "BALLOW": "N" if vFile["IFILEID"] in pHidden else "Y", "NVIEW": 0, "NDOWN": 0,
            "DCREATED": dNow, "DUPDATED": vFile["DUPDATED"],
        })
    remove_objects(pDb, aOld)


def create(pDb, pUser: dict, pType: str, pName: str, pCompany: str, pDays: int | None, pItems: list, pHidden: list[int]) -> dict:
    sName, sCompany = (" ".join(s.split())[:80] for s in (pName, pCompany))
    if not sName or (pType == "JOB" and not sCompany):
        raise AppError(422, "SHARE_NAME")
    dEnd = end_date(pDays)
    aFiles = collect(pDb, pUser["IUSERID"], pItems)
    if all(f["IFILEID"] in pHidden for f, _ in aFiles):
        raise AppError(422, "SHARE_NONE")
    cipher.guard_master(pDb)
    dNow = now_utc()
    iId, bToken = next_seq(pDb, "SE_MSTSHARES"), secrets.token_bytes(24)
    vShare = {
        "ISHAREID": iId, "IUSERID": pUser["IUSERID"], "VTYPE": pType, "VNAME": sName, "VCOMPANY": sCompany,
        "VTITLE": f"{sName} - {sCompany}" if sCompany else sName,
        "VTOKENHASH": token_hash(base64.urlsafe_b64encode(bToken).decode().rstrip("=")),
        "VTOKENENC": cipher.wrap_key(bToken, f"share:{iId}"),
        "NDAYS": pDays, "DEXPIRES": dEnd, "VSTATUS": "ACTIVE", "VENDREASON": None, "DTRASHED": None,
        "VREQSTAT": None, "DREQUESTED": None, "VREQEMAIL": None, "BENDMAIL": "N", "DLASTMAIL": dNow,
        "NOPENED": 0, "DFIRSTOPEN": None, "DLASTOPEN": None, "DCREATED": dNow, "DUPDATED": dNow,
    }
    _add_files(pDb, pUser["IUSERID"], iId, aFiles, set(pHidden))
    pDb[sCOL_SHARES].insert_one(vShare)  # terakhir: link baru bisa dibuka setelah isinya lengkap
    write_audit(pDb, pUser["IUSERID"], "SHARED", "SHARE", iId, {"Name": vShare["VTITLE"]})
    return detail(pDb, pUser["IUSERID"], iId)


# =========================
# MELIHAT
# =========================
def get_share(pDb, pUserId: int, pId: int, *pStatus: str) -> dict:
    settle_expired(pDb, {"ISHAREID": pId})
    vShare = pDb[sCOL_SHARES].find_one({"ISHAREID": pId, "IUSERID": pUserId, "VSTATUS": {"$in": pStatus or ("ACTIVE", "TRASH")}})
    if not vShare:
        raise AppError(404, "NOT_FOUND")
    return vShare


def _state(pShare: dict) -> str:
    return "ACTIVE" if pShare["VSTATUS"] == "ACTIVE" else "ENDED" if pShare["VENDREASON"] == "EXPIRED" else "DELETED"


def show(pShare: dict) -> dict:
    return {
        "Id": pShare["ISHAREID"], "Title": pShare["VTITLE"], "Type": pShare["VTYPE"], "Company": pShare["VCOMPANY"],
        "Name": pShare["VNAME"], "State": _state(pShare), "Gone": pShare["VSTATUS"] == "GONE", "Expires": pShare["DEXPIRES"],
        "Created": pShare["DCREATED"], "Opened": pShare["NOPENED"], "FirstOpen": pShare["DFIRSTOPEN"], "LastOpen": pShare["DLASTOPEN"],
        "Request": {"At": pShare["DREQUESTED"], "Email": pShare["VREQEMAIL"]} if pShare["VREQSTAT"] == "PENDING" else None,
    }


def list_shares(pDb, pUserId: int) -> list[dict]:
    settle_expired(pDb, {"IUSERID": pUserId})
    aFiles = list(pDb[sCOL_FILES].find({"IUSERID": pUserId, "VSTATUS": "SHARE"},
                                       {"IFILEID": 1, "ISHAREID": 1, "ISRCID": 1, "VOBJKEY": 1, "BALLOW": 1}))
    aGone, vCount = deleted_ids(pDb, aFiles), {}
    for v in aFiles:
        nAll, nShown = vCount.get(v["ISHAREID"], (0, 0))
        vCount[v["ISHAREID"]] = (nAll + 1, nShown + (v["BALLOW"] == "Y" and v["IFILEID"] not in aGone))
    aOut = []
    for v in pDb[sCOL_SHARES].find({"IUSERID": pUserId}).sort("ISHAREID", -1):
        nAll, nShown = vCount.get(v["ISHAREID"], (0, 0))
        aOut.append({**show(v), "Count": nAll, "Shown": nShown, "Token": share_token(v) if v["VSTATUS"] == "ACTIVE" else None})
    return aOut


def pending(pDb, pUserId: int) -> int:
    return pDb[sCOL_SHARES].count_documents({"IUSERID": pUserId, "VSTATUS": "TRASH", "VREQSTAT": "PENDING"})


def history(pDb, pUserId: int, pId: int) -> list[dict]:
    get_share(pDb, pUserId, pId)
    return access_log.rows(pDb, pId)


def detail(pDb, pUserId: int, pId: int) -> dict:
    vShare, vNames = get_share(pDb, pUserId, pId), user_names(pDb)
    aFiles = share_files(pDb, pId)
    aGone = deleted_ids(pDb, aFiles)
    return {**show(vShare), "Token": share_token(vShare), "Files": [
        {**show_file(v, vNames), "Path": v["VPATH"], "Shown": v["BALLOW"] == "Y" and v["IFILEID"] not in aGone, "Ticked": v["BALLOW"] == "Y",
         "Deleted": v["IFILEID"] in aGone, "Views": v["NVIEW"], "Downloads": v.get("NDOWN", 0)} for v in aFiles]}


def open_links(pDb, pFiles: list[dict]) -> list[int]:
    """Link yang masih bisa dibuka dan memperlihatkan file-file ini, untuk memberi tahu yang menghapus."""
    vRule = {"ISHAREID": {"$in": [v["ISHAREID"] for v in copies_of(pDb, pFiles) if v["BALLOW"] == "Y"]}}
    settle_expired(pDb, vRule)
    return pDb[sCOL_SHARES].distinct("ISHAREID", {**vRule, "VSTATUS": "ACTIVE"})


# =========================
# MENGUBAH. Tidak ada yang memengaruhi file aslinya.
# =========================
def rename(pDb, pUserId: int, pId: int, pTitle: str) -> dict:
    get_share(pDb, pUserId, pId)
    sTitle = " ".join(pTitle.split())[:160]
    if not sTitle:
        raise AppError(422, "SHARE_NAME")
    pDb[sCOL_SHARES].update_one({"ISHAREID": pId}, {"$set": {"VTITLE": sTitle, "DUPDATED": now_utc()}})
    return detail(pDb, pUserId, pId)


def add_items(pDb, pUserId: int, pId: int, pItems: list, pHidden: list[int]) -> dict:
    vShare = get_share(pDb, pUserId, pId, "ACTIVE")
    aFiles = collect(pDb, pUserId, pItems)
    if len(aFiles) + len(share_files(pDb, pId)) > nMAX_FILES:
        raise AppError(422, "SHARE_MANY", n=nMAX_FILES)
    _add_files(pDb, pUserId, pId, aFiles, set(pHidden))
    write_audit(pDb, pUserId, "SHARE_ADDED", "SHARE", pId, {"Name": vShare["VTITLE"]})
    return detail(pDb, pUserId, pId)


def _share_file(pDb, pUserId: int, pId: int, pFileId: int) -> dict:
    get_share(pDb, pUserId, pId)
    vFile = pDb[sCOL_FILES].find_one({"IFILEID": pFileId, "ISHAREID": pId, "VSTATUS": "SHARE"})
    if not vFile:
        raise AppError(404, "NOT_FOUND")
    return vFile


def update_file(pDb, pUserId: int, pId: int, pFileId: int, pShown: bool, pName: str) -> dict:
    vFile = _share_file(pDb, pUserId, pId, pFileId)
    sName = clean_file_name(pName)
    if not sName.lower().endswith("." + vFile["VEXT"]):
        sName = clean_file_name(f"{sName}.{vFile['VEXT']}")
    if any(v["IFILEID"] != pFileId and v["VPATH"] == vFile["VPATH"] and v["VFILENM"].lower() == sName.lower()
           for v in share_files(pDb, pId)):
        raise AppError(409, "NAME_TAKEN")
    sAllow = "Y" if pShown else "N"
    pDb[sCOL_FILES].update_one({"IFILEID": pFileId}, {"$set": {"BALLOW": sAllow, "VFILENM": sName}})
    if sAllow != vFile["BALLOW"]:
        write_audit(pDb, pUserId, "SHARE_SHOWN" if pShown else "SHARE_HIDDEN", "SHARE", pId, {"Name": sName})
    return detail(pDb, pUserId, pId)


def remove_file(pDb, pUserId: int, pId: int, pFileId: int) -> dict:
    vFile = _share_file(pDb, pUserId, pId, pFileId)
    if not remove_objects(pDb, [vFile]):
        raise AppError(503, "STORAGE_DOWN")
    return detail(pDb, pUserId, pId)


# =========================
# WAKTU: mengubah durasi, memperpanjang yang sudah berakhir, menyetujui permintaan (link tetap sama)
# =========================
def set_days(pDb, pUser: dict, pId: int, pDays: int | None) -> dict:
    vShare = get_share(pDb, pUser["IUSERID"], pId)
    if _state(vShare) == "DELETED":
        raise AppError(422, "SHARE_DELETED")
    dEnd, dNow = end_date(pDays), now_utc()
    pDb[sCOL_SHARES].update_one({"ISHAREID": pId}, {"$set": {
        "NDAYS": pDays, "DEXPIRES": dEnd, "VSTATUS": "ACTIVE", "VENDREASON": None, "DTRASHED": None, "VREQSTAT": None,
        "DREQUESTED": None, "VREQEMAIL": None, "BENDMAIL": "N", "DLASTMAIL": dNow, "DUPDATED": dNow}})
    write_audit(pDb, pUser["IUSERID"], "SHARE_EXTENDED", "SHARE", pId, {"Name": vShare["VTITLE"]})
    if vShare["VREQSTAT"] == "PENDING" and vShare["VREQEMAIL"]:
        try_send(vShare["VREQEMAIL"], *mail_text(
            "MAIL_REOPEN_SUBJECT", "MAIL_REOPEN_BODY", lambda s: {"title": vShare["VTITLE"], "date": date_text(dEnd, s)},
            pUrl=share_url(vShare)))
    return detail(pDb, pUser["IUSERID"], pId)


def end_now(pDb, pUserId: int, pId: int) -> dict:
    """Berakhir saat ini juga, tetapi penerima masih boleh meminta perpanjangan (berbeda dengan menghapus link)."""
    vShare, dNow = get_share(pDb, pUserId, pId, "ACTIVE"), now_utc()
    pDb[sCOL_SHARES].update_one({"ISHAREID": pId, "VSTATUS": "ACTIVE"}, {"$set": {
        "DEXPIRES": dNow, "VSTATUS": "TRASH", "VENDREASON": "EXPIRED", "DTRASHED": dNow, "DUPDATED": dNow}})
    write_audit(pDb, pUserId, "SHARE_ENDED", "SHARE", pId, {"Name": vShare["VTITLE"]})
    return detail(pDb, pUserId, pId)


def reject(pDb, pUserId: int, pId: int) -> None:
    vDone = pDb[sCOL_SHARES].update_one({"ISHAREID": pId, "IUSERID": pUserId, "VREQSTAT": "PENDING"},
                                        {"$set": {"VREQSTAT": "REJECTED", "VREQEMAIL": None}})
    if not vDone.matched_count:
        raise AppError(404, "NOT_FOUND")


# =========================
# SAMPAH (dipanggil trash_service dengan jenis "SHARE")
# =========================
def trash(pDb, pUserId: int, pId: int) -> None:
    vShare = get_share(pDb, pUserId, pId, "ACTIVE")
    pDb[sCOL_SHARES].update_one({"ISHAREID": pId}, {"$set": {"VSTATUS": "TRASH", "VENDREASON": "DELETED", "DTRASHED": now_utc()}})
    write_audit(pDb, pUserId, "TRASHED", "SHARE", pId, {"Name": vShare["VTITLE"]})


def list_trash(pDb, pUserId: int) -> list[dict]:
    settle_expired(pDb, {"IUSERID": pUserId})
    return [{"Id": v["ISHAREID"], "Type": "SHARE", "Name": v["VTITLE"], "Shared": False, "Count": len(share_files(pDb, v["ISHAREID"])),
             "Ended": v["VENDREASON"] == "EXPIRED", "Updated": v["DTRASHED"], "Trashed": v["DTRASHED"], "By": "",
             "DaysLeft": max(nTRASH_DAYS - (now_utc() - v["DTRASHED"]).days, 0)}
            for v in pDb[sCOL_SHARES].find({"IUSERID": pUserId, "VSTATUS": "TRASH"})]


def restore(pDb, pUserId: int, pId: int) -> None:
    vShare = get_share(pDb, pUserId, pId, "TRASH")
    # Yang sudah berakhir tidak dibuka lagi diam-diam: pemilik harus memilih waktu baru
    if vShare["VENDREASON"] == "EXPIRED" or (vShare["DEXPIRES"] and vShare["DEXPIRES"] <= now_utc()):
        pDb[sCOL_SHARES].update_one({"ISHAREID": pId}, {"$set": {"VENDREASON": "EXPIRED"}})
        raise AppError(422, "SHARE_ENDED")
    pDb[sCOL_SHARES].update_one({"ISHAREID": pId}, {"$set": {"VSTATUS": "ACTIVE", "VENDREASON": None, "DTRASHED": None}})
    write_audit(pDb, pUserId, "RESTORED", "SHARE", pId, {"Name": vShare["VTITLE"]})


def _purge(pDb, pShare: dict) -> bool:
    """Isi dihapus, riwayat (tujuan, tanggal, jumlah dibuka) disimpan. Token dibuang, jadi link tidak mungkin hidup lagi."""
    aFiles = share_files(pDb, pShare["ISHAREID"])
    if remove_objects(pDb, aFiles) < len(aFiles):
        return False
    pDb[sCOL_SHARES].update_one({"ISHAREID": pShare["ISHAREID"]}, {
        "$set": {"VSTATUS": "GONE", "VREQSTAT": None, "VREQEMAIL": None}, "$unset": {"VTOKENHASH": "", "VTOKENENC": ""}})
    access_log.forget(pDb, pShare["ISHAREID"])
    return True


def purge(pDb, pUserId: int, pId: int) -> None:
    vShare = get_share(pDb, pUserId, pId, "TRASH")
    if not _purge(pDb, vShare):
        raise AppError(503, "STORAGE_DOWN")
    write_audit(pDb, pUserId, "PURGED", "SHARE", pId, {"Name": vShare["VTITLE"]})


def purge_expired(pDb) -> None:
    settle_expired(pDb)
    for v in list(pDb[sCOL_SHARES].find({"VSTATUS": "TRASH", "DTRASHED": {"$lt": now_utc() - timedelta(days=nTRASH_DAYS)}})):
        _purge(pDb, v)
