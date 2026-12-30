# =========================
# SIMPANAA API (MYVVAVLT) - ENTRYPOINT
# Vercel mencari file app.py dengan variabel top-level "app".
# Lokal: uvicorn app:app --reload --port 8030
# =========================
import logging
import traceback

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from starlette.background import BackgroundTask
from starlette.concurrency import run_in_threadpool
from starlette.exceptions import HTTPException as StarletteHTTPException

from core.background import run_tasks, vTasksCtx
from core.errors import AppError
from core.i18n import norm_lang, tr, vLangCtx
from core.response import res
from core.security import sCOOKIE_SESSION, session_cookie
from core.settings import get_settings
from routers import account, auth, backup, cron, health, notice, passkey, share, vault, warranty

logging.basicConfig(level=logging.INFO, format="%(levelname)s | %(name)s | %(message)s")
vLog = logging.getLogger("myvvavlt")


def create_app() -> FastAPI:
    vCfg = get_settings()
    bIsProd = vCfg.APP_ENV == "production"

    # Dokumentasi API (/api/docs) hanya aktif di development
    vApp = FastAPI(
        title="simpanaa API",
        version="0.1.0",
        docs_url=None if bIsProd else "/api/docs",
        redoc_url=None,
        openapi_url=None if bIsProd else "/api/openapi.json",
    )

    # =========================
    # FORMAT ERROR STANDAR {Status, Message, Data}
    # =========================
    @vApp.exception_handler(AppError)
    async def _app_error(vRequest: Request, vError: AppError):
        return res(0, tr(vError.sCode, **vError.vArgs), {"Code": vError.sCode, **(vError.aData or {})}, vError.nHttp)

    @vApp.exception_handler(StarletteHTTPException)
    async def _http_error(vRequest: Request, vError: StarletteHTTPException):
        sCode = "NOT_FOUND" if vError.status_code == 404 else "INVALID_REQUEST"
        return res(0, tr(sCode), {"Code": sCode}, vError.status_code)

    @vApp.exception_handler(RequestValidationError)
    async def _validation_error(vRequest: Request, vError: RequestValidationError):
        return res(0, tr("INVALID_REQUEST"), {"Code": "INVALID_REQUEST"}, 422)

    # =========================
    # MIDDLEWARE: bahasa, CSRF, penangkap error terakhir, header keamanan, cookie sesi
    # =========================
    @vApp.middleware("http")
    async def _guard(vRequest: Request, call_next):
        vLangCtx.set(norm_lang(vRequest.headers.get("X-MYV-Lang")))

        aTasks = []
        vTasksCtx.set(aTasks)

        # Proteksi CSRF: request yang mengubah data wajib membawa header X-MYV-Client
        if vRequest.method in ("POST", "PUT", "PATCH", "DELETE") and vRequest.headers.get("X-MYV-Client") != "web":
            return res(0, tr("FORBIDDEN"), {"Code": "FORBIDDEN"}, 403)

        try:
            vResponse = await call_next(vRequest)
        except Exception as vError:
            if isinstance(vError, OverflowError):  # nomor yang terlalu besar untuk database: isian ngawur, bukan kerusakan
                return res(0, tr("INVALID_REQUEST"), {"Code": "INVALID_REQUEST"}, 422)
            vLog.error(f"Unhandled | {vRequest.method} {vRequest.url.path} | {vError!r}\n{traceback.format_exc()}")
            return res(0, tr("SERVER_ERROR"), {"Code": "SERVER_ERROR"}, 500)

        vResponse.headers.setdefault("Cache-Control", "no-store")
        vResponse.headers.setdefault("X-Content-Type-Options", "nosniff")
        vResponse.headers.setdefault("X-Frame-Options", "DENY")
        vResponse.headers.setdefault("Referrer-Policy", "same-origin")

        sNewToken = getattr(vRequest.state, "sNewToken", None)
        if sNewToken and vResponse.status_code < 400:
            vResponse.set_cookie(value=sNewToken, **session_cookie())
        elif getattr(vRequest.state, "bClearCookie", False):
            vResponse.delete_cookie(sCOOKIE_SESSION, path="/")
        if aTasks and bIsProd:
            # Vercel bisa menghentikan proses begitu jawaban terkirim, jadi di sana tugasnya diselesaikan dulu
            await run_in_threadpool(run_tasks, aTasks)
        elif aTasks:
            vResponse.background = BackgroundTask(run_tasks, aTasks)
        return vResponse

    vApp.add_middleware(
        CORSMiddleware,
        allow_origins=list({vCfg.FRONTEND_ORIGIN.rstrip("/"), vCfg.public_url()}),
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        allow_headers=["Content-Type", "X-MYV-Client", "X-MYV-Lang"],
    )

    vApp.include_router(health.router)
    vApp.include_router(auth.router)
    vApp.include_router(passkey.router)
    vApp.include_router(account.router)
    vApp.include_router(vault.router)
    vApp.include_router(share.router)
    vApp.include_router(warranty.router)
    vApp.include_router(notice.router)
    vApp.include_router(backup.router)
    vApp.include_router(cron.router)
    return vApp


app = create_app()
