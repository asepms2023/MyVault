# =========================
# ENDPOINT BERKAS (/api/vault/...): folder, file, pencarian, sampah, aktivitas, penyimpanan
# =========================
from datetime import date, datetime, time
from typing import Literal
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field

from core.auth_deps import get_session, Session
from core.database import get_db
from core.i18n import tr
from core.response import res
from core.settings import get_settings
from services.backup import backup_service
from services.vault import (
    log_trash, activity_service, browse_service, bulk_service, file_service, housekeeping, item_service, name_service,
    storage_service, trash_service,
)
from services.warranty import remind

router = APIRouter(prefix="/api/vault", tags=["vault"])
Kind = Literal["FILE", "FOLDER"]
Space = Literal["mine", "shared"]
Conflict = Literal["keep", "replace"]  # bila nama sudah ada: beri angka, atau ganti isi file lama


def _flag(pSpace: str) -> str:
    return "Y" if pSpace == "shared" else "N"


def _range(*pDays: date | None) -> list[datetime | None]:
    vZone = ZoneInfo(get_settings().APP_TIMEZONE)
    return [datetime.combine(d, time.min, vZone) if d else None for d in pDays]


class FolderIn(BaseModel):
    name: str = Field(max_length=300)
    parentId: int | None = None
    space: Space = "mine"
    keep: bool = False


class FolderEditIn(BaseModel):
    name: str = Field(max_length=300)
    note: str = Field(default="", max_length=2000)


class FileEditIn(FolderEditIn):
    sensitive: bool = False


class UploadIn(BaseModel):
    name: str = Field(max_length=300)
    size: int = Field(ge=0)
    folderId: int | None = None
    space: Space = "mine"
    thumb: bool = False
    conflict: Conflict = "keep"
    warrantyId: int | None = None  # file untuk menu Garansi, bukan Berkas
    docType: Literal["RECEIPT", "CARD", "BOX", "MANUAL", "OTHER"] = "OTHER"


class ItemIn(BaseModel):
    kind: Kind
    id: int


class BulkItemIn(ItemIn):
    conflict: Conflict = "keep"


class BulkIn(BaseModel):
    items: list[BulkItemIn] = Field(min_length=1, max_length=300)

    def pairs(self) -> list[tuple[str, int, str]]:
        return [(v.kind, v.id, v.conflict) for v in self.items]


class TrashItemIn(BaseModel):
    kind: Literal["FILE", "FOLDER", "SHARE", "WARRANTY", "NOTICE", "ACTIVITY"]
    id: int


class BulkTrashIn(BaseModel):
    items: list[TrashItemIn] = Field(min_length=1, max_length=300)

    def pairs(self) -> list[tuple[str, int, str]]:
        return [(v.kind, v.id, "") for v in self.items]


class BulkTargetIn(BulkIn):
    folderId: int | None = None
    space: Space = "mine"


class MoveIn(ItemIn):
    folderId: int | None = None
    space: Space = "mine"


# =========================
# MELIHAT & MENCARI
# =========================
@router.get("/items")
def items(space: Space = "mine", folder: int | None = None, vSession: Session = Depends(get_session)):
    vDb = get_db()
    backup_service.maybe_run(vDb)  # lebih dulu: dicadangkan sebelum ada yang dibersihkan
    housekeeping.maybe_run(vDb)
    remind.maybe_run(vDb)
    return res(1, tr("OK"), browse_service.list_items(vDb, vSession.iUserId, _flag(space), folder))


@router.get("/search")
def search(q: str = "", kind: Literal["", "PDF", "IMAGE", "DOC"] = "", sensitive: bool = False,
           since: date | None = None, until: date | None = None, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), browse_service.search(get_db(), vSession.iUserId, q[:100], kind, sensitive, *_range(since, until)))


@router.get("/names")
def names(space: Space = "mine", folder: int | None = None, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), name_service.list_names(get_db(), vSession.iUserId, folder, _flag(space)))


@router.get("/tree")
def tree(vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), browse_service.folder_tree(get_db(), vSession.iUserId))


@router.get("/links/{sCode}")
def link(sCode: str, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), browse_service.open_link(get_db(), vSession.iUserId, sCode))


# =========================
# FOLDER
# =========================
@router.post("/folders")
def folder_create(vBody: FolderIn, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), item_service.create_folder(get_db(), vSession.iUserId, vBody.name, vBody.parentId, _flag(vBody.space), vBody.keep))


@router.put("/folders/{iId}")
def folder_update(iId: int, vBody: FolderEditIn, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), item_service.update_folder(get_db(), vSession.iUserId, iId, vBody.name, vBody.note))


# =========================
# FILE
# =========================
@router.post("/files")
def file_init(vBody: UploadIn, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), file_service.init_upload(get_db(), vSession.iUserId, vBody.name, vBody.size, vBody.folderId,
                                                     _flag(vBody.space), vBody.thumb, vBody.conflict, vBody.warrantyId, vBody.docType))


@router.post("/files/{iId}/complete")
def file_complete(iId: int, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), file_service.complete_upload(get_db(), vSession.iUserId, iId))


@router.post("/files/{iId}/abort")
def file_abort(iId: int, vSession: Session = Depends(get_session)):
    file_service.abort_upload(get_db(), vSession.iUserId, iId)
    return res(1, tr("OK"))


@router.get("/files/{iId}")
def file_open(iId: int, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), file_service.open_file(get_db(), vSession.iUserId, iId))


@router.post("/files/{iId}/downloaded")
def file_downloaded(iId: int, vSession: Session = Depends(get_session)):
    file_service.mark_downloaded(get_db(), vSession.iUserId, iId)
    return res(1, tr("OK"))


@router.put("/files/{iId}")
def file_update(iId: int, vBody: FileEditIn, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), item_service.update_file(get_db(), vSession.iUserId, iId, vBody.name, vBody.note, vBody.sensitive))


# =========================
# PINDAH & SAMPAH
# =========================
@router.post("/move")
def move(vBody: MoveIn, vSession: Session = Depends(get_session)):
    item_service.move(get_db(), vSession.iUserId, vBody.kind, vBody.id, vBody.folderId, _flag(vBody.space))
    return res(1, tr("OK"))


@router.get("/trash")
def trash_list(vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), trash_service.list_trash(get_db(), vSession.iUserId))


@router.post("/trash")
def trash_add(vBody: TrashItemIn, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), {"Links": trash_service.trash(get_db(), vSession.iUserId, vBody.kind, vBody.id)})


@router.post("/trash/restore")
def trash_restore(vBody: TrashItemIn, vSession: Session = Depends(get_session)):
    trash_service.restore(get_db(), vSession.iUserId, vBody.kind, vBody.id)
    return res(1, tr("OK"))


@router.post("/trash/purge")
def trash_purge(vBody: TrashItemIn, vSession: Session = Depends(get_session)):
    trash_service.purge(get_db(), vSession.iUserId, vBody.kind, vBody.id)
    return res(1, tr("OK"))


# =========================
# BANYAK BERKAS SEKALIGUS
# =========================
@router.post("/bulk/move")
def bulk_move(vBody: BulkTargetIn, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), bulk_service.move(get_db(), vSession.iUserId, vBody.pairs(), vBody.folderId, _flag(vBody.space)))


@router.post("/bulk/copy")
def bulk_copy(vBody: BulkTargetIn, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), bulk_service.copy(get_db(), vSession.iUserId, vBody.pairs(), vBody.folderId, _flag(vBody.space)))


@router.post("/bulk/trash")
def bulk_trash(vBody: BulkTrashIn, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), bulk_service.trash(get_db(), vSession.iUserId, vBody.pairs()))


@router.post("/bulk/restore")
def bulk_restore(vBody: BulkTrashIn, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), bulk_service.restore(get_db(), vSession.iUserId, vBody.pairs()))


@router.post("/bulk/purge")
def bulk_purge(vBody: BulkTrashIn, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), bulk_service.purge(get_db(), vSession.iUserId, vBody.pairs()))


# =========================
# AKTIVITAS & PENYIMPANAN
# =========================
@router.get("/activity")
def activity(cursor: int | None = None, oldest: bool = False, q: str = "", who: str = Query(default="", pattern=r"^(me|other|[0-9]{1,9})?$"),
             kind: Literal["", "VAULT", "ACCOUNT"] = "", since: date | None = None, until: date | None = None,
             every: bool = False, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), activity_service.list_activity(get_db(), vSession.iUserId, cursor, oldest, q[:100], who, kind,
                                                           *_range(since, until), every))


class ActivityTrashIn(BaseModel):
    ids: list[int] = Field(min_length=1, max_length=3000)


@router.post("/activity/trash")
def activity_trash(vBody: ActivityTrashIn, vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), log_trash.trash(get_db(), vSession.iUserId, "ACTIVITY", {"IAUDITID": {"$in": vBody.ids}}))


@router.get("/storage")
def storage(vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), storage_service.usage(get_db()))


@router.get("/storage/status")
def storage_status(vSession: Session = Depends(get_session)):
    return res(1, tr("OK"), {"Files": storage_service.file_store_online()})
