# =========================
# ATURAN TANGGAL GARANSI
# Tanggal berakhir ada dua bentuk: "2027-01-05" (tanggal lengkap) atau "2027-01" (bulan & tahun saja).
# Bulan & tahun saja: pengingat dihitung dari TANGGAL 1 bulan itu, karena tanggal pastinya tidak diketahui.
# Garansinya sendiri baru dianggap habis setelah bulan itu lewat.
# =========================
import calendar
import re
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from core.errors import AppError
from core.settings import get_settings
from services.auth.mail_prefs import aDATE_SLOTS, aMONTH_SLOTS

nSOON_DAYS = 31      # "Segera habis"
nLATE_DAYS = 3       # jadwal terlewat (server mati): masih dikirim sampai 3 hari kemudian
_reEND = re.compile(r"^(\d{4})-(\d{2})(?:-(\d{2}))?$")


def today() -> date:
    return datetime.now(ZoneInfo(get_settings().APP_TIMEZONE)).date()


def is_month(pEnd: str) -> bool:
    return len(pEnd) == 7


def clean_day(pText: str, pMonthOk: bool, pCode: str) -> str:
    vHit = _reEND.match(pText or "")
    try:
        if not vHit or (not vHit[3] and not pMonthOk):
            raise ValueError
        dDay = date(int(vHit[1]), int(vHit[2]), int(vHit[3] or 1))
        if not 1990 <= dDay.year <= 2100:
            raise ValueError
    except ValueError as vError:
        raise AppError(422, pCode) from vError
    return pText


def _parts(pEnd: str) -> tuple[int, int]:
    return int(pEnd[:4]), int(pEnd[5:7])


def base_day(pEnd: str) -> date:
    """Hari yang dipakai menghitung pengingat."""
    return date(*_parts(pEnd), 1) if is_month(pEnd) else date.fromisoformat(pEnd)


def last_day(pEnd: str) -> date:
    """Hari terakhir garansi berlaku."""
    nYear, nMonth = _parts(pEnd)
    return date(nYear, nMonth, calendar.monthrange(nYear, nMonth)[1]) if is_month(pEnd) else date.fromisoformat(pEnd)


def _back(pDay: date, pMonths: int) -> date:
    n = pDay.year * 12 + pDay.month - 1 - pMonths
    nYear, nMonth = n // 12, n % 12 + 1
    return date(nYear, nMonth, min(pDay.day, calendar.monthrange(nYear, nMonth)[1]))


def slot_day(pEnd: str, pSlot: str) -> date:
    n = int(pSlot[1:])
    return _back(base_day(pEnd), n) if pSlot[0] == "M" else base_day(pEnd) - timedelta(days=n)


def slots_for(pEnd: str) -> tuple:
    return aMONTH_SLOTS if is_month(pEnd) else aDATE_SLOTS


def kind_for(pEnd: str) -> str:
    return "WMONTH" if is_month(pEnd) else "WDATE"


def state(pEnd: str, pToday: date) -> str:
    if last_day(pEnd) < pToday:
        return "ENDED"
    return "SOON" if base_day(pEnd) <= pToday + timedelta(days=nSOON_DAYS) else "ACTIVE"


def due_slots(pCover: dict, pToday: date) -> list[str]:
    """Waktu yang jatuh hari ini, atau terlewat paling lama 3 hari. Yang jatuh pada atau sebelum hari pengisian tidak dikirim."""
    if last_day(pCover["VEND"]) < pToday:
        return []
    dFrom = max(pToday - timedelta(days=nLATE_DAYS), date.fromisoformat(pCover["VSET"]) + timedelta(days=1))
    return [s for s in slots_for(pCover["VEND"]) if dFrom <= slot_day(pCover["VEND"], s) <= pToday]


def end_text(pEnd: str) -> str:
    """Untuk email dua bahasa: 05/01/2027 atau 01/2027."""
    return "/".join(reversed(pEnd.split("-")))
