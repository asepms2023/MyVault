# =========================
# SEQUENCE (SE_xxx), disimpan di MYVVAVLT_MSTSEQS: { VSEQNM: "SE_MSTUSERS", ISEQVAL: 5 }
# =========================
from pymongo import ReturnDocument
from pymongo.database import Database

from core.database import sCOL_SEQS


def next_seq(pDb: Database, pSeqName: str) -> int:
    # Atomik: aman walaupun dua request mengambil nomor bersamaan
    vDoc = pDb[sCOL_SEQS].find_one_and_update(
        {"VSEQNM": pSeqName},
        {"$inc": {"ISEQVAL": 1}},
        upsert=True,
        return_document=ReturnDocument.AFTER,
    )
    return int(vDoc["ISEQVAL"])
