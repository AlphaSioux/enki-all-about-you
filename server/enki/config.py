# SPDX-License-Identifier: AGPL-3.0-or-later
"""Konfiguration ohne implizites Laden oder Schreiben von Secrets."""
from dataclasses import dataclass
import os
from pathlib import Path
import re


@dataclass(frozen=True)
class Config:
    secret: str
    ephe_path: Path
    manifest_path: Path
    geo_path: Path
    log_level: str = "info"
    widget_path: Path = Path("/app/widget/enki-widget.html")
    # Öffentlicher HTTPS-Origin des Servers, Pflicht für die Einreichung eines Plugins mit UI.
    widget_domain: str | None = None
    # Token aus dem OpenAI-Portal für /.well-known/openai-apps-challenge (kein Secret).
    openai_challenge: str | None = None
    # Herausgeberangaben für Impressum, Datenschutz und Support (öffentlich, aber nicht im Repository).
    publisher_name: str | None = None
    publisher_address: str | None = None
    support_email: str | None = None

    @classmethod
    def from_env(cls):
        secret = os.environ.get("ENKI_URL_SECRET", "")
        if not re.fullmatch(r"[A-Za-z0-9_-]{24,}", secret):
            raise RuntimeError("ENKI_URL_SECRET fehlt oder ist ungültig: mindestens 24 URL-sichere Zeichen erforderlich.")
        domain = os.environ.get("ENKI_WIDGET_DOMAIN", "").strip().rstrip("/").lower() or None
        if domain is not None and not re.fullmatch(r"https://[a-z0-9.-]+(:\d{1,5})?", domain):
            raise RuntimeError("ENKI_WIDGET_DOMAIN muss ein HTTPS-Origin ohne Pfad sein, z. B. https://enki.example.org.")
        challenge = os.environ.get("ENKI_OPENAI_CHALLENGE", "").strip() or None
        if challenge is not None and not re.fullmatch(r"[A-Za-z0-9._~+/=-]{8,512}", challenge):
            raise RuntimeError("ENKI_OPENAI_CHALLENGE enthält unerwartete Zeichen.")
        name = os.environ.get("ENKI_PUBLISHER_NAME", "").strip() or None
        address = os.environ.get("ENKI_PUBLISHER_ADDRESS", "").strip() or None
        email = os.environ.get("ENKI_SUPPORT_EMAIL", "").strip() or None
        if name is not None and not 2 <= len(name) <= 120:
            raise RuntimeError("ENKI_PUBLISHER_NAME muss 2 bis 120 Zeichen lang sein.")
        if address is not None and not 5 <= len(address) <= 300:
            raise RuntimeError("ENKI_PUBLISHER_ADDRESS muss 5 bis 300 Zeichen lang sein (Zeilen mit ; trennen).")
        if email is not None and not re.fullmatch(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", email):
            raise RuntimeError("ENKI_SUPPORT_EMAIL ist keine gültige E-Mail-Adresse.")
        level = os.environ.get("LOG_LEVEL", "info").lower()
        if level not in {"debug", "info", "warning", "error", "critical"}:
            raise RuntimeError("LOG_LEVEL muss debug, info, warning, error oder critical sein.")
        return cls(secret, Path(os.environ.get("ENKI_EPHE_PATH", "/app/ephe")),
                   Path(os.environ.get("ENKI_EPHE_MANIFEST", "/app/dependencies.sha256.json")),
                   Path(os.environ.get("ENKI_GEO_PATH", "/app/geo/places.sqlite")), level,
                   Path(os.environ.get("ENKI_WIDGET_PATH", "/app/widget/enki-widget.html")),
                   domain, challenge, name, address, email)
