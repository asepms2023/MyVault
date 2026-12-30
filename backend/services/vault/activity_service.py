# =========================
# AKTIVITAS: kejadian milik sendiri + semua kejadian di Berkas Bersama
# =========================
import json
import re
from datetime import datetime, timedelta

from core.database import sCOL_AUDITS
from services.vault.common import user_names
from services.vault.log_trash import sTRACE, vLIVE

nPAGE = 50
nMAX_ROWS = 3000  # tabel Aktivitas: 90 hari terakhir dimuat sekaligus, lalu disaring di layar


def _name_rule(pText: str) -> dict:
    """Mencari hanya di nilai Name dan Old, bukan di seluruh teks VDETAIL."""
    sText = re.escape(json.dumps(pText)[1:-1])
    return {"VDETAIL": {"$regex": rf'"(Name|Old)": "(?:[^"\\]|\\.)*{sText}', "$options": "i"}}


def list_activity(pDb, pUserId: int, pCursor: int | None = None, pOldest: bool = False, pText: str = "", pWho: str = "",
                  pKind: str = "", pFrom: datetime | None = None, pTo: datetime | None = None,
                  pAll: bool = False) -> dict:
    nLimit = nMAX_ROWS if pAll else nPAGE
    aRules = [{"$or": [{"IACTORID": pUserId}, {"BSHARED": "Y"}]}, vLIVE]
    if pCursor:
        aRules.append({"IAUDITID": {"$gt" if pOldest else "$lt": pCursor}})
    if pText.strip():
        aRules.append(_name_rule(pText.strip()))
    if pWho:
        aRules.append({"IACTORID": pUserId if pWho == "me" else {"$ne": pUserId} if pWho == "other" else int(pWho)})
    if pKind:
        aRules.append({"VENTITY": {"$in" if pKind == "VAULT" else "$nin": ["FILE", "FOLDER", "SHARE", "WARRANTY"]}})
    if pFrom:
        aRules.append({"DLOGDT": {"$gte": pFrom}})
    if pTo:
        aRules.append({"DLOGDT": {"$lt": pTo + timedelta(days=1)}})
    aRows = list(pDb[sCOL_AUDITS].find({"$and": aRules}).sort("IAUDITID", 1 if pOldest else -1).limit(nLimit + 1))
    vNames = user_names(pDb)
    aItems = []
    for v in aRows[:nLimit]:
        vDetail = json.loads(v["VDETAIL"]) if v.get("VDETAIL") else {}
        aItems.append({
            "Id": v["IAUDITID"], "At": v["DLOGDT"], "Action": v["VACTION"], "Entity": v["VENTITY"],
            "Name": vDetail.get("Name", ""), "Old": vDetail.get("Old", ""), "Shared": v.get("BSHARED") == "Y",
            "Who": vNames.get(v["IACTORID"], ""), "Mine": v["IACTORID"] == pUserId, "Fixed": v["VENTITY"] == sTRACE,
        })
    return {"Items": aItems, "More": len(aRows) > nLimit}
