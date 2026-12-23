# =========================
# TUGAS LATAR: dijalankan SETELAH jawaban dikirim ke browser
# Di Vercel (APP_ENV=production) dijalankan tepat SEBELUM jawaban dikirim; lihat app.py.
# Dipakai untuk email pemberitahuan dan audit log, supaya layar tidak menunggu.
# Email OTP TIDAK lewat sini, karena kegagalannya harus langsung diketahui pengguna.
# =========================
import logging
from contextvars import ContextVar

vLog = logging.getLogger("myvvavlt")
vTasksCtx: ContextVar[list | None] = ContextVar("vTasksCtx", default=None)


def defer(pWork, *pArgs) -> None:
    aTasks = vTasksCtx.get()
    if aTasks is None:  # di luar request (mis. skrip): jalankan langsung
        pWork(*pArgs)
    else:
        aTasks.append((pWork, pArgs))


def run_tasks(pTasks: list) -> None:
    for fnWork, aArgs in pTasks:
        try:
            fnWork(*aArgs)
        except Exception as vError:  # satu tugas gagal tidak menghentikan yang lain
            vLog.error(f"Background | {getattr(fnWork, '__name__', '?')} | {vError!r}")
