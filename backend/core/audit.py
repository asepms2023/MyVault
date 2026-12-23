# =========================
# AUDIT LOG (MYVVAVLT_LOGAUDITS) - append-only
# =========================
import json

from core.background import defer
from core.database import sCOL_AUDITS
from core.sequence import next_seq
from core.timeutil import now_utc


def write_audit(pDb, pActorId: int | None, pAction: str, pEntity: str, pEntityId=None, pDetail=None,
                pShared: str = "N") -> None:
    """pShared = "Y": kejadian di Berkas Bersama, terlihat di halaman Aktivitas semua akun."""
    dNow = now_utc()
    sDetail = json.dumps(pDetail, default=str) if pDetail is not None else None
    defer(_insert, pDb, pActorId, pAction, pEntity, pEntityId, sDetail, dNow, pShared)


def _insert(pDb, pActorId, pAction, pEntity, pEntityId, pDetail, pLogDt, pShared) -> None:
    pDb[sCOL_AUDITS].insert_one({
        "IAUDITID": next_seq(pDb, "SE_LOGAUDITS"),
        "DLOGDT": pLogDt,
        "IACTORID": pActorId,
        "VACTION": pAction,
        "VENTITY": pEntity,
        "IENTITYID": pEntityId,
        "VDETAIL": pDetail,
        "BSHARED": pShared,
    })
