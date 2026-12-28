# =========================
# ENDPOINT GARANSI (/api/warranties/...). Unggah file: /api/vault/files dengan warrantyId. Sampah: /api/vault/trash.
# =========================
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from core.auth_deps import get_session, Session
from core.database import get_db
from core.i18n import tr
from core.response import res
from services.warranty import remind, warranty_service

router = APIRouter(prefix="/api/warranties", tags=["warranty"])


class CoverIn(BaseModel):
    id: str = Field(default="", max_length=20)
    label: str = Field(default="", max_length=60)
    end: str = Field(max_length=10)
    remind: list[Literal["M3", "M2", "M1", "H7", "H1", "H0"]] | None = Field(default=None, max_length=6)


class WarrantyIn(BaseModel):
    name: str = Field(max_length=300)
    shared: bool = False
    covers: list[CoverIn] = Field(max_length=20)
    bought: str = Field(default="", max_length=10)
    store: str = Field(default="", max_length=100)
    serial: str = Field(default="", max_length=100)
    note: str = Field(default="", max_length=2000)


class FileTypeIn(BaseModel):
    docType: Literal["RECEIPT", "CARD", "BOX", "MANUAL", "OTHER"]


@router.get("")
def warranties(vSession: Session = Depends(get_session)):
    vDb = get_db()
    remind.maybe_run(vDb)
    return res(1, tr("OK"), warranty_service.list_all(vDb, vSession.vUser))


@router.post("")
def add(vBody: WarrantyIn, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), warranty_service.create(get_db(), vSession.vUser, vBody.model_dump()))


@router.get("/{iId}")
def one(iId: int, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), warranty_service.get_one(get_db(), vSession.vUser, iId))


@router.put("/{iId}")
def edit(iId: int, vBody: WarrantyIn, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), warranty_service.update(get_db(), vSession.vUser, iId, vBody.model_dump()))


@router.put("/{iId}/files/{iFile}")
def file_type(iId: int, iFile: int, vBody: FileTypeIn, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), warranty_service.set_file_type(get_db(), vSession.vUser, iId, iFile, vBody.docType))


@router.post("/{iId}/files/{iFile}/remove")
def file_remove(iId: int, iFile: int, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), warranty_service.remove_file(get_db(), vSession.vUser, iId, iFile))
