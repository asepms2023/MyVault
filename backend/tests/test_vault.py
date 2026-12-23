import base64
import secrets
import urllib.error
import urllib.request
from datetime import timedelta

import pytest
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from core.timeutil import now_utc
from tests.test_auth import post, signup

sF, sD = "MYVVAVLT_MSTFILES", "MYVVAVLT_MSTFOLDERS"


def put(pUrl, pData):
    urllib.request.urlopen(urllib.request.Request(pUrl, data=pData, method="PUT")).close()


def upload(c, sName="ijazah.pdf", bData=b"isi rahasia", **vMore):
    r = post(c, "/vault/files", name=sName, size=len(bData), **vMore)
    assert r.status_code == 200, r.text
    v = r.json()["Data"]
    bIv = secrets.token_bytes(12)
    put(v["Url"], bIv + AESGCM(base64.b64decode(v["Key"])).encrypt(bIv, bData, None))
    r = post(c, f"/vault/files/{v['Id']}/complete")
    assert r.status_code == 200, r.text
    return r.json()["Data"]


def folder(c, sName, **v):
    r = post(c, "/vault/folders", name=sName, **v)
    assert r.status_code == 200, r.text
    return r.json()["Data"]["Id"]


def items(c, **v):
    r = c.get("/api/vault/items", params=v)
    assert r.status_code == 200, r.text
    d = r.json()["Data"]
    return sorted([x["Name"] for x in d["Folders"]] + [x["Name"] for x in d["Files"]])


@pytest.fixture()
def aTwo(fnClient, aMails):
    a, b = fnClient(), fnClient()
    signup(a, aMails)
    signup(b, aMails, "asep")
    return a, b


def test_upload_is_encrypted_and_opens(aTwo, vDb):
    a, _ = aTwo
    v = upload(a)
    r = a.get(f"/api/vault/files/{v['Id']}").json()["Data"]
    bRaw = urllib.request.urlopen(r["Url"]).read()
    assert b"rahasia" not in bRaw
    assert AESGCM(base64.b64decode(r["Key"])).decrypt(bRaw[:12], bRaw[12:], None) == b"isi rahasia"
    vDoc = vDb[sF].find_one()
    assert r["Key"] not in str(vDoc) and "ijazah" not in vDoc["VOBJKEY"]
    with pytest.raises(urllib.error.HTTPError):  # tanpa tanda tangan
        urllib.request.urlopen(r["Url"].split("?")[0])
    with pytest.raises(urllib.error.HTTPError):  # tanda tangan GET tidak bisa dipakai menimpa file
        put(r["Url"], b"x")


def test_upload_rules(aTwo, vDb):
    a, b = aTwo
    for sName, nSize, sCode in (("a.exe", 5, "FILE_TYPE"), ("a.svg", 5, "FILE_TYPE"), ("a.html", 5, "FILE_TYPE"),
                                ("a.pdf", 0, "FILE_SIZE"), ("a.pdf", 26 * 1024 * 1024, "FILE_SIZE"), ("  ", 5, "FILE_NAME")):
        assert post(a, "/vault/files", name=sName, size=nSize).json()["Data"]["Code"] == sCode
    v = post(a, "/vault/files", name="a.pdf", size=100).json()["Data"]
    assert post(a, f"/vault/files/{v['Id']}/complete").json()["Data"]["Code"] == "UPLOAD_MISSING"
    put(v["Url"], b"x" * 5000)  # lebih besar dari yang dijanjikan
    assert post(a, f"/vault/files/{v['Id']}/complete").json()["Data"]["Code"] == "UPLOAD_MISSING"
    assert post(b, f"/vault/files/{v['Id']}/complete").status_code == 404
    assert items(a) == []
    post(a, f"/vault/files/{v['Id']}/abort")
    assert vDb[sF].count_documents({}) == 0


def test_private_is_private_everywhere(aTwo):
    a, b = aTwo
    iFolder = folder(a, "Lamaran")
    v = upload(a, folderId=iFolder)
    sLink = a.get("/api/vault/items").json()["Data"]["Folders"][0]["Link"]
    assert a.get(f"/api/vault/links/{sLink}").json()["Data"] == {"Type": "FOLDER", "Id": iFolder}
    assert a.get(f"/api/vault/links/{v['Link']}").json()["Data"]["Type"] == "FILE"
    assert items(b) == [] and items(b, space="shared") == []
    for sPath in (f"/items?folder={iFolder}", f"/files/{v['Id']}", f"/links/{sLink}", f"/links/{v['Link']}"):
        assert b.get(f"/api/vault{sPath}").status_code == 404, sPath
    assert b.get("/api/vault/search?q=ijazah").json()["Data"]["Files"] == []
    assert b.get("/api/vault/tree").json()["Data"] == []
    vMe = {"kind": "FILE", "id": v["Id"]}
    for sPath, vBody in (("/vault/trash", vMe), ("/vault/move", {**vMe, "space": "shared"}), (f"/vault/files/{v['Id']}/downloaded", {}),
                         ("/vault/folders", {"name": "x", "parentId": iFolder}), ("/vault/files", {"name": "x.pdf", "size": 1, "folderId": iFolder})):
        assert post(b, sPath, **vBody).status_code == 404, sPath
    assert b.put(f"/api/vault/files/{v['Id']}", json={"name": "x"}).status_code == 404
    assert b.put(f"/api/vault/folders/{iFolder}", json={"name": "x"}).status_code == 404
    post(a, "/vault/trash", **vMe)
    assert b.get("/api/vault/trash").json()["Data"] == []
    for s in ("restore", "purge"):
        assert post(b, f"/vault/trash/{s}", **vMe).status_code == 404
    assert not any("ijazah" in str(x) for x in b.get("/api/vault/activity").json()["Data"]["Items"])


def test_shared_space(aTwo):
    a, b = aTwo
    iHome = folder(a, "Rumah", space="shared")
    iSub = folder(b, "Listrik", parentId=iHome)
    upload(b, "tagihan.pdf", folderId=iSub)
    assert items(a, folder=iSub) == ["tagihan.pdf"]
    # isi milik orang lain tidak bisa ditarik ke ruang pribadi
    assert post(a, "/vault/move", kind="FOLDER", id=iHome, space="mine").json()["Data"]["Code"] == "MOVE_OTHERS"
    post(a, "/vault/trash", kind="FOLDER", id=iHome)
    aTrash = b.get("/api/vault/trash").json()["Data"]
    assert [(x["Name"], x["By"], x["DaysLeft"]) for x in aTrash] == [("Rumah", "Anti", 30)]
    assert post(b, "/vault/trash/restore", kind="FOLDER", id=iHome).status_code == 200
    assert items(b, folder=iSub) == ["tagihan.pdf"]
    aLog = [(x["Who"], x["Action"], x["Name"]) for x in a.get("/api/vault/activity").json()["Data"]["Items"]]
    assert ("Asep", "UPLOADED", "tagihan.pdf") in aLog and ("Asep", "RESTORED", "Rumah") in aLog


def test_move(aTwo):
    a, b = aTwo
    iA, iB = folder(a, "A"), folder(a, "B")
    iC = folder(a, "C", parentId=iA)
    v = upload(a, folderId=iC)
    for iTarget in (iA, iC):
        assert post(a, "/vault/move", kind="FOLDER", id=iA, folderId=iTarget).json()["Data"]["Code"] == "MOVE_INSIDE"
    assert post(a, "/vault/move", kind="FOLDER", id=iA, folderId=iB).status_code == 200
    assert [x["Name"] for x in a.get(f"/api/vault/files/{v['Id']}").json()["Data"]["Path"]] == ["B", "A", "C"]
    assert post(a, "/vault/move", kind="FOLDER", id=iA, space="shared").status_code == 200
    assert b.get(f"/api/vault/files/{v['Id']}").status_code == 200
    assert post(a, "/vault/move", kind="FOLDER", id=iA, space="mine").status_code == 200
    assert b.get(f"/api/vault/files/{v['Id']}").status_code == 404


def test_trash_groups_and_purge(aTwo, vDb):
    from services.vault import trash_service
    a, _ = aTwo
    iA = folder(a, "A")
    v1, v2 = upload(a, "satu.pdf", folderId=iA), upload(a, "dua.pdf", folderId=iA)
    sObj = vDb[sF].find_one({"IFILEID": v1["Id"]})["VOBJKEY"]
    post(a, "/vault/trash", kind="FILE", id=v1["Id"])      # dihapus sendiri dulu
    post(a, "/vault/trash", kind="FOLDER", id=iA)          # lalu foldernya
    assert [x["Name"] for x in a.get("/api/vault/trash").json()["Data"]] == ["A", "satu.pdf"]
    assert post(a, "/vault/trash/restore", kind="FILE", id=v2["Id"]).status_code == 404  # ikut foldernya
    post(a, "/vault/trash/restore", kind="FILE", id=v1["Id"])
    assert items(a) == ["satu.pdf"]                        # folder asal masih di Sampah -> ke halaman utama
    assert post(a, "/vault/trash/purge", kind="FOLDER", id=iA).status_code == 200
    assert vDb[sD].count_documents({}) == 0 and vDb[sF].count_documents({}) == 1
    # 30 hari
    post(a, "/vault/trash", kind="FILE", id=v1["Id"])
    vDb[sF].update_one({}, {"$set": {"DTRASHED": now_utc() - timedelta(days=29)}})
    assert trash_service.purge_expired(vDb) == 0
    vDb[sF].update_one({}, {"$set": {"DTRASHED": now_utc() - timedelta(days=31)}})
    assert trash_service.purge_expired(vDb) == 1
    from core.objectstore import object_size
    assert object_size(sObj) is None


def test_shared_object_survives_and_storage_down(aTwo, vDb, monkeypatch):
    from core import objectstore
    a, _ = aTwo
    v = upload(a)
    vDoc = vDb[sF].find_one({}, {"_id": 0})
    vDb[sF].insert_one({**vDoc, "IFILEID": 999, "VLINKCD": "salinan"})
    post(a, "/vault/trash", kind="FILE", id=v["Id"])
    assert post(a, "/vault/trash/purge", kind="FILE", id=v["Id"]).status_code == 200
    assert objectstore.object_size(vDoc["VOBJKEY"]) == 11 + 28       # masih dipakai salinan
    post(a, "/vault/trash", kind="FILE", id=999)
    monkeypatch.setattr(objectstore, "delete_object", lambda s: False)
    assert post(a, "/vault/trash/purge", kind="FILE", id=999).status_code == 503
    assert len(a.get("/api/vault/trash").json()["Data"]) == 1        # tidak hilang diam-diam


def test_search_edit_storage(aTwo, vDb, aMails, monkeypatch):
    from services.vault import housekeeping, storage_service
    a, _ = aTwo
    iA = folder(a, "Dokumen (asli)")
    v = upload(a, "Ijazah S1.pdf", folderId=iA)
    upload(a, "foto.jpg")
    r = a.put(f"/api/vault/files/{v['Id']}", json={"name": "Ijazah Unindra", "note": "nomor 123", "sensitive": True}).json()["Data"]
    assert r["Name"] == "Ijazah Unindra.pdf" and r["Sensitive"]

    def find(**p):
        d = a.get("/api/vault/search", params=p).json()["Data"]
        return [x["Name"] for x in d["Folders"] + d["Files"]]
    assert find(q="UNINDRA") == find(q="nomor 123") == find(sensitive=True) == find(kind="PDF") == ["Ijazah Unindra.pdf"]
    assert find(q="(asli)") == ["Dokumen (asli)"] and find(q=".*") == []
    sToday = now_utc().astimezone().date().isoformat()
    assert len(find(since="2020-01-01")) == 3 and find(until="2020-01-01") == [] and sToday
    u = a.get("/api/vault/storage").json()["Data"]
    assert u["Files"]["Used"] == 22 and u["Files"]["Count"] == 2 and u["Database"]["Used"] > 0
    monkeypatch.setattr(storage_service, "nB2_LIMIT", 24)
    assert post(a, "/vault/files", name="x.pdf", size=5).json()["Data"]["Code"] == "STORAGE_FULL"
    monkeypatch.setattr(housekeeping, "send_mail", lambda *x: aMails.append({"Subject": x[1]}))
    n = len(aMails)
    housekeeping.run(vDb)
    housekeeping.run(vDb)
    assert [x["Subject"] for x in aMails[n:]] == ["Penyimpanan MyVault sudah 92%"] * 2  # satu per akun, tidak berulang


def test_changed_master_key_is_refused(aTwo, monkeypatch):
    from core.settings import get_settings
    a, _ = aTwo
    v = upload(a)
    monkeypatch.setattr(get_settings(), "MASTER_KEY", base64.b64encode(b"z" * 32).decode())
    assert post(a, "/vault/files", name="b.pdf", size=5).json()["Data"]["Code"] == "MASTER_CHANGED"
    assert a.get(f"/api/vault/files/{v['Id']}").json()["Data"]["Code"] == "MASTER_CHANGED"


def test_cors_script(monkeypatch, capsys):
    import urllib.error

    from scripts import setup_cors
    aCalls = []

    def fake(pUrl, pToken, pBody):
        aCalls.append((pUrl.rsplit("/", 1)[1], pBody))
        if pUrl.endswith("authorize_account"):
            return {"apiUrl": "https://api", "authorizationToken": "t", "accountId": "a"}
        if pUrl.endswith("list_buckets"):
            return {"buckets": [{"bucketId": "b", "corsRules": [{"corsRuleName": "myvault-web", "allowedOrigins": ["https://lama"]}]}]}
        if len([1 for x in aCalls if x[0] == "b2_update_bucket"]) == 1:
            raise urllib.error.HTTPError(pUrl, 401, "x", {}, __import__("io").BytesIO(b"{}"))
        return {}
    monkeypatch.setattr(setup_cors, "_post", fake)
    monkeypatch.setattr("builtins.input", lambda *_: "id")
    monkeypatch.setattr("getpass.getpass", lambda *_: "kunci-master")
    monkeypatch.setattr("sys.argv", ["x", "https://myvault.vercel.app/"])
    assert setup_cors.main() == 0
    assert aCalls[-1][1]["corsRules"][0]["allowedOrigins"] == ["http://localhost:5190", "https://myvault.vercel.app", "https://lama"]
    assert "kunci-master" not in capsys.readouterr().out


def bulk(c, sWhat, aItems, **v):
    return post(c, f"/vault/bulk/{sWhat}", items=[{"kind": k, "id": i} for k, i in aItems], **v)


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


def read(c, iId):
    r = c.get(f"/api/vault/files/{iId}").json()["Data"]
    bRaw = urllib.request.urlopen(r["Url"]).read()
    return AESGCM(base64.b64decode(r["Key"])).decrypt(bRaw[:12], bRaw[12:], None)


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
