"""Semua yang dihapus lewat Sampah, dan yang keluar dari Sampah benar-benar hilang dari database dan B2."""
from datetime import timedelta

from core.database import sCOL_AUDITS, sCOL_CONFIGS, sCOL_FILES, sCOL_NOTICES, sCOL_SHARES
from core.timeutil import now_utc
from services.notice import notice_service
from services.vault import housekeeping
from tests.test_share import aTwo, post, read, upload  # noqa: F401
from tests.test_warranty import add


def bin_of(c, pType=None):
    return [v for v in c.get("/api/vault/trash").json()["Data"] if pType in (None, v["Type"])]


def test_notices(aTwo, vDb):  # noqa: F811
    a, b = aTwo
    for i in range(4):
        notice_service.notify(vDb, 1, "STORAGE", f"{i}%")
    aIds = [v["Id"] for v in a.get("/api/notices").json()["Data"]["Items"]]
    vDone = post(a, "/notices/remove", ids=aIds[:3]).json()["Data"]
    assert vDone == {"Done": 3, "Id": min(aIds[:3])}
    vList = a.get("/api/notices").json()["Data"]
    assert vList["Counts"]["all"] == 1 and a.get("/api/notices/count").json()["Data"]["Unread"] == 1
    v = bin_of(a, "NOTICE")
    assert len(v) == 1 and v[0]["Count"] == 3 and v[0]["DaysLeft"] >= 29 and bin_of(b, "NOTICE") == []
    vRef = {"kind": "NOTICE", "id": vDone["Id"]}
    assert post(b, "/vault/trash/restore", **vRef).status_code == 404 and post(b, "/vault/trash/purge", **vRef).status_code == 404
    # yang ada di Sampah tidak diisi ulang oleh kejadian baru
    notice_service.notify(vDb, 1, "STORAGE", "0%")
    post(a, "/vault/trash/restore", **vRef)
    assert bin_of(a) == [] and a.get("/api/notices").json()["Data"]["Counts"]["all"] >= 4
    iBatch = post(a, "/notices/remove", ids=aIds[:3]).json()["Data"]["Id"]
    r = post(a, "/vault/bulk/purge", items=[{"kind": "NOTICE", "id": iBatch}])
    assert r.status_code == 200 and vDb[sCOL_NOTICES].count_documents({"INOTICEID": {"$in": aIds[:3]}}) == 0


def test_activity(aTwo, vDb):  # noqa: F811
    a, b = aTwo
    upload(a, "pribadi.pdf")
    acts = lambda c: c.get("/api/vault/activity?every=true").json()["Data"]["Items"]  # noqa: E731
    aMine = [v["Id"] for v in acts(a)]
    assert post(b, "/vault/activity/trash", ids=aMine).json()["Data"]["Done"] == 0  # milik orang lain, pribadi
    vDone = post(a, "/vault/activity/trash", ids=aMine).json()["Data"]
    assert vDone["Done"] == len(aMine) and acts(a) == []
    post(a, "/vault/trash/restore", kind="ACTIVITY", id=vDone["Id"])
    assert len(acts(a)) == len(aMine)
    post(a, "/vault/activity/trash", ids=aMine)
    post(a, "/vault/trash/purge", kind="ACTIVITY", id=vDone["Id"])
    assert vDb[sCOL_AUDITS].count_documents({"IAUDITID": {"$in": aMine}}) == 0
    v = acts(a)
    assert [(x["Action"], x["Name"], x["Fixed"]) for x in v] == [("ACTIVITY_PURGED", str(len(aMine)), True)]
    assert post(a, "/vault/activity/trash", ids=[v[0]["Id"]]).json()["Data"]["Done"] == 0


def test_thirty_days(aTwo, vDb):  # noqa: F811
    a, _ = aTwo
    upload(a, "x.pdf")
    notice_service.notify(vDb, 1, "STORAGE", "9%")
    post(a, "/notices/remove", tab="all", upTo=10**6)
    post(a, "/vault/activity/trash", ids=[v["Id"] for v in a.get("/api/vault/activity?every=true").json()["Data"]["Items"]])
    aAll = ((sCOL_NOTICES, 1), (sCOL_AUDITS, 1))
    for nDays, bGone in ((29, False), (31, True)):
        for sCol, _n in aAll:
            vDb[sCol].update_many({"VTRASHKEY": {"$ne": None}}, {"$set": {"DTRASHED": now_utc() - timedelta(days=nDays)}})
        vDb[sCOL_CONFIGS].update_many({}, {"$unset": {"DCLEANED": ""}})
        housekeeping.run(vDb)
        assert (bin_of(a) == []) is bGone, nDays
    assert vDb[sCOL_NOTICES].count_documents({"VTRASHKEY": {"$ne": None}}) == 0


def test_warranty_file(aTwo, vDb):  # noqa: F811
    a, b = aTwo
    v = add(a)
    f = upload(a, "nota.pdf", b"nota", warrantyId=v["Id"])
    post(a, f"/warranties/{v['Id']}/files/{f['Id']}/remove")
    vRow, vRef = bin_of(a, "FILE")[0], {"kind": "FILE", "id": f["Id"]}
    assert vRow["Warranty"] == v["Name"] and bin_of(b) == []
    post(a, "/vault/trash", kind="WARRANTY", id=v["Id"])
    assert post(a, "/vault/trash/restore", **vRef).status_code == 422
    post(a, "/vault/trash/restore", kind="WARRANTY", id=v["Id"])
    assert post(a, "/vault/trash/restore", **vRef).status_code == 200
    assert [x["Name"] for x in a.get(f"/api/warranties/{v['Id']}").json()["Data"]["Files"]] == ["nota.pdf"] and read(a, f["Id"]) == b"nota"
    post(a, f"/warranties/{v['Id']}/files/{f['Id']}/remove")
    assert post(a, "/vault/trash/purge", **vRef).status_code == 200 and vDb[sCOL_FILES].count_documents({}) == 0


def test_old_history_is_cleared(aTwo, vDb):  # noqa: F811
    a, _ = aTwo
    vDb[sCOL_SHARES].insert_one({"ISHAREID": 77, "IUSERID": 1, "VSTATUS": "GONE"})
    assert a.get("/api/shares").json()["Data"] == []
    vDb[sCOL_CONFIGS].update_many({}, {"$unset": {"DCLEANED": ""}})
    housekeeping.run(vDb)
    assert vDb[sCOL_SHARES].count_documents({}) == 0 and vDb[sCOL_CONFIGS].find_one({"ICONFIGID": 0})["AGONESHARES"] == [77]
