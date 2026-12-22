# SPDX-License-Identifier: AGPL-3.0-or-later
"""Streamable HTTP mit expliziten MCP-Verträgen und datensparsamen Logs."""
import asyncio
import base64
from contextlib import asynccontextmanager
from datetime import datetime
import json
import logging
import logging.config
from pathlib import Path
import re

from mcp import types
from mcp.server.lowlevel import Server
from mcp.server.lowlevel.helper_types import ReadResourceContents
from mcp.server.streamable_http_manager import StreamableHTTPSessionManager
from pydantic import TypeAdapter, ValidationError
from starlette.applications import Starlette
from starlette.responses import PlainTextResponse
from starlette.routing import Route

from .config import Config
from .engine import astro
from .engine.runtime import initialize
from .geo.search import PlaceIndex, normalize
from .guidance.builder import chapter_guide, full_guide
from .site import site_routes
from .schemas import (OpenInput, SearchInput, ChartInput, ChapterInput, MenuInput, OpenOutput,
                      SearchOutput, ChartOutput, ChoiceOutput, PerspectiveOutput,
                      ChapterOutput, MenuOutput)
PARTS = tuple("ABCDEFGHI")
UI_URI = "ui://enki/app-v7.html"
UI_MIME = "text/html;profile=mcp-app"
LOGGER = logging.getLogger("enki.subject")
INPUTS = {"enki_open": OpenInput, "search_places": SearchInput, "calculate_chart": ChartInput,
          "get_chapter_guide": ChapterInput, "show_chapter_menu": MenuInput}
OUTPUTS = {"enki_open": OpenOutput, "search_places": SearchOutput,
           "calculate_chart": ChartOutput | ChoiceOutput | PerspectiveOutput,
           "get_chapter_guide": ChapterOutput, "show_chapter_menu": MenuOutput}


def configure_logging(level):
    # Auch SDK-Debug-/HTTP-Access-Logs können komplette Anfragen oder Secrets enthalten.
    logging.config.dictConfig({"version": 1, "disable_existing_loggers": True,
        "handlers": {"discard": {"class": "logging.NullHandler"},
                     "subject": {"class": "logging.StreamHandler", "formatter": "safe"}},
        "formatters": {"safe": {"format": "%(message)s"}},
        "root": {"handlers": ["discard"], "level": "CRITICAL"},
        "loggers": {"enki.subject": {"handlers": ["subject"], "level": level.upper(), "propagate": False}}})


def definitions():
    descriptions = {
        "enki_open": ("Enki öffnen", "Öffnet die Enki-Datenkarte mit leerem Zustand.", "Enki wird geöffnet …", "Enki ist geöffnet."),
        "search_places": ("Orte suchen", "Sucht Ortsnamen offline, inklusive Alternativnamen und optionalem Land oder Region (z. B. Wien, Österreich). Liefert Kandidaten mit Region, Land, Koordinaten und IANA-Zeitzone.", "Orte werden gesucht …", "Ortssuche abgeschlossen."),
        "calculate_chart": ("Geburtshoroskop berechnen", "Bereitet ein Geburtshoroskop vor und berechnet es erst mit geklärter Perspektive. Genau eine Ortsangabe: place_query (Stadt, optional Region/Land), place_id oder vollständig lat, lon und timezone. Nach needs_place_choice einen Kandidaten wählen und dessen place_id verwenden. Bei needs_perspective niemals selbst im Text fragen: Die Widget-Karte stellt die Frage; auf die Wahl warten und danach calculate_chart erneut mit perspective=self/other sowie allen im Modelltext genannten Rechenargumenten unverändert aufrufen. Nach der Berechnung KEINE Analyse schreiben, sondern kurz antworten und zur Kapitelwahl im Widget einladen.", "Horoskop wird vorbereitet …", "Horoskopdaten sind bereit."),
        "show_chapter_menu": ("Kapitelauswahl zeigen", "Zeigt die Kapitelauswahl mit dem Lesefortschritt. Direkt NACH jedem fertig geschriebenen Kapitel aufrufen, den gerade geschriebenen Teil als just_written und alle zuvor in diesem Gespräch geschriebenen Teile als written angeben. Speichert nichts; der Fortschritt ergibt sich nur aus diesen Angaben.", "Kapitelauswahl wird geöffnet …", "Kapitelauswahl ist bereit."),
        "get_chapter_guide": ("Kapitel schreiben", "Liefert den Enki-Leitfaden für Teil A bis I. Aufrufen, sobald der Nutzer ein Kapitel wählt (z. B. „Schreib bitte Teil C“ oder nur „C“); danach genau dieses Kapitel vollständig schreiben. Liest nur den Leitfaden und speichert nichts.", "Kapitel wird vorbereitet …", "Kapitel-Leitfaden ist bereit."),
    }
    result = []
    for name, (title, description, invoking, invoked) in descriptions.items():
        meta = {"openai/toolInvocation/invoking": invoking, "openai/toolInvocation/invoked": invoked,
                "securitySchemes": [{"type": "noauth"}]}
        if name in {"enki_open", "calculate_chart", "show_chapter_menu"}:
            meta.update({"ui": {"resourceUri": UI_URI}, "openai/outputTemplate": UI_URI})
        if name == "search_places":
            meta.update({"ui": {"visibility": ["model", "app"]}, "openai/widgetAccessible": True})
        input_schema = INPUTS[name].model_json_schema()
        output_schema = TypeAdapter(OUTPUTS[name]).json_schema()
        output_schema["type"] = "object"
        result.append(types.Tool(name=name, title=title, description=description,
            inputSchema=input_schema, outputSchema=output_schema,
            annotations=types.ToolAnnotations(
                readOnlyHint=True, openWorldHint=False,
                                              destructiveHint=False, idempotentHint=True),
            _meta=meta, securitySchemes=[{"type": "noauth"}]))
    return result


def result(data, text, **meta):
    return types.CallToolResult(structuredContent=data, content=[types.TextContent(type="text", text=text)],
                                _meta=meta or None)


def error(message):
    return types.CallToolResult(isError=True, content=[types.TextContent(type="text", text=message)])


def position(longitude):
    # Nur Anzeige gerundet, die Rechenwerte selbst bleiben unverändert.
    minutes = int(round((longitude % 360) * 60)) % (360 * 60)
    sign, rest = divmod(minutes, 30 * 60)
    degree, minute = divmod(rest, 60)
    return {"sign": astro.SIGNS[sign], "display": f"{degree:02d}°{minute:02d}′"}


async def calculate_chart(args, index):
    try:
        datetime.fromisoformat(args.date + "T" + args.time)
    except ValueError:
        return error("Ungültiges Datum oder ungültige Uhrzeit. Bitte YYYY-MM-DD und HH:MM[:SS] verwenden.")
    payload = args.model_dump(exclude_none=True, exclude={"name", "place_query", "place_id", "perspective"})
    assumption, alternatives = None, []
    place_label = "Angegebene Koordinaten"
    selected = None
    if args.place_query is not None:
        selected, alternatives = await asyncio.to_thread(index.resolve, args.place_query)
        if selected is None:
            if not alternatives:
                message = ("Kein passender Ort gefunden. Bitte den Ortsnamen präzisieren oder ohne Region und Land erneut suchen. "
                           "Koordinaten und IANA-Zeitzone nur verwenden, wenn die Person sie selbst angibt; nie schätzen.")
            else:
                message = ("Es wurden nur ähnliche Treffer gefunden, kein exakter Ortsname. "
                           if all(p["match"] == "similar" for p in alternatives) else "Der Ortsname ist mehrdeutig. ")
                message += "Bitte einen Kandidaten bestätigen lassen und calculate_chart mit dessen place_id aufrufen."
            return result(ChoiceOutput(candidates=alternatives, perspective=args.perspective).model_dump(), message)
    elif args.place_id is not None:
        selected = await asyncio.to_thread(index.get_by_id, args.place_id)
        if selected is None:
            return error("Unbekannte GeoNames-ID. Bitte den Ort erneut suchen und eine gültige place_id auswählen.")
    if selected is not None:
        payload.update({key: selected[key] for key in ("lat", "lon", "timezone")})
        name = selected["name"]
        if args.place_query is not None:
            # Nur die Stadt aus der Eingabe übernehmen, nicht wiederholt
            # Region und Land (z. B. „Wien, Österreich, Vienna, Austria ...“).
            city = await asyncio.to_thread(index.city_part, args.place_query)
            if normalize(city) != normalize(name):
                typed = " ".join(city.split())
                name = typed[:1].upper() + typed[1:]
        place_label = f"{name}, {selected['region']}, {selected['country_name']} ({selected['country_code']})"
        assumption = "Stadtzentrum (Näherung aus GeoNames); kein genauer Geburtsstandort."
    if args.perspective == "unknown":
        place_id = selected["place_id"] if selected is not None else args.place_id
        pending = PerspectiveOutput(input={"name": args.name, "date": args.date, "time": args.time,
            "time_quality": args.time_quality, "place": place_label, "timezone": payload["timezone"]},
            place_id=place_id, perspective=args.perspective).model_dump()
        # Dieselbe Ortsangabe wiederholen, die schon benutzt wurde. Über Koordinaten hieße der
        # Ort danach „Angegebene Koordinaten“, über die ID „Vienna“ statt des getippten „Wien“ –
        # die fertige Karte soll denselben Ort nennen wie diese Rückfrage.
        location: dict[str, object] = {"lat": payload["lat"], "lon": payload["lon"], "timezone": payload["timezone"]}
        if args.place_query is not None:
            location = {"place_query": f"\"{args.place_query}\""}
        elif place_id is not None:
            location = {"place_id": place_id}
        arguments = {key: value for key, value in payload.items() if key not in {"lat", "lon", "timezone"}}
        arguments.update(location)
        calculation_arguments = ", ".join(f"{key}={value}" for key, value in arguments.items())
        message = ("Frage die Perspektive NICHT selbst im Chat. Das Widget zeigt dafür die zwei Knöpfe „Für mich“ "
                   "und „Über diese Person“. Warte auf die Wahl und rufe calculate_chart erst danach erneut mit "
                   "perspective=self oder perspective=other auf. Übernimm dabei diese bereits aufgelösten "
                   f"Rechenargumente unverändert: {calculation_arguments}. Genau diese eine Ortsangabe verwenden, "
                   "keine weitere hinzufügen.")
        return result(pending, message)
    full = await asyncio.to_thread(astro.calculate, payload)
    warnings = list(full["warnings"])
    if assumption:
        warnings.append(assumption)
    planets = {name: {**position(p["longitude"]), "house": p["house"], "retrograde": p["retrograde"]}
               for name, p in full["planets"].items()}
    axes = {name: position(p["longitude"]) for name, p in full["axes"].items()}
    compact = ChartOutput(input={"name": args.name, "date": args.date, "time": args.time,
        "time_quality": args.time_quality, "place": place_label, "timezone": payload["timezone"],
        "utc": full["utc"], "assumption": assumption, "discarded_alternatives": alternatives},
        perspective=args.perspective, planets=planets, axes=axes,
        cusps=[position(c) for c in full["cusps"]],
        # Alle Aspekte: Eine Auswahl nur der engsten verdrängte harmonische Aspekte der Hauptplaneten
        # zugunsten enger Nebenpunkt-Aspekte und verzerrte so die Deutung.
        aspects=[{k: a[k] for k in ("a", "b", "aspect", "orb_deg")} for a in full["aspects"]],
        warnings=warnings).model_dump()
    lines = ["# ABLAUF JETZT",
             "Schreibe jetzt KEINE Analyse. Antworte in höchstens drei Sätzen: Vorgeschmack auf Sonne, Mond und Aszendent "
             "in Worten und die Einladung, im Enki-Widget ein Kapitel (A–I) zu wählen. Erst wenn ein Kapitel gewählt wird, "
             "get_chapter_guide aufrufen und genau dieses Kapitel schreiben.",
             "",
             "# Berechnete Horoskopdaten (nur für dich als Modell)",
             "Das Enki-Widget zeigt Banner, große Drei, Rad, Elemente und die vollständige Tabelle bereits an. "
             "Wiederhole die Datentabelle nicht im Chat; beginne Teil A mit der Kopfzeile und „Was sofort auffällt“.",
             "Tropisch · geozentrisch · Placidus · " + ("wahrer" if args.node_mode == "true" else "mittlerer")
             + " Mondknoten · mittlere Lilith",
             "| Faktor | Zeichen | Grad | Haus | Rückläufig |", "|---|---|---|---|---|"]
    lines += [f"| {n} | {p['sign']} | {p['display']} | {p['house']} | {'Ja' if p['retrograde'] else 'Nein'} |"
              for n, p in planets.items()]
    lines += [f"{n}: {p['display']} {p['sign']}" for n, p in axes.items()]
    lines += ["", "## Aspekte (alle, nach Orb sortiert)"]
    lines += [f"- {a['a']} {a['aspect']} {a['b']} (Orb {a['orb_deg']:.2f}°)" for a in full["aspects"]]
    lines += [""] + warnings
    return result(compact, "\n".join(lines) + "\n\n" + full_guide(args.perspective), chart=full)


def create_mcp(config):
    server = Server("Enki – All about You", version="0.1.0", instructions=(
        "Enki ist ein deutschsprachiger Mentor für astrologische Persönlichkeitsanalysen. "
        "Zuerst calculate_chart ausführen, bei Mehrdeutigkeit die Ortswahl klären. "
        "Nach needs_place_choice den gewählten Kandidaten mit seiner place_id an calculate_chart übergeben. "
        "Bei needs_perspective niemals selbst im Text nach der Perspektive fragen: Die Widget-Karte stellt die Frage; "
        "auf die Wahl warten und calculate_chart danach mit perspective=self/other sowie allen im Modelltext genannten "
        "Rechenargumenten unverändert erneut aufrufen. "
        "Nach der Berechnung keine Analyse schreiben, sondern kurz zur Kapitelwahl einladen. "
        "Wählt der Nutzer ein Kapitel, get_chapter_guide aufrufen und genau dieses Kapitel nach dem Leitfaden schreiben. "
        "Direkt nach dem fertigen Kapiteltext show_chapter_menu mit just_written und written (alle zuvor geschriebenen Teile) aufrufen, damit die Auswahl mit Fortschritt erscheint. "
        "Keine Berechnung oder fehlenden Daten erfinden."))
    index = PlaceIndex(config.geo_path)
    widget_file = config.widget_path if config.widget_path.is_file() else Path(__file__).parent / "widget/placeholder.html"
    if widget_file != config.widget_path:
        logging.getLogger("enki.subject").warning("Gebautes Widget fehlt – Platzhalter wird ausgeliefert.")
    # Das Hauptwidget kennt die eigene Adresse nur, wenn sie konfiguriert ist; ohne sie
    # bleibt der Platzhalter leer und der Knopf öffnet die Ansicht wie bisher im Chat.
    widget_html = widget_file.read_text("utf-8")

    @server.list_tools()
    async def list_tools():
        return definitions()

    @server.list_resources()
    async def list_resources():
        resources = [types.Resource(uri=UI_URI, name="Enki – All about You",
            description="Geburtshoroskop mit großen Drei, Horoskop-Rad, Elemente-Balance und Kapitel-Navigation.", mimeType=UI_MIME)]
        return resources

    @server.read_resource()
    async def read_resource(uri):
        if str(uri) != UI_URI:
            raise ValueError("Unbekannte UI-Ressource.")
        # Schriften und Banner sind eingebettet: keine externen Domains nötig.
        ui = {"csp": {"connectDomains": [], "resourceDomains": []}}
        domain = {}
        if config.widget_domain:
            ui["domain"] = config.widget_domain
            domain = {"openai/widgetDomain": config.widget_domain}
        return [ReadResourceContents(content=widget_html,
            mime_type=UI_MIME, meta={"ui": ui, **domain,
            "openai/widgetCSP": {"connect_domains": [], "resource_domains": []},
            "openai/widgetDescription": "Zeigt das berechnete Geburtshoroskop: große Drei, Deszendent mit Herrscher und 7. Haus, "
                                        "Horoskop-Rad, Energie-Balance (Elemente, Handlungsweise) und Kapitel zum Vertiefen. "
                                        "Die Datentabelle steht im Widget und muss im Chat nicht wiederholt werden."})]

    @server.call_tool(validate_input=False)
    async def call_tool(name, arguments):
        metadata = server.request_context.meta
        supplied = metadata.model_dump() if metadata is not None else {}
        LOGGER.info("openai/subject vorhanden: %s", "ja" if "openai/subject" in supplied else "nein")
        try:
            if name not in INPUTS:
                return error("Unbekanntes Werkzeug.")
            args = INPUTS[name].model_validate(arguments)
            if name == "enki_open":
                response = result(OpenOutput().model_dump(), "Enki ist bereit. Bitte Geburtsdatum, Uhrzeit und Ort angeben.")
            elif name == "search_places":
                candidates = await asyncio.to_thread(index.search, args.query, args.limit)
                message = f"{len(candidates)} Ortskandidaten gefunden."
                if candidates and all(p["match"] == "similar" for p in candidates):
                    message += " Nur ähnliche Treffer, kein exakter Ortsname; den gewünschten Kandidaten bestätigen lassen."
                elif any(p["match"] == "similar" for p in candidates):
                    message += " Zusätzlich zu exakten Treffern sind ähnliche Kandidaten mit match=similar gekennzeichnet."
                response = result(SearchOutput(candidates=candidates).model_dump(), message)
            elif name == "get_chapter_guide":
                guide = chapter_guide(args.part)
                # Kein Serverspeicher: das Modell meldet den Fortschritt beim Menüaufruf selbst.
                response = result(ChapterOutput(part=args.part, guide=guide).model_dump(),
                                  guide + "\n\nNach diesem Kapitel show_chapter_menu mit just_written="
                                  + args.part + " und written=[alle zuvor geschriebenen Teile] aufrufen.")
            elif name == "show_chapter_menu":
                reported = {*args.written, *([args.just_written] if args.just_written else [])}
                done = [p for p in PARTS if p in reported]
                remaining = [p for p in PARTS if p not in done]
                response = result(MenuOutput(perspective=args.perspective, name=args.name,
                                             written=done, remaining=remaining).model_dump(),
                                  f"Kapitelauswahl angezeigt: {len(done)} von 9 geschrieben, offen: "
                                  + (", ".join(remaining) if remaining else "keine")
                                  + ". Warte auf die Wahl; keine Kapitelliste im Chat wiederholen.")
            else:
                response = await calculate_chart(args, index)
            if not response.isError:
                TypeAdapter(OUTPUTS[name]).validate_python(response.structuredContent)
            return response
        except ValidationError:
            return error("Ungültige Eingaben. Bitte Pflichtfelder, Datentypen und erlaubte Werte prüfen. Genau eine Ortsangabe nötig: place_query, place_id oder lat, lon und timezone zusammen. time_quality: exact/approximate; node_mode: true/mean; perspective: unknown/self/other; fold: 0/1; Teil: A–I.")
        except ValueError as exc:
            message = str(exc)
            prefixes = ("Benötigt:", "Ungültige Koordinate", "time_quality muss", "node_mode muss",
                        "fold muss", "Lokale Uhrzeit ohne", "IANA-Zeitzone fehlt", "Diese lokale Uhrzeit",
                        "Doppelte Uhrzeit", "Dieses Paket unterstützt", "Placidus in dieser")
            return error(message if message.startswith(prefixes) else
                         "Ungültige Eingaben. Bitte Datum, Uhrzeit und IANA-Zeitzone prüfen.")
        except Exception:
            return error("Berechnung oder Offline-Datenzugriff fehlgeschlagen. Bitte Serverkonfiguration und Ephemeriden prüfen. Keine Ersatzberechnung ausgeführt.")

    return server


def create_app():
    config = Config.from_env()
    server = create_mcp(config)
    manager = StreamableHTTPSessionManager(server, json_response=True, stateless=True)

    @asynccontextmanager
    async def lifespan(app):
        await asyncio.to_thread(initialize, config.ephe_path, config.manifest_path)
        await asyncio.to_thread(PlaceIndex(config.geo_path).verify)
        async with manager.run():
            yield

    async def health(request):
        return PlainTextResponse("ok")

    # ASGI-Objekt statt Request-Handler; kein Mount und damit keine Slash-Umleitung.
    class Endpoint:
        async def __call__(self, scope, receive, send):
            await manager.handle_request(scope, receive, send)

    async def challenge(request):
        # Domain-Nachweis für das OpenAI-Portal: exakt der Token als Klartext, sonst 404.
        if not config.openai_challenge:
            return PlainTextResponse("Nicht gefunden.", status_code=404)
        return PlainTextResponse(config.openai_challenge)

    return Starlette(routes=[Route("/healthz", health, methods=["GET"]),
        Route("/.well-known/openai-apps-challenge", challenge, methods=["GET"]),
        Route("/mcp/" + config.secret, Endpoint(), methods=["GET", "POST", "DELETE"]),
        *site_routes(config)], lifespan=lifespan)


def main():
    import uvicorn
    try:
        config = Config.from_env()
    except RuntimeError as exc:
        raise SystemExit(str(exc)) from None
    configure_logging(config.log_level)
    uvicorn.run(create_app(), host="0.0.0.0", port=8000, access_log=False, log_config=None)


if __name__ == "__main__":
    main()
