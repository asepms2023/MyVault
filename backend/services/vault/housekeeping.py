# =========================
# BERSIH-BERSIH HARIAN: Sampah > 30 hari, Aktivitas > 90 hari, notifikasi > 30 hari, unggahan gagal > 24 jam, peringatan penyimpanan 90% / 95%
# Dijalankan saat aplikasi dibuka (paling banyak sekali sehari) dan lewat jadwal Vercel (routers/cron.py).
# =========================
from datetime import timedelta

from pymongo.errors import DuplicateKeyError

from core.background import defer
from core.database import sCOL_AUDITS, sCOL_CONFIGS, sCOL_FILES, sCOL_USERS
from core.i18n import tr
from core.mailer import send_mail
from core.timeutil import now_utc
from services.auth.mail_prefs import wants
from services.notice.notice_service import notify, purge_old
from services.share import reminders, share_service
from services.vault import storage_service, trash_service
from services.vault.file_service import remove_objects

nACTIVITY_DAYS = 90


def maybe_run(pDb) -> None:
    dNow = now_utc()
    # Klaim atomik: dua request bersamaan tidak menjalankannya dua kali
    vRule = {"ICONFIGID": 0, "$or": [{"DLASTCLEAN": {"$exists": False}}, {"DLASTCLEAN": {"$lt": dNow - timedelta(hours=20)}}]}
    try:
        bClaimed = pDb[sCOL_CONFIGS].update_one(vRule, {"$set": {"DLASTCLEAN": dNow}}).modified_count
    except DuplicateKeyError:
        return
    if bClaimed:
        defer(run, pDb)


def run_now(pDb) -> None:
    pDb[sCOL_CONFIGS].update_one({"ICONFIGID": 0}, {"$set": {"DLASTCLEAN": now_utc()}})
    run(pDb)


def run(pDb) -> None:
    trash_service.purge_expired(pDb)
    share_service.purge_expired(pDb)
    reminders.run(pDb)
    vStale = {"VSTATUS": "PENDING", "DCREATED": {"$lt": now_utc() - timedelta(hours=24)}}
    remove_objects(pDb, list(pDb[sCOL_FILES].find(vStale)))
    pDb[sCOL_AUDITS].delete_many({"DLOGDT": {"$lt": now_utc() - timedelta(days=nACTIVITY_DAYS)}})
    purge_old(pDb)
    _storage_alert(pDb)


def _storage_alert(pDb) -> None:
    vUse = storage_service.usage(pDb)
    nPct = max(vUse["Files"]["Pct"], vUse["Database"]["Pct"])
    nLevel = 95 if nPct >= 95 else 90 if nPct >= 90 else 0
    nSent = (pDb[sCOL_CONFIGS].find_one({"ICONFIGID": 0}) or {}).get("NSTORALERT", 0)
    if nLevel != nSent:
        pDb[sCOL_CONFIGS].update_one({"ICONFIGID": 0}, {"$set": {"NSTORALERT": nLevel}})
    if nLevel > nSent:
        for vUser in pDb[sCOL_USERS].find({"BACTIVE": "Y"}):
            notify(pDb, vUser["IUSERID"], "STORAGE", f"{round(nPct)}%")
            if not wants(vUser, "STORAGE"):
                continue
            sBody = tr("MAIL_STORE_BODY", vUser.get("VLANG"), n=round(nPct))
            send_mail(vUser["VEMAILPRI"], tr("MAIL_STORE_SUBJECT", vUser.get("VLANG"), n=round(nPct)), sBody, f"<p>{sBody}</p>")
