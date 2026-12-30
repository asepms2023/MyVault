import builtins
import urllib.request
from datetime import timedelta

import pytest

from core import objectstore
from core.settings import get_settings
from core.timeutil import now_utc
from scripts import cadangan, pulihkan
from services.backup import backup_service
from tests.test_auth import post, sPW
from tests.test_share import kinds, make as make_share, see
from tests.test_vault import aTwo, bulk, folder, items, read, sF, upload  # noqa: F401

sC, sS, sU = "MYVVAVLT_MSTCONFIGS", "MYVVAVLT_MSTSHARES", "MYVVAVLT_MSTUSERS"
sPIN = "274913"


@pytest.fixture()
def aTrust(aTwo):  # noqa: F811
    for c in aTwo:
        r = post(c, "/auth/trust", pin=sPIN)
        assert r.status_code == 200, r.text
    return aTwo


@pytest.fixture(autouse=True)
def clean():
    for sKey in objectstore.list_objects(backup_service.folder()):
        objectstore.delete_object(sKey)


def back_up(vDb, kind="M"):
    return backup_service.save(vDb, kind)["Name"]


def preview(c, sName):
    r = c.get(f"/api/backups/{sName}/preview")
    assert r.status_code == 200, r.text
    v = r.json()["Data"]
    return v["Back"]["Count"], v["Changed"]["Count"], v["Lost"]["Count"], v["Newer"]


def restore(c, sName, code=sPIN, method="pin"):
    return post(c, f"/backups/{sName}/restore", method=method, code=code)


def test_backup_is_sealed_and_listed(aTrust, vDb):
    a, b = aTrust
    upload(a, "KTP Anti.pdf")
    folder(a, "Dokumen")
    r = post(a, "/backups").json()["Data"]
    assert (r["Kind"], r["Files"], r["Folders"], r["Shares"]) == ("MANUAL", 1, 1, 0)
    assert post(a, "/backups").json()["Data"]["Code"] == "BACKUP_WAIT"
    v = a.get("/api/backups").json()["Data"]
    assert [x["Name"] for x in v["Items"]] == [r["Name"]] and v["CanRestore"] and v["CanPin"]
    bRaw = urllib.request.urlopen(a.get(f"/api/backups/{r['Name']}/url").json()["Data"]["Url"]).read()
    assert b"KTP" not in bRaw and b"anti" not in bRaw and bRaw[:2] != b"\x1f\x8b"
    assert backup_service.unpack(bRaw)["Info"]["Files"] == 1
    # hanya objek cadangan yang bisa diambil lewat sini
    for sBad in ("..", "f", vDb[sF].find_one()["VOBJKEY"][2:], r["Name"] + "x"):
        assert a.get(f"/api/backups/{sBad}/url").status_code == 404


def test_restore_button(aTrust, vDb, aMails):
    a, b = aTrust
    iF = folder(a, "Lamaran")
    v1, v2, v3 = (upload(a, s, s.encode(), folderId=iF) for s in ("satu.pdf", "dua.pdf", "tiga.pdf"))
    vPriv = upload(b, "rahasia asep.pdf")
    vShared = upload(b, "akta.pdf", space="shared")
    sName = back_up(vDb)
    assert preview(a, sName) == (0, 0, 0, 0)
    # kekacauan: folder dihapus, satu file dihapus permanen, satu diganti nama, ada file baru
    bulk(a, "trash", [("FILE", v1["Id"])])
    bulk(a, "purge", [("FILE", v1["Id"])])
    assert a.put(f"/api/vault/files/{v2['Id']}", json={"name": "ngawur.pdf", "note": ""}).status_code == 200
    bulk(a, "trash", [("FOLDER", iF)])
    bulk(a, "trash", [("FILE", vShared["Id"])])
    bulk(b, "trash", [("FILE", vPriv["Id"])])
    upload(a, "baru.pdf")
    assert preview(a, sName) == (4, 0, 1, 1)
    # salah kode tidak mengubah apa pun, dan tidak membuat cadangan pengaman
    assert restore(a, sName, "111222").json()["Data"]["Code"] == "PIN_WRONG"
    assert items(a) == ["baru.pdf"] and len(backup_service.list_backups()) == 1
    r = restore(a, sName).json()["Data"]
    assert r == {"Back": 4, "Changed": 0, "Lost": 1}
    assert items(a) == ["Lamaran", "baru.pdf"] and items(a, folder=iF) == ["dua.pdf", "tiga.pdf"]
    assert items(a, space="shared") == ["akta.pdf"] and read(a, v2["Id"]) == b"dua.pdf" and read(a, v3["Id"]) == b"tiga.pdf"
    assert items(b) == []  # berkas pribadi Asep tidak ikut dipulihkan
    assert kinds(b)[0][0] == "BACKUP_RESTORED" and "BACKUP_RESTORED" not in [k for k, _ in kinds(a)]
    assert vDb["MYVVAVLT_MSTDEVICES"].find_one({"IUSERID": 1})["IPINFAIL"] == 0
    # bisa dibatalkan: cadangan pengaman memuat keadaan sebelum dipulihkan
    aAll = a.get("/api/backups").json()["Data"]["Items"]
    assert sorted(v["Kind"] for v in aAll) == ["BEFORE", "MANUAL"] and preview(a, sName) == (0, 0, 1, 1)


def test_restore_with_email_code(aTrust, fnClient, vDb, aMails):
    a, b = aTrust
    v = upload(a)
    sName = back_up(vDb)
    bulk(a, "trash", [("FILE", v["Id"])])
    vDb["MYVVAVLT_TXNOTPS"].delete_many({})
    aMails.clear()
    assert post(a, "/backups/code").status_code == 200
    assert aMails[0]["To"] == "anti@example.com" and "memulihkan" in aMails[0]["Text"]
    sCode = aMails[0]["Subject"].split(": ")[1]
    assert restore(b, sName, sCode, "email").status_code == 400  # kode milik orang lain
    assert restore(a, sName, sCode, "email").status_code == 200 and items(a) == ["ijazah.pdf"]
    assert restore(a, sName, sCode, "email").status_code == 400  # sekali pakai
    # perangkat yang tidak tepercaya tidak bisa memakai PIN
    vDb["MYVVAVLT_MSTDEVICES"].update_many({"IUSERID": 1}, {"$set": {"BTRUSTED": "N"}})
    assert restore(a, sName).json()["Data"]["Code"] == "PIN_NOT_HERE" and not a.get("/api/backups").json()["Data"]["CanPin"]


def test_restore_never_widens_access(aTrust, fnClient, vDb):
    a, b = aTrust
    iF = folder(b, "Bersama", space="shared")
    v = upload(b, "KTP Asep.pdf", folderId=iF)
    vKtp = upload(a, "KTP Anti.pdf")
    s = make_share(a, [("FILE", vKtp["Id"])])
    sName = back_up(vDb)
    assert post(b, "/vault/move", kind="FILE", id=v["Id"], folderId=None, space="mine").status_code == 200
    post(a, f"/shares/{s['Id']}/end")
    for c in (a, b):
        restore(c, sName)
        assert "KTP Asep.pdf" not in items(a, folder=iF) and items(b) == ["KTP Asep.pdf"]
    assert see(fnClient(), s["Token"]).json()["Data"]["State"] == "ENDED"
    # sebaliknya: yang dulu pribadi lalu dibagikan ditarik kembali, isi milik orang lain di dalamnya tetap di Berkas Bersama
    iP = folder(a, "Pribadi")
    upload(a, "satu.pdf", folderId=iP)
    sName = back_up(vDb)
    post(a, "/vault/move", kind="FOLDER", id=iP, folderId=None, space="shared")
    upload(b, "punya asep.pdf", folderId=iP)
    assert restore(a, sName).status_code == 200
    assert "Pribadi" in items(a) and items(a, folder=iP) == ["satu.pdf"] and "Pribadi" not in items(b, space="shared")
    assert "punya asep.pdf" in items(b, space="shared")


def test_same_name_and_new_content(aTrust, vDb):
    a, _ = aTrust
    v = upload(a, "cv.pdf", b"lama")
    sName = back_up(vDb)
    upload(a, "cv.pdf", b"terbaru", conflict="replace")
    assert restore(a, sName).status_code == 200 and read(a, v["Id"]) == b"terbaru"  # isi terbaru tidak ditimpa
    bulk(a, "trash", [("FILE", v["Id"])])
    vNew = upload(a, "cv.pdf", b"lain")
    assert restore(a, sName).status_code == 200
    assert items(a) == ["cv (1).pdf", "cv.pdf"] and read(a, vNew["Id"]) == b"lain" and read(a, v["Id"]) == b"terbaru"


def test_restore_guards(aTrust, vDb, monkeypatch):
    a, b = aTrust
    upload(a)
    sName = back_up(vDb)
    monkeypatch.setattr(get_settings(), "RESTORE_EMAILS", "anti@example.com")
    assert not b.get("/api/backups").json()["Data"]["CanRestore"]
    assert b.get(f"/api/backups/{sName}/preview").json()["Data"]["Code"] == "RESTORE_DENIED"
    assert restore(b, sName).status_code == 403 and post(b, "/backups/code").status_code == 403
    # cadangan rusak ditolak sebelum PIN dicek
    objectstore.put_object(f"{backup_service.folder()}{sName}.myv", b"x" * 200)
    assert restore(a, sName, "999888").json()["Data"]["Code"] == "BACKUP_BROKEN"
    assert vDb["MYVVAVLT_MSTDEVICES"].find_one({"IUSERID": 1})["IPINFAIL"] == 0
    sName = back_up(vDb)
    vDb[sC].update_one({"ICONFIGID": 0}, {"$set": {"VDBID": "lain"}})
    assert restore(a, sName).json()["Data"]["Code"] == "BACKUP_OTHER"


def test_daily_keep_and_warn(aTrust, vDb, aMails, monkeypatch):
    a, b = aTrust
    vCfg = vDb[sC]
    items(a)
    assert [v["Kind"] for v in backup_service.list_backups()] == ["AUTO"]
    items(a)
    assert len(backup_service.list_backups()) == 1  # sekali sehari
    bOld = objectstore.get_object(f"{backup_service.folder()}{backup_service.list_backups()[0]['Name']}.myv")
    for i in range(5):
        objectstore.put_object(f"{backup_service.folder()}{(now_utc() - timedelta(days=4 + i)):%Y%m%dT%H%M%SZ}-A-1-0-0-0000000{i}.myv", bOld)
    vCfg.update_one({}, {"$set": {"DLASTBACKUP": now_utc() - timedelta(days=2), "DBACKUPTRY": now_utc() - timedelta(days=2)}})
    items(a)
    assert len(backup_service.list_backups()) == 3  # tiga terbaru selalu ada walaupun lewat 3 hari
    # gagal: dicoba lagi sejam kemudian, diberitahukan setelah 3 hari, sekali saja
    monkeypatch.setattr(objectstore, "put_object", lambda *p: (_ for _ in ()).throw(OSError("putus")))
    aMails.clear()
    for nDays in (2, 4, 4):
        vCfg.update_one({}, {"$set": {"DLASTBACKUP": now_utc() - timedelta(days=nDays), "DBACKUPTRY": now_utc() - timedelta(hours=2)}})
        items(a)
        assert len(aMails) == (0 if nDays == 2 else 2)
    assert kinds(a)[0][0] == "BACKUP_FAILED" and "Cadangan" in aMails[0]["Subject"]


# =========================
# SCRIPT: database benar-benar dihapus
# =========================
def answer(monkeypatch, *aText):
    vIter = iter(aText)
    monkeypatch.setattr(builtins, "input", lambda *_: next(vIter))
    monkeypatch.setattr("sys.argv", ["x"])


def test_script_after_total_loss(aTrust, fnClient, vDb, aMails, monkeypatch, capsys, tmp_path):
    a, b = aTrust
    iF = folder(a, "Ijazah")
    v = upload(a, "s1.pdf", b"isi ijazah", folderId=iF)
    vB = upload(b, "asep.pdf", b"isi asep")
    vGone = upload(a, "terlanjur.pdf")
    s = make_share(a, [("FILE", v["Id"])])
    back_up(vDb)
    objectstore.delete_object(vDb[sF].find_one({"IFILEID": vGone["Id"]})["VOBJKEY"])
    for sName in vDb.list_collection_names():
        vDb.drop_collection(sName)
    assert a.get("/api/vault/items").status_code == 401
    answer(monkeypatch, "1", "tidak")
    assert pulihkan.main() == 1 and vDb[sU].count_documents({}) == 0  # batal = tidak ada yang berubah
    answer(monkeypatch, "1", "YA")
    assert pulihkan.main() == 0
    sOut = capsys.readouterr().out
    assert "anti, asep" in sOut and "terlanjur.pdf" in sOut and "TIDAK kosong" not in sOut
    # masuk ulang dengan password, lalu file benar-benar terbuka
    c, d = fnClient(), fnClient()
    assert post(c, "/auth/login", identity="anti", password=sPW).status_code == 200
    assert post(d, "/auth/login", identity="asep", password=sPW).status_code == 200
    assert read(c, v["Id"]) == b"isi ijazah" and read(d, vB["Id"]) == b"isi asep" and items(c) == ["Ijazah"]
    assert see(fnClient(), s["Token"]).json()["Data"]["State"] == "ACTIVE"
    assert upload(c, "baru.pdf")["Id"] > vGone["Id"] and "MVAUSER_UK_1" in vDb[sU].index_information()
    # dari file yang diunduh, ke database yang tidak kosong, dengan JWT_SECRET_KEY berbeda
    monkeypatch.setattr("sys.argv", ["x", "--unduh", str(tmp_path)])
    assert cadangan.main() == 0
    post(c, f"/shares/{s['Id']}/end")
    monkeypatch.setattr(get_settings(), "JWT_SECRET_KEY", "z" * 40)
    answer(monkeypatch, "YA")
    monkeypatch.setattr("sys.argv", ["x", str(next(tmp_path.glob("*.myv")))])
    assert pulihkan.main() == 0
    sOut = capsys.readouterr().out
    assert "TIDAK kosong" in sOut and "PIN harus dibuat ulang" in sOut and backup_service.list_backups()[0]["Kind"] == "BEFORE"
    assert vDb[sU].find_one()["VPINHASH"] is None
    assert see(fnClient(), s["Token"]).json()["Data"]["State"] == "ENDED"  # link yang ditutup tetap tertutup
    # kunci atau bucket salah: berhenti sebelum mengubah apa pun
    nRows = vDb[sF].count_documents({})
    monkeypatch.setattr(objectstore, "list_objects", lambda p: {})
    assert pulihkan.main() == 1 and vDb[sF].count_documents({}) == nRows


def test_damaged_data_comes_back(aTrust, fnClient, vDb):
    a, _ = aTrust
    v = upload(a, "cv.pdf")
    iF = folder(a, "Lamaran")
    s = make_share(a, [("FILE", v["Id"])])
    sName = back_up(vDb)
    vDb[sS].delete_many({})  # data rusak: link, folder, dan nama file hilang tanpa lewat aplikasi
    vDb[sF].delete_many({"VSTATUS": "SHARE"})
    vDb["MYVVAVLT_MSTFOLDERS"].delete_many({})
    vDb[sF].update_one({"IFILEID": v["Id"]}, {"$set": {"VFILENM": "??.pdf", "IFOLDERID": 999}})
    assert preview(a, sName) == (2, 1, 0, 0) and see(fnClient(), s["Token"]).status_code == 404
    assert restore(a, sName).json()["Data"] == {"Back": 2, "Changed": 1, "Lost": 0}
    assert items(a) == ["Lamaran", "cv.pdf"] and folder(a, "Baru") > iF
    assert see(fnClient(), s["Token"]).json()["Data"]["Files"][0]["Name"] == "cv.pdf"


def test_empty_once(aTrust, fnClient, vDb, monkeypatch, capsys):
    from scripts import kosongkan
    a, b = aTrust
    v = upload(a, "coba.pdf", folderId=folder(a, "Tes"))
    upload(b, "punya asep.pdf")
    s = make_share(a, [("FILE", v["Id"])])
    back_up(vDb)
    objectstore.put_object("f/milik-database-lain", b"x")
    aKeys = vDb[sF].distinct("VOBJKEY")
    answer(monkeypatch, "HAPUS DBMYVLT")  # nama database salah
    assert kosongkan.main() == 1 and items(a) == ["Tes"]
    answer(monkeypatch, "HAPUS DVMYVLT")
    monkeypatch.setattr(objectstore, "delete_object", lambda _: False)  # B2 putus: bisa diulang
    assert kosongkan.main() == 1 and vDb[sF].count_documents({}) == 2  # tersisa satu data per isi di B2
    monkeypatch.undo()
    answer(monkeypatch, "HAPUS DVMYVLT")
    assert kosongkan.main() == 0
    aLeft = objectstore.list_objects("f/")
    assert not set(aKeys) & set(aLeft) and "f/milik-database-lain" in aLeft and backup_service.list_backups() == []
    objectstore.delete_object("f/milik-database-lain")
    assert items(a) == [] and items(b) == [] and see(fnClient(), s["Token"]).status_code == 404  # akun dan sesi tetap berlaku
    assert backup_service.folder() == "b-dev/" and [x["Kind"] for x in backup_service.list_backups()] == ["AUTO"]
    upload(a, "asli.pdf")
    answer(monkeypatch, "HAPUS DVMYVLT")
    assert kosongkan.main() == 1 and items(a) == ["asli.pdf"] and "hanya bisa dipakai sekali" in capsys.readouterr().out


def test_deleted_link_stays_deleted(aTrust, fnClient, vDb):
    """Link yang dihapus permanen tidak hidup lagi oleh cadangan yang dibuat sebelum dihapus."""
    a, _ = aTrust
    v = upload(a, "cv.pdf")
    s = make_share(a, [("FILE", v["Id"])])
    sName = back_up(vDb)
    iId = a.get("/api/shares").json()["Data"][0]["Id"]
    bulk(a, "trash", [("SHARE", iId)])
    bulk(a, "purge", [("SHARE", iId)])
    assert vDb[sS].count_documents({}) == 0 and preview(a, sName)[0] == 0
    restore(a, sName)
    assert vDb[sS].count_documents({}) == 0 and see(fnClient(), s["Token"]).status_code == 404
