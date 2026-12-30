import base64
import urllib.error
import urllib.request

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from core.database import sCOL_FILES
from tests.test_auth import post
from tests.test_share import make, names, see, setup
from tests.test_vault import aTwo, bulk, read, upload  # noqa: F401


# =========================
# FILE ASLI DIHAPUS: langsung tidak bisa dibuka penerima
# =========================
def gone(c, sToken, sCode):
    return c.get(f"/api/open/{sToken}/{sCode}").status_code, post(c, f"/open/{sToken}/downloaded", code=sCode).status_code


def test_deleted_file_leaves_links(aTwo, fnClient, vDb):  # noqa: F811
    a, _ = aTwo
    iF, v = setup(a)
    s, s2 = make(a, [("FOLDER", iF)]), make(a, [("FILE", v["cv"])])
    hrd = fnClient()
    vCode = {f["Name"]: f["Code"] for f in see(hrd, s["Token"]).json()["Data"]["Files"]}
    assert len(vCode) == 3
    r = bulk(a, "trash", [("FILE", v["cv"]), ("FILE", v["ktp"])]).json()["Data"]
    assert r["Done"] == 2 and r["Links"] == [s["Id"], s2["Id"]]
    assert names(hrd, s["Token"]) == ["Sertifikat/TOEFL.pdf"] and names(hrd, s2["Token"]) == []
    assert gone(hrd, s["Token"], vCode["KTP.jpg"]) == (404, 404)
    # pemilik melihat alasannya; mencentang lagi tidak membuka file yang sudah dihapus
    vFile = next(f for f in a.get(f"/api/shares/{s['Id']}").json()["Data"]["Files"] if f["Name"] == "KTP.jpg")
    assert vFile["Deleted"] and not vFile["Shown"] and vFile["Ticked"]
    a.put(f"/api/shares/{s['Id']}/files/{vFile['Id']}", json={"name": "KTP.jpg", "shown": True})
    assert gone(hrd, s["Token"], vCode["KTP.jpg"]) == (404, 404)
    assert [x["Shown"] for x in a.get("/api/shares").json()["Data"]] == [0, 1]
    # dipulihkan: kembali di link yang sama
    bulk(a, "restore", [("FILE", v["ktp"])])
    assert names(hrd, s["Token"]) == ["KTP.jpg", "Sertifikat/TOEFL.pdf"]
    # folder dihapus: semua isinya ikut, termasuk subfolder
    assert post(a, "/vault/trash", kind="FOLDER", id=iF).json()["Data"]["Links"] == [s["Id"]]
    assert names(hrd, s["Token"]) == [] and gone(hrd, s["Token"], vCode["TOEFL.pdf"]) == (404, 404)


def test_purge_removes_shared_copy_from_b2(aTwo, fnClient, vDb):  # noqa: F811
    a, _ = aTwo
    iF, v = setup(a)
    s = make(a, [("FOLDER", iF)])
    f = see(fnClient(), s["Token"]).json()["Data"]["Files"][0]
    sUrl = fnClient().get(f"/api/open/{s['Token']}/{f['Code']}").json()["Data"]["Url"]
    assert urllib.request.urlopen(sUrl).status == 200
    post(a, "/vault/trash", kind="FILE", id=v["cv"])
    assert post(a, "/vault/trash/purge", kind="FILE", id=v["cv"]).status_code == 200
    try:
        nCode = urllib.request.urlopen(sUrl).status
    except urllib.error.HTTPError as vErr:
        nCode = vErr.code
    assert nCode == 404 and vDb[sCOL_FILES].count_documents({"VFILENM": "CV.pdf"}) == 0


def test_old_links_and_copies(aTwo, fnClient, vDb):  # noqa: F811
    """Link lama (tanpa ISRCID) juga ikut aturan. Salinan lain di Berkas tidak membuat file yang dihapus tetap terbuka."""
    a, _ = aTwo
    iF, v = setup(a)
    s, s2 = make(a, [("FILE", v["cv"])]), make(a, [("FILE", v["ktp"])])
    vDb[sCOL_FILES].update_many({"ISHAREID": s["Id"]}, {"$unset": {"ISRCID": ""}})
    assert bulk(a, "copy", [("FILE", v["ktp"])], folderId=None).status_code == 200
    bulk(a, "trash", [("FILE", v["cv"]), ("FILE", v["ktp"])])
    assert names(fnClient(), s["Token"]) == [] and names(fnClient(), s2["Token"]) == []
    # hapus permanen: salinan di link hilang, salinan lain di Berkas tetap bisa dibuka
    bulk(a, "purge", [("FILE", v["ktp"])])
    iCopy = next(f["Id"] for f in a.get("/api/vault/items").json()["Data"]["Files"] if f["Name"] == "KTP.jpg")
    assert read(a, iCopy) == b"ktp"


# =========================
# FILE ASLI DIGANTI: link ikut versi baru
# =========================
def seen(c, sToken, sName):
    f = next(x for x in see(c, sToken).json()["Data"]["Files"] if x["Name"] == sName)
    f = c.get(f"/api/open/{sToken}/{f['Code']}").json()["Data"]
    bRaw = urllib.request.urlopen(f["Url"]).read()
    return AESGCM(base64.b64decode(f["Key"])).decrypt(bRaw[:12], bRaw[12:], None)


def test_replaced_file_updates_links(aTwo, fnClient, vDb):  # noqa: F811
    a, _ = aTwo
    iF, v = setup(a)
    s, hidden, old = make(a, [("FOLDER", iF)]), make(a, [("FOLDER", iF)], hidden=[v["cv"]]), make(a, [("FILE", v["cv"])])
    vDb[sCOL_FILES].update_many({"ISHAREID": old["Id"]}, {"$unset": {"ISRCID": ""}})  # link sebelum pembaruan 26
    vNames = {x["Name"]: x["Links"] for x in a.get(f"/api/vault/names?folder={iF}").json()["Data"]["Files"]}
    assert vNames == {"CV.pdf": 2, "KTP.jpg": 2}  # yang disembunyikan tidak dihitung
    hrd = fnClient()
    # 1. unggah dengan nama sama
    upload(a, "CV.pdf", b"cv baru", folderId=iF, conflict="replace")
    assert seen(hrd, s["Token"], "CV.pdf") == seen(hrd, old["Token"], "CV.pdf") == b"cv baru" and "CV.pdf" not in names(hrd, hidden["Token"])
    # versi lama dihapus permanen: link tidak terpengaruh, isi lama benar-benar hilang
    t = a.get("/api/vault/trash").json()["Data"]
    assert len(t) == 1 and post(a, "/vault/trash/purge", kind="FILE", id=t[0]["Id"]).status_code == 200
    assert seen(hrd, s["Token"], "CV.pdf") == b"cv baru"
    # 2. disalin lalu mengganti
    n = upload(a, "CV.pdf", b"cv salin")["Id"]
    post(a, "/vault/bulk/copy", items=[{"kind": "FILE", "id": n, "conflict": "replace"}], folderId=iF)
    assert seen(hrd, s["Token"], "CV.pdf") == b"cv salin" and read(a, v["cv"]) == b"cv salin"
    # 3. dipindah lalu mengganti: link mengikuti file yang masuk
    n = upload(a, "CV.pdf", b"cv pindah", conflict="replace")["Id"]
    post(a, "/vault/bulk/move", items=[{"kind": "FILE", "id": n, "conflict": "replace"}], folderId=iF)
    assert seen(hrd, s["Token"], "CV.pdf") == b"cv pindah"
    # setelah itu dihapus: tetap hilang dari link
    assert post(a, "/vault/trash", kind="FILE", id=n).json()["Data"]["Links"] == [s["Id"], old["Id"]]
    assert "CV.pdf" not in names(hrd, s["Token"]) and names(hrd, old["Token"]) == []


def test_notice_remove_all_in_tab(aTwo, vDb):  # noqa: F811
    """"Pilih semua" menghapus seluruh isi tab, tetapi bukan milik orang lain dan bukan yang baru masuk."""
    from services.notice import notice_service
    a, b = aTwo
    for i in range(5):
        notice_service.notify(vDb, 1, "STORAGE", f"{i}%")
    notice_service.notify(vDb, 2, "STORAGE", "asep")
    get = lambda c, s="all": c.get(f"/api/notices?tab={s}&size=2").json()["Data"]  # noqa: E731
    v = get(a)
    post(a, "/notices/mark", ids=[x["Id"] for x in v["Items"]])
    nTop = v["Top"]
    notice_service.notify(vDb, 1, "STORAGE", "baru masuk")
    assert post(a, "/notices/remove", tab="read", upTo=nTop).json()["Data"]["Done"] == 2
    assert post(b, "/notices/remove", tab="all", upTo=nTop).json()["Data"]["Done"] == 0  # milik b bernomor lebih baru dari nTop
    assert post(a, "/notices/remove", tab="all", upTo=nTop).json()["Data"]["Done"] == 3
    assert [x["Name"] for x in get(a)["Items"]] == ["baru masuk"] and get(b)["Counts"]["all"] == 1
    assert post(a, "/notices/remove").json()["Data"]["Done"] == 0  # permintaan kosong tidak menghapus apa pun
    assert post(a, "/notices/remove", tab="semua", upTo=9).status_code == 422
