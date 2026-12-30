# =========================
# ENDPOINT MASUK (/api/auth/...): status, daftar, login, PIN, lupa password
# =========================
from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field

from core.auth_deps import find_session, get_session, Session
from core.database import get_db, sCOL_USERS
from core.i18n import tr, vLangCtx
from core.response import res
from core.security import device_cookie, known_cookie, sCOOKIE_DEVICE, sCOOKIE_SESSION, session_cookie
from services.auth import account_service, auth_service, device_service
from services.auth.user_common import public_user

router = APIRouter(prefix="/api/auth", tags=["auth"])
sOTP = r"^[0-9]{6}$"


class RegisterIn(BaseModel):
    username: str = Field(max_length=100)
    displayName: str = Field(max_length=200)
    email: str = Field(max_length=200)
    password: str = Field(max_length=128)


class OtpIn(BaseModel):
    email: str = Field(max_length=200)
    otp: str = Field(pattern=sOTP)


class LoginIn(BaseModel):
    identity: str = Field(min_length=1, max_length=200)
    password: str = Field(min_length=1, max_length=128)


class PinIn(BaseModel):
    pin: str = Field(pattern=sOTP)


class TrustIn(PinIn):
    password: str = Field(default="", max_length=128)
    newPin: bool = False


class EmailIn(BaseModel):
    email: str = Field(max_length=200)


class ResetIn(BaseModel):
    ticket: str = Field(min_length=10, max_length=200)
    password: str = Field(max_length=128)


# =========================
# STATUS: ACTIVE (login) | LOCKED (perangkat tepercaya, perlu PIN) | OUT (perlu password)
# =========================
@router.get("/status")
def status(vRequest: Request):
    vDb = get_db()
    vSession = find_session(vRequest)
    if vSession:
        return res(1, tr("OK"), {"State": "ACTIVE", "User": public_user(vSession.vUser),
                                 "Trusted": vSession.vDevice["BTRUSTED"] == "Y"})
    vDevice = device_service.find_trusted(vDb, vRequest.cookies.get(sCOOKIE_DEVICE))
    vUser = vDb[sCOL_USERS].find_one({"IUSERID": vDevice["IUSERID"], "BACTIVE": "Y"}) if vDevice else None
    if vUser and vUser.get("VPINHASH"):
        return res(1, tr("OK"), {"State": "LOCKED", "DisplayName": vUser["VDISPNAME"], "Passkey": bool(vDevice.get("VPKCRED"))})
    return res(1, tr("OK"), {"State": "OUT", "RegistrationOpen": auth_service.is_registration_open(vDb)})


def _signed_in(pRequest: Request, pUser: dict):
    sToken, bTrusted = device_service.start_session(
        get_db(), pUser, pRequest.cookies.get(sCOOKIE_DEVICE), pRequest.headers.get("user-agent", ""))
    vResp = res(1, tr("OK"), {"State": "ACTIVE", "User": public_user(pUser), "Trusted": bTrusted})
    vResp.set_cookie(value=sToken, **session_cookie())
    return vResp


@router.post("/register")
def register(vBody: RegisterIn):
    vData = auth_service.register(get_db(), vBody.username, vBody.displayName, vBody.email, vBody.password,
                                  vLangCtx.get())
    return res(1, tr("OK"), vData)


@router.post("/register/verify")
def register_verify(vBody: OtpIn, vRequest: Request):
    return _signed_in(vRequest, auth_service.finish_register(get_db(), vBody.email, vBody.otp))


@router.post("/login")
def login(vBody: LoginIn, vRequest: Request):
    return _signed_in(vRequest, auth_service.login(get_db(), vBody.identity, vBody.password))


# =========================
# PERANGKAT TEPERCAYA & PIN
# =========================
@router.post("/trust")
def trust(vBody: TrustIn, vRequest: Request, vSession: Session = Depends(get_session)):
    vDb = get_db()
    vUser = vSession.vUser
    if vBody.newPin or not vUser.get("VPINHASH"):
        vUser = account_service.set_pin(vDb, vUser, vBody.pin, vBody.password)
    else:
        device_service.check_pin(vDb, vUser, vSession.vDevice, vBody.pin)
    vKnown = known_cookie(vUser["IUSERID"])
    sToken = device_service.trust_device(vDb, vUser, vSession.vDevice, vRequest.cookies.get(vKnown["key"]))
    vResp = res(1, tr("OK"), {"State": "ACTIVE", "User": public_user(vUser), "Trusted": True})
    vResp.set_cookie(value=sToken, **device_cookie())
    vResp.set_cookie(value=device_service.known_mark(vUser), **vKnown)
    return vResp


def opened(pUser: dict, pToken: str):
    vResp = res(1, tr("OK"), {"State": "ACTIVE", "User": public_user(pUser), "Trusted": True})
    vResp.set_cookie(value=pToken, **session_cookie())
    return vResp


@router.post("/unlock")
def unlock(vBody: PinIn, vRequest: Request):
    return opened(*device_service.unlock(get_db(), vRequest.cookies.get(sCOOKIE_DEVICE), vBody.pin))


@router.post("/lock")
def lock(vRequest: Request):
    """Kunci layar: perangkat tepercaya kembali ke PIN, perangkat lain keluar."""
    vSession = find_session(vRequest)
    if vSession:
        device_service.end_session(get_db(), vSession.vDevice, False)
    vRequest.state.sNewToken = None
    vResp = res(1, tr("OK"))
    vResp.delete_cookie(sCOOKIE_SESSION, path="/")
    return vResp


@router.post("/logout")
def logout(vRequest: Request, vSession: Session = Depends(get_session)):
    """Keluar: perangkat ini dilupakan, berikutnya wajib login password."""
    device_service.end_session(get_db(), vSession.vDevice, True)
    vRequest.state.sNewToken = None
    vResp = res(1, tr("OK"))
    vResp.delete_cookie(sCOOKIE_SESSION, path="/")
    vResp.delete_cookie(sCOOKIE_DEVICE, path="/")
    return vResp


@router.post("/logout-all")
def logout_all(vRequest: Request, vSession: Session = Depends(get_session)):
    """Keluar dari semua perangkat, termasuk perangkat ini."""
    device_service.revoke(get_db(), vSession.iUserId)
    vRequest.state.sNewToken = None
    vResp = res(1, tr("OK"))
    vResp.delete_cookie(sCOOKIE_SESSION, path="/")
    vResp.delete_cookie(sCOOKIE_DEVICE, path="/")
    return vResp


# =========================
# LUPA PASSWORD
# =========================
@router.post("/forgot")
def forgot(vBody: EmailIn):
    return res(1, tr("OTP_SENT"), auth_service.forgot(get_db(), vBody.email))


@router.post("/forgot/verify")
def forgot_verify(vBody: OtpIn):
    return res(1, tr("OK"), {"Ticket": auth_service.verify_reset(get_db(), vBody.email, vBody.otp)})


@router.post("/forgot/reset")
def forgot_reset(vBody: ResetIn):
    auth_service.reset_password(get_db(), vBody.ticket, vBody.password)
    return res(1, tr("OK"))
