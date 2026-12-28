# =========================
# PENGINGAT GARANSI, sekali sehari
# - Jadwal Vercel tiap pagi (routers/cron.py). Bila jadwal itu terlewat, dijalankan saat simpanaa pertama kali dibuka hari itu.
# - Aman dijalankan berkali-kali: setiap waktu dicatat di ASENT per orang SEBELUM dikirim, jadi tidak ada yang dobel.
# - Semua garansi yang jatuh pada hari yang sama digabung dalam satu email per orang.
# =========================
from datetime import datetime, time
from zoneinfo import ZoneInfo

from core.background import defer
from core.database import sCOL_CONFIGS, sCOL_USERS, sCOL_WARRANTIES
from core.mailer import try_send
from core.mailtext import mail_text
from core.settings import get_settings
from services.auth.mail_prefs import ways
from services.notice.notice_service import notify
from services.vault.common import visible
from services.warranty import rules

_tOPEN = time(8, 30)  # sebelum jam ini, jadwal pagi masih mungkin berjalan


def maybe_run(pDb) -> None:
    vCfg = get_settings()
    if vCfg.APP_ENV == "production" and datetime.now(ZoneInfo(vCfg.APP_TIMEZONE)).time() < _tOPEN:
        return
    if _claim(pDb):
        defer(_run, pDb)


def _claim(pDb) -> bool:
    sToday = rules.today().isoformat()
    vRule = {"ICONFIGID": 0, "VLASTREMIND": {"$ne": sToday}}
    return bool(pDb[sCOL_CONFIGS].update_one(vRule, {"$set": {"VLASTREMIND": sToday}}).modified_count)


def run_now(pDb) -> int:
    _claim(pDb)
    return _run(pDb)


def _run(pDb) -> int:
    dToday, nSent = rules.today(), 0
    for vUser in list(pDb[sCOL_USERS].find({"BACTIVE": "Y"})):
        aMail = []
        for vItem in list(pDb[sCOL_WARRANTIES].find({"VSTATUS": "ACTIVE", **visible(vUser["IUSERID"])})):
            for vCover in vItem["ACOVERS"]:
                vWay = _take(pDb, vUser, vItem, vCover, dToday)
                if not vWay:
                    continue
                nSent += 1
                sName = f"{vItem['VNAME']} ({vCover['VLABEL']})" if vCover["VLABEL"] else vItem["VNAME"]
                if vWay["App"]:
                    notify(pDb, vUser["IUSERID"], "WARRANTY", sName, vItem["IWARRANTYID"], 0, vCover["VEND"])
                if vWay["Email"]:
                    aMail.append((sName, vCover["VEND"], vItem["IWARRANTYID"]))
        if aMail:
            _send(vUser, sorted(aMail, key=lambda v: rules.last_day(v[1])))
    return nSent


def _take(pDb, pUser: dict, pItem: dict, pCover: dict, pToday) -> dict | None:
    """Waktu yang harus dikabarkan sekarang. Beberapa waktu terlewat sekaligus: cukup satu kabar."""
    sEnd, aOwn = pCover["VEND"], pCover["AREMIND"]
    vWay = {"App": False, "Email": False}
    for sSlot in rules.due_slots(pCover, pToday):
        if aOwn is not None and sSlot not in aOwn:
            continue
        vThis = ways(pUser, rules.kind_for(sEnd), sSlot, aOwn is not None)
        if not any(vThis.values()):
            continue
        sKey = f"{pCover['VCOVERID']}:{sEnd}:{sSlot}:{pUser['IUSERID']}"
        vRule = {"IWARRANTYID": pItem["IWARRANTYID"], "VSTATUS": "ACTIVE", "ASENT": {"$ne": sKey}}
        if pDb[sCOL_WARRANTIES].update_one(vRule, {"$addToSet": {"ASENT": sKey}}).modified_count:
            vWay = {s: vWay[s] or vThis[s] for s in vWay}
    return vWay if any(vWay.values()) else None


def _send(pUser: dict, pRows: list[tuple]) -> None:
    sBase = get_settings().public_url()
    if len(pRows) == 1:
        sName, sEnd, iId = pRows[0]
        vText = mail_text("MAIL_WAR_ONE_SUBJECT", "MAIL_WAR_ONE_BODY", {"name": sName, "date": rules.end_text(sEnd)},
                          pUrl=f"{sBase}/warranty/{iId}")
    else:
        vText = mail_text("MAIL_WAR_MANY_SUBJECT", "MAIL_WAR_MANY_BODY", {"n": len(pRows)}, pUrl=f"{sBase}/warranty",
                          pList=[f"{sName}: {rules.end_text(sEnd)}" for sName, sEnd, _ in pRows])
    try_send(pUser["VEMAILPRI"], *vText)
