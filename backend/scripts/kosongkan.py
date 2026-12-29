# =========================
# KOSONGKAN DATA PERCOBAAN, sekali saja, sebelum simpanaa dipakai sungguhan
# Dihapus : semua file (termasuk isinya di B2), folder, garansi, link, notifikasi, aktivitas, dan cadangan database ini.
# Tetap   : akun, password, PIN, perangkat tepercaya, dan pengaturan.
# Setelah berhasil, database ini ditandai sudah dipakai dan perintah ini menolak dijalankan lagi.
# Jalankan dari folder backend:  python -m scripts.kosongkan --online
# =========================
import sys

from pymongo.errors import PyMongoError

from core import cipher, objectstore
from core.database import (
    get_db, sCOL_AUDITS, sCOL_CONFIGS, sCOL_FILES, sCOL_FOLDERS, sCOL_LOGSHARES, sCOL_NOTICES, sCOL_OTPS, sCOL_SHARES,
    sCOL_USERS, sCOL_WARRANTIES,
)
from core.errors import AppError
from core.i18n import tr
from core.settings import get_settings, pick_database
from core.timeutil import now_utc
from services.backup import backup_service
from services.vault.file_service import remove_objects

nNAMES = 8


def main() -> int:
    pick_database()
    try:
        vDb, sName = get_db(), get_settings().MONGODB_DB
        vCfg = vDb[sCOL_CONFIGS].find_one({"ICONFIGID": 0}) or {}
        if vCfg.get("DEMPTIED"):
            print(f"  ! {sName} sudah pernah dikosongkan dan dianggap berisi data asli. Perintah ini hanya bisa dipakai sekali.")
            return 1
        cipher.guard_master(vDb)
        aFiles, aBackups = list(vDb[sCOL_FILES].find({})), backup_service.list_backups()
        aOwn = [v for v in aFiles if v["VSTATUS"] not in ("SHARE", "MARK", "MARKING")]
        print(f"Database : {sName}")
        print(f"Akun     : {', '.join(v['VUSERNAME'] for v in vDb[sCOL_USERS].find({}))} (tetap ada)\n")
        print("Yang dihapus permanen, untuk SEMUA PENGGUNA:")
        print(f"  {len(aOwn)} file (termasuk di Sampah), {vDb[sCOL_FOLDERS].count_documents({})} folder, "
              f"{vDb[sCOL_WARRANTIES].count_documents({})} garansi, {vDb[sCOL_SHARES].count_documents({})} link, {len(aBackups)} cadangan, dan semua aktivitas")
        for v in aOwn[:nNAMES]:
            print(f"    {v['VFILENM']}")
        if len(aOwn) > nNAMES:
            print(f"    ... dan {len(aOwn) - nNAMES} file lain")
        print("\nIsinya TIDAK BISA dikembalikan, termasuk dari cadangan.")
        if input(f"Ketik HAPUS {sName} untuk melanjutkan: ").strip() != f"HAPUS {sName}":
            print("Dibatalkan. Tidak ada yang diubah.")
            return 1

        vDb[sCOL_SHARES].delete_many({})  # link langsung mati sebelum isinya dihapus
        nDone = remove_objects(vDb, aFiles)
        if nDone < len(aFiles):
            print(f"\n  ! Baru {nDone} dari {len(aFiles)} data file terhapus karena B2 tidak menjawab. Jalankan lagi perintah ini.")
            return 1
        for v in aBackups:
            objectstore.delete_object(backup_service.path(v["Name"]))
        for sCol in (sCOL_FOLDERS, sCOL_WARRANTIES, sCOL_NOTICES, sCOL_AUDITS, sCOL_OTPS, sCOL_LOGSHARES):
            vDb[sCol].delete_many({})
        vDb[sCOL_CONFIGS].update_one({"ICONFIGID": 0}, {"$set": {"DEMPTIED": now_utc()},
                                                        "$unset": {"DLASTBACKUP": "", "DBACKUPTRY": "", "DBACKUPWARN": "", "DBACKUPSINCE": ""}})
        print(f"\nSelesai. {sName} sekarang kosong. Masuk dengan akun yang sama.")
        return 0
    except AppError as vError:
        print(f"\n  ! {tr(vError.sCode, **vError.vArgs)}")
    except PyMongoError as vError:
        print(f"\n  ! Database tidak bisa dihubungi: {vError}")
    return 1


if __name__ == "__main__":
    sys.exit(main())
