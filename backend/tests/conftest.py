# =========================
# TES memakai database DVMYVLT (bukan DBMYVLT) dan email palsu.
# Jalankan dari folder backend:  python -m pytest -q
# TEST_MONGODB_URI wajib diisi agar tes tidak pernah berjalan tanpa sengaja ke data asli.
# =========================
import os

import pytest

sURI = os.environ.get("TEST_MONGODB_URI")
if not sURI:
    pytest.exit("Isi TEST_MONGODB_URI dulu. Tes mengosongkan database DVMYVLT.", returncode=2)
os.environ.update({
    "MONGODB_URI": sURI, "MONGODB_DB": "DVMYVLT", "APP_ENV": "development", "JWT_SECRET_KEY": "x" * 40,
    "ALLOWED_EMAILS": "anti@example.com, asep@example.com, tamu@example.com", "GMAIL_APP_PASSWORD": "",
    "B2_ENDPOINT": os.environ.get("TEST_S3", "http://127.0.0.1:9199"), "B2_BUCKET": "tes", "B2_KEY_ID": "tesadmin",
    "B2_APP_KEY": "tesrahasia", "MASTER_KEY": "MDEyMzQ1Njc4OTAxMjM0NTY3ODkwMTIzNDU2Nzg5MDE=",
})

from fastapi.testclient import TestClient  # noqa: E402

from app import app  # noqa: E402
from core import mailer  # noqa: E402
from core.database import get_db  # noqa: E402
from scripts.init_db import setup_collections  # noqa: E402
from services.auth import otp_service  # noqa: E402


@pytest.fixture()
def aMails(monkeypatch):
    aSent = []

    def fake(pTo, pSubject, pText, pHtml):
        aSent.append({"To": pTo, "Subject": pSubject, "Text": pText})

    for vMod in (mailer, otp_service):
        monkeypatch.setattr(vMod, "send_mail", fake)
    return aSent


@pytest.fixture()
def vDb(aMails):
    vDatabase = get_db()
    assert vDatabase.name == "DVMYVLT"
    for sName in vDatabase.list_collection_names():
        vDatabase.drop_collection(sName)
    assert setup_collections(vDatabase)
    return vDatabase


@pytest.fixture()
def fnClient(vDb):
    def make(pLang="ID", pAgent="Mozilla/5.0 (iPhone) Safari/604"):
        return TestClient(app, headers={"X-MYV-Client": "web", "X-MYV-Lang": pLang, "User-Agent": pAgent})
    return make
