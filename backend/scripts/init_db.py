# =========================
# INISIALISASI DATABASE SIMPANAA (MYVVAVLT)
# Membuat collection, index, dan sequence Tahap 1.
# Aman dijalankan berulang kali: yang sudah ada tidak diubah.
# Jalankan dari folder backend:  python -m scripts.init_db
# =========================
import sys

from pymongo import ASCENDING, DESCENDING, IndexModel
from pymongo.errors import OperationFailure, PyMongoError

from core.database import get_db, sCOL_SEQS
from core.settings import get_settings, sAPP
from core.timeutil import now_utc


def _ix(pName: str, pFields: list[str], **pOpts) -> IndexModel:
    return IndexModel([(sField, ASCENDING) for sField in pFields], name=pName, **pOpts)


def _is_text(pField: str) -> dict:
    return {"unique": True, "partialFilterExpression": {pField: {"$type": "string"}}}


# =========================
# SKEMA: (tabel, field PK, nama index PK, pakai sequence?, index tambahan)
# =========================
aSCHEMA = [
    ("MSTUSERS", "IUSERID", "MVAUSER_PK", True, [
        _ix("MVAUSER_UK_1", ["VUSERNAME"], unique=True),
        _ix("MVAUSER_UK_2", ["VEMAILPRI"], unique=True),
        _ix("MVAUSER_UK_4", ["VEMAILSEC"], **_is_text("VEMAILSEC")),
    ]),
    ("MSTDEVICES", "IDEVICEID", "MVADEVIC_PK", True, [
        _ix("IX_MSTDEVICES_VAVLT_1", ["IUSERID", "BACTIVE"]),
        _ix("MVADEVIC_UK_1", ["VTOKENHASH"], **_is_text("VTOKENHASH")),
        _ix("IX_MSTDEVICES_VAVLT_2", ["DEXPIRES"], expireAfterSeconds=0),
    ]),
    ("TXNOTPS", "IOTPID", "XVAOTP_PK", True, [
        _ix("IX_TXNOTPS_VAVLT_1", ["DCREATED"], expireAfterSeconds=86400),
        _ix("IX_TXNOTPS_VAVLT_2", ["VEMAIL", "VPURPOSE"]),
    ]),
    ("TXNGUARDS", "VKEY", "XVAGUARD_PK", False, [
        _ix("IX_TXNGUARDS_VAVLT_1", ["DEXPIRES"], expireAfterSeconds=0),
    ]),
    ("MSTFOLDERS", "IFOLDERID", "MVAFOLDR_PK", True, [
        _ix("IX_MSTFOLDERS_VAVLT_1", ["IUSERID", "IPARENTID", "VSTATUS"]),
        _ix("MVAFOLDR_UK_1", ["VLINKCD"], unique=True),
    ]),
    ("MSTFILES", "IFILEID", "MVAFILE_PK", True, [
        _ix("IX_MSTFILES_VAVLT_1", ["IUSERID", "IFOLDERID", "VSTATUS"]),
        _ix("MVAFILE_UK_1", ["VLINKCD"], unique=True),
        _ix("IX_MSTFILES_VAVLT_2", ["VOBJKEY"]),
        _ix("IX_MSTFILES_VAVLT_3", ["VTRASHKEY"]),
        _ix("IX_MSTFILES_VAVLT_4", ["ISHAREID"]),
        _ix("IX_MSTFILES_VAVLT_5", ["IWARRANTYID"]),
    ]),
    ("MSTSHARES", "ISHAREID", "MVASHARE_PK", True, [
        _ix("IX_MSTSHARES_VAVLT_1", ["IUSERID", "VSTATUS"]),
        _ix("MVASHARE_UK_1", ["VTOKENHASH"], **_is_text("VTOKENHASH")),
    ]),
    ("MSTWARRANTIES", "IWARRANTYID", "MVAWARAN_PK", True, [
        _ix("IX_MSTWARRANTIES_VAVLT_1", ["IUSERID", "VSTATUS"]),
        _ix("MVAWARAN_UK_1", ["VLINKCD"], unique=True),
    ]),
    ("TXNNOTICES", "INOTICEID", "XVANOTIC_PK", True, [
        _ix("IX_TXNNOTICES_VAVLT_1", ["DCREATED"], expireAfterSeconds=30 * 86400),
        _ix("IX_TXNNOTICES_VAVLT_2", ["IUSERID", "BREAD"]),
    ]),
    ("MSTSTORAGES", "VSTORCD", "MVASTOR_PK", False, []),
    ("MSTCONFIGS", "ICONFIGID", "MVACONFG_PK", True, []),
    ("LOGAUDITS", "IAUDITID", "LVAAUDIT_PK", True, [
        _ix("IX_LOGAUDITS_VAVLT_1", ["DLOGDT"]),
        _ix("IX_LOGAUDITS_VAVLT_2", ["IACTORID", "IAUDITID"]),
    ]),
    ("LOGSHARES", "_id", "", False, [
        _ix("IX_LOGSHARES_VAVLT_1", ["DLOGDT"], expireAfterSeconds=90 * 86400),
        IndexModel([("ISHAREID", ASCENDING), ("DLOGDT", DESCENDING)], name="IX_LOGSHARES_VAVLT_2"),
    ]),
    ("MSTSEQS", "VSEQNM", "MVASEQ_PK", False, []),
]


# Index lama yang tidak dipakai lagi: (tabel, nama index)
aOLD_INDEXES = [("MSTUSERS", "MVAUSER_UK_3")]
nCHANGED = 85  # kode MongoDB: index sudah ada dengan aturan berbeda


def _create_index(pCol, pIndex: IndexModel) -> None:
    try:
        pCol.create_indexes([pIndex])
    except OperationFailure as vError:
        if vError.code != nCHANGED:
            raise
        pCol.drop_index(pIndex.document["name"])  # aturannya berubah: dibuat ulang, datanya tetap
        pCol.create_indexes([pIndex])


def setup_collections(pDb) -> bool:
    bOk = True
    aExisting = set(pDb.list_collection_names())
    for sIdent, sPkField, sPkIndex, bUseSeq, aIndexes in aSCHEMA:
        sName = f"{sAPP}_{sIdent}"
        if sName in aExisting:
            print(f"  = sudah ada : {sName}")
        else:
            pDb.create_collection(sName)
            aExisting.add(sName)
            print(f"  + dibuat    : {sName}")
        try:
            for sOld in [i for t, i in aOLD_INDEXES if t == sIdent and i in pDb[sName].index_information()]:
                pDb[sName].drop_index(sOld)
            for vIndex in ([_ix(sPkIndex, [sPkField], unique=True)] if sPkIndex else []) + aIndexes:
                _create_index(pDb[sName], vIndex)
        except OperationFailure as vError:
            bOk = False
            print(f"  ! index {sName} GAGAL: {(vError.details or {}).get('errmsg', vError)}")
        if bUseSeq:
            pDb[sCOL_SEQS].update_one({"VSEQNM": f"SE_{sIdent}"}, {"$setOnInsert": {"ISEQVAL": 0}}, upsert=True)
            aExisting.add(sCOL_SEQS)
    pDb[f"{sAPP}_MSTCONFIGS"].update_one(
        {"ICONFIGID": 0}, {"$setOnInsert": {"IUSERID": 0, "VTIMEZONE": "Asia/Jakarta", "DCREATED": now_utc()}},
        upsert=True,
    )
    return bOk


def main() -> int:
    vCfg = get_settings()
    print(f"Database tujuan: {vCfg.MONGODB_DB} ({vCfg.APP_ENV})")
    try:
        vDb = get_db()
        vDb.command("ping")
        print("Koneksi Atlas  : OK\n")
        bOk = setup_collections(vDb)
    except PyMongoError as vError:
        print(f"\nGAGAL terhubung / menulis ke MongoDB: {vError}")
        print("Cek: MONGODB_URI di .env, password myv_app, dan IP Access List di Atlas.")
        return 1
    print("\nSelesai." if bOk else "\nSelesai dengan peringatan. Lihat baris bertanda ! di atas.")
    return 0 if bOk else 1


if __name__ == "__main__":
    sys.exit(main())
