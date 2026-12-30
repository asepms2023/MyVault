# =========================
# SAMPAH UNTUK NOTIFIKASI DAN AKTIVITAS
# Sekali hapus = satu baris di Sampah, berapa pun jumlah catatannya. Kuncinya VTRASHKEY = "<jenis>:<nomor terkecil>".
# Barisnya tetap di tabel asalnya sampai dihapus permanen, lewat 30 hari di Sampah, atau habis masa simpannya sendiri.
# =========================
from datetime import timedelta

from core.audit import write_audit
from core.database import sCOL_AUDITS, sCOL_NOTICES
from core.errors import AppError
from core.timeutil import now_utc

vLOGS = {  # jenis: tabel, nomor, tanggal, masa simpan (hari)
    "NOTICE": (sCOL_NOTICES, "INOTICEID", "DCREATED", 30),
    "ACTIVITY": (sCOL_AUDITS, "IAUDITID", "DLOGDT", 90),
}
vLIVE = {"VTRASHKEY": None}
vCLEAR = {"VTRASHKEY": "", "DTRASHED": "", "ITRASHBY": ""}
sTRACE = "ACTIVITY"  # jejak "aktivitas dihapus permanen" tidak bisa dihapus: isinya hanya jumlah, tanpa nama


def seen_by(pKind: str, pUserId: int) -> dict:
    """Notifikasi selalu milik sendiri. Aktivitas: milik sendiri + kejadian di Berkas Bersama, sama dengan yang tampil."""
    if pKind == "NOTICE":
        return {"IUSERID": pUserId}
    return {"$or": [{"IACTORID": pUserId}, {"BSHARED": "Y"}], "VENTITY": {"$ne": sTRACE}}


def trash(pDb, pUserId: int, pKind: str, pRule: dict) -> dict:
    sCol, sId, _, _ = vLOGS[pKind]
    aIds = [v[sId] for v in pDb[sCol].find({"$and": [seen_by(pKind, pUserId), vLIVE, pRule]}, {sId: 1})]
    if not aIds:
        return {"Done": 0, "Id": None}
    nDone = pDb[sCol].update_many({sId: {"$in": aIds}, **vLIVE}, {"$set": {
        "VTRASHKEY": f"{pKind}:{min(aIds)}", "DTRASHED": now_utc(), "ITRASHBY": pUserId}}).modified_count
    return {"Done": nDone, "Id": min(aIds)}


def list_trash(pDb, pUserId: int, pDays: int, pNames: dict) -> list[dict]:
    aOut = []
    for sKind, (sCol, sId, sDate, nKeep) in vLOGS.items():
        vMatch = {"$and": [seen_by(sKind, pUserId), {"VTRASHKEY": {"$ne": None}}]}
        for v in pDb[sCol].aggregate([{"$match": vMatch}, {"$group": {
                "_id": "$VTRASHKEY", "n": {"$sum": 1}, "at": {"$max": "$DTRASHED"}, "by": {"$max": "$ITRASHBY"},
                "from": {"$min": f"${sDate}"}, "to": {"$max": f"${sDate}"}, "shared": {"$max": "$BSHARED"}}}]):
            nLeft = min(pDays - (now_utc() - v["at"]).days, nKeep - (now_utc() - v["to"]).days)
            aOut.append({"Id": int(v["_id"].split(":")[1]), "Type": sKind, "Name": "", "Count": v["n"], "From": v["from"], "To": v["to"],
                         "Shared": v["shared"] == "Y", "Trashed": v["at"], "Updated": v["at"], "By": pNames.get(v["by"], ""),
                         "DaysLeft": max(nLeft, 0)})
    return aOut


def _batch(pKind: str, pUserId: int, pId: int) -> dict:
    return {"$and": [seen_by(pKind, pUserId), {"VTRASHKEY": f"{pKind}:{pId}"}]}


def restore(pDb, pUserId: int, pKind: str, pId: int) -> None:
    if not pDb[vLOGS[pKind][0]].update_many(_batch(pKind, pUserId, pId), {"$unset": vCLEAR}).matched_count:
        raise AppError(404, "NOT_FOUND")


def purge(pDb, pUserId: int, pKind: str, pId: int) -> None:
    vCol, vRule = pDb[vLOGS[pKind][0]], _batch(pKind, pUserId, pId)
    sShared = "Y" if pKind == "ACTIVITY" and vCol.find_one({"$and": [vRule, {"BSHARED": "Y"}]}) else "N"
    nDone = vCol.delete_many(vRule).deleted_count
    if not nDone:
        raise AppError(404, "NOT_FOUND")
    if pKind == "ACTIVITY":
        write_audit(pDb, pUserId, "ACTIVITY_PURGED", sTRACE, None, {"Name": str(nDone)}, sShared)


def purge_expired(pDb, pBefore) -> None:
    for sCol, _, sDate, nKeep in vLOGS.values():
        pDb[sCol].delete_many({"$or": [{"DTRASHED": {"$lt": pBefore}}, {sDate: {"$lt": now_utc() - timedelta(days=nKeep)}}]})
