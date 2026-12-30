import base64
import urllib.request
import re
from datetime import timedelta

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from core import mailer
from core.database import sCOL_FILES, sCOL_SHARES
from core.timeutil import now_utc
from tests.test_auth import post
from tests.test_vault import aTwo, bulk, folder, items, read, upload  # noqa: F401


def make(c, aItems, **v):
    vBody = {"type": "JOB", "name": "Nama Contoh", "company": "PT Contoh", "days": 14, **v}
    r = post(c, "/shares", items=[{"kind": k, "id": i} for k, i in aItems], **vBody)
    assert r.status_code == 200, r.text
    return r.json()["Data"]


def see(c, sToken):
    return c.get(f"/api/open/{sToken}")


def names(c, sToken):
    return [f"{f['Path']}/{f['Name']}".strip("/") for f in see(c, sToken).json()["Data"]["Files"]]


def expire(vDb, iId, nHours=1):
    vDb[sCOL_SHARES].update_one({"ISHAREID": iId}, {"$set": {"DEXPIRES": now_utc() - timedelta(hours=nHours)}})


def setup(a):
    iF = folder(a, "Lamaran")
    iS = folder(a, "Sertifikat", parentId=iF)
    v = {"cv": upload(a, "CV.pdf", b"cv lama", folderId=iF)["Id"], "ktp": upload(a, "KTP.jpg", b"ktp", folderId=iF)["Id"],
         "s": upload(a, "TOEFL.pdf", b"toefl", folderId=iS)["Id"]}
    a.put(f"/api/vault/files/{v['ktp']}", json={"name": "KTP", "note": "rahasia keluarga", "sensitive": True})
    return iF, v


def test_share_and_visibility(aTwo, fnClient, vDb):  # noqa: F811
    a, b = aTwo
    iF, v = setup(a)
    r = post(a, "/shares/preview", items=[{"kind": "FOLDER", "id": iF}]).json()["Data"]
    assert [(x["Path"], x["Name"], x["Sensitive"]) for x in r] == [("", "CV.pdf", False), ("", "KTP.jpg", True), ("Sertifikat", "TOEFL.pdf", False)]
    s = make(a, [("FOLDER", iF)], hidden=[v["ktp"]])
    assert s["Title"] == "Nama Contoh - PT Contoh" and s["State"] == "ACTIVE"
    hrd = fnClient()
    assert names(hrd, s["Token"]) == ["CV.pdf", "Sertifikat/TOEFL.pdf"]
    # tidak ada yang bocor: nama file tersembunyi, catatan, nomor file, akun
    sRaw = see(hrd, s["Token"]).text
    assert not any(x in sRaw for x in ("KTP", "rahasia", "Note", "Sensitive", "example.com", '"Id"'))
    # buka isi
    vFile = see(hrd, s["Token"]).json()["Data"]["Files"][0]
    f = hrd.get(f"/api/open/{s['Token']}/{vFile['Code']}").json()["Data"]
    bRaw = urllib.request.urlopen(f["Url"]).read()
    assert AESGCM(base64.b64decode(f["Key"])).decrypt(bRaw[:12], bRaw[12:], None) == b"cv lama"
    # file tersembunyi tidak bisa dibuka walau kodenya diketahui, lalu dicentang -> langsung muncul di link yang sama
    k = next(x for x in s["Files"] if x["Name"] == "KTP.jpg")
    assert not k["Shown"] and hrd.get(f"/api/open/{s['Token']}/{k['Link']}").status_code == 404
    a.put(f"/api/shares/{s['Id']}/files/{k['Id']}", json={"shown": True, "name": "KTP.jpg"})
    assert "KTP.jpg" in names(hrd, s["Token"]) and hrd.get(f"/api/open/{s['Token']}/{k['Link']}").status_code == 200
    # salinan tidak muncul di mana pun selain menu Dibagikan
    assert items(a) == ["Lamaran"] and [x["Name"] for x in a.get("/api/vault/search", params={"q": "CV"}).json()["Data"]["Files"]] == ["CV.pdf"]
    assert a.get(f"/api/vault/files/{k['Id']}").status_code == 404
    assert a.get("/api/vault/storage").json()["Data"]["Files"]["Used"] == 15
    # akun lain dan orang tanpa akun tidak bisa mengelola
    for c in (b, hrd):
        assert c.get(f"/api/shares/{s['Id']}").status_code in (401, 404)
        assert post(c, f"/shares/{s['Id']}/days", days=30).status_code in (401, 404)
        assert post(c, "/vault/trash", kind="SHARE", id=s["Id"]).status_code in (401, 404)
    assert b.get("/api/shares").json()["Data"] == [] and see(hrd, "salah").status_code == 404
    assert post(b, "/shares/preview", items=[{"kind": "FOLDER", "id": iF}]).status_code == 404
    # dibuka dihitung sekali per kunjungan; pemilik tidak dihitung
    see(a, s["Token"])
    d = a.get(f"/api/shares/{s['Id']}").json()["Data"]
    assert d["Opened"] == 1 and next(x for x in d["Files"] if x["Name"] == "CV.pdf")["Views"] == 1
    assert "VTOKENENC" in vDb[sCOL_SHARES].find_one({}) and s["Token"] not in str(vDb[sCOL_SHARES].find_one({}))


def test_copy_is_independent(aTwo, fnClient, vDb):  # noqa: F811
    a, _ = aTwo
    iF, v = setup(a)
    s, hrd = make(a, [("FOLDER", iF)]), fnClient()
    # aslinya diganti isinya: link ikut versi baru
    upload(a, "CV.pdf", b"cv baru", folderId=iF, conflict="replace")

    def content(sName):
        c = next(x["Code"] for x in see(hrd, s["Token"]).json()["Data"]["Files"] if x["Name"] == sName)
        f = hrd.get(f"/api/open/{s['Token']}/{c}").json()["Data"]
        bRaw = urllib.request.urlopen(f["Url"]).read()
        return AESGCM(base64.b64decode(f["Key"])).decrypt(bRaw[:12], bRaw[12:], None)
    assert content("CV.pdf") == b"cv baru"
    # ganti nama & hapus di link tidak menyentuh asli; menambah file bernama sama = memperbarui
    n = upload(a, "CV.pdf", b"cv final")
    r = post(a, f"/shares/{s['Id']}/files", items=[{"kind": "FILE", "id": n["Id"]}]).json()["Data"]
    assert [x["Name"] for x in r["Files"]].count("CV.pdf") == 1 and content("CV.pdf") == b"cv final"
    k = next(x for x in r["Files"] if x["Name"] == "KTP.jpg")
    assert post(a, f"/shares/{s['Id']}/files/{k['Id']}/remove").status_code == 200 and "KTP.jpg" not in names(hrd, s["Token"])
    c = next(x for x in r["Files"] if x["Name"] == "CV.pdf")
    a.put(f"/api/shares/{s['Id']}/files/{c['Id']}", json={"shown": True, "name": "CV Anti"})
    assert "CV Anti.pdf" in names(hrd, s["Token"]) and items(a) == ["CV.pdf", "Lamaran"] and read(a, n["Id"]) == b"cv final"


def test_expiry_request_approve(aTwo, fnClient, vDb, aMails, monkeypatch):  # noqa: F811
    from services.vault import housekeeping
    a, b = aTwo
    v = upload(a, "CV.pdf")
    s, hrd = make(a, [("FILE", v["Id"])]), fnClient()
    sCode = see(hrd, s["Token"]).json()["Data"]["Files"][0]["Code"]
    assert post(hrd, f"/open/{s['Token']}/ask").status_code == 409  # belum berakhir
    expire(vDb, s["Id"])
    assert hrd.get(f"/api/open/{s['Token']}/{sCode}").status_code == 410
    assert see(hrd, s["Token"]).json()["Data"] == {"State": "ENDED", "Ask": "CAN", "Accent": None}
    t = a.get("/api/vault/trash").json()["Data"]
    assert t[0]["Type"] == "SHARE" and t[0]["Ended"] and b.get("/api/vault/trash").json()["Data"] == []
    assert post(a, "/vault/trash/restore", kind="SHARE", id=s["Id"]).json()["Data"]["Code"] == "SHARE_ENDED"
    # satu klik, satu permintaan
    n = len(aMails)
    assert post(hrd, f"/open/{s['Token']}/ask", email="bukan email").status_code == 422
    assert post(hrd, f"/open/{s['Token']}/ask", email="hrd@contoh.co.id").status_code == 200
    assert post(hrd, f"/open/{s['Token']}/ask").status_code == 409 and see(hrd, s["Token"]).json()["Data"]["Ask"] == "SENT"
    assert len(aMails) == n + 1 and aMails[-1]["To"] == "anti@example.com" and s["Token"] not in aMails[-1]["Text"]
    assert a.get("/api/shares/pending").json()["Data"]["Count"] == 1 and b.get("/api/shares/pending").json()["Data"]["Count"] == 0
    # disetujui: link yang sama hidup lagi, peminta dikabari
    assert post(a, f"/shares/{s['Id']}/days", days=7).json()["Data"]["Token"] == s["Token"]
    assert aMails[-1]["To"] == "hrd@contoh.co.id" and f"/s/{s['Token']}" in aMails[-1]["Text"]
    assert hrd.get(f"/api/open/{s['Token']}/{sCode}").status_code == 200 and a.get("/api/shares/pending").json()["Data"]["Count"] == 0
    # ditolak: tidak bisa meminta lagi
    expire(vDb, s["Id"])
    post(hrd, f"/open/{s['Token']}/ask")
    assert post(b, f"/shares/{s['Id']}/reject").status_code == 404 and post(a, f"/shares/{s['Id']}/reject").status_code == 200
    assert see(hrd, s["Token"]).json()["Data"]["Ask"] == "NO"
    # 30 hari kemudian: semuanya hilang dari database, file asli di Berkas tetap ada
    vDb[sCOL_SHARES].update_one({"ISHAREID": s["Id"]}, {"$set": {"DTRASHED": now_utc() - timedelta(days=31)}})
    housekeeping.run(vDb)
    assert see(hrd, s["Token"]).status_code == 404 and vDb[sCOL_FILES].count_documents({"VSTATUS": "SHARE"}) == 0
    assert a.get("/api/shares").json()["Data"] == [] and vDb[sCOL_SHARES].count_documents({}) == 0 and read(a, v["Id"]) == b"isi rahasia"


def test_delete_restore_and_reminders(aTwo, fnClient, vDb, aMails):  # noqa: F811
    from services.share import reminders
    a, _ = aTwo
    v = upload(a, "CV.pdf")
    s, hrd = make(a, [("FILE", v["Id"])], days=None, type="OTHER", company=""), fnClient()
    assert s["Title"] == "Nama Contoh" and s["Expires"] is None
    bulk(a, "trash", [("FILE", v["Id"])])
    assert post(a, "/vault/trash", kind="SHARE", id=s["Id"]).status_code == 200
    assert see(hrd, s["Token"]).json()["Data"] == {"State": "ENDED", "Ask": "NO", "Accent": None} and post(hrd, f"/open/{s['Token']}/ask").status_code == 409
    assert post(a, f"/shares/{s['Id']}/days", days=3).json()["Data"]["Code"] == "SHARE_DELETED"
    r = post(a, "/vault/bulk/restore", items=[{"kind": "SHARE", "id": s["Id"]}, {"kind": "FILE", "id": v["Id"]}])
    assert r.json()["Data"] == {"Done": 2, "Errors": []} and names(hrd, s["Token"]) == ["CV.pdf"]
    # pengingat: tanpa batas mati secara bawaan
    vDb[sCOL_SHARES].update_one({"ISHAREID": s["Id"]}, {"$set": {"DLASTMAIL": now_utc() - timedelta(days=31)}})
    n = len(aMails)
    reminders.run(vDb)
    assert len(aMails) == n
    m = a.put("/api/account/mails", json={"mail": "SHARELONG", "on": True}).json()["Data"]["Mails"]
    assert m["SHARELONG"] and m["SHAREREQ"] and m["SHAREEND"]
    reminders.run(vDb)
    reminders.run(vDb)
    assert len(aMails) == n + 1 and "Nama Contoh" in aMails[-1]["Text"]
    # sehari sebelum berakhir, sekali
    q = make(a, [("FILE", v["Id"])], days=3)
    reminders.run(vDb)
    assert len(aMails) == n + 1
    vDb[sCOL_SHARES].update_one({"ISHAREID": q["Id"]}, {"$set": {"DEXPIRES": now_utc() + timedelta(hours=20)}})
    reminders.run(vDb)
    reminders.run(vDb)
    assert len(aMails) == n + 2 and "PT Contoh" in aMails[-1]["Subject"]
    assert mailer


def test_share_input_rules(aTwo):  # noqa: F811
    a, _ = aTwo
    v = upload(a, "CV.pdf")
    vBase = {"type": "JOB", "name": "A", "company": "B", "days": 14, "items": [{"kind": "FILE", "id": v["Id"]}]}
    for vChange, sCode in (({"company": " "}, "SHARE_NAME"), ({"days": 0}, "SHARE_DAYS"), ({"days": 999}, "SHARE_DAYS"),
                           ({"hidden": [v["Id"]]}, "SHARE_NONE"), ({"items": [{"kind": "FOLDER", "id": folder(a, "Kosong")}]}, "SHARE_EMPTY")):
        assert post(a, "/shares", **{**vBase, **vChange}).json()["Data"]["Code"] == sCode, sCode
    iX, iY = folder(a, "X"), folder(a, "Y")
    i1, i2 = upload(a, "sama.pdf", folderId=iX)["Id"], upload(a, "sama.pdf", folderId=iY)["Id"]
    assert [f["Name"] for f in make(a, [("FILE", i1), ("FILE", i2)])["Files"]] == ["sama (1).pdf", "sama.pdf"]
    assert [f["Path"] for f in make(a, [("FOLDER", iX), ("FOLDER", iY)])["Files"]] == ["X", "Y"]


def notes(c, **p):
    return c.get("/api/notices", params=p).json()["Data"]


def kinds(c):
    return [(x["Kind"], x["Count"]) for x in notes(c)["Items"]]


def test_notices(aTwo, fnClient, vDb):  # noqa: F811
    a, b = aTwo

    def count(c):
        return c.get("/api/notices/count").json()["Data"]
    v = upload(a, "CV.pdf")
    s, hrd = make(a, [("FILE", v["Id"])]), fnClient()

    def later():
        vDb[sCOL_SHARES].update_one({}, {"$set": {"DLASTOPEN": now_utc() - timedelta(minutes=30)}})
    see(a, s["Token"])  # pemilik sendiri tidak memicu
    assert kinds(a) == []
    see(hrd, s["Token"])
    see(hrd, s["Token"])  # kunjungan yang sama
    assert kinds(a) == [("SHARE_FIRST", 1)]
    for _ in range(3):
        later()
        see(hrd, s["Token"])
    assert kinds(a) == [("SHARE_FIRST", 1)]  # cukup sekali, kunjungan berikutnya hanya dihitung
    assert a.get(f"/api/shares/{s['Id']}").json()["Data"]["Opened"] == 4
    # unduh: satu file, lalu semuanya; pemilik tidak dihitung
    sCode = see(hrd, s["Token"]).json()["Data"]["Files"][0]["Code"]
    post(a, f"/open/{s['Token']}/downloaded", code=sCode)
    assert post(hrd, f"/open/{s['Token']}/downloaded", code=sCode).status_code == 200
    vN = notes(a)["Items"][0]
    assert (vN["Kind"], vN["Item"], vN["Count"]) == ("SHARE_DOWNLOADED", "CV.pdf", 1)
    post(hrd, f"/open/{s['Token']}/downloaded")
    assert kinds(a)[:2] == [("SHARE_DOWNLOADED", 1)] * 2 and notes(a)["Items"][0]["Item"] == ""  # file berbeda = baris sendiri
    post(hrd, f"/open/{s['Token']}/downloaded", code=sCode)  # file yang sama lagi = hitungannya bertambah
    assert [(v["Item"], v["Count"]) for v in notes(a)["Items"][:2]] == [("CV.pdf", 2), ("", 1)]
    assert a.get(f"/api/shares/{s['Id']}").json()["Data"]["Files"][0]["Downloads"] == 3
    assert post(hrd, f"/open/{s['Token']}/downloaded", code="ngawur").status_code == 404
    # akhiri sekarang -> penerima boleh meminta
    assert post(b, f"/shares/{s['Id']}/end").status_code == 404
    assert post(a, f"/shares/{s['Id']}/end").json()["Data"]["State"] == "ENDED"
    assert see(hrd, s["Token"]).json()["Data"]["Ask"] == "CAN" and post(hrd, f"/open/{s['Token']}/downloaded").status_code == 410
    post(hrd, f"/open/{s['Token']}/ask")
    assert kinds(a)[0][0] == "SHARE_ASKED" and count(a) == {"Unread": 4, "Requests": 1} and count(b)["Unread"] == 0
    # akun lain menghapus berkas bersama: beruntun menjadi satu, dengan nama pelakunya
    bulk(b, "trash", [("FILE", upload(a, f"{i}.pdf", space="shared")["Id"]) for i in range(3)])
    vN = notes(a)["Items"][0]
    assert (vN["Kind"], vN["Name"], vN["By"], vN["Count"]) == ("PARTNER_TRASHED", "2.pdf", "Asep", 3) and kinds(b) == []


def test_notice_pages_and_delete(aTwo, vDb, monkeypatch):  # noqa: F811
    from services.notice import notice_service
    from services.vault import housekeeping
    a, b = aTwo
    for i in range(7):
        notice_service.notify(vDb, 1, "STORAGE", f"{i}%")
    d = notes(a, page=1, size=3)
    assert [x["Name"] for x in d["Items"]] == ["6%", "5%", "4%"] and (d["Page"], d["Pages"], d["Counts"]["all"]) == (1, 3, 7)
    assert [x["Name"] for x in notes(a, page=3, size=3)["Items"]] == ["0%"] and notes(a, page=99, size=3)["Page"] == 3
    i1 = d["Items"][0]["Id"]
    post(b, "/notices/mark", ids=[i1])
    post(b, "/notices/remove", ids=[i1])
    post(b, "/notices/remove", old=True)
    assert notes(a)["Counts"] == {"all": 7, "new": 7, "read": 0, "old": 0}
    post(a, "/notices/mark", ids=[i1])
    assert [x["Id"] for x in notes(a, tab="read")["Items"]] == [i1] and notes(a, tab="new")["Counts"]["new"] == 6
    assert post(a, "/notices/remove", ids=[i1]).json()["Data"]["Done"] == 1
    # sebelum bulan ini: manual; lebih dari 30 hari: otomatis
    from core.database import sCOL_NOTICES
    dMonth = now_utc() - timedelta(days=10)  # tetap, supaya hasilnya sama di tanggal berapa pun tes dijalankan
    monkeypatch.setattr(notice_service, "_month_start", lambda: dMonth)
    vDb[sCOL_NOTICES].update_one({"VNAME": "0%"}, {"$set": {"DCREATED": dMonth - timedelta(minutes=1)}})
    vDb[sCOL_NOTICES].update_one({"VNAME": "1%"}, {"$set": {"DCREATED": now_utc() - timedelta(days=31)}})
    assert notes(a)["Counts"]["old"] == 2
    housekeeping.run(vDb)
    assert notes(a)["Counts"]["old"] == 1
    assert post(a, "/notices/remove", old=True).json()["Data"]["Done"] == 1 and notes(a)["Counts"]["all"] == 4


def test_recipient_colour(aTwo, fnClient):  # noqa: F811
    a, _ = aTwo
    s, hrd = make(a, [("FILE", upload(a, "CV.pdf")["Id"])]), fnClient()

    def color():
        return see(hrd, s["Token"]).json()["Data"]["Accent"]
    assert color() is None
    a.put("/api/account/preferences", json={"theme": "DARK", "lang": "EN", "accent": "#0066cc"})
    assert color() == "#0066CC"
    assert a.put("/api/account/share-color", json={"on": False}).json()["Data"]["ShareColor"] is False and color() is None


# =========================
# KEAMANAN: penerima mencoba SEMUA alamat API. Endpoint baru otomatis ikut diuji.
# =========================
aPUBLIC = {"/api/health", "/api/auth/status", "/api/auth/register", "/api/auth/register/verify", "/api/auth/register/resend", "/api/auth/login",
           "/api/auth/unlock", "/api/auth/passkey/unlock", "/api/auth/passkey/unlock-options", "/api/auth/lock", "/api/auth/logout", "/api/auth/forgot", "/api/auth/forgot/verify", "/api/auth/forgot/reset",
           "/api/open/{sToken}", "/api/open/{sToken}/{sCode}", "/api/open/{sToken}/ask", "/api/open/{sToken}/downloaded"}


def test_recipient_can_only_read_and_download(aTwo, fnClient, vDb):  # noqa: F811
    from app import app
    a, _ = aTwo
    v = upload(a, "CV.pdf")
    s, hrd = make(a, [("FILE", v["Id"])]), fnClient()
    see(hrd, s["Token"])
    aTried, aOpen = 0, set()
    for sPath, vMethods in app.openapi()["paths"].items() if app.openapi_url else _paths(app):
        for sMethod in vMethods:
            sUrl = sPath
            for sName in ("sToken", "sCode"):
                sUrl = sUrl.replace("{" + sName + "}", s["Token"])

            sUrl = re.sub(r"\{\w+\}", str(v["Id"]), sUrl)
            r = hrd.request(sMethod.upper(), sUrl, json={} if sMethod.lower() != "get" else None)
            aTried += 1
            if r.status_code != 401:
                aOpen.add(sPath)
    assert aTried > 60 and aOpen <= aPUBLIC, aOpen - aPUBLIC
    # link hanya punya baca, catat unduhan, dan minta waktu: tidak ada ubah atau hapus
    for sMethod in ("PUT", "PATCH", "DELETE", "POST"):
        for sTail in ("", f"/{v['Link']}"):
            assert hrd.request(sMethod, f"/api/open/{s['Token']}{sTail}", json={}).status_code == 405, (sMethod, sTail)
    # token link bukan sesi, dan kode file dari link lain tidak berlaku
    t = make(a, [("FILE", upload(a, "KTP.jpg")["Id"])])
    sOther = see(hrd, t["Token"]).json()["Data"]["Files"][0]["Code"]
    assert hrd.get(f"/api/open/{s['Token']}/{sOther}").status_code == 404
    assert not hrd.cookies or all("MYV_SESSION" not in k for k in hrd.cookies.keys())
    assert vDb[sCOL_FILES].count_documents({"IFILEID": v["Id"], "VSTATUS": "ACTIVE"}) == 1


def _paths(pApp):
    for vRoute in pApp.routes:
        if getattr(vRoute, "methods", None) and vRoute.path.startswith("/api"):
            yield vRoute.path, vRoute.methods - {"HEAD", "OPTIONS"}


def test_sample_links(aTwo, fnClient, vDb):  # noqa: F811
    from scripts import contoh_link
    a, _ = aTwo
    upload(a, "asli.pdf")
    vUser = vDb["MYVVAVLT_MSTUSERS"].find_one({"VUSERNAME": "anti"})
    aLinks = {x[0]: x[2].split("/s/")[1] for x in contoh_link.build(vDb, vUser)}
    hrd = fnClient()
    vSeen = {k: see(hrd, t).json()["Data"] for k, t in aLinks.items()}
    assert [vSeen[f"PT Contoh {k}"]["State"] for k in ("Aktif", "Segera Berakhir", "Tanpa Batas")] == ["ACTIVE"] * 3
    assert [vSeen[f"PT Contoh {k}"]["Ask"] for k in ("Sudah Berakhir", "Menunggu Jawaban", "Ditolak")] == ["CAN", "SENT", "NO"]
    assert names(hrd, aLinks["PT Contoh Aktif"]) == ["1. CV Contoh.pdf", "2. Ijazah Contoh.pdf"]
    f = hrd.get(f"/api/open/{aLinks['PT Contoh Aktif']}/{vSeen['PT Contoh Aktif']['Files'][0]['Code']}").json()["Data"]
    bRaw = urllib.request.urlopen(f["Url"]).read()
    assert AESGCM(base64.b64decode(f["Key"])).decrypt(bRaw[:12], bRaw[12:], None).startswith(b"%PDF")
    assert a.get("/api/notices/count").json()["Data"]["Requests"] == 1
    contoh_link.remove(vDb, vUser["IUSERID"])
    assert items(a) == ["asli.pdf"] and vDb[sCOL_SHARES].count_documents({}) == 0 and vDb[sCOL_FILES].count_documents({}) == 1
