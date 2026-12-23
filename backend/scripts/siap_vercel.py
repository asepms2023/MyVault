# =========================
# PERSIAPAN VERCEL. Jalankan dari folder backend, berurutan:
#   python -m scripts.siap_vercel cek
#       Memastikan tidak ada rahasia yang ikut ke GitHub, dan menampilkan nama pembuat commit.
#   python -m scripts.siap_vercel env https://ALAMAT-FRONTEND.vercel.app
#       Membuat file rahasia_vercel.env berisi semua isian untuk project backend di Vercel. Hapus setelah ditempel.
#   python -m scripts.siap_vercel api https://ALAMAT-BACKEND.vercel.app
#       Menulis alamat backend ke frontend/vercel.json.
# =========================
import json
import re
import secrets
import subprocess
import sys
from pathlib import Path

from dotenv import dotenv_values

vROOT = Path(__file__).resolve().parents[2]
vENV = vROOT / "backend" / ".env"
vOUT = vROOT / "backend" / "rahasia_vercel.env"
aSECRETS = ("MONGODB_URI", "JWT_SECRET_KEY", "GMAIL_APP_PASSWORD", "B2_KEY_ID", "B2_APP_KEY", "MASTER_KEY", "CRON_SECRET")
_reURL = re.compile(r"^https://[a-z0-9-]+(\.[a-z0-9-]+)+$")


def _git(*pArgs: str) -> str:
    vDone = subprocess.run(["git", *pArgs], cwd=vROOT, capture_output=True, text=True, encoding="utf-8")
    if vDone.returncode:
        raise SystemExit(f"  ! git {pArgs[0]} gagal: {vDone.stderr.strip()[:200]}")
    return vDone.stdout


def _values() -> dict[str, str]:
    if not vENV.is_file():
        raise SystemExit("  ! backend/.env tidak ditemukan.")
    return {k: v or "" for k, v in dotenv_values(vENV).items()}


def _url(pArgs: list[str]) -> str:
    sUrl = (pArgs[0] if pArgs else "").strip().rstrip("/")
    if not _reURL.match(sUrl):
        raise SystemExit("  ! Tulis alamat lengkapnya tanpa tambahan di belakang, misalnya https://nama.vercel.app")
    return sUrl


def check() -> int:
    vValues, nBad = _values(), 0
    aFound = [v for v in _git("ls-files", "-z", "--cached", "--others", "--exclude-standard").split("\0") if v]
    # Bagian setelah "nama:" pada MONGODB_URI adalah password; dicari juga secara terpisah
    aNeedles = {k: vValues[k].strip() for k in aSECRETS if len(vValues.get(k, "").strip()) >= 8}
    vPass = re.match(r"mongodb(?:\+srv)?://[^:/@]+:([^@]+)@", vValues.get("MONGODB_URI", ""))
    if vPass and len(vPass.group(1)) >= 6:
        aNeedles["password MongoDB"] = vPass.group(1)
    for sName in aFound:
        vPath = vROOT / sName
        if vPath.name.startswith((".env", "rahasia")) and vPath.name != ".env.example":
            print(f"  ! {sName} akan ikut ke GitHub")
            nBad += 1
        sText = vPath.read_bytes().decode("utf-8", "ignore") if vPath.is_file() else ""
        for sKey, sValue in aNeedles.items():
            if sValue in sText:  # nilainya sendiri tidak pernah ditampilkan
                print(f"  ! {sName} berisi {sKey}")
                nBad += 1
    # Riwayat commit juga diperiksa: menghapus file di commit baru tidak menghapusnya dari riwayat
    if subprocess.run(["git", "rev-parse", "HEAD"], cwd=vROOT, capture_output=True).returncode == 0:
        for sKey, sValue in aNeedles.items():
            if _git("log", "--all", "--oneline", "-S", sValue).strip():
                print(f"  ! {sKey} pernah masuk ke riwayat commit. Ganti kunci itu sebelum dikirim.")
                nBad += 1
    print(f"  {'OK' if not nBad else '! '} {len(aFound)} file diperiksa, {nBad} masalah")
    vWho = [subprocess.run(["git", "config", s], cwd=vROOT, capture_output=True, text=True).stdout.strip() for s in ("user.name", "user.email")]
    print(f"\n  Commit akan dibuat atas nama: {vWho[0] or '(belum diatur)'} <{vWho[1] or 'belum diatur'}>")
    print("  Email ini harus email GitHub milik pemilik akun Vercel, kalau tidak Vercel menolak memasangnya.")
    if nBad:
        print("\n  JANGAN push dulu.")
    return 1 if nBad else 0


def env(pArgs: list[str]) -> int:
    sUrl, vValues = _url(pArgs), _values()
    aMissing = [k for k in aSECRETS if k != "CRON_SECRET" and not vValues.get(k)]
    if aMissing:
        raise SystemExit("  ! Masih kosong di backend/.env: " + ", ".join(aMissing))
    vOld = dotenv_values(vOUT) if vOUT.is_file() else {}
    vValues.update({"APP_ENV": "production", "MONGODB_DB": "DBMYVLT", "FRONTEND_ORIGIN": sUrl,
                    "CRON_SECRET": vValues.get("CRON_SECRET") or vOld.get("CRON_SECRET") or secrets.token_urlsafe(32)})
    aLines = [f"{k}={v.strip()}" for k, v in vValues.items() if v.strip()]
    vOUT.write_text("\n".join(aLines) + "\n", encoding="utf-8")
    print(f"  OK {len(aLines)} isian ditulis ke {vOUT}")
    print("  Tempel seluruh isinya di Vercel > project backend > Environment Variables, lalu HAPUS file ini.")
    print("  Jangan mengirim isinya ke chat, email, atau GitHub.")
    return 0


def api(pArgs: list[str]) -> int:
    sUrl, vPath = _url(pArgs), vROOT / "frontend" / "vercel.json"
    vConfig = json.loads(vPath.read_text(encoding="utf-8"))
    vConfig["rewrites"][0]["destination"] = f"{sUrl}/api/:path*"
    vPath.write_text(json.dumps(vConfig, indent=2) + "\n", encoding="utf-8")
    print(f"  OK frontend/vercel.json sekarang memakai {sUrl}")
    print("  Lanjutkan dengan commit dan push.")
    return 0


def main() -> int:
    aArgs = sys.argv[1:]
    vStep = {"cek": lambda: check(), "env": lambda: env(aArgs[1:]), "api": lambda: api(aArgs[1:])}.get(aArgs[0] if aArgs else "")
    if not vStep:
        print("  Pilih langkahnya: cek | env https://frontend | api https://backend")
        return 1
    return vStep()


if __name__ == "__main__":
    sys.exit(main())
