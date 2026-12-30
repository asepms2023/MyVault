# =========================
# ENDPOINT NOTIFIKASI (/api/notices)
# =========================
from typing import Literal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field

from core.auth_deps import get_session, Session
from core.database import get_db
from core.i18n import tr
from core.response import res
from services.notice import notice_service
from services.share import share_service

router = APIRouter(prefix="/api/notices", tags=["notice"])


class RemoveIn(BaseModel):
    ids: list[int] = Field(default=[], max_length=100)
    old: bool = False  # semua dari bulan-bulan sebelum bulan ini
    tab: Literal["", "all", "new", "read"] = ""  # "Pilih semua": seluruh isi tab ini, bukan hanya satu halaman
    upTo: int = 0  # nomor terbaru yang sudah terlihat; notifikasi yang masuk sesudahnya tidak ikut terhapus


class MarkIn(BaseModel):
    ids: list[int] = Field(default=[], max_length=100)
    read: bool = True


@router.get("")
def notices(tab: Literal["all", "new", "read"] = "all", page: int = 1, size: int = Query(default=20, ge=1, le=50),
            vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), notice_service.list_notices(get_db(), vSession.iUserId, tab, page, size))


@router.get("/count")
def count(vSession: Session = Depends(get_session)):
    """Angka di lonceng dan di menu Dibagikan."""
    vDb = get_db()
    return res(1, tr("OK"), {"Unread": notice_service.unread(vDb, vSession.iUserId), "Requests": share_service.pending(vDb, vSession.iUserId)})


@router.post("/mark")
def mark(vBody: MarkIn, vSession: Session = Depends(get_session)):
    notice_service.mark(get_db(), vSession.iUserId, vBody.ids, vBody.read)
    return res(1, tr("OK"))


@router.post("/remove")
def remove(vBody: RemoveIn, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), {"Done": notice_service.remove(get_db(), vSession.iUserId, vBody.ids, vBody.old, vBody.tab, vBody.upTo)})
