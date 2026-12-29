import base64
import secrets
import urllib.error
import urllib.request

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from core.database import sCOL_FILES
from tests.test_auth import post
from tests.test_share import make, names, see, setup
from tests.test_vault import aTwo, bulk, put, upload  # noqa: F401

sTEXT = "Hanya untuk lamaran kerja di PT Contoh"


def row(c, s, sName):
    return next(f for f in c.get(f"/api/shares/{s['Id']}").json()["Data"]["Files"] if f["Name"] == sName)


def stamp(c, s, sName, bData):
    """Meniru browser pemilik: ambil isi, buat salinan bertanda, kirim."""
    sPath = f"/shares/{s['Id']}/files/{row(c, s, sName)['Id']}/mark"
    v = c.get("/api" + sPath).json()["Data"]
    m = post(c, sPath, size=len(bData), of=v["Of"], text=v["Text"]).json()["Data"]
    bIv = secrets.token_bytes(12)
    put(m["Url"], bIv + AESGCM(base64.b64decode(m["Key"])).encrypt(bIv, bData, None))
    r = post(c, f"{sPath}/{m['Id']}/complete")
    assert r.status_code == 200, r.text


def got(c, s, sName):
    f = next(x for x in see(c, s["Token"]).json()["Data"]["Files"] if x["Name"] == sName)
    f = c.get(f"/api/open/{s['Token']}/{f['Code']}").json()["Data"]
    bRaw = urllib.request.urlopen(f["Url"]).read()
    return AESGCM(base64.b64decode(f["Key"])).decrypt(bRaw[:12], bRaw[12:], None)



def test_guest_never_gets_the_original(aTwo, fnClient, vDb):  # noqa: F811
    a, _ = aTwo
    iF, v = setup(a)
    s = make(a, [("FOLDER", iF)], marks=[v["ktp"]], mark=f"  {sTEXT}\n")
    hrd = fnClient()
    # belum jadi: tidak terlihat sama sekali, dan kodenya pun ditolak
    sCode = vDb[sCOL_FILES].find_one({"ISHAREID": s["Id"], "VFILENM": "KTP.jpg"})["VLINKCD"]
    assert names(hrd, s["Token"]) == ["CV.pdf", "Sertifikat/TOEFL.pdf"]
    assert hrd.get(f"/api/open/{s['Token']}/{sCode}").status_code == 404
    assert [x["Name"] for x in a.get("/api/shares/marks").json()["Data"]] == ["KTP.jpg"]
    f = row(a, s, "KTP.jpg")
    assert f["Mark"] == sTEXT and not f["MarkReady"]
    stamp(a, s, "KTP.jpg", b"ktp bertanda")
    assert got(hrd, s, "KTP.jpg") == b"ktp bertanda" and a.get("/api/shares/marks").json()["Data"] == []
    # kunci dan alamat file asli tidak pernah ikut terkirim
    vSrc = vDb[sCOL_FILES].find_one({"IFILEID": v["ktp"]})
    assert vSrc["VOBJKEY"] not in see(hrd, s["Token"]).text + hrd.get(f"/api/open/{s['Token']}/{sCode}").text
    # link lain dan file asli tidak terpengaruh
    s2 = make(a, [("FILE", v["ktp"])])
    assert got(hrd, s2, "KTP.jpg") == b"ktp"


def test_mark_off_on_and_text(aTwo, fnClient, vDb):  # noqa: F811
    a, b = aTwo
    iF, v = setup(a)
    s = make(a, [("FILE", v["ktp"])], marks=[v["ktp"]], mark=sTEXT)
    s2 = make(a, [("FILE", v["ktp"])], marks=[v["ktp"]], mark="Untuk PT Lain")
    hrd, f = fnClient(), row(a, s, "KTP.jpg")
    sPath = f"/api/shares/{s['Id']}/files/{f['Id']}/mark"
    stamp(a, s, "KTP.jpg", b"tanda 1")
    stamp(a, s2, "KTP.jpg", b"tanda 2")
    # hanya pemilik link
    assert b.put(sPath, json={"text": ""}).status_code == 404 and b.get(sPath).status_code == 404 and hrd.get(sPath).status_code == 401
    # tulisan diubah: yang lama langsung tidak dipakai
    a.put(sPath, json={"text": "Tulisan baru"})
    assert names(hrd, s["Token"]) == []
    stamp(a, s, "KTP.jpg", b"tanda 1b")
    assert got(hrd, s, "KTP.jpg") == b"tanda 1b" and vDb[sCOL_FILES].count_documents({"VSTATUS": "MARK"}) == 2
    # dilepas di satu link: di sana jadi asli, di link lain tetap bertanda
    r = a.put(sPath, json={"text": ""}).json()["Data"]["Files"][0]
    assert r["Mark"] == "" and got(hrd, s, "KTP.jpg") == b"ktp" and got(hrd, s2, "KTP.jpg") == b"tanda 2"
    a.put(sPath, json={"text": sTEXT})
    assert names(hrd, s["Token"]) == []
    # Word tidak bisa diberi watermark
    d = upload(a, "Surat.docx", b"surat")
    s3 = make(a, [("FILE", d["Id"])], marks=[d["Id"]], mark=sTEXT)
    assert row(a, s3, "Surat.docx")["Mark"] == "" and not row(a, s3, "Surat.docx")["CanMark"]
    assert a.put(f"/api/shares/{s3['Id']}/files/{row(a, s3, 'Surat.docx')['Id']}/mark", json={"text": "x"}).status_code == 422


def test_replaced_deleted_and_purged(aTwo, fnClient, vDb):  # noqa: F811
    a, _ = aTwo
    iF, v = setup(a)
    s, hrd = make(a, [("FILE", v["ktp"])], marks=[v["ktp"]], mark=sTEXT), fnClient()
    sPath = f"/shares/{s['Id']}/files/{row(a, s, 'KTP.jpg')['Id']}/mark"
    vOld = a.get("/api" + sPath).json()["Data"]
    stamp(a, s, "KTP.jpg", b"tanda lama")
    # file diganti: salinan lama tidak dipakai lagi, dan kiriman dari isi lama ditolak
    upload(a, "KTP.jpg", b"ktp baru", folderId=iF, conflict="replace")
    assert names(hrd, s["Token"]) == [] and len(a.get("/api/shares/marks").json()["Data"]) == 1
    assert post(a, sPath, size=5, of=vOld["Of"], text=vOld["Text"]).status_code == 409
    stamp(a, s, "KTP.jpg", b"tanda baru")
    assert got(hrd, s, "KTP.jpg") == b"tanda baru"
    # tidak bisa diselundupkan menjadi berkas biasa, dan tidak muncul di mana pun
    iMark = vDb[sCOL_FILES].find_one({"VSTATUS": "MARK"})["IFILEID"]
    assert post(a, f"/vault/files/{iMark}/complete").status_code == 404 and a.get(f"/api/vault/files/{iMark}").status_code == 404
    assert len(a.get("/api/vault/search?q=KTP").json()["Data"]["Files"]) == 1
    # dihapus: hilang. Hapus permanen: salinan bertanda ikut terhapus dari B2
    sKey = hrd.get(f"/api/open/{s['Token']}/{see(hrd, s['Token']).json()['Data']['Files'][0]['Code']}").json()["Data"]["Url"]
    bulk(a, "trash", [("FILE", v["ktp"])])
    assert names(hrd, s["Token"]) == [] and a.get("/api/shares/marks").json()["Data"] == []
    assert urllib.request.urlopen(sKey).status == 200
    bulk(a, "purge", [("FILE", v["ktp"])])
    try:
        nCode = urllib.request.urlopen(sKey).status
    except urllib.error.HTTPError as vErr:
        nCode = vErr.code
    assert nCode == 404 and vDb[sCOL_FILES].count_documents({"VSTATUS": {"$in": ["MARK", "MARKING"]}}) == 0


def test_link_purge_and_broken_upload(aTwo, vDb):  # noqa: F811
    a, _ = aTwo
    iF, v = setup(a)
    s = make(a, [("FILE", v["ktp"])], marks=[v["ktp"]], mark=sTEXT)
    sPath = f"/shares/{s['Id']}/files/{row(a, s, 'KTP.jpg')['Id']}/mark"
    x = a.get("/api" + sPath).json()["Data"]
    m = post(a, sPath, size=9, of=x["Of"], text=x["Text"]).json()["Data"]
    assert post(a, f"{sPath}/{m['Id']}/complete").status_code == 422  # tidak pernah dikirim
    assert post(a, sPath, size=30_000_000, of=x["Of"], text=x["Text"]).status_code == 422
    stamp(a, s, "KTP.jpg", b"tanda")
    assert vDb[sCOL_FILES].count_documents({"VSTATUS": "MARKING"}) == 0
    post(a, "/vault/trash", kind="SHARE", id=s["Id"])
    assert post(a, "/vault/trash/purge", kind="SHARE", id=s["Id"]).status_code == 200
    assert vDb[sCOL_FILES].count_documents({"ISHAREID": s["Id"]}) == 0
