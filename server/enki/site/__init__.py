# SPDX-License-Identifier: AGPL-3.0-or-later
"""Öffentliche Begleitseiten für das Listing: Website, Support, Datenschutz, Nutzungsbedingungen, Impressum.

Statisches HTML ohne Skripte, Cookies oder externe Ressourcen. Herausgeberdaten kommen aus der
Konfiguration und werden HTML-escaped eingesetzt; fehlen sie, antworten die Rechtsseiten mit 503,
damit nie eine unvollständige Pflichtangabe öffentlich erscheint.
"""
from html import escape
from pathlib import Path
from string import Template

from starlette.responses import HTMLResponse, PlainTextResponse, Response
from starlette.routing import Route

HERE = Path(__file__).parent
SOURCE_URL = "https://github.com/AlphaSioux/enki-all-about-you"
STAND = "22. Dezember 2026"

HEADERS = {
    "Content-Security-Policy": "default-src 'none'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Cache-Control": "public, max-age=300",
}

NAV = (("/", "Enki"), ("/support", "Support"), ("/datenschutz", "Datenschutz"),
       ("/nutzungsbedingungen", "Nutzungsbedingungen"), ("/impressum", "Impressum"))

# (Pfad, Titel, Vorlagendatei, braucht Herausgeberdaten)
PAGES = (
    ("/", "Enki – All About You", "index.html", False),
    ("/support", "Support", "support.html", True),
    ("/datenschutz", "Datenschutzerklärung", "datenschutz.html", True),
    ("/nutzungsbedingungen", "Nutzungsbedingungen", "nutzungsbedingungen.html", True),
    ("/impressum", "Impressum", "impressum.html", True),
)


def _layout(path, title, body):
    links = "".join(f'<a href="{href}"{" aria-current=\"page\"" if href == path else ""}>{label}</a>'
                    for href, label in NAV)
    return (f'<!DOCTYPE html><html lang="de"><head><meta charset="utf-8">'
            f'<meta name="viewport" content="width=device-width, initial-scale=1">'
            f'<meta name="color-scheme" content="dark light"><title>{escape(title)}</title>'
            f'<link rel="stylesheet" href="/site/style.css"></head><body>'
            f'<a class="skip" href="#inhalt">Zum Inhalt</a>'
            f'<header class="top"><nav aria-label="Hauptnavigation">{links}</nav></header>'
            f'<main id="inhalt">{body}</main>'
            f'<footer class="foot"><p>Enki – All About You · ein privates, nicht kommerzielles Projekt · '
            f'<a href="{SOURCE_URL}">Quellcode (AGPL-3.0)</a></p>'
            f'<p>Nicht mit OpenAI verbunden. ChatGPT ist eine Marke von OpenAI.</p></footer>'
            f'</body></html>')


def site_routes(config):
    publisher = {
        "name": config.publisher_name,
        "address": config.publisher_address,
        "email": config.support_email,
    }
    ready = all(publisher.values())
    values = {"stand": STAND, "source": SOURCE_URL}
    if ready:
        values |= {
            "name": escape(publisher["name"]),
            "address": "<br>".join(escape(line.strip()) for line in publisher["address"].split(";") if line.strip()),
            "email": escape(publisher["email"]),
        }

    rendered = {}
    for path, title, filename, needs_publisher in PAGES:
        if needs_publisher and not ready:
            continue
        body = Template((HERE / filename).read_text(encoding="utf-8")).substitute(values)
        rendered[path] = _layout(path, title, body)

    def page(path):
        async def handler(request):
            html = rendered.get(path)
            if html is None:
                return PlainTextResponse("Diese Seite ist noch nicht eingerichtet.", status_code=503, headers=HEADERS)
            return HTMLResponse(html, headers=HEADERS)
        return handler

    def asset(filename, media_type):
        data = (HERE / filename).read_bytes()

        async def handler(request):
            return Response(data, media_type=media_type, headers=HEADERS | {"Cache-Control": "public, max-age=86400"})
        return handler

    routes = [Route(path, page(path), methods=["GET"]) for path, *_ in PAGES]
    routes += [Route("/site/style.css", asset("style.css", "text/css; charset=utf-8"), methods=["GET"]),
               Route("/site/enki-banner.webp", asset("enki-banner.webp", "image/webp"), methods=["GET"])]
    return routes
