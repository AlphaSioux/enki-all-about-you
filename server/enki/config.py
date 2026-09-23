# SPDX-License-Identifier: AGPL-3.0-or-later
"""Konfiguration ohne implizites Laden oder Schreiben von Secrets."""
from dataclasses import dataclass
import os
from pathlib import Path
import re
from urllib.parse import urlsplit


@dataclass(frozen=True)
class Config:
    secret: str
    ephe_path: Path
    manifest_path: Path
    geo_path: Path
    log_level: str = "info"
    widget_path: Path = Path("/app/widget/enki-widget.html")
    sky_path: Path = Path("/app/widget/enki-sky.html")
    sky_assets_path: Path = Path("/app/sky-assets")
    public_origin: str | None = None

    @staticmethod
    def validate_public_origin(value: str) -> str:
        parsed = urlsplit(value)
        if (parsed.scheme != "https" or not parsed.netloc or not re.fullmatch(r"[A-Za-z0-9.-]+(?::\d{1,5})?", parsed.netloc)
                or parsed.username or parsed.password
                or parsed.path not in {"", "/"} or parsed.query or parsed.fragment):
            raise RuntimeError("ENKI_PUBLIC_ORIGIN muss eine HTTPS-Origin ohne Pfad, Abfrage oder Fragment sein.")
        return f"https://{parsed.netloc}"

    @classmethod
    def from_env(cls):
        secret = os.environ.get("ENKI_URL_SECRET", "")
        if not re.fullmatch(r"[A-Za-z0-9_-]{24,}", secret):
            raise RuntimeError("ENKI_URL_SECRET fehlt oder ist ungültig: mindestens 24 URL-sichere Zeichen erforderlich.")
        level = os.environ.get("LOG_LEVEL", "info").lower()
        if level not in {"debug", "info", "warning", "error", "critical"}:
            raise RuntimeError("LOG_LEVEL muss debug, info, warning, error oder critical sein.")
        origin = os.environ.get("ENKI_PUBLIC_ORIGIN", "").strip()
        if origin:
            origin = cls.validate_public_origin(origin)
        return cls(secret, Path(os.environ.get("ENKI_EPHE_PATH", "/app/ephe")),
                   Path(os.environ.get("ENKI_EPHE_MANIFEST", "/app/dependencies.sha256.json")),
                   Path(os.environ.get("ENKI_GEO_PATH", "/app/geo/places.sqlite")), level,
                   Path(os.environ.get("ENKI_WIDGET_PATH", "/app/widget/enki-widget.html")),
                   Path(os.environ.get("ENKI_SKY_PATH", "/app/widget/enki-sky.html")),
                   Path(os.environ.get("ENKI_SKY_ASSETS_PATH", "/app/sky-assets")), origin or None)
