# =========================
# CADANGAN DATABASE: isi tabel -> JSON -> dipadatkan -> dikunci MASTER_KEY -> disimpan di B2 (folder "b/", atau "b-dev/" untuk database uji coba)
# - Daftarnya dibaca dari B2, bukan dari database, sehingga tetap terlihat walaupun database hilang.
# - Jenis: A = otomatis harian, M = dibuat sendiri, R = dibuat tepat sebelum memulihkan.
# - Disimpan 3 hari. Tiga yang terbaru tidak pernah dihapus, walaupun simpanaa lama tidak dibuka.
# =========================
import gzip
import hashlib
import hmac
import logging
import re
import secrets
from datetime import datetime, timedelta, timezone

from bson import json_util

from core import cipher, mailer, objectstore
from core.audit import write_audit
from core.background import defer
from core.database import (
    sCOL_AUDITS, sCOL_CONFIGS, sCOL_FILES, sCOL_FOLDERS, sCOL_SEQS, sCOL_SHARES, sCOL_USERS, sCOL_WARRANTIES,
)
from core.errors import AppError
from core.mailtext import mail_text
from core.settings import get_settings
from core.timeutil import now_utc
from services.auth.mail_prefs import wants
from services.notice.notice_service import notify

vLog = logging.getLogger("myvvavlt")
# Tidak dicadangkan: perangkat & kode OTP (harus masuk ulang) dan notifikasi
aTABLES = (sCOL_USERS, sCOL_FOLDERS, sCOL_FILES, sCOL_SHARES, sCOL_WARRANTIES, sCOL_CONFIGS, sCOL_AUDITS, sCOL_SEQS)
nKEEP_DAYS, nKEEP_MIN, nWARN_DAYS, nWAIT_SECONDS = 3, 3, 3, 15
_reNAME = re.compile(r"^(\d{8}T\d{6}Z)-([AMR])-(\d+)-(\d+)-(\d+)-[0-9a-f]{8}$")
vKINDS = {"A": "AUTO", "M": "MANUAL", "R": "BEFORE"}
_vJSON = json_util.JSONOptions(json_mode=json_util.JSONMode.CANONICAL, tz_aware=True, tzinfo=timezone.utc)


def folder() -> str:
    """Dipisah per database, supaya cadangan percobaan di laptop tidak muncul di aplikasi yang online."""
    return "b/" if get_settings().MONGODB_DB == "DBMYVLT" else "b-dev/"


def path(pName: str) -> str:
    if not _reNAME.match(pName):  # nama lain (mis. objek file) tidak boleh dibuka lewat fitur ini
        raise AppError(404, "NOT_FOUND")
    return f"{folder()}{pName}.myv"


def jwt_print() -> str:
    """Sidik JWT_SECRET_KEY: PIN dan link terikat ke kunci itu."""
    return hmac.new(get_settings().JWT_SECRET_KEY.encode(), b"myvault", hashlib.sha256).hexdigest()


def db_id(pDb) -> str:
    """Tanda pengenal database, supaya cadangan tidak dipulihkan ke database lain lewat tombol."""
    vCol = pDb[sCOL_CONFIGS]
    vCol.update_one({"ICONFIGID": 0, "VDBID": {"$exists": False}}, {"$set": {"VDBID": secrets.token_hex(12)}})
    return (vCol.find_one({"ICONFIGID": 0}) or {}).get("VDBID", "")


# =========================
# MEMBUAT & MEMBACA
# =========================
def pack(pDb) -> tuple[bytes, dict]:
    vTables = {}
    for sCol in aTABLES:
        vRule = {"VSTATUS": {"$ne": "PENDING"}} if sCol == sCOL_FILES else {}
        vTables[sCol] = list(pDb[sCol].find(vRule, {"_id": 0}))
    count = lambda sCol: sum(v["VSTATUS"] == "ACTIVE" for v in vTables[sCol])  # noqa: E731
    vInfo = {"Files": count(sCOL_FILES), "Folders": count(sCOL_FOLDERS), "Shares": count(sCOL_SHARES)}
    vAll = {"Format": 1, "At": now_utc(), "DbId": db_id(pDb), "Jwt": jwt_print(), "Info": vInfo, "Tables": vTables}
    return cipher.seal_backup(gzip.compress(json_util.dumps(vAll, json_options=_vJSON).encode())), vInfo


def unpack(pData: bytes) -> dict:
    bRaw = cipher.open_backup(pData)
    try:
        vAll = json_util.loads(gzip.decompress(bRaw), json_options=_vJSON)
    except (OSError, EOFError, ValueError) as vError:
        raise AppError(422, "BACKUP_BROKEN") from vError
    if vAll.get("Format") != 1:
        raise AppError(422, "BACKUP_BROKEN")
    return vAll


def load(pName: str) -> dict:
    return unpack(objectstore.get_object(path(pName)))


def save(pDb, pKind: str) -> dict:
    cipher.guard_master(pDb)
    bData, vInfo = pack(pDb)
    sStamp = now_utc().strftime("%Y%m%dT%H%M%SZ")
    sName = f"{sStamp}-{pKind}-{vInfo['Files']}-{vInfo['Folders']}-{vInfo['Shares']}-{secrets.token_hex(4)}"
    objectstore.put_object(path(sName), bData)
    load(sName)  # dibaca kembali: cadangan yang tidak bisa dibuka dianggap gagal sekarang, bukan saat dibutuhkan
    pDb[sCOL_CONFIGS].update_one({"ICONFIGID": 0}, {"$set": {"DLASTBACKUP": now_utc()}, "$unset": {"DBACKUPWARN": ""}})
    return show(sName, len(bData))


def show(pName: str, pSize: int) -> dict:
    sStamp, sKind, nFiles, nFolders, nShares = _reNAME.match(pName).groups()
    return {"Name": pName, "At": datetime.strptime(sStamp, "%Y%m%dT%H%M%SZ").replace(tzinfo=timezone.utc), "Kind": vKINDS[sKind],
            "Files": int(nFiles), "Folders": int(nFolders), "Shares": int(nShares), "Size": pSize}


def list_backups() -> list[dict]:
    """Terbaru di atas."""
    aOut = []
    for sKey, nSize in objectstore.list_objects(folder()).items():
        sName = sKey.removeprefix(folder()).removesuffix(".myv")
        if _reNAME.match(sName):
            aOut.append(show(sName, nSize))
    return sorted(aOut, key=lambda v: v["Name"], reverse=True)


def url(pName: str) -> str:
    return objectstore.get_url(path(pName))


def make(pDb, pUserId: int) -> dict:
    """Tombol "Cadangkan sekarang"."""
    dLast = (pDb[sCOL_CONFIGS].find_one({"ICONFIGID": 0}) or {}).get("DLASTBACKUP")
    nWait = nWAIT_SECONDS - int((now_utc() - dLast).total_seconds()) if dLast else 0
    if nWait > 0:
        raise AppError(429, "BACKUP_WAIT", {"RetryAfter": nWait}, n=nWait)
    vItem = save(pDb, "M")
    write_audit(pDb, pUserId, "BACKED_UP", "BACKUP")
    prune()
    return vItem


# =========================
# OTOMATIS: sekali sehari saat simpanaa dibuka, dan lewat jadwal Vercel (routers/cron.py). Yang gagal dicoba lagi sejam kemudian.
# =========================
def maybe_run(pDb) -> None:
    dNow = now_utc()
    # Di Vercel sudah ada jadwal harian; ini hanya pengganti bila jadwal itu terlewat
    nHours = 30 if get_settings().APP_ENV == "production" else 20
    vRule = {"ICONFIGID": 0, "$and": [
        {"$or": [{"DLASTBACKUP": {"$exists": False}}, {"DLASTBACKUP": {"$lt": dNow - timedelta(hours=nHours)}}]},
        {"$or": [{"DBACKUPTRY": {"$exists": False}}, {"DBACKUPTRY": {"$lt": dNow - timedelta(hours=1)}}]}]}
    if pDb[sCOL_CONFIGS].update_one(vRule, {"$set": {"DBACKUPTRY": dNow}}).modified_count:
        defer(run, pDb)


def run(pDb) -> bool:
    """True bila berhasil (atau memang tidak ada yang dicadangkan)."""
    if not pDb[sCOL_USERS].count_documents({}, limit=1):
        return True  # database kosong tidak dicadangkan
    try:
        save(pDb, "A")
    except Exception as vError:  # apa pun sebabnya, kegagalannya harus tercatat dan diberitahukan
        vLog.error(f"Backup | gagal | {vError!r}")
        _warn(pDb)
        return False
    prune()
    return True


def prune() -> None:
    """Hanya dipanggil setelah cadangan baru berhasil, jadi yang lama tidak hilang ketika pembuatannya sedang bermasalah."""
    dLimit = now_utc() - timedelta(days=nKEEP_DAYS)
    for v in list_backups()[nKEEP_MIN:]:
        if v["At"] < dLimit:
            objectstore.delete_object(path(v["Name"]))


def _warn(pDb) -> None:
    dNow = now_utc()
    pDb[sCOL_CONFIGS].update_one({"ICONFIGID": 0, "DBACKUPSINCE": {"$exists": False}}, {"$set": {"DBACKUPSINCE": dNow}})
    vCfg = pDb[sCOL_CONFIGS].find_one({"ICONFIGID": 0})
    dLimit = dNow - timedelta(days=nWARN_DAYS)
    if (vCfg.get("DLASTBACKUP") or vCfg["DBACKUPSINCE"]) > dLimit or (vCfg.get("DBACKUPWARN") or dLimit) > dLimit:
        return
    pDb[sCOL_CONFIGS].update_one({"ICONFIGID": 0}, {"$set": {"DBACKUPWARN": dNow}})
    for vUser in pDb[sCOL_USERS].find({"BACTIVE": "Y"}):
        notify(pDb, vUser["IUSERID"], "BACKUP_FAILED")
        if wants(vUser, "BACKUP"):
            try:
                mailer.send_mail(vUser["VEMAILPRI"], *mail_text("MAIL_BACKUP_SUBJECT", "MAIL_BACKUP_BODY", {"n": nWARN_DAYS}))
            except AppError:  # gagal ke satu orang tidak menghentikan kabar ke yang lain; lonceng tetap memberitahu
                continue
