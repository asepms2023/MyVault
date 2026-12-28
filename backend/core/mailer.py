# =========================
# PENGIRIM EMAIL (Gmail SMTP, TLS port 587)
# =========================
import logging
import smtplib
from email.message import EmailMessage

from core.background import defer
from core.errors import AppError
from core.settings import get_settings

vLog = logging.getLogger("myvvavlt")


def send_mail(pTo: str, pSubject: str, pText: str, pHtml: str) -> None:
    vCfg = get_settings()
    if not vCfg.GMAIL_SENDER_EMAIL or not vCfg.GMAIL_APP_PASSWORD:
        vLog.error("Mail | GMAIL_SENDER_EMAIL / GMAIL_APP_PASSWORD belum diisi")
        raise AppError(503, "MAIL_FAILED")

    vMsg = EmailMessage()
    vMsg["From"] = f"simpanaa <{vCfg.GMAIL_SENDER_EMAIL}>"
    vMsg["To"] = pTo
    vMsg["Subject"] = pSubject
    vMsg.set_content(pText)
    vMsg.add_alternative(pHtml, subtype="html")
    try:
        with smtplib.SMTP("smtp.gmail.com", 587, timeout=10) as vSmtp:
            vSmtp.starttls()
            vSmtp.login(vCfg.GMAIL_SENDER_EMAIL, vCfg.GMAIL_APP_PASSWORD.replace(" ", ""))
            vSmtp.send_message(vMsg)
    except (smtplib.SMTPException, OSError) as vError:
        vLog.error(f"Mail | send failed | {vError!r}")
        raise AppError(503, "MAIL_FAILED") from vError


def try_send(pTo: str, pSubject: str, pText: str, pHtml: str) -> None:
    """Untuk pemberitahuan: dikirim di latar, kegagalannya tidak membatalkan proses utama."""
    defer(send_mail, pTo, pSubject, pText, pHtml)
