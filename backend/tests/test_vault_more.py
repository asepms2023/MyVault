# Lanjutan test_vault.py: banyak berkas sekaligus, nama sama, aktivitas, rincian penyimpanan
import base64
import urllib.request
from datetime import timedelta

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from core.timeutil import now_utc
from tests.test_auth import post
from tests.test_vault import aTwo, bulk, folder, items, put, read, sF, upload  # noqa: F401


def test_bulk_and_copy(aTwo, vDb):
    from core import objectstore
    a, b = aTwo
    iA = folder(a, "A")
    iB = folder(a, "B", parentId=iA)
    v = upload(a, "x.pdf", folderId=iB)
    w = upload(a, "y.pdf")
    # salin di tempat yang sama -> nama baru; kuota tidak bertambah
    assert bulk(a, "copy", [("FILE", w["Id"]), ("FOLDER", iA)]).json()["Data"] == {"Done": 2, "Errors": []}
    assert items(a) == ["A", "A (1)", "y (1).pdf", "y.pdf"]
    assert a.get("/api/vault/storage").json()["Data"]["Files"]["Used"] == 22
    # folder ke dalam dirinya sendiri: berhenti, tidak berulang
    assert bulk(a, "copy", [("FOLDER", iA)], folderId=iB).status_code == 200
    assert items(a, folder=iB) == ["A", "x.pdf"]
    # asli dihapus permanen, salinan tetap terbuka
    vCopy = next(x for x in a.get("/api/vault/items").json()["Data"]["Files"] if "(1)" in x["Name"])
    post(a, "/vault/trash", kind="FILE", id=w["Id"])
    post(a, "/vault/trash/purge", kind="FILE", id=w["Id"])
    r = a.get(f"/api/vault/files/{vCopy['Id']}").json()["Data"]
    bRaw = urllib.request.urlopen(r["Url"]).read()
    assert AESGCM(base64.b64decode(r["Key"])).decrypt(bRaw[:12], bRaw[12:], None) == b"isi rahasia"
    assert vCopy["Link"] != w["Link"]
    # orang lain tidak bisa menyalin atau menghapus berkas pribadi
    for s in ("copy", "trash", "move", "restore"):
        assert bulk(b, s, [("FILE", v["Id"]), ("FOLDER", iA)]).status_code == 422, s
    assert items(b) == []
    # file bersama milik orang lain boleh disalin ke ruang sendiri
    vS = upload(a, "kk.pdf", space="shared")
    assert bulk(b, "copy", [("FILE", vS["Id"])]).status_code == 200 and items(b) == ["kk.pdf"]
    # sebagian gagal tetap memproses sisanya
    r = bulk(a, "trash", [("FOLDER", iA), ("FILE", 12345)]).json()["Data"]
    assert r["Done"] == 1 and r["Errors"] == ["Tidak ditemukan"]
    assert bulk(a, "restore", [("FOLDER", iA)]).status_code == 200 and "A" in items(a)
    assert objectstore.object_size(vDb[sF].find_one({"IFILEID": v["Id"]})["VOBJKEY"]) == 39


def test_folder_count(aTwo):
    a, _ = aTwo
    iA = folder(a, "A")
    folder(a, "B", parentId=iA)
    v = upload(a, "x.pdf", folderId=iA)
    upload(a, "y.pdf", folderId=iA)
    post(a, "/vault/trash", kind="FILE", id=v["Id"])
    assert a.get("/api/vault/items").json()["Data"]["Folders"][0]["Count"] == 2
    r = a.get("/api/vault/search").json()["Data"]
    assert {x["Name"]: x["Count"] for x in r["Folders"]} == {"A": 2, "B": 0} and r["Partial"] is False


def test_activity_kept_90_days(aTwo, vDb, aMails, monkeypatch):
    from core.database import sCOL_AUDITS
    from services.vault import housekeeping, storage_service
    a, _ = aTwo
    for nDays in (91, 89):
        vDb[sCOL_AUDITS].insert_one({"IAUDITID": 900 + nDays, "DLOGDT": now_utc() - timedelta(days=nDays), "IACTORID": 1,
                                     "VACTION": "LOGIN", "VENTITY": "USER", "IENTITYID": 1, "VDETAIL": None, "BSHARED": "N"})
    assert a.put("/api/account/mails", json={"mail": "STORAGE", "on": False}).status_code == 200
    upload(a, "x.pdf")
    monkeypatch.setattr(storage_service, "nB2_LIMIT", 12)
    monkeypatch.setattr(housekeeping, "send_mail", lambda *x: aMails.append({"To": x[0], "Subject": x[1], "Text": x[2]}))
    n = len(aMails)
    housekeeping.run(vDb)
    assert vDb[sCOL_AUDITS].count_documents({"IAUDITID": 991}) == 0 and vDb[sCOL_AUDITS].count_documents({"IAUDITID": 989}) == 1
    assert len(aMails) == n + 1  # hanya akun yang tidak mematikannya


def test_same_name(aTwo, vDb):
    a, b = aTwo
    v = upload(a, "KTP.jpg", b"lama")
    a.put(f"/api/vault/files/{v['Id']}", json={"name": "KTP", "note": "catatan", "sensitive": True})
    assert upload(a, "ktp.JPG", b"dua")["Name"] == "ktp (1).JPG"
    # ganti: id, link, catatan, dan tanda sensitif tetap; versi lama utuh di Sampah
    w = upload(a, "KTP.jpg", b"baru!", conflict="replace")
    assert (w["Id"], w["Link"], w["Note"], w["Sensitive"], w["Size"]) == (v["Id"], v["Link"], "catatan", True, 5)
    assert read(a, v["Id"]) == b"baru!" and items(a) == ["KTP.jpg", "ktp (1).JPG"]
    t = a.get("/api/vault/trash").json()["Data"]
    assert [x["Name"] for x in t] == ["KTP.jpg"] and vDb[sF].count_documents({"VSTATUS": "PENDING"}) == 0
    # pulihkan versi lama: tidak menimpa, diberi angka
    post(a, "/vault/trash/restore", kind="FILE", id=t[0]["Id"])
    assert read(a, t[0]["Id"]) == b"lama" and items(a) == sorted(["KTP.jpg", "ktp (1).JPG", "KTP (2).jpg"])
    # menghapus permanen satu versi tidak merusak versi lain
    post(a, "/vault/trash", kind="FILE", id=t[0]["Id"])
    assert post(a, "/vault/trash/purge", kind="FILE", id=t[0]["Id"]).status_code == 200 and read(a, v["Id"]) == b"baru!"
    # file lama terhapus saat unggahan masih berjalan
    r = post(a, "/vault/files", name="KTP.jpg", size=1, conflict="replace").json()["Data"]
    put(r["Url"], b"x" * 29)
    post(a, "/vault/trash", kind="FILE", id=v["Id"])
    d = post(a, f"/vault/files/{r['Id']}/complete").json()["Data"]
    assert d["Id"] == r["Id"] and d["Name"] == "KTP.jpg"


def test_same_name_move_copy_rename(aTwo):
    a, b = aTwo
    iF = folder(a, "Folder")
    v = upload(a, "x.pdf", b"luar")
    w = upload(a, "x.pdf", b"dalam", folderId=iF)

    def go(s, iId, sConflict="keep", iTo=iF):
        r = post(a, f"/vault/bulk/{s}", items=[{"kind": "FILE", "id": iId, "conflict": sConflict}], folderId=iTo)
        assert r.status_code == 200, r.text
    go("copy", v["Id"])
    assert items(a, folder=iF) == ["x (1).pdf", "x.pdf"]
    go("copy", v["Id"], "replace")
    assert read(a, w["Id"]) == b"luar" and items(a, folder=iF) == ["x (1).pdf", "x.pdf"]
    go("move", v["Id"], "replace")
    assert items(a) == ["Folder"] and items(a, folder=iF) == ["x (1).pdf", "x.pdf"] and read(a, v["Id"]) == b"luar"
    go("move", v["Id"])  # ke tempat yang sama: nama tidak berubah
    assert items(a, folder=iF) == ["x (1).pdf", "x.pdf"]
    # ganti nama & folder baru: ditolak bila sudah ada
    assert a.put(f"/api/vault/files/{v['Id']}", json={"name": "X (1)"}).json()["Data"]["Code"] == "NAME_TAKEN"
    assert a.put(f"/api/vault/files/{v['Id']}", json={"name": "X"}).status_code == 200
    assert post(a, "/vault/folders", name="folder").status_code == 409
    assert post(a, "/vault/folders", name="Folder", keep=True).json()["Data"]["Name"] == "Folder (1)"
    # nama milik akun lain tidak bocor dan tidak dianggap sama
    assert b.get("/api/vault/names").json()["Data"] == {"Folders": [], "Files": []}
    assert b.get(f"/api/vault/names?folder={iF}").status_code == 404
    assert upload(b, "x.pdf")["Name"] == "x.pdf"
    # di Berkas Bersama, isi file akun lain bisa diganti
    s = upload(a, "kk.pdf", b"punya a", space="shared")
    r = upload(b, "kk.pdf", b"dari b", space="shared", conflict="replace")
    assert r["Id"] == s["Id"] and r["Owner"] == "Asep" and read(a, s["Id"]) == b"dari b"


def test_bulk_purge_and_activity_filter(aTwo, vDb):
    a, b = aTwo
    iF = folder(a, "Isi")
    v = upload(a, 'nota "asli".pdf', folderId=iF)
    w = upload(a, "Name.pdf", space="shared")
    post(b, "/vault/trash", kind="FILE", id=w["Id"])
    post(a, "/vault/trash", kind="FOLDER", id=iF)
    t = a.get("/api/vault/trash").json()["Data"]
    assert {x["Name"]: x.get("Count") for x in t} == {"Isi": 1, "Name.pdf": None}

    def find(c=a, **p):
        return [(x["Action"], x["Name"]) for x in c.get("/api/vault/activity", params=p).json()["Data"]["Items"]]
    assert find(q='A "ASLI') == [("UPLOADED", v["Name"])] and find(q="name") == [("TRASHED", "Name.pdf"), ("UPLOADED", "Name.pdf")]
    assert find(q=".*") == [] and find(who="other") == [("TRASHED", "Name.pdf")]
    assert all(x[1] == "" for x in find(kind="ACCOUNT")) and find(oldest=True)[0][0] == "REGISTERED"
    assert find(until="2020-01-01") == [] and len(find(since="2020-01-01")) == len(find())
    assert find(c=b, q="Isi") == []
    aAll = [("FOLDER", iF), ("FILE", w["Id"])]
    assert bulk(b, "purge", [("FOLDER", iF)]).status_code == 422
    assert bulk(a, "purge", aAll).json()["Data"] == {"Done": 2, "Errors": []}
    assert a.get("/api/vault/trash").json()["Data"] == [] and vDb[sF].count_documents({}) == 0


def test_log_csv_and_storage_detail(aTwo, monkeypatch):
    from core import objectstore
    a, _ = aTwo
    upload(a, "TM1ProcessError_1_LoadData-10-1.6.log", b"baris")
    v = upload(a, "data.csv", b"a,b")
    upload(a, "x.pdf", b"1234")
    bulk(a, "copy", [("FILE", v["Id"])])
    post(a, "/vault/trash", kind="FILE", id=v["Id"])
    f = a.get("/api/vault/storage").json()["Data"]["Files"]
    assert f["Kinds"] == {"PDF": 4, "IMAGE": 0, "DOC": 8} and (f["Used"], f["Trash"], f["Count"], f["TrashCount"]) == (12, 0, 3, 1)
    assert sum(f["Kinds"].values()) + f["Trash"] == f["Used"]
    assert a.get("/api/vault/storage/status").json()["Data"] == {"Files": True}
    monkeypatch.setattr(objectstore, "presign", lambda *_: "http://127.0.0.1:1/x")
    assert a.get("/api/vault/storage/status").json()["Data"] == {"Files": False}
