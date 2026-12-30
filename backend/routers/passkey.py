# =========================
# ENDPOINT SIDIK JARI / FACE ID / WINDOWS HELLO: /api/auth/passkey/...
# =========================
from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel

from core.auth_deps import get_session, Session
from core.database import get_db
from core.i18n import tr
from core.response import res
from core.security import sCOOKIE_DEVICE
from routers.auth import opened, PinIn
from services.auth import passkey_service

router = APIRouter(prefix="/api/auth/passkey", tags=["auth"])


class CredentialIn(BaseModel):
    credential: dict


@router.post("/register-options")
def register_options(vBody: PinIn, vRequest: Request, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), passkey_service.register_options(get_db(), vSession.vUser, vSession.vDevice, vBody.pin, vRequest.headers.get("origin")))


@router.post("/register")
def register(vBody: CredentialIn, vSession: Session = Depends(get_session)):
    passkey_service.register(get_db(), vSession.vUser, vSession.vDevice, vBody.credential)
    return res(1, tr("OK"))


@router.post("/remove")
def remove(vSession: Session = Depends(get_session)):
    passkey_service.remove(get_db(), vSession.vUser, vSession.vDevice)
    return res(1, tr("OK"))


@router.post("/unlock-options")
def unlock_options(vRequest: Request):
    return res(1, tr("OK"), passkey_service.unlock_options(get_db(), vRequest.cookies.get(sCOOKIE_DEVICE), vRequest.headers.get("origin")))


@router.post("/unlock")
def unlock(vBody: CredentialIn, vRequest: Request):
    return opened(*passkey_service.unlock(get_db(), vRequest.cookies.get(sCOOKIE_DEVICE), vBody.credential))
