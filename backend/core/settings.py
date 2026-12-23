# =========================
# SETTINGS (dibaca dari .env di laptop / Environment Variables di Vercel)
# =========================
import base64
import os
import sys
from functools import lru_cache

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

sAPP = "MYVVAVLT"
aALLOWED_DB = ("DVMYVLT", "DBMYVLT")


def _emails(pText: str) -> set[str]:
    return {sItem.strip().lower() for sItem in pText.split(",") if sItem.strip()}


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    APP_ENV: str = "development"
    MONGODB_URI: str
    MONGODB_DB: str = "DBMYVLT"
    JWT_SECRET_KEY: str
    GMAIL_SENDER_EMAIL: str = ""
    GMAIL_APP_PASSWORD: str = ""
    ALLOWED_EMAILS: str = ""
    RESTORE_EMAILS: str = ""
    FRONTEND_ORIGIN: str = "http://localhost:5190"
    B2_ENDPOINT: str = ""
    B2_BUCKET: str = ""
    B2_KEY_ID: str = ""
    B2_APP_KEY: str = ""
    MASTER_KEY: str = ""
    CRON_SECRET: str = ""
    APP_TIMEZONE: str = "Asia/Jakarta"

    # =========================
    # VALIDASI
    # =========================
    @field_validator("APP_ENV")
    @classmethod
    def _check_env(cls, pValue: str) -> str:
        if pValue not in ("development", "production"):
            raise ValueError("APP_ENV must be 'development' or 'production'")
        return pValue

    @field_validator("MONGODB_DB")
    @classmethod
    def _check_db(cls, pValue: str) -> str:
        if pValue not in aALLOWED_DB:
            raise ValueError(f"MONGODB_DB must be one of {aALLOWED_DB}")
        return pValue

    @field_validator("JWT_SECRET_KEY")
    @classmethod
    def _check_secret(cls, pValue: str) -> str:
        if len(pValue) < 32:
            raise ValueError("JWT_SECRET_KEY is too short (min 32 characters)")
        return pValue

    @field_validator("MASTER_KEY")
    @classmethod
    def _check_master(cls, pValue: str) -> str:
        if pValue and len(base64.b64decode(pValue, validate=True)) != 32:
            raise ValueError("MASTER_KEY must be 32 bytes in base64")
        return pValue

    def allowed_emails(self) -> set[str]:
        return _emails(self.ALLOWED_EMAILS)

    def restore_emails(self) -> set[str]:
        """Yang boleh memulihkan cadangan. Kosong = semua pengguna."""
        return _emails(self.RESTORE_EMAILS)


@lru_cache
def get_settings() -> Settings:
    return Settings()


def pick_database() -> None:
    """Untuk skrip: tambahan --online memakai database asli (DBMYVLT) walaupun .env laptop memakai database uji coba."""
    if "--online" in sys.argv:
        sys.argv.remove("--online")
        os.environ["MONGODB_DB"] = "DBMYVLT"
        get_settings.cache_clear()
