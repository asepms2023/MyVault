# Nama baru, alamat baru, riwayat akses link, dan email dua bahasa
import re
from datetime import timedelta
from pathlib import Path

import pytest

from core import i18n, settings
from core.mailtext import mail_text
from core.timeutil import now_utc
from services.auth.accent import safe_accent
from tests.test_auth import post, signup
from tests.test_share import make, see
from tests.test_vault import upload

sLOG = "MYVVAVLT_LOGSHARES"
sPC, sHP = "Mozilla/5.0 (Windows NT 10.0) Chrome/140 Safari/537", "Mozilla/5.0 (iPhone) Safari/604"


def test_no_old_name_in_texts():
    assert not [s for v in i18n.vTEXT.values() for s in v if re.search("my ?vault", s, re.I)]
    sRoot = Path(__file__).parents[1]
    assert "myvault-backup-1" in (sRoot / "core/cipher.py").read_text()  # kunci cadangan lama tidak boleh berubah


def test_public_base_url(fnClient, aMails, monkeypatch):
    c = fnClient()
    signup(c, aMails)
    vCfg = settings.get_settings()
    assert vCfg.public_url() == vCfg.FRONTEND_ORIGIN and c.get("/api/auth/status").json()["Data"]["User"]["BaseUrl"] == ""
    monkeypatch.setattr(vCfg, "PUBLIC_BASE_URL", "https://simpanaa.vercel.app")
    assert vCfg.public_url() == c.get("/api/auth/status").json()["Data"]["User"]["BaseUrl"] == "https://simpanaa.vercel.app"
    vBase = {"MONGODB_URI": "x", "JWT_SECRET_KEY": "x" * 40}
    assert settings.Settings(**vBase, PUBLIC_BASE_URL="https://simpanaa.vercel.app/").PUBLIC_BASE_URL == "https://simpanaa.vercel.app"
    with pytest.raises(ValueError):
        settings.Settings(**vBase, PUBLIC_BASE_URL="simpanaa.vercel.app/x")


def test_access_history(fnClient, aMails, vDb):
    a, hrd, hp = fnClient(pAgent=sPC), fnClient(pAgent=sPC), fnClient(pAgent=sHP)
    signup(a, aMails)
    s = make(a, [("FILE", upload(a, "CV.pdf")["Id"])])
    sPath = f"/api/shares/{s['Id']}/history"
    see(a, s["Token"])  # pemilik sendiri tidak dicatat
    assert a.get(sPath).json()["Data"] == []
    v = see(hrd, s["Token"]).json()["Data"]["Files"][0]
    see(hrd, s["Token"])  # memuat ulang: tidak dicatat dua kali
    hrd.get(f"/api/open/{s['Token']}/{v['Code']}")
    post(hrd, f"/open/{s['Token']}/downloaded", code=v["Code"])
    see(hp, s["Token"])
    aRows = a.get(sPath).json()["Data"]
    assert sorted((x["Event"], x["Item"], x["Device"]) for x in aRows) == [
        ("DOWNLOADED", "CV.pdf", "Windows · Chrome"), ("OPENED", "", "Windows · Chrome"), ("OPENED", "", "iPhone · Safari"),
        ("VIEWED", "CV.pdf", "Windows · Chrome")]
    assert set(vDb[sLOG].find_one({})) == {"_id", "ISHAREID", "VEVENT", "VITEM", "VDEVNM", "DLOGDT"}  # tanpa alamat IP
    assert hrd.get(sPath).status_code == 401
    b = fnClient()
    signup(b, aMails, "asep")
    assert b.get(sPath).status_code == 404  # bukan pemilik link
    vDb[sLOG].update_many({}, {"$set": {"DLOGDT": now_utc() - timedelta(minutes=11)}})
    see(hrd, s["Token"])
    assert len(a.get(sPath).json()["Data"]) == 5
    post(a, "/vault/trash", kind="SHARE", id=s["Id"])
    post(a, "/vault/trash/purge", kind="SHARE", id=s["Id"])
    assert vDb[sLOG].count_documents({}) == 0


def test_history_index_is_created_when_missing(fnClient, aMails, vDb):
    from services.share import access_log
    vDb.drop_collection(sLOG)
    access_log._ready.cache_clear()
    access_log._insert(vDb, 1, "OPENED", "iPhone", "")
    assert vDb[sLOG].index_information()["IX_LOGSHARES_VAVLT_1"]["expireAfterSeconds"] == 90 * 86400


def test_mail_two_languages():
    sSubject, sText, sHtml = mail_text("MAIL_END_SUBJECT", "MAIL_END_BODY", lambda s: {"title": "<b>CV</b>", "date": s, "n": 2}, pUrl="https://x")
    assert sSubject == "Link segera berakhir: <b>CV</b> / Link ending soon: <b>CV</b>"
    assert sText.index("berakhir ID") < sText.index("ends on EN") and "<b>CV" not in sHtml and "font-style:italic" in sHtml
    assert mail_text("MAIL_OTP_SUBJECT", "MAIL_OTP_RESET", {"otp": "123456"})[0] == "simpanaa · Kode / Code: 123456"


def test_accent_must_be_readable():
    assert [safe_accent(s) for s in (None, "", "#FF4F00", "#7DB4F5", "#047857")] == ["#2563EB"] * 4 + ["#047857"]


def test_activity_all_rows(fnClient, aMails, vDb):
    a = fnClient()
    signup(a, aMails)
    vDb["MYVVAVLT_LOGAUDITS"].insert_many([{"IAUDITID": 1000 + i, "DLOGDT": now_utc(), "IACTORID": 1, "VACTION": "LOGIN", "VENTITY": "USER",
                                          "VDETAIL": None, "BSHARED": "N"} for i in range(80)])
    assert len(a.get("/api/vault/activity").json()["Data"]["Items"]) == 50
    assert len(a.get("/api/vault/activity?every=true").json()["Data"]["Items"]) > 80
