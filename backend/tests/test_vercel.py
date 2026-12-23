import json
import subprocess

import pytest

from core.settings import get_settings
from core.timeutil import now_utc
from scripts import siap_vercel
from services.backup import backup_service
from tests.test_auth import post, signup, sPW
from tests.test_share import kinds, make, see
from tests.test_vault import aTwo, upload  # noqa: F401


def test_daily_schedule_needs_the_secret(aTwo, fnClient, vDb, monkeypatch):  # noqa: F811
    upload(aTwo[0])
    c, vCfg = fnClient(), get_settings()
    n = len(backup_service.list_backups())
    go = lambda s: c.get("/api/cron/daily", headers={"Authorization": s})  # noqa: E731
    assert go("Bearer ").status_code == 401 and go("").status_code == 401  # belum diisi = selalu ditolak
    monkeypatch.setattr(vCfg, "CRON_SECRET", "k" * 32)
    assert go("Bearer salah").status_code == 401 and go("k" * 32).status_code == 401 and aTwo[0].get("/api/cron/daily").status_code == 401
    assert len(backup_service.list_backups()) == n
    r = go("Bearer " + "k" * 32)
    assert r.status_code == 200 and r.json()["Data"] == {"Backup": True} and len(backup_service.list_backups()) == n + 1
    assert (now_utc() - vDb["MYVVAVLT_MSTCONFIGS"].find_one()["DLASTCLEAN"]).total_seconds() < 60
    monkeypatch.setattr(backup_service, "save", lambda *_: (_ for _ in ()).throw(OSError("putus")))
    assert go("Bearer " + "k" * 32).status_code == 503


def test_production_finishes_work_before_answering(vDb, aMails, monkeypatch):
    """Di Vercel proses bisa berhenti setelah jawaban terkirim, jadi tidak boleh ada tugas yang menunggu setelahnya."""
    from fastapi.testclient import TestClient

    import app as vModule
    monkeypatch.setattr(get_settings(), "APP_ENV", "production")
    monkeypatch.setattr(vModule, "BackgroundTask", lambda *_: pytest.fail("masih memakai tugas setelah jawaban"))
    vApp = vModule.create_app()
    vHead = {"X-MYV-Client": "web", "X-MYV-Lang": "ID"}
    a, h = (TestClient(vApp, base_url="https://testserver", headers=vHead) for _ in range(2))
    signup(a, aMails)
    s = make(a, [("FILE", upload(a)["Id"])])
    assert see(h, s["Token"]).status_code == 200 and kinds(a) == [("SHARE_FIRST", 1)]
    r = post(a, "/auth/login", identity="anti", password=sPW)
    assert "secure" in r.headers["set-cookie"].lower() and "samesite=strict" in r.headers["set-cookie"].lower()
    assert h.get("/api/docs").status_code == 404 and h.get("/api/openapi.json").status_code == 404


def test_prepare_script(tmp_path, monkeypatch, capsys):
    vRoot = tmp_path / "myvault"
    (vRoot / "backend").mkdir(parents=True)
    (vRoot / "frontend").mkdir()
    (vRoot / "frontend/vercel.json").write_text(json.dumps({"rewrites": [{"source": "/api/:path*", "destination": "x"}, {"source": "y"}]}))
    (vRoot / ".gitignore").write_text(".env\nrahasia*\n")
    vKeys = {k: f"{k.lower()}-rahasia-123" for k in siap_vercel.aSECRETS if k != "CRON_SECRET"}
    vKeys["MONGODB_URI"] = "mongodb+srv://myv_app:SandiKuat99@x.mongodb.net/"
    (vRoot / "backend/.env").write_text("\n".join(f"{k}={v}" for k, v in {**vKeys, "APP_ENV": "development", "RESTORE_EMAILS": ""}.items()))
    subprocess.run(["git", "init", "-q"], cwd=vRoot, check=True)
    for sName, sValue in (("vROOT", vRoot), ("vENV", vRoot / "backend/.env"), ("vOUT", vRoot / "backend/rahasia_vercel.env")):
        monkeypatch.setattr(siap_vercel, sName, sValue)
    run = lambda *a: (monkeypatch.setattr("sys.argv", ["x", *a]), siap_vercel.main())[1]  # noqa: E731
    assert run("cek") == 0
    (vRoot / "catatan.txt").write_text("sandinya SandiKuat99")
    assert run("cek") == 1
    sOut = capsys.readouterr().out
    assert "catatan.txt berisi password MongoDB" in sOut and "SandiKuat99" not in sOut and "JANGAN push" in sOut
    # sudah telanjur di-commit lalu dihapus: tetap ketahuan dari riwayat
    vGit = ["git", "-c", "user.name=t", "-c", "user.email=t@t"]
    subprocess.run([*vGit, "add", "-A"], cwd=vRoot, check=True)
    subprocess.run([*vGit, "commit", "-qm", "a"], cwd=vRoot, check=True)
    (vRoot / "catatan.txt").unlink()
    assert run("cek") == 1 and "riwayat commit" in capsys.readouterr().out
    assert run("env", "https://myvault.vercel.app/") == 0
    vOut = siap_vercel.dotenv_values(vRoot / "backend/rahasia_vercel.env")
    assert vOut["APP_ENV"] == "production" and vOut["MONGODB_DB"] == "DBMYVLT" and vOut["FRONTEND_ORIGIN"] == "https://myvault.vercel.app" and len(vOut["CRON_SECRET"]) > 30
    assert vOut["MASTER_KEY"] == vKeys["MASTER_KEY"] and "RESTORE_EMAILS" not in vOut
    assert vKeys["MASTER_KEY"] not in capsys.readouterr().out
    run("env", "https://lain.vercel.app")
    assert siap_vercel.dotenv_values(vRoot / "backend/rahasia_vercel.env")["CRON_SECRET"] == vOut["CRON_SECRET"]
    assert run("api", "https://myvault-api.vercel.app") == 0
    v = json.loads((vRoot / "frontend/vercel.json").read_text())["rewrites"]
    assert v == [{"source": "/api/:path*", "destination": "https://myvault-api.vercel.app/api/:path*"}, {"source": "y"}]
    for sBad in ("http://a.vercel.app", "myvault.vercel.app", "https://a.vercel.app/x", ""):
        with pytest.raises(SystemExit):
            run("api", sBad)


def test_gitignore_keeps_the_code():
    """Folder kode yang tidak sengaja cocok dengan .gitignore tidak akan sampai ke Vercel."""
    vRoot = siap_vercel.Path(__file__).resolve().parents[2]
    aCode = [str(p.relative_to(vRoot)) for d in ("backend", "frontend/src", "frontend/public") for p in (vRoot / d).rglob("*")
             if p.is_file() and not {"__pycache__", ".pytest_cache", ".venv", "venv"} & set(p.parts) and not p.name.startswith((".env", "rahasia"))]
    vDone = subprocess.run(["git", "check-ignore", "--no-index", "--stdin"], cwd=vRoot, input="\n".join(aCode), capture_output=True, text=True)
    if vDone.returncode == 128:
        pytest.skip("belum ada repo git")
    assert vDone.stdout == ""


def test_online_flag(monkeypatch):
    from core import settings
    monkeypatch.setenv("MONGODB_DB", "DVMYVLT")
    monkeypatch.setattr("sys.argv", ["x", "--daftar"])
    settings.pick_database()
    assert settings.get_settings().MONGODB_DB == "DVMYVLT"
    monkeypatch.setattr("sys.argv", ["x", "--online", "--daftar"])
    try:
        settings.pick_database()
        assert settings.get_settings().MONGODB_DB == "DBMYVLT"
        import sys
        assert sys.argv == ["x", "--daftar"]
    finally:
        monkeypatch.undo()
        settings.get_settings.cache_clear()
