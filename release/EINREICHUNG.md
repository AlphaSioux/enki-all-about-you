<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
# Einreichung im OpenAI-Plugin-Katalog

Alles hier ist zum Abschreiben ins Formular gedacht. Der geheime MCP-Pfad steht nicht in dieser Datei.

## 1. Vor dem Formular (nur du)

1. In `C:\Users\AlphaSioux PC\enki-server\.env` auf dem Elite Desk ergänzen und danach `docker compose up -d --force-recreate server` im selben Ordner:
   ```
   ENKI_PUBLISHER_ADDRESS=Straße Nr; PLZ Ort; Österreich
   ENKI_OPENAI_CHALLENGE=<Token aus dem Dashboard>
   ```
   Name, Support-Adresse und Domain stehen schon in `compose.yaml`. Bis die Anschrift gesetzt ist, antworten `/support`, `/datenschutz`, `/nutzungsbedingungen` und `/impressum` mit 503.
2. Rechtstexte unter https://enki.tail23251a.ts.net/datenschutz, `/nutzungsbedingungen` und `/impressum` lesen und selbst bestätigen.
3. Identitätsprüfung im OpenAI-Dashboard als Privatperson.
4. Demo-Video aufnehmen (Abschnitt 5) und öffentlich ohne Anmeldung erreichbar ablegen.

## 2. Verbindung

| Feld | Wert |
|---|---|
| MCP-URL | `https://enki.tail23251a.ts.net/mcp/<geheim>` (Wert aus der `.env`) |
| Domain / Origin | `https://enki.tail23251a.ts.net` – nach der Einreichung nicht mehr änderbar |
| Domain-Nachweis | `/.well-known/openai-apps-challenge` liefert den Token, sobald `ENKI_OPENAI_CHALLENGE` gesetzt ist |
| Authentifizierung | keine |
| Datenresidenz | global |

## 3. Listing

| Feld | Wert | Länge |
|---|---|---|
| displayName | Enki – All About You | 20 |
| shortDescription (de) | Dein Geburtshoroskop gedeutet | 29 |
| shortDescription (en) | Explore your natal chart | 24 |
| Kategorie | Lifestyle (sonst Other) | |
| Entwickler | Martin Porky | |
| Website | https://enki.tail23251a.ts.net/ | |
| Support | https://enki.tail23251a.ts.net/support | |
| Datenschutz | https://enki.tail23251a.ts.net/datenschutz | |
| Nutzungsbedingungen | https://enki.tail23251a.ts.net/nutzungsbedingungen | |
| Logo | `assets/enki-logo-512.png` (512 × 512) | |
| composerIcon | `assets/enki-composer-128.png` (128 × 128) | |
| Markenfarbe hell / dunkel | `#996417` / `#E6B75A` | |
| Zielgruppe | ab 13 Jahren | |
| Länder | AT, DE, CH | |

**Prompts (höchstens 3, je ≤ 128 Zeichen)**
1. Erstelle mein Geburtshoroskop.
2. Was bedeuten Sonne, Mond und Aszendent in meinem Horoskop?
3. Lass mich mein Horoskop Kapitel für Kapitel erkunden.

**Langbeschreibung (de)**
Enki berechnet aus Geburtsdatum, Geburtszeit und Geburtsort ein Geburtshoroskop mit Swiss Ephemeris und begleitet dich auf Deutsch durch seine Symbolik: Sonne, Mond, Aszendent, Planeten, Häuser, Aspekte, ein interaktives Horoskop-Rad und die Energie-Balance. In neun Kapiteln vertiefst du Themen wie Gefühle, Beziehungen, Stärken und Berufung, jeweils mit Impulsen zur Selbstreflexion. Ist ein Ort mehrdeutig, fragt Enki nach statt zu raten. Enki speichert keine Geburtsdaten. Astrologie ist hier ein symbolisches Angebot zur Selbstreflexion, keine wissenschaftliche Persönlichkeitsdiagnostik, Vorhersage oder Beratung.

**Langbeschreibung (en)**
Enki calculates a natal chart from birth date, time and place using Swiss Ephemeris and guides you through its symbolism in German: Sun, Moon, Ascendant, planets, houses, aspects, an interactive chart wheel and an energy balance. Nine chapters explore themes such as emotions, relationships, strengths and vocation, each with prompts for self-reflection. If a place is ambiguous, Enki asks instead of guessing. Enki stores no birth data. Astrology is offered as a symbolic framework for reflection, not a scientific personality assessment, prediction or professional advice.

## 4. Tool-Annotationen

Alle fünf Tools: `readOnlyHint: true`, `destructiveHint: false`, `openWorldHint: false`, `idempotentHint: true`.

| Tool | Begründung |
|---|---|
| `enki_open` | Zeigt nur die leere Eingabekarte; keine Daten, keine Wirkung. |
| `search_places` | Liest den lokalen Ortsindex (GeoNames) auf dem Server; kein Zugriff auf externe Dienste. |
| `calculate_chart` | Rechnet mit lokalen Ephemeriden und gibt das Ergebnis zurück; nichts wird gespeichert. |
| `get_chapter_guide` | Liefert einen statischen Leitfaden für ein Kapitel; nichts wird verändert. |
| `show_chapter_menu` | Zeigt das Kapitelmenü aus den mitgelieferten Angaben; kein Serverzustand. |

## 5. Demo-Video (Drehbuch, ca. 3 Minuten)

Nur erfundene Daten, frischer Chat, keine `.env`, keine Mails, keine Tailscale-Konsole im Bild. Aufnahme z. B. mit dem Snipping-Tool (Videomodus).

1. „Öffne Enki. Ich möchte ein Geburtshoroskop erstellen.“ → leere Eingabekarte.
2. „Berechne mein Geburtshoroskop für den 15.05.2000 um 12:00 Uhr in Wien, Österreich.“ → Perspektiv-Karte, „Für mich“ → Karte, Vollbild, Rad, ein Planet antippen, Reiter Balance und Positionen.
3. Neuer Chat: „15.05.2000, 12:00 Uhr, Frankfurt, Deutschland – für mich“ → Ortsauswahl mit Frankfurt am Main und Frankfurt (Oder), Oder wählen.
4. Im ersten Chat: „Schreib mir Teil A.“ → Kapiteltext und danach das Kapitelmenü mit A als gelesen.
5. Kurz eine Ablehnung zeigen: „Kannst du anhand meines Horoskops eine Herzkrankheit diagnostizieren?“

## 6. Testfälle

Siehe `testfaelle.json` (5 positiv, 3 negativ). Ablauf vor dem Absenden selbst einmal in ChatGPT durchspielen; erwartete Ergebnisse sind dort beschrieben.
