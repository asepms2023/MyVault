# =========================
# JADWAL HARIAN (Vercel Cron, lihat vercel.json): cadangan, lalu bersih-bersih dan pengingat
# Vercel mengirim "Authorization: Bearer <CRON_SECRET>". Tanpa CRON_SECRET, alamat ini selalu ditolak.
# =========================
import hmac
import logging

from fastapi import APIRouter, Request

from core.database import get_db
from core.errors import AppError
from core.i18n import tr
from core.response import res
from core.settings import get_settings
from services.backup import backup_service
from services.vault import housekeeping
from services.warranty import remind

router = APIRouter(prefix="/api/cron", tags=["cron"])
vLog = logging.getLogger("myvvavlt")


def _check(pRequest: Request) -> None:
    sSecret = get_settings().CRON_SECRET
    sGiven = pRequest.headers.get("Authorization", "")
    if not sSecret or not hmac.compare_digest(sGiven.encode(), f"Bearer {sSecret}".encode()):
        raise AppError(401, "NOT_SIGNED_IN")


@router.get("/morning")
def morning(vRequest: Request):
    """Pengingat garansi, sekitar jam 07.00-08.00 WIB."""
    _check(vRequest)
    nSent = remind.run_now(get_db())
    vLog.info(f"Cron | {nSent} pengingat garansi")
    return res(1, tr("OK"), {"Sent": nSent})


@router.get("/daily")
def daily(vRequest: Request):
    _check(vRequest)
    vDb = get_db()
    bBackup = backup_service.run(vDb)
    housekeeping.run_now(vDb)
    vLog.info(f"Cron | cadangan {'berhasil' if bBackup else 'GAGAL'}")
    # Status 503 membuat kegagalan terlihat merah di log Vercel
    return res(1 if bBackup else 0, tr("OK" if bBackup else "STORAGE_DOWN"), {"Backup": bBackup}, 200 if bBackup else 503)
