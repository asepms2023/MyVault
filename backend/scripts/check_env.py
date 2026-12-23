# =========================
# CEK .env: isi wajib, koneksi MongoDB, dan login Gmail. Nilai rahasia tidak pernah ditampilkan.
# Jalankan dari folder backend:  python -m scripts.check_env
# =========================
import secrets
import smtplib
import sys
import time
import urllib.request

from pydantic import ValidationError
from pymongo.errors import PyMongoError

from core import cipher, objectstore
from core.database import get_db
from core.errors import AppError
from core.settings import get_settings


def main() -> int:
    try:
        vCfg = get_settings()
    except ValidationError as vError:
        for vItem in vError.errors():
            print(f"  ! {vItem['loc'][0] if vItem['loc'] else ''}: {vItem['msg']}")
        return 1
    nBad = 0

    nEmails = len(vCfg.allowed_emails())
    print(f"  {'OK' if nEmails else '! '} ALLOWED_EMAILS: {nEmails} email")
    nBad += not nEmails

    try:
        get_db().command("ping")
        dStart = time.perf_counter()
        for _ in range(5):
            get_db().command("ping")
        nMs = round((time.perf_counter() - dStart) * 200)
        print(f"  OK MongoDB: terhubung ke {vCfg.MONGODB_DB} ({nMs} ms per permintaan)")
    except PyMongoError as vError:
        nBad += 1
        print(f"  !  MongoDB gagal: {type(vError).__name__}. Cek MONGODB_URI, password myv_app, dan IP Access List.")

    try:
        with smtplib.SMTP("smtp.gmail.com", 587, timeout=10) as vSmtp:
            vSmtp.starttls()
            vSmtp.login(vCfg.GMAIL_SENDER_EMAIL, vCfg.GMAIL_APP_PASSWORD.replace(" ", ""))
        print("  OK Gmail: login berhasil")
    except (smtplib.SMTPException, OSError) as vError:
        nBad += 1
        print(f"  !  Gmail gagal: {type(vError).__name__}. Cek GMAIL_APP_PASSWORD (App Password bernama MyVault).")

    try:
        cipher.guard_master(get_db())
        print("  OK MASTER_KEY: terisi dan berfungsi")
    except AppError as vError:
        nBad += 1
        print("  !  MASTER_KEY " + ("BERBEDA dari yang dipakai sebelumnya. Kembalikan kunci lama."
                                  if vError.sCode == "MASTER_CHANGED" else "belum diisi"))
    except PyMongoError:
        pass  # sudah dilaporkan di atas

    try:
        sKey = f"cek/{secrets.token_hex(8)}"
        urllib.request.urlopen(urllib.request.Request(objectstore.put_url(sKey), data=b"tes", method="PUT"), timeout=15).close()
        bOk = objectstore.object_size(sKey) == 3
        bOk = objectstore.delete_object(sKey) and bOk
        print("  OK B2: tulis, baca, hapus berhasil" if bOk else "  !  B2: file tes tidak terbaca atau tidak bisa dihapus")
        nBad += not bOk
    except AppError:
        nBad += 1
        print("  !  B2 belum diisi atau tidak bisa dibaca. Cek B2_KEY_ID dan B2_APP_KEY.")
    except OSError as vError:
        nBad += 1
        print(f"  !  B2 gagal: {vError}. Cek B2_ENDPOINT, B2_BUCKET, B2_KEY_ID, dan B2_APP_KEY.")

    print("\nSemua siap." if not nBad else f"\n{nBad} hal perlu diperbaiki.")
    return 1 if nBad else 0


if __name__ == "__main__":
    sys.exit(main())
