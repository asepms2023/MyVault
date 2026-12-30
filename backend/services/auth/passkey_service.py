# =========================
# BUKA KUNCI DENGAN SIDIK JARI / FACE ID / WINDOWS HELLO (WebAuthn), pola sama dengan myfinaa
# - Satu kunci per PERANGKAT TEPERCAYA, disimpan di baris perangkatnya (MYVVAVLT_MSTDEVICES). Perangkat dicabut, keluar,
#   ganti password, atau salah PIN 5 kali: kunci ini ikut tidak berlaku.
# - Mengaktifkan wajib: sudah masuk + perangkat tepercaya + PIN benar. PIN selalu tetap bisa dipakai.
# - Data sidik jari tidak pernah dikirim: server hanya menyimpan kunci publik dan memeriksa tanda tangan.
# - Tantangan berlaku 5 menit, sekali pakai, dan terikat ke alamat yang memintanya.
# Kolom: VPKCRED, VPKKEY, IPKSIGN, DPKSET, VPKCHAL, VPKCHALKIND, VPKORIGIN, DPKCHAL
# =========================
import json
from datetime import timedelta
from urllib.parse import urlparse

from pymongo import ReturnDocument

from core.audit import write_audit
from core.database import sCOL_DEVICES, sCOL_USERS
from core.errors import AppError
from core.settings import get_settings
from core.timeutil import now_utc
from services.auth.device_service import check_pin, find_trusted, open_session

nCHAL_MINUTES = 5
vCHAL_CLEAR = {"VPKCHAL": "", "VPKCHALKIND": "", "VPKORIGIN": "", "DPKCHAL": ""}
vKEY_CLEAR = {"VPKCRED": "", "VPKKEY": "", "IPKSIGN": "", "DPKSET": ""}


def has_passkey(pDevice: dict | None) -> bool:
    return bool(pDevice and pDevice.get("VPKCRED"))


def _origin(pOrigin: str | None) -> str:
    """Kunci terikat ke alamat website. Hanya dua alamat milik simpanaa yang diterima."""
    vSet = get_settings()
    aOk = [vSet.public_url(), vSet.FRONTEND_ORIGIN.rstrip("/")]
    sOrigin = (pOrigin or "").rstrip("/")
    if sOrigin not in aOk:
        raise AppError(403, "BIO_FAILED")
    return sOrigin


def _rp(pOrigin: str) -> str:
    return urlparse(pOrigin).hostname or "localhost"


def _save_challenge(pDb, pDevice: dict, pChallenge: bytes, pKind: str, pOrigin: str) -> None:
    from webauthn.helpers import bytes_to_base64url
    pDb[sCOL_DEVICES].update_one({"IDEVICEID": pDevice["IDEVICEID"]}, {"$set": {
        "VPKCHAL": bytes_to_base64url(pChallenge), "VPKCHALKIND": pKind, "VPKORIGIN": pOrigin, "DPKCHAL": now_utc()}})


def _take_challenge(pDb, pDevice: dict, pKind: str) -> tuple[bytes, str]:
    """Diambil dan dihapus dalam satu langkah, jadi dua permintaan bersamaan tidak bisa memakai tantangan yang sama."""
    from webauthn.helpers import base64url_to_bytes
    vOld = pDb[sCOL_DEVICES].find_one_and_update(
        {"IDEVICEID": pDevice["IDEVICEID"], "VPKCHALKIND": pKind, "DPKCHAL": {"$gt": now_utc() - timedelta(minutes=nCHAL_MINUTES)}},
        {"$unset": vCHAL_CLEAR}, return_document=ReturnDocument.BEFORE)
    if not vOld:
        raise AppError(400, "BIO_EXPIRED")
    return base64url_to_bytes(vOld["VPKCHAL"]), vOld["VPKORIGIN"]


def _options(pOptions) -> dict:
    from webauthn import options_to_json
    return json.loads(options_to_json(pOptions))


# =========================
# MENGAKTIFKAN & MEMATIKAN (sudah masuk)
# =========================
def _trusted(pDevice: dict, pUser: dict) -> None:
    if pDevice["BTRUSTED"] != "Y" or not pUser.get("VPINHASH"):
        raise AppError(400, "PIN_NOT_HERE")


def register_options(pDb, pUser: dict, pDevice: dict, pPin: str, pOrigin: str | None) -> dict:
    from webauthn import generate_registration_options
    from webauthn.helpers.structs import (
        AuthenticatorAttachment, AuthenticatorSelectionCriteria, ResidentKeyRequirement, UserVerificationRequirement,
    )
    _trusted(pDevice, pUser)
    sOrigin = _origin(pOrigin)
    check_pin(pDb, pUser, pDevice, pPin)
    pDb[sCOL_DEVICES].update_one({"IDEVICEID": pDevice["IDEVICEID"]}, {"$set": {"IPINFAIL": 0}})
    vOptions = generate_registration_options(
        rp_id=_rp(sOrigin), rp_name="simpanaa", user_name=pUser["VUSERNAME"], user_id=f"simpanaa-{pUser['IUSERID']}".encode(),
        user_display_name=pUser["VDISPNAME"], timeout=nCHAL_MINUTES * 60000,
        authenticator_selection=AuthenticatorSelectionCriteria(
            authenticator_attachment=AuthenticatorAttachment.PLATFORM, resident_key=ResidentKeyRequirement.DISCOURAGED,
            user_verification=UserVerificationRequirement.REQUIRED))
    _save_challenge(pDb, pDevice, vOptions.challenge, "REG", sOrigin)
    return _options(vOptions)


def register(pDb, pUser: dict, pDevice: dict, pCredential: dict) -> None:
    from webauthn import verify_registration_response
    from webauthn.helpers import bytes_to_base64url
    _trusted(pDevice, pUser)
    bChallenge, sOrigin = _take_challenge(pDb, pDevice, "REG")
    try:
        vDone = verify_registration_response(credential=pCredential, expected_challenge=bChallenge, expected_rp_id=_rp(sOrigin),
                                             expected_origin=sOrigin, require_user_verification=True)
    except Exception as vError:  # apa pun yang salah pada kiriman: ditolak, tanpa rincian teknis
        raise AppError(400, "BIO_FAILED") from vError
    pDb[sCOL_DEVICES].update_one({"IDEVICEID": pDevice["IDEVICEID"]}, {"$set": {
        "VPKCRED": bytes_to_base64url(vDone.credential_id), "VPKKEY": bytes_to_base64url(vDone.credential_public_key),
        "IPKSIGN": vDone.sign_count, "DPKSET": now_utc()}})
    write_audit(pDb, pUser["IUSERID"], "BIO_ON", "DEVICE", pDevice["IDEVICEID"], {"Name": pDevice["VDEVNM"]})


def remove(pDb, pUser: dict, pDevice: dict) -> None:
    if pDb[sCOL_DEVICES].update_one({"IDEVICEID": pDevice["IDEVICEID"], "VPKCRED": {"$exists": True}},
                                    {"$unset": {**vKEY_CLEAR, **vCHAL_CLEAR}}).modified_count:
        write_audit(pDb, pUser["IUSERID"], "BIO_OFF", "DEVICE", pDevice["IDEVICEID"], {"Name": pDevice["VDEVNM"]})


# =========================
# MEMBUKA KUNCI (belum masuk; perangkat dikenali dari cookie-nya)
# =========================
def _locked_device(pDb, pDeviceToken: str | None) -> tuple[dict, dict]:
    vDevice = find_trusted(pDb, pDeviceToken)
    vUser = pDb[sCOL_USERS].find_one({"IUSERID": vDevice["IUSERID"], "BACTIVE": "Y"}) if vDevice else None
    if not vUser:
        raise AppError(423, "DEVICE_UNKNOWN")
    if not has_passkey(vDevice):
        raise AppError(400, "BIO_OFF")
    return vDevice, vUser


def unlock_options(pDb, pDeviceToken: str | None, pOrigin: str | None) -> dict:
    from webauthn import generate_authentication_options
    from webauthn.helpers import base64url_to_bytes
    from webauthn.helpers.structs import PublicKeyCredentialDescriptor, UserVerificationRequirement
    vDevice, _ = _locked_device(pDb, pDeviceToken)
    sOrigin = _origin(pOrigin)
    vOptions = generate_authentication_options(
        rp_id=_rp(sOrigin), timeout=nCHAL_MINUTES * 60000, user_verification=UserVerificationRequirement.REQUIRED,
        allow_credentials=[PublicKeyCredentialDescriptor(id=base64url_to_bytes(vDevice["VPKCRED"]))])
    _save_challenge(pDb, vDevice, vOptions.challenge, "OPEN", sOrigin)
    return _options(vOptions)


def unlock(pDb, pDeviceToken: str | None, pCredential: dict) -> tuple[dict, str]:
    from webauthn import verify_authentication_response
    from webauthn.helpers import base64url_to_bytes
    vDevice, vUser = _locked_device(pDb, pDeviceToken)
    bChallenge, sOrigin = _take_challenge(pDb, vDevice, "OPEN")
    if pCredential.get("id") != vDevice["VPKCRED"]:
        raise AppError(400, "BIO_FAILED")
    try:
        vDone = verify_authentication_response(
            credential=pCredential, expected_challenge=bChallenge, expected_rp_id=_rp(sOrigin), expected_origin=sOrigin,
            credential_public_key=base64url_to_bytes(vDevice["VPKKEY"]), credential_current_sign_count=vDevice.get("IPKSIGN") or 0,
            require_user_verification=True)
    except Exception as vError:
        raise AppError(400, "BIO_FAILED") from vError
    pDb[sCOL_DEVICES].update_one({"IDEVICEID": vDevice["IDEVICEID"]}, {"$set": {"IPKSIGN": vDone.new_sign_count}})
    return vUser, open_session(pDb, vDevice)
