# =========================
# DEPENDENCY: USER & PERANGKAT YANG SEDANG LOGIN
# Cookie MYV_SESSION -> JWT -> cocokkan JTI dengan MYVVAVLT_MSTDEVICES.
# Perangkat yang dicabut langsung tertolak pada request berikutnya.
# =========================
from datetime import timedelta

from fastapi import Request

from core.database import get_db, sCOL_DEVICES, sCOL_USERS
from core.errors import AppError
from core.security import (
    create_session_token, decode_session_token, nRENEW_AFTER_SECONDS, nTRUST_DAYS, sCOOKIE_SESSION,
)
from core.timeutil import now_utc


class Session:
    def __init__(self, pUser: dict, pDevice: dict):
        self.vUser = pUser
        self.vDevice = pDevice
        self.iUserId = pUser["IUSERID"]
        self.iDeviceId = pDevice["IDEVICEID"]


def find_session(pRequest: Request) -> Session | None:
    sToken = pRequest.cookies.get(sCOOKIE_SESSION)
    vPayload = decode_session_token(sToken) if sToken else None
    if not vPayload:
        return None

    vDb = get_db()
    vDevice = vDb[sCOL_DEVICES].find_one({
        "IDEVICEID": vPayload.get("did"), "IUSERID": int(vPayload["sub"]),
        "VACTIVEJTI": vPayload["jti"], "BACTIVE": "Y",
    })
    vUser = vDb[sCOL_USERS].find_one({"IUSERID": int(vPayload["sub"]), "BACTIVE": "Y"}) if vDevice else None
    if not vUser:
        pRequest.state.bClearCookie = True
        return None

    # Sliding session: cookie baru dipasang oleh middleware di app.py
    dNow = now_utc()
    if int(dNow.timestamp()) - int(vPayload["iat"]) > nRENEW_AFTER_SECONDS:
        pRequest.state.sNewToken = create_session_token(vUser["IUSERID"], vDevice["IDEVICEID"], vPayload["jti"])
        vSet = {"DLASTUSED": dNow}
        if vDevice["BTRUSTED"] == "Y":
            vSet["DEXPIRES"] = dNow + timedelta(days=nTRUST_DAYS)
        vDb[sCOL_DEVICES].update_one({"IDEVICEID": vDevice["IDEVICEID"]}, {"$set": vSet})
    return Session(vUser, vDevice)


def get_session(vRequest: Request) -> Session:
    vSession = find_session(vRequest)
    if not vSession:
        raise AppError(401, "NOT_SIGNED_IN")
    return vSession
