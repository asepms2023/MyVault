# =========================
# HEALTH CHECK: GET /api/health -> API hidup + ping MongoDB
# =========================
import logging

from fastapi import APIRouter
from pymongo.errors import PyMongoError

from core.database import get_db
from core.response import res
from core.settings import get_settings, sAPP

router = APIRouter(prefix="/api", tags=["health"])
vLog = logging.getLogger("myvvavlt")


@router.get("/health")
def health():
    try:
        get_db().command("ping")
    except PyMongoError as vError:
        vLog.error(f"Health | DB ping failed | {vError!r}")
        return res(0, "Database unreachable", None, 503)
    vData = {"App": sAPP, "DbStatus": "connected"}
    if get_settings().APP_ENV != "production":
        vData["Db"] = get_settings().MONGODB_DB
    return res(1, "Running", vData)
