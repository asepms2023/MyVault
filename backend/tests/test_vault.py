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


def bulk(c, sWhat, aItems, **v):
    return post(c, f"/vault/bulk/{sWhat}", items=[{"kind": k, "id": i} for k, i in aItems], **v)


def read(c, iId):
    r = c.get(f"/api/vault/files/{iId}").json()["Data"]
    bRaw = urllib.request.urlopen(r["Url"]).read()
    return AESGCM(base64.b64decode(r["Key"])).decrypt(bRaw[:12], bRaw[12:], None)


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
    assert [x["Subject"] for x in aMails[n:]] == ["Penyimpanan simpanaa sudah 92% / simpanaa storage is 92% full"] * 2  # satu per akun, tidak berulang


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
    assert aCalls[-1][1]["lifecycleRules"] == [{"fileNamePrefix": "", "daysFromHidingToDeleting": 1, "daysFromUploadingToHiding": None}]
    assert "kunci-master" not in capsys.readouterr().out
