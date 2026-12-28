# =========================
# ISI EMAIL DUA BAHASA: Indonesia dulu, pemisah, lalu Inggris (miring). Sama untuk semua email.
# Semua isian (nama link, nama perangkat) dianggap teks biasa, sehingga tidak bisa menyisipkan HTML.
# =========================
from collections.abc import Callable
from html import escape

from core.i18n import aLANGS, tr


def mail_text(pSubject: str, pBody: str, pArgs: dict | Callable[[str], dict] | None = None, *, pUrl: str = "",
              pOtp: str = "", pFoot: str = "", pList: list[str] | None = None) -> tuple[str, str, str]:
    """Kode teks -> (judul, isi teks, isi HTML). pArgs boleh fungsi bila isiannya berbeda per bahasa (mis. tanggal)."""
    aText, aHtml, aSubject = [], [], []
    for sLang in aLANGS:
        vArgs = pArgs(sLang) if callable(pArgs) else pArgs or {}
        sBody, sFoot = tr(pBody, sLang, **vArgs), tr(pFoot, sLang, **vArgs) if pFoot else ""
        aSubject.append(tr(pSubject, sLang, **vArgs))
        aList = [f"- {s}" for s in pList or []]
        aText.append("\n\n".join(s for s in (sBody, pOtp, "\n".join(aList), pUrl, sFoot) if s))
        sHtml = f"<p>{escape(sBody)}</p>"
        if pOtp:
            sHtml += f"<p style='font-size:32px;font-weight:bold;letter-spacing:8px;font-style:normal'>{escape(pOtp)}</p>"
        if aList:
            sHtml += f"<ul>{''.join(f'<li>{escape(s)}</li>' for s in pList)}</ul>"
        if pUrl:
            sHtml += f"<p><a href='{escape(pUrl)}'>{escape(pUrl)}</a></p>"
        if sFoot:
            sHtml += f"<p style='color:#555'>{escape(sFoot)}</p>"
        aHtml.append(sHtml if sLang == "ID" else f"<div style='font-style:italic;color:#555'>{sHtml}</div>")
    sLine = "<hr style='border:0;border-top:1px solid #ddd;margin:20px 0'>"
    return " / ".join(dict.fromkeys(aSubject)), f"\n\n{'-' * 20}\n\n".join(aText) + "\n", sLine.join(aHtml)
