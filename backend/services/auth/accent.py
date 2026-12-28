# =========================
# WARNA AKSEN: tulisan putih di atasnya wajib terbaca (kontras minimal 4,5 : 1), sama dengan shared/accent.js.
# Warna lama yang terlalu terang (mis. oranye bawaan sebelumnya) dianggap warna bawaan.
# =========================
import re

sDEFAULT_ACCENT = "#2563EB"
nMIN_CONTRAST = 4.5


def contrast_with_white(pHex: str) -> float:
    aPart = []
    for i in (1, 3, 5):
        n = int(pHex[i:i + 2], 16) / 255
        aPart.append(n / 12.92 if n <= 0.04045 else ((n + 0.055) / 1.055) ** 2.4)
    return 1.05 / (0.2126 * aPart[0] + 0.7152 * aPart[1] + 0.0722 * aPart[2] + 0.05)


def safe_accent(pHex: str | None) -> str:
    sHex = (pHex or "").upper()
    return sHex if re.fullmatch(r"#[0-9A-F]{6}", sHex) and contrast_with_white(sHex) >= nMIN_CONTRAST else sDEFAULT_ACCENT
