# =========================
# ENDPOINT BAGIKAN: /api/shares (pemilik, wajib masuk) dan /api/open (penerima, tanpa akun)
# =========================
from typing import Literal

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field

from core.auth_deps import find_session, get_session, Session
from core.database import get_db
from core.i18n import tr
from core.response import res
from services.share import mark_service, public_service, share_service

router = APIRouter(tags=["share"])


class PickIn(BaseModel):
    kind: Literal["FILE", "FOLDER"]
    id: int


class ItemsIn(BaseModel):
    items: list[PickIn] = Field(min_length=1, max_length=300)
    hidden: list[int] = Field(default=[], max_length=300)
    marks: list[int] = Field(default=[], max_length=300)  # file yang diberi watermark
    mark: str = Field(default="", max_length=200)

    def pairs(self) -> list[tuple[str, int]]:
        return [(v.kind, v.id) for v in self.items]


class ShareIn(ItemsIn):
    type: Literal["JOB", "OTHER"]
    name: str = Field(max_length=100)
    company: str = Field(default="", max_length=100)
    days: int | None = None


class TitleIn(BaseModel):
    title: str = Field(max_length=200)


class DaysIn(BaseModel):
    days: int | None


class ShareFileIn(BaseModel):
    shown: bool
    name: str = Field(max_length=300)


class MarkIn(BaseModel):
    text: str = Field(max_length=200)


class MarkFileIn(MarkIn):
    size: int
    thumb: bool = False
    of: str = Field(max_length=100)


class DownloadedIn(BaseModel):
    code: str = Field(default="", max_length=60)


class AskIn(BaseModel):
    email: str = Field(default="", max_length=200)


# =========================
# PEMILIK
# =========================
@router.get("/api/shares")
def shares(vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), share_service.list_shares(get_db(), vSession.iUserId))


@router.get("/api/shares/pending")
def pending(vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), {"Count": share_service.pending(get_db(), vSession.iUserId)})


@router.post("/api/shares/preview")
def preview(vBody: ItemsIn, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), share_service.preview(get_db(), vSession.iUserId, vBody.pairs()))


@router.post("/api/shares")
def create(vBody: ShareIn, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), share_service.create(get_db(), vSession.vUser, vBody.type, vBody.name, vBody.company, vBody.days,
                                                 vBody.pairs(), vBody.hidden, vBody.marks, vBody.mark))


@router.get("/api/shares/marks")
def marks(vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), mark_service.waiting(get_db(), vSession.iUserId))


@router.get("/api/shares/{iId}")
def detail(iId: int, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), share_service.detail(get_db(), vSession.iUserId, iId))


@router.get("/api/shares/{iId}/history")
def history(iId: int, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), share_service.history(get_db(), vSession.iUserId, iId))


@router.put("/api/shares/{iId}")
def rename(iId: int, vBody: TitleIn, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), share_service.rename(get_db(), vSession.iUserId, iId, vBody.title))


@router.post("/api/shares/{iId}/days")
def days(iId: int, vBody: DaysIn, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), share_service.set_days(get_db(), vSession.vUser, iId, vBody.days))


@router.post("/api/shares/{iId}/end")
def end_now(iId: int, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), share_service.end_now(get_db(), vSession.iUserId, iId))


@router.post("/api/shares/{iId}/reject")
def reject(iId: int, vSession: Session = Depends(get_session)):
    share_service.reject(get_db(), vSession.iUserId, iId)
    return res(1, tr("OK"))


@router.post("/api/shares/{iId}/files")
def add_items(iId: int, vBody: ItemsIn, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), share_service.add_items(get_db(), vSession.iUserId, iId, vBody.pairs(), vBody.hidden, vBody.marks, vBody.mark))


@router.put("/api/shares/{iId}/files/{iFileId}")
def update_file(iId: int, iFileId: int, vBody: ShareFileIn, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), share_service.update_file(get_db(), vSession.iUserId, iId, iFileId, vBody.shown, vBody.name))


@router.post("/api/shares/{iId}/files/{iFileId}/remove")
def remove_file(iId: int, iFileId: int, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), share_service.remove_file(get_db(), vSession.iUserId, iId, iFileId))


# Watermark: baca isi asli -> browser membuat salinan bertanda -> kirim ke B2 -> selesai
@router.put("/api/shares/{iId}/files/{iFileId}/mark")
def set_mark(iId: int, iFileId: int, vBody: MarkIn, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), share_service.set_mark(get_db(), vSession.iUserId, iId, iFileId, vBody.text))


@router.get("/api/shares/{iId}/files/{iFileId}/mark")
def mark_source(iId: int, iFileId: int, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), mark_service.source(share_service.share_file(get_db(), vSession.iUserId, iId, iFileId)))


@router.post("/api/shares/{iId}/files/{iFileId}/mark")
def mark_start(iId: int, iFileId: int, vBody: MarkFileIn, vSession: Session = Depends(get_session)):
    vFile = share_service.share_file(get_db(), vSession.iUserId, iId, iFileId)
    return res(1, tr("OK"), mark_service.start(get_db(), vSession.iUserId, vFile, vBody.size, vBody.thumb, vBody.of, vBody.text))


@router.post("/api/shares/{iId}/files/{iFileId}/mark/{iMarkId}/complete")
def mark_done(iId: int, iFileId: int, iMarkId: int, vSession: Session = Depends(get_session)):
    mark_service.complete(get_db(), share_service.share_file(get_db(), vSession.iUserId, iId, iFileId), iMarkId)
    return res(1, tr("OK"))


# =========================
# PENERIMA
# =========================
def _viewer(pRequest: Request) -> int | None:
    vSession = find_session(pRequest)
    return vSession.iUserId if vSession else None


def _agent(pRequest: Request) -> str:
    return pRequest.headers.get("user-agent", "")


@router.get("/api/open/{sToken}")
def open_share(sToken: str, vRequest: Request):
    return res(1, tr("OK"), public_service.open_share(get_db(), sToken, _viewer(vRequest), _agent(vRequest)))


@router.get("/api/open/{sToken}/{sCode}")
def open_file(sToken: str, sCode: str, vRequest: Request):
    return res(1, tr("OK"), public_service.open_file(get_db(), sToken, sCode, _viewer(vRequest), _agent(vRequest)))


@router.post("/api/open/{sToken}/downloaded")
def downloaded(sToken: str, vBody: DownloadedIn, vRequest: Request):
    public_service.downloaded(get_db(), sToken, vBody.code, _viewer(vRequest), _agent(vRequest))
    return res(1, tr("OK"))


@router.post("/api/open/{sToken}/ask")
def ask_more(sToken: str, vBody: AskIn, vRequest: Request):
    public_service.ask_more(get_db(), sToken, vBody.email, _agent(vRequest))
    return res(1, tr("OK"))
