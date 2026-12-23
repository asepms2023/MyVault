# =========================
# PENGINGAT BAGIKAN lewat notifikasi dan email (dijalankan bersih-bersih harian)
# =========================
from datetime import timedelta
from html import escape

from core.database import sCOL_SHARES, sCOL_USERS
from core.i18n import tr
from core.mailer import try_send
from core.timeutil import now_utc
from services.auth.mail_prefs import wants
from services.notice.notice_service import notify
from services.share.common import date_text


def _send(pUser: dict, pSubject: str, pBody: str) -> None:
    try_send(pUser["VEMAILPRI"], pSubject, pBody, f"<p>{escape(pBody).replace(chr(10), '<br>')}</p>")


def run(pDb) -> None:
    dNow = now_utc()
    for vUser in pDb[sCOL_USERS].find({"BACTIVE": "Y"}):
        vMine, sLang = {"IUSERID": vUser["IUSERID"], "VSTATUS": "ACTIVE"}, vUser.get("VLANG")
        # Sehari sebelum berakhir, sekali per link (link 1 hari tidak perlu diingatkan)
        vSoon = {**vMine, "BENDMAIL": "N", "NDAYS": {"$gte": 2}, "DEXPIRES": {"$gt": dNow, "$lte": dNow + timedelta(hours=36)}}
        for v in list(pDb[sCOL_SHARES].find(vSoon)):
            pDb[sCOL_SHARES].update_one({"ISHAREID": v["ISHAREID"]}, {"$set": {"BENDMAIL": "Y"}})
            notify(pDb, vUser["IUSERID"], "SHARE_ENDING", v["VTITLE"], v["ISHAREID"])
            if wants(vUser, "SHAREEND"):
                _send(vUser, tr("MAIL_END_SUBJECT", sLang, title=v["VTITLE"]),
                      tr("MAIL_END_BODY", sLang, title=v["VTITLE"], date=date_text(v["DEXPIRES"], sLang), n=v["NOPENED"]))
        # Link tanpa batas, tiap 30 hari dalam satu email. Mati secara bawaan.
        vLong = {**vMine, "DEXPIRES": None, "DLASTMAIL": {"$lt": dNow - timedelta(days=30)}}
        aLong = list(pDb[sCOL_SHARES].find(vLong)) if wants(vUser, "SHARELONG") else []
        if aLong:
            pDb[sCOL_SHARES].update_many({"ISHAREID": {"$in": [v["ISHAREID"] for v in aLong]}}, {"$set": {"DLASTMAIL": dNow}})
            _send(vUser, tr("MAIL_LONG_SUBJECT", sLang, n=len(aLong)),
                  tr("MAIL_LONG_BODY", sLang) + "\n\n" + "\n".join(f"- {v['VTITLE']}" for v in aLong))
