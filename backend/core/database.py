# =========================
# KONEKSI MONGODB ATLAS
# Client dibuat sekali lalu dipakai ulang (penting untuk serverless Vercel).
# =========================
from pymongo import MongoClient
from pymongo.database import Database

from core.settings import get_settings, sAPP

_vClient: MongoClient | None = None

sCOL_USERS = f"{sAPP}_MSTUSERS"
sCOL_DEVICES = f"{sAPP}_MSTDEVICES"
sCOL_OTPS = f"{sAPP}_TXNOTPS"
sCOL_GUARDS = f"{sAPP}_TXNGUARDS"
sCOL_AUDITS = f"{sAPP}_LOGAUDITS"
sCOL_FOLDERS = f"{sAPP}_MSTFOLDERS"
sCOL_FILES = f"{sAPP}_MSTFILES"
sCOL_SHARES = f"{sAPP}_MSTSHARES"
sCOL_WARRANTIES = f"{sAPP}_MSTWARRANTIES"
sCOL_LOGSHARES = f"{sAPP}_LOGSHARES"
sCOL_NOTICES = f"{sAPP}_TXNNOTICES"
sCOL_CONFIGS = f"{sAPP}_MSTCONFIGS"
sCOL_SEQS = f"{sAPP}_MSTSEQS"


def get_client() -> MongoClient:
    global _vClient
    if _vClient is None:
        _vClient = MongoClient(
            get_settings().MONGODB_URI,
            appname=sAPP,
            serverSelectionTimeoutMS=5000,
            tz_aware=True,  # tanggal dari database selalu bertimezone (UTC)
        )
    return _vClient


def get_db() -> Database:
    return get_client()[get_settings().MONGODB_DB]
