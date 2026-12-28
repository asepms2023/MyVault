# =========================
# ENDPOINT PENGATURAN (/api/account/...): profil, tampilan, password, PIN, email kedua, perangkat
# =========================
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from core.auth_deps import get_session, Session
from core.database import get_db
from core.errors import AppError
from core.i18n import tr
from core.response import res
from services.auth import account_service, device_service, mail_prefs
from services.auth.user_common import confirm_password, public_user
from services.vault.common import user_names

router = APIRouter(prefix="/api/account", tags=["account"])


class PasswordIn(BaseModel):
    password: str = Field(default="", max_length=128)


class ProfileIn(PasswordIn):
    displayName: str = Field(max_length=200)
    username: str = Field(max_length=100)


class PreferencesIn(BaseModel):
    theme: str = Field(pattern="^(LIGHT|DARK)$")
    lang: str = Field(pattern="^(ID|EN)$")
    accent: str = Field(pattern="^#[0-9A-Fa-f]{6}$")


class ShareColorIn(BaseModel):
    on: bool


class MailIn(BaseModel):
    mail: Literal["DEVICE", "STORAGE", "SHAREREQ", "SHAREEND", "SHARELONG", "BACKUP"]
    on: bool


class SlotIn(BaseModel):
    app: bool = False
    email: bool = False


class NotifyKindIn(BaseModel):
    on: bool
    slots: dict[str, SlotIn] = Field(default={}, max_length=10)


class NotifyIn(BaseModel):
    email: bool
    kinds: dict[str, NotifyKindIn] = Field(max_length=30)


class ChangePasswordIn(BaseModel):
    currentPassword: str = Field(max_length=128)
    newPassword: str = Field(max_length=128)


class ChangePinIn(PasswordIn):
    pin: str = Field(pattern=r"^[0-9]{6}$")


class Email2In(PasswordIn):
    email: str = Field(max_length=200)


class Email2OtpIn(BaseModel):
    email: str = Field(max_length=200)
    otp: str = Field(pattern=r"^[0-9]{6}$")


@router.put("/profile")
def profile(vBody: ProfileIn, vSession: Session = Depends(get_session)):
    vUser = account_service.update_profile(get_db(), vSession.vUser, vBody.displayName, vBody.username, vBody.password)
    return res(1, tr("OK"), public_user(vUser))


@router.put("/preferences")
def preferences(vBody: PreferencesIn, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), public_user(
        account_service.update_preferences(get_db(), vSession.vUser, vBody.theme, vBody.lang, vBody.accent)))


@router.put("/share-color")
def share_color(vBody: ShareColorIn, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), public_user(account_service.set_share_color(get_db(), vSession.vUser, vBody.on)))


@router.get("/people")
def people(vSession: Session = Depends(get_session)):
    """Nama pengguna lain, untuk filter Aktivitas."""
    vNames = user_names(get_db())
    return res(1, tr("OK"), [{"Id": i, "Name": s} for i, s in vNames.items() if i != vSession.iUserId])


@router.put("/mails")
def mails(vBody: MailIn, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), public_user(mail_prefs.save(get_db(), vSession.vUser, vBody.mail, vBody.on)))


@router.get("/notify")
def notify_get(vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), mail_prefs.prefs(vSession.vUser))


@router.put("/notify")
def notify_put(vBody: NotifyIn, vSession: Session = Depends(get_session)):
    vUser = mail_prefs.save_all(get_db(), vSession.vUser, vBody.email, {s: v.model_dump() for s, v in vBody.kinds.items()})
    return res(1, tr("OK"), mail_prefs.prefs(vUser))


@router.post("/password")
def password(vBody: ChangePasswordIn, vSession: Session = Depends(get_session)):
    account_service.change_password(get_db(), vSession.vUser, vSession.iDeviceId, vBody.currentPassword,
                                    vBody.newPassword)
    return res(1, tr("OK"))


@router.post("/pin")
def pin(vBody: ChangePinIn, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), public_user(
        account_service.set_pin(get_db(), vSession.vUser, vBody.pin, vBody.password)))


# =========================
# EMAIL KEDUA
# =========================
@router.post("/email2")
def email2(vBody: Email2In, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), account_service.request_email2(get_db(), vSession.vUser, vBody.email, vBody.password))


@router.post("/email2/verify")
def email2_verify(vBody: Email2OtpIn, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), public_user(
        account_service.verify_email2(get_db(), vSession.vUser, vBody.email, vBody.otp)))


@router.post("/email2/remove")
def email2_remove(vBody: PasswordIn, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), public_user(account_service.remove_email2(get_db(), vSession.vUser, vBody.password)))


# =========================
# PERANGKAT SAYA
# =========================
@router.get("/devices")
def devices(vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), device_service.list_devices(get_db(), vSession.iUserId, vSession.iDeviceId))


@router.post("/devices/{iDeviceId}/revoke")
def revoke(iDeviceId: int, vBody: PasswordIn, vSession: Session = Depends(get_session)):
    confirm_password(get_db(), vSession.vUser, vBody.password)
    if not device_service.revoke(get_db(), vSession.iUserId, iDeviceId):
        raise AppError(404, "NOT_FOUND")
    return res(1, tr("OK"))
