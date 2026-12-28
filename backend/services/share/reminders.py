# =========================
# PENGINGAT BAGIKAN lewat notifikasi dan email (dijalankan bersih-bersih harian)
# =========================
from datetime import timedelta

from core.database import sCOL_SHARES, sCOL_USERS
from core.mailer import try_send
from core.mailtext import mail_text
from core.timeutil import now_utc
from services.auth.mail_prefs import wants
from services.notice.notice_service import notify
from services.share.common import date_text


def run(pDb) -> None:
    dNow = now_utc()
    for vUser in pDb[sCOL_USERS].find({"BACTIVE": "Y"}):
        vMine = {"IUSERID": vUser["IUSERID"], "VSTATUS": "ACTIVE"}
        # Sehari sebelum berakhir, sekali per link (link 1 hari tidak perlu diingatkan)
        vSoon = {**vMine, "BENDMAIL": "N", "NDAYS": {"$gte": 2}, "DEXPIRES": {"$gt": dNow, "$lte": dNow + timedelta(hours=36)}}
        for v in list(pDb[sCOL_SHARES].find(vSoon)):
            pDb[sCOL_SHARES].update_one({"ISHAREID": v["ISHAREID"]}, {"$set": {"BENDMAIL": "Y"}})
            notify(pDb, vUser["IUSERID"], "SHARE_ENDING", v["VTITLE"], v["ISHAREID"])
            if wants(vUser, "SHAREEND"):
                try_send(vUser["VEMAILPRI"], *mail_text("MAIL_END_SUBJECT", "MAIL_END_BODY", lambda s, v=v: {
                    "title": v["VTITLE"], "date": date_text(v["DEXPIRES"], s), "n": v["NOPENED"]}))
        # Link tanpa batas, tiap 30 hari dalam satu email. Mati secara bawaan.
        vLong = {**vMine, "DEXPIRES": None, "DLASTMAIL": {"$lt": dNow - timedelta(days=30)}}
        aLong = list(pDb[sCOL_SHARES].find(vLong)) if wants(vUser, "SHARELONG") else []
        if aLong:
            pDb[sCOL_SHARES].update_many({"ISHAREID": {"$in": [v["ISHAREID"] for v in aLong]}}, {"$set": {"DLASTMAIL": dNow}})
            try_send(vUser["VEMAILPRI"], *mail_text("MAIL_LONG_SUBJECT", "MAIL_LONG_BODY", {"n": len(aLong)},
                                                    pList=[v["VTITLE"] for v in aLong]))
