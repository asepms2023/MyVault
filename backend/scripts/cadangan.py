# =========================
# CADANGKAN DATABASE SEKARANG, atau lihat daftarnya
# Jalankan dari folder backend:
#   python -m scripts.cadangan
#   python -m scripts.cadangan --daftar
#   python -m scripts.cadangan --unduh "D:\\folder"      (cadangan terbaru disalin ke folder itu)
# Tambahkan --online untuk database asli bila .env laptop memakai database uji coba.
# =========================
import sys
from pathlib import Path

from pymongo.errors import PyMongoError

from core import objectstore
from core.database import get_db
from core.errors import AppError
from core.i18n import tr
from core.settings import get_settings, pick_database
from core.timeutil import to_wib
from services.backup import backup_service

vKINDS = {"AUTO": "otomatis", "MANUAL": "dibuat sendiri", "BEFORE": "sebelum memulihkan"}


def line(pItem: dict) -> str:
    return (f"{to_wib(pItem['At']):%d-%m-%Y %H:%M}  {pItem['Files']} file, {pItem['Folders']} folder, {pItem['Shares']} link aktif"
            f"  ({vKINDS[pItem['Kind']]})")


def main() -> int:
    pick_database()
    aArgs = sys.argv[1:]
    try:
        if aArgs[:1] == ["--daftar"]:
            for v in backup_service.list_backups():
                print("  " + line(v))
            return 0
        if aArgs[:1] == ["--unduh"]:
            if len(aArgs) != 2 or not Path(aArgs[1]).is_dir():
                print('  ! Tulis folder tujuannya, misalnya: --unduh "D:\\cadangan"')
                return 1
            aAll = backup_service.list_backups()
            if not aAll:
                print("  ! Belum ada cadangan.")
                return 1
            vPath = Path(aArgs[1]) / f"{aAll[0]['Name']}.myv"
            vPath.write_bytes(objectstore.get_object(backup_service.path(aAll[0]["Name"])))
            print(f"  OK Disalin ke {vPath}")
            return 0
        print(f"Database: {get_settings().MONGODB_DB}")
        print("  OK Dicadangkan: " + line(backup_service.save(get_db(), "M")))
        return 0
    except AppError as vError:
        print(f"  ! {tr(vError.sCode, **vError.vArgs)}")
    except PyMongoError as vError:
        print(f"  ! Database tidak bisa dihubungi: {vError}")
    return 1


if __name__ == "__main__":
    sys.exit(main())
