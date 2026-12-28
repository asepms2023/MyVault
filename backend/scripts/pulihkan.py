# =========================
# PULIHKAN SELURUH DATABASE dari cadangan. Dipakai bila database hilang, kosong, atau tidak bisa dipakai masuk.
# Bila simpanaa masih bisa dibuka, pakai tombol di Pengaturan > Penyimpanan, karena lebih ringan akibatnya.
# Matikan backend dulu, lalu jalankan dari folder backend:
#   python -m scripts.pulihkan                       (memilih dari daftar di B2)
#   python -m scripts.pulihkan "D:\\cadangan\\xxx.myv"   (dari file yang pernah diunduh)
# Tambahkan --online untuk database asli bila .env laptop memakai database uji coba.
# .env harus berisi MASTER_KEY yang sama dengan saat dicadangkan.
# =========================
import sys
from pathlib import Path

from pymongo.errors import PyMongoError

from core import objectstore
from core.database import get_db, sCOL_DEVICES, sCOL_FILES, sCOL_FOLDERS, sCOL_NOTICES, sCOL_OTPS, sCOL_SHARES, sCOL_USERS
from core.errors import AppError
from core.i18n import tr
from core.settings import get_settings, pick_database
from core.timeutil import to_wib
from scripts.cadangan import line
from scripts.init_db import setup_collections
from services.backup import backup_service
from services.backup.restore_service import bump_sequences
from services.share.common import share_token, token_hash

nSHOWN = 15


def _pick() -> dict | None:
    aAll = backup_service.list_backups()
    if not aAll:
        print("  ! Tidak ada cadangan di B2.")
        return None
    print("Cadangan yang tersedia (terbaru di atas):\n")
    for i, v in enumerate(aAll[:nSHOWN], 1):
        print(f"  {i:>2}. {line(v)}")
    sPick = input("\nNomor yang dipulihkan (Enter = batal): ").strip()
    if not sPick.isdigit() or not 1 <= int(sPick) <= min(len(aAll), nSHOWN):
        return None
    return backup_service.load(aAll[int(sPick) - 1]["Name"])


def prepare(pSnap: dict, pDb) -> dict:
    """Menyesuaikan isi cadangan dengan keadaan sekarang, tanpa mengubah database."""
    aObjects = objectstore.list_objects("f/")
    aFiles, aKeep, aLost = pSnap["Tables"][sCOL_FILES], [], []
    for v in aFiles:
        if v["VOBJKEY"] not in aObjects:
            aLost.append(v)
        else:
            aKeep.append({**v, "VTHUMBKEY": v["VTHUMBKEY"] if v.get("VTHUMBKEY") in aObjects else None})
    pSnap["Tables"][sCOL_FILES] = aKeep
    bNewJwt = pSnap["Jwt"] != backup_service.jwt_print()
    if bNewJwt:  # JWT_SECRET_KEY berbeda: PIN harus dibuat ulang, dan sidik link dihitung ulang dari token aslinya
        for v in pSnap["Tables"][sCOL_USERS]:
            v["VPINHASH"] = None
    vNow = {v["ISHAREID"]: v for v in pDb[sCOL_SHARES].find({})}
    for v in pSnap["Tables"][sCOL_SHARES]:
        if bNewJwt and v.get("VTOKENENC"):
            v["VTOKENHASH"] = token_hash(share_token(v))
        vCur = vNow.get(v["ISHAREID"])
        # Link yang sudah ditutup setelah dicadangkan tidak dibuka lagi
        if v["VSTATUS"] == "ACTIVE" and vCur and vCur["VSTATUS"] != "ACTIVE" and vCur["DCREATED"] == v["DCREATED"]:
            v.update({"VSTATUS": "TRASH", "VENDREASON": vCur["VENDREASON"], "DTRASHED": vCur["DTRASHED"]})
    return {"Lost": aLost, "Total": len(aFiles), "NewJwt": bNewJwt}


def apply(pSnap: dict, pDb) -> None:
    for sCol, aRows in pSnap["Tables"].items():
        pDb[sCol].delete_many({})
        if aRows:
            pDb[sCol].insert_many(aRows)
    for sCol in (sCOL_DEVICES, sCOL_OTPS, sCOL_NOTICES):  # semua orang masuk ulang dengan password
        pDb[sCol].delete_many({})
    bump_sequences(pDb)


def main() -> int:
    pick_database()
    try:
        vDb = get_db()
        vDb.command("ping")
        print(f"Database tujuan: {get_settings().MONGODB_DB}\n")
        if len(sys.argv) > 1:
            vPath = Path(sys.argv[1])
            if not vPath.is_file():
                print(f"  ! File tidak ditemukan: {vPath}")
                return 1
            vSnap = backup_service.unpack(vPath.read_bytes())
        else:
            vSnap = _pick()
        if not vSnap:
            print("Dibatalkan. Tidak ada yang diubah.")
            return 1
        vTables, nUsers = vSnap["Tables"], vDb[sCOL_USERS].count_documents({})
        vCheck = prepare(vSnap, vDb)
        if vCheck["Total"] and len(vCheck["Lost"]) == vCheck["Total"]:
            print("\n  ! Tidak satu pun isi file ditemukan di B2. Periksa B2_BUCKET dan kunci B2 di .env. Tidak ada yang diubah.")
            return 1

        print(f"\nCadangan {to_wib(vSnap['At']):%d-%m-%Y %H:%M} berisi:")
        print(f"  Akun   : {', '.join(v['VUSERNAME'] for v in vTables[sCOL_USERS]) or '-'}")
        print(f"  Berkas : {vSnap['Info']['Files']} file, {len(vTables[sCOL_FOLDERS])} folder")
        print(f"  Link   : {sum(v['VSTATUS'] == 'ACTIVE' for v in vTables[sCOL_SHARES])} aktif")
        if vCheck["Lost"]:
            print(f"\n  ! {len(vCheck['Lost'])} file tidak bisa dikembalikan karena isinya sudah tidak ada di B2:")
            for v in vCheck["Lost"][:10]:
                print(f"      {v['VFILENM']}")
        if vCheck["NewJwt"]:
            print("\n  ! JWT_SECRET_KEY berbeda dari saat dicadangkan: PIN harus dibuat ulang setelah masuk.")
        print("\nAkibatnya:")
        print("  - Semua data simpanaa SEMUA PENGGUNA diganti dengan isi cadangan ini.")
        print("  - Password kembali seperti pada tanggal cadangan, dan semua orang harus masuk ulang.")
        print("  - Link yang aktif pada tanggal itu bisa dibuka lagi. Periksa halaman Dibagikan setelahnya.")
        if nUsers:
            print(f"\n  ! Database tujuan TIDAK kosong ({nUsers} akun). Isinya dicadangkan dulu sebelum diganti.")
        if input("\nMatikan backend dulu. Lanjutkan? Ketik YA: ").strip() != "YA":
            print("Dibatalkan. Tidak ada yang diubah.")
            return 1

        print()
        setup_collections(vDb)
        if nUsers:
            print("\n  OK Keadaan sekarang dicadangkan: " + line(backup_service.save(vDb, "R")))
        apply(vSnap, vDb)
        print(f"\nSelesai. {len(vTables[sCOL_FILES])} data file dipulihkan. Nyalakan backend, lalu masuk dengan password.")
        return 0
    except AppError as vError:
        print(f"\n  ! {tr(vError.sCode, **vError.vArgs)}\nTidak ada yang diubah.")
    except PyMongoError as vError:
        print(f"\n  ! Database tidak bisa dihubungi atau ditulis: {vError}")
        print("  Bila terputus di tengah, jalankan lagi perintah ini.")
    return 1


if __name__ == "__main__":
    sys.exit(main())
