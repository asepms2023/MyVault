"""Garansi: tanggal, pengingat, milik bersama, file, sampah, cadangan, dan matrix notifikasi."""
from datetime import date, timedelta

import pytest

from core.settings import get_settings
from services.warranty import remind, rules
from tests.test_auth import post
from tests.test_vault import aTwo, items, read, upload  # noqa: F401

sW = "MYVVAVLT_MSTWARRANTIES"
vMAX = {"on": True, "slots": {s: {"app": True, "email": True} for s in rules.aDATE_SLOTS}}


def add(c, sName="AC kamar", sEnd="2027-01-05", **v):
    r = post(c, "/warranties", name=sName, covers=v.pop("covers", [{"end": sEnd}]), **v)
    assert r.status_code == 200, r.text
    return r.json()["Data"]


def edit(c, v, **vNew):
    vBody = {"name": v["Name"], "shared": v["Shared"], "covers": [{"id": x["Id"], "label": x["Label"], "end": x["End"], "remind": x["Remind"]} for x in v["Covers"]]}
    return c.put(f"/api/warranties/{v['Id']}", json={**vBody, **vNew})


def on(monkeypatch, sDay):
    monkeypatch.setattr(rules, "today", lambda: date.fromisoformat(sDay))


def bell(c):
    return [(v["Name"], v["Item"]) for v in c.get("/api/notices").json()["Data"]["Items"] if v["Kind"] == "WARRANTY"][::-1]


@pytest.mark.parametrize("sEnd,sSlot,sDay", [
    ("2027-01-05", "H7", "2026-12-29"), ("2027-01-05", "H1", "2027-01-04"), ("2027-01-05", "M1", "2026-12-05"), ("2027-01-05", "H0", "2027-01-05"),
    ("2027-03-31", "M1", "2027-02-28"), ("2028-03-31", "M1", "2028-02-29"), ("2027-01-31", "M3", "2026-10-31"),
    ("2027-01", "M1", "2026-12-01"), ("2027-01", "H0", "2027-01-01"), ("2027-02", "M3", "2026-11-01"),
])
def test_slot_days(sEnd, sSlot, sDay):
    assert rules.slot_day(sEnd, sSlot).isoformat() == sDay


def test_state_uses_last_day_of_month():
    assert rules.state("2027-01", date(2027, 1, 31)) == "SOON" and rules.state("2027-01", date(2026, 12, 1)) == "SOON" and rules.state("2027-01", date(2027, 2, 1)) == "ENDED"
    assert rules.state("2027-01-05", date(2027, 1, 5)) == "SOON" and rules.state("2027-01-05", date(2027, 1, 6)) == "ENDED"


def test_validation(aTwo):  # noqa: F811
    a, _ = aTwo
    for vBad in ({"name": "", "covers": [{"end": "2027-01"}]}, {"name": "X", "covers": []}, {"name": "X", "covers": [{"end": ""}]},
                 {"name": "X", "covers": [{"end": "2027-02-30"}]}, {"name": "X", "covers": [{"end": "2027-13"}]},
                 {"name": "X", "covers": [{"end": "01/2027"}]}, {"name": "X", "covers": [{"end": "2027-01"}], "bought": "2026-01"}):
        assert post(a, "/warranties", **vBad).status_code == 422, vBad
    v = add(a, covers=[{"end": "2027-01", "label": "Servis", "remind": ["M1", "H7"]}, {"end": "2034-03", "label": "Kompresor"}])
    assert v["Covers"][0]["Remind"] == ["M1"] and v["Main"]["Label"] == "Servis"  # H-7 tidak berlaku tanpa tanggal


def test_default_reminders_once_and_digest(aTwo, vDb, aMails, monkeypatch):  # noqa: F811
    a, b = aTwo
    on(monkeypatch, "2026-10-15")
    add(a)
    add(a, "Kulkas", "2027-01", shared=True)
    n = len(aMails)
    for sDay in ("2026-11-01", "2026-12-01", "2026-12-05", "2026-12-29", "2027-01-01", "2027-01-04", "2027-01-05", "2027-01-06"):
        on(monkeypatch, sDay)
        remind.run_now(vDb)
        remind.run_now(vDb)
    # Kulkas (bulan): M-2 aplikasi saja, M-1, Hari H. AC (tanggal): M-1, H-7, H-1 aplikasi saja
    assert [x[0] for x in bell(a)] == ["Kulkas", "Kulkas", "AC kamar", "AC kamar", "Kulkas", "AC kamar"]
    assert [x[0] for x in bell(b)] == ["Kulkas"] * 3  # hanya yang bersama
    aNew = [(m["To"][:4], m["Subject"].split(" / ")[0]) for m in aMails[n:]]
    assert aNew.count(("anti", "Garansi AC kamar habis 05/01/2027")) == 2 and aNew.count(("anti", "Garansi Kulkas habis 01/2027")) == 2
    assert aNew.count(("asep", "Garansi Kulkas habis 01/2027")) == 2 and len(aNew) == 6


def test_one_email_for_same_day(aTwo, vDb, aMails, monkeypatch):  # noqa: F811
    a, _ = aTwo
    on(monkeypatch, "2026-12-20")
    add(a, "AC")
    add(a, "<b>Kipas</b>")
    on(monkeypatch, "2026-12-29")
    n = len(aMails)
    assert remind.run_now(vDb) == 2 and len(aMails) == n + 1
    assert aMails[-1]["Subject"].startswith("2 garansi segera habis") and "AC: 05/01/2027" in aMails[-1]["Text"]


def test_day_of_entry_is_not_reminded(aTwo, vDb, monkeypatch):  # noqa: F811
    a, _ = aTwo
    on(monkeypatch, "2026-12-29")
    add(a)  # hari ini tepat H-7
    assert remind.run_now(vDb) == 0
    on(monkeypatch, "2026-12-30")
    assert remind.run_now(vDb) == 0


def test_missed_days_and_late_entry(aTwo, vDb, monkeypatch):  # noqa: F811
    a, _ = aTwo
    on(monkeypatch, "2026-12-01")
    add(a)                                        # H-7 = 29 Des
    on(monkeypatch, "2027-01-01")
    remind.run_now(vDb)
    assert len(bell(a)) == 1                      # M-1 (5 Des) terlalu lama; H-7 terlewat 3 hari masih dikirim
    add(a, "Laptop", "2027-01-05")                # H-7 sudah lewat saat dimasukkan: tidak dikirim
    remind.run_now(vDb)
    assert len(bell(a)) == 1
    on(monkeypatch, "2027-01-04")
    remind.run_now(vDb)
    assert [x[0] for x in bell(a)][1:] == ["AC kamar", "Laptop"]


def test_own_reminder_and_matrix(aTwo, vDb, aMails, monkeypatch):  # noqa: F811
    a, _ = aTwo
    on(monkeypatch, "2026-12-01")
    v = add(a, covers=[{"end": "2027-01-05", "remind": ["H0"]}])
    assert v["Next"] == {"Slot": "H0", "Day": "2027-01-05", "Month": False}
    p = a.get("/api/account/notify").json()["Data"]
    assert p["Email"] is True and {k["Kind"] for k in p["Kinds"]} >= {"WDATE", "WMONTH", "SHAREREQ", "PARTNER"}
    for sDay in ("2026-12-05", "2026-12-29", "2027-01-04"):
        on(monkeypatch, sDay)
        assert remind.run_now(vDb) == 0           # jadwal matrix tidak dipakai
    # Email dimatikan: tetap ada di aplikasi
    r = a.put("/api/account/notify", json={"email": False, "kinds": {"WDATE": {**vMAX, "slots": {**vMAX["slots"], "XX": {"app": True}}}, "PALSU": vMAX}})
    assert r.status_code == 200 and r.json()["Data"]["Email"] is False and "XX" not in str(r.json())
    on(monkeypatch, "2027-01-05")
    n = len(aMails)
    assert remind.run_now(vDb) == 1 and len(aMails) == n and len(bell(a)) == 1
    # Jenis dimatikan: tidak ada kabar sama sekali
    a.put("/api/account/notify", json={"email": True, "kinds": {"WDATE": {**vMAX, "on": False}}})
    add(a, "TV", "2027-01-12")
    assert remind.run_now(vDb) == 0


def test_matrix_controls_other_notices(aTwo, vDb):  # noqa: F811
    a, b = aTwo
    vF = upload(b, "x.pdf", space="shared")
    a.put("/api/account/notify", json={"email": True, "kinds": {"PARTNER": {"on": False, "slots": {}}}})
    post(b, "/vault/trash", kind="FILE", id=vF["Id"])
    assert not [v for v in a.get("/api/notices").json()["Data"]["Items"] if v["Kind"] == "PARTNER_TRASHED"]
    # Pilihan lama (sebelum ada matrix) tetap berlaku
    vDb["MYVVAVLT_MSTUSERS"].update_one({"VUSERNAME": "asep"}, {"$set": {"AMAILOFF": ["DEVICE"], "AMAILON": ["SHARELONG"]}})
    v = {k["Kind"]: k for k in b.get("/api/account/notify").json()["Data"]["Kinds"]}
    assert v["DEVICE"]["Slots"]["NOW"] == {"App": True, "Email": False} and v["SHARELONG"]["On"] is True


def test_edit_resets_and_privacy(aTwo, vDb, monkeypatch):  # noqa: F811
    a, b = aTwo
    on(monkeypatch, "2026-12-28")
    v = add(a)
    on(monkeypatch, "2026-12-29")
    remind.run_now(vDb)
    assert len(bell(a)) == 1 and b.get(f"/api/warranties/{v['Id']}").status_code == 404 and b.get("/api/warranties").json()["Data"] == []
    assert edit(b, v, name="Bajakan").status_code == 404
    v = edit(a, v, shared=True).json()["Data"]
    remind.run_now(vDb)
    assert len(bell(a)) == 1 and len(bell(b)) == 1  # yang sudah dikabari tidak dikabari lagi
    assert edit(b, v, name="AC tamu").json()["Data"]["Name"] == "AC tamu"
    assert edit(b, v, shared=False).status_code == 403
    v2 = edit(a, v, covers=[{"id": v["Covers"][0]["Id"], "end": "2027-02-05"}]).json()["Data"]
    assert v2["Next"] == {"Slot": "M1", "Day": "2027-01-05", "Month": False} and vDb[sW].find_one()["ASENT"] == []


def test_files_stay_out_of_vault(aTwo, vDb):  # noqa: F811
    a, b = aTwo
    v = add(a)
    f = upload(a, "nota.pdf", b"nota rahasia", warrantyId=v["Id"])
    assert f["WarrantyId"] == v["Id"] and items(a) == [] and a.get("/api/vault/search?q=nota").json()["Data"]["Files"] == []
    assert read(a, f["Id"]) == b"nota rahasia" and b.get(f"/api/vault/files/{f['Id']}").status_code == 404
    assert post(b, "/vault/files", name="x.pdf", size=5, warrantyId=v["Id"]).status_code == 404
    for sPath, vBody in (("/vault/trash", {"kind": "FILE", "id": f["Id"]}), ("/shares/preview", {"items": [{"kind": "FILE", "id": f["Id"]}]}),
                         ("/vault/move", {"kind": "FILE", "id": f["Id"], "space": "shared"})):
        assert post(a, sPath, **vBody).status_code in (404, 422), sPath
    v = edit(a, v, shared=True).json()["Data"]
    assert [x["Name"] for x in v["Files"]] == ["nota.pdf"] and read(b, f["Id"]) == b"nota rahasia"
    assert a.get(f"/api/vault/links/{v['Link']}").json()["Data"] == {"Type": "WARRANTY", "Id": v["Id"]}
    for i in range(29):
        upload(a, f"{i}.pdf", warrantyId=v["Id"])
    assert post(a, "/vault/files", name="x.pdf", size=5, warrantyId=v["Id"]).status_code == 422
    v = post(a, f"/warranties/{v['Id']}/files/{f['Id']}/remove").json()["Data"]
    assert len(v["Files"]) == 29 and a.get(f"/api/vault/files/{f['Id']}").status_code == 404


def test_file_types(aTwo):  # noqa: F811
    a, b = aTwo
    v = add(a)
    f1, f2 = upload(a, "nota.pdf", warrantyId=v["Id"], docType="RECEIPT"), upload(a, "box.jpg", warrantyId=v["Id"])
    assert (f1["DocType"], f2["DocType"]) == ("RECEIPT", "OTHER") and "DocType" not in upload(a, "biasa.pdf")
    sPath = f"/api/warranties/{v['Id']}/files/{f2['Id']}"
    assert b.put(sPath, json={"docType": "BOX"}).status_code == 404 and a.put(sPath, json={"docType": "X"}).status_code == 422
    assert [x["DocType"] for x in a.put(sPath, json={"docType": "BOX"}).json()["Data"]["Files"]] == ["RECEIPT", "BOX"]


def test_trash_restore_purge(aTwo, vDb, monkeypatch):  # noqa: F811
    a, b = aTwo
    v = add(a, shared=True)
    f = upload(a, "nota.pdf", warrantyId=v["Id"])
    vItem = {"kind": "WARRANTY", "id": v["Id"]}
    assert post(b, "/vault/trash", **vItem).status_code == 200
    assert a.get("/api/warranties").json()["Data"] == [] and a.get(f"/api/vault/files/{f['Id']}").status_code == 404
    t = a.get("/api/vault/trash").json()["Data"][0]
    assert (t["Type"], t["Count"], t["DaysLeft"]) == ("WARRANTY", 1, 30)
    on(monkeypatch, "2026-12-29")
    assert remind.run_now(vDb) == 0
    assert post(a, "/vault/bulk/restore", items=[vItem]).status_code == 200 and read(a, f["Id"]) == b"isi rahasia"
    post(a, "/vault/trash", **vItem)
    assert post(a, "/vault/bulk/purge", items=[vItem]).status_code == 200
    assert vDb[sW].count_documents({}) == 0 and vDb["MYVVAVLT_MSTFILES"].count_documents({}) == 0
    from core.timeutil import now_utc
    from services.vault import trash_service
    v = add(a)
    post(a, "/vault/trash", kind="WARRANTY", id=v["Id"])
    vDb[sW].update_one({}, {"$set": {"DTRASHED": now_utc() - timedelta(days=31)}})
    assert trash_service.purge_expired(vDb) == 1 and vDb[sW].count_documents({}) == 0


def test_backup_brings_warranties_back(aTwo, vDb):  # noqa: F811
    from services.backup import backup_service, restore_service
    a, b = aTwo
    v = add(a, "AC", store="Toko A")
    upload(a, "nota.pdf", warrantyId=v["Id"])
    add(b, "Milik Asep")
    sName = backup_service.save(vDb, "M")["Name"]
    vDb[sW].delete_many({})
    vDb["MYVVAVLT_MSTFILES"].delete_many({})
    vPlan = restore_service.plan(vDb, 1, backup_service.load(sName))
    restore_service._apply(vDb, vPlan)
    w = a.get("/api/warranties").json()["Data"]
    assert [x["Name"] for x in w] == ["AC"] and w[0]["Files"][0]["Name"] == "nota.pdf" and read(a, w[0]["Files"][0]["Id"]) == b"isi rahasia"
    assert vDb[sW].count_documents({}) == 1  # milik akun lain tidak disentuh
    edit(a, w[0], name="AC baru", shared=True)
    restore_service._apply(vDb, restore_service.plan(vDb, 1, backup_service.load(sName)))
    w = a.get(f"/api/warranties/{v['Id']}").json()["Data"]
    assert w["Name"] == "AC" and w["Shared"] is True
    vOld = backup_service.load(sName)
    del vOld["Tables"][sW]  # cadangan dari versi sebelum ada Garansi
    assert restore_service.plan(vDb, 1, vOld)["WarSet"] == []


def test_morning_job_needs_secret(aTwo, vDb, monkeypatch):  # noqa: F811
    a, _ = aTwo
    monkeypatch.setattr(get_settings(), "CRON_SECRET", "s" * 40)
    assert a.get("/api/cron/morning").status_code == 401
    on(monkeypatch, "2026-12-28")
    add(a)
    on(monkeypatch, "2026-12-29")
    r = a.get("/api/cron/morning", headers={"Authorization": "Bearer " + "s" * 40})
    assert r.status_code == 200 and r.json()["Data"] == {"Sent": 1}
    a.get("/api/warranties")  # jadwal pagi sudah jalan: membuka aplikasi tidak mengirim lagi
    assert len(bell(a)) == 1
