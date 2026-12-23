# =========================
# ENDPOINT CADANGAN (/api/backups/...)
# =========================
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from core.auth_deps import get_session, Session
from core.database import get_db
from core.i18n import tr, vLangCtx
from core.response import res
from services.backup import backup_service, restore_service

router = APIRouter(prefix="/api/backups", tags=["backup"])


class RestoreIn(BaseModel):
    method: Literal["pin", "email"]
    code: str = Field(pattern=r"^[0-9]{6}$")


@router.get("")
def backups(vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), {
        "Items": backup_service.list_backups(), "CanRestore": restore_service.may_restore(vSession.vUser),
        "CanPin": vSession.vDevice["BTRUSTED"] == "Y" and bool(vSession.vUser.get("VPINHASH")),
    })


@router.post("")
def make(vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), backup_service.make(get_db(), vSession.iUserId))


@router.post("/code")
def code(vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), restore_service.send_code(get_db(), vSession.vUser, vLangCtx.get()))


@router.get("/{sName}/url")
def url(sName: str, vSession: Session = Depends(get_session)):
    """File cadangan terkunci MASTER_KEY, jadi tidak bisa dibaca hanya dengan mengunduhnya."""
    return res(1, tr("OK"), {"Url": backup_service.url(sName)})


@router.get("/{sName}/preview")
def preview(sName: str, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), restore_service.preview(get_db(), vSession.vUser, sName))


@router.post("/{sName}/restore")
def restore(sName: str, vBody: RestoreIn, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), restore_service.restore(get_db(), vSession.vUser, vSession.vDevice, sName, vBody.method, vBody.code))
