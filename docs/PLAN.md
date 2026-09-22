# Enki – All about You als ChatGPT-Plugin (Plan für Codex-Handoff)

## Kontext

Der GPT „🄴🄽🄺🄸 -All about You“ rechnet Horoskope bisher im Code Interpreter aus einem hochgeladenen ZIP. Das ist fehleranfällig (Wheel passte nicht zu Python 3.13), braucht jedes Mal einen ZIP-Upload und hat keine eigene Oberfläche. Ziel: eine eigene App mit Oberfläche, Anmeldung über das OpenAI-/ChatGPT-Konto, gebaut von Codex nach diesem Plan.

**Recherche-Ergebnis (22.09.2026):** Ein „Sign in with ChatGPT“ für fremde Websites ist nicht öffentlich dokumentiert (nur Interessenten-Formular 2025). Offizieller Weg mit ChatGPT-Konto: **ChatGPT-Plugin** (bis Juli 2026 „Apps SDK“). ChatGPT spricht per MCP mit unserem Server, zeigt unsere UI im Chat und liefert pro Nutzer eine anonymisierte ID `_meta["openai/subject"]`. Entwicklermodus ist laut offizieller Doku für **Plus** inkl. schreibender Tools verfügbar (Schreibaktionen verlangen standardmäßig eine Bestätigung). Quellen: developers.openai.com/apps-sdk/reference, /apps-sdk/build/mcp-server, /apps-sdk/build/custom-ux, /api/docs/guides/developer-mode, /plugins/deploy/connect-chatgpt.

## Entscheidungen (mit dem User geklärt)

| Thema | Entscheidung |
|---|---|
| Form | ChatGPT-Plugin; ChatGPT schreibt die Analyse (Plan des Nutzers), unser Server rechnet und liefert UI + Deutungsleitfaden |
| Nutzer | erst privat (Entwicklermodus), später öffentlich → von Anfang an veröffentlichungsfähig bauen |
| Speicherung | Profile + Reflexionen pro ChatGPT-Konto, jederzeit löschbar |
| Umfang v1 | Eingabe + Ortssuche, Horoskop-Rad & Datenkarte, Kapitel-Navigation, Reflexions-Begleiter |
| Hosting | lokal in Docker + ngrok (kostenlose feste Adresse); später EU-Hosting (Fly.io Frankfurt) |
| Ablauf | 4 Phasen, je: Codex baut → Codex-Adversarial-Review → Claude-Review → User testet |
| Design | Codex wählt frei, liefert zuerst 2–3 Entwürfe, User entscheidet |
| Sprache | nur Deutsch |
| Konto | ChatGPT Plus |
| Code | lokales Git + privates GitHub-Repo |
| Alter GPT | läuft unverändert parallel weiter |

## Zielbild

```
ChatGPT (Plus, Entwicklermodus)
  ├─ Modell: schreibt Analyse nach Enki-Leitfaden (aus Tool-Ergebnis)
  └─ Widget (iframe, ui://enki/app-v1.html)  ⇄  MCP-Apps-Bridge (postMessage)
            │ HTTPS (ngrok, später Fly.io)
Enki-Server (Docker, Python 3.13, offizielles `mcp` SDK, Streamable HTTP /mcp/<geheimer-pfad>)
  ├─ engine/       astro_engine.py (Mathe unverändert) + pyswisseph 2.10.3.2 cp313 + Ephemeriden
  ├─ geo/          Offline-Ortssuche (GeoNames cities500 → SQLite FTS, inkl. IANA-Zeitzone)
  ├─ guidance/     Enki-Leitfaden aus GPT_ANWEISUNGEN + 02_AUSGABESTANDARD + 01_WISSENSBASIS
  ├─ store/        SQLite: Profile, Reflexionen (Subject gehasht, Felder verschlüsselt)
  └─ widget/       React-Bundle, als ein HTML-Dokument inline ausgeliefert
```

**Tools (Namen darf Codex anpassen, Beschreibungen deutsch):**

| Tool | Zweck | Annotation |
|---|---|---|
| `enki_open` | Widget öffnen (Profile + Eingabe) | readOnly |
| `search_places(query)` | Ortskandidaten mit lat/lon/Zeitzone/Land/Region | readOnly, widgetAccessible |
| `calculate_chart(profile_id \| Geburtsdaten, perspective)` | rechnen; `structuredContent` = Chart fürs Widget, `content` = kompakte Daten + Leitfaden fürs Modell | readOnly |
| `get_chapter_guide(profile_id, part)` | Leitfaden + Daten zum Vertiefen eines Teils A–I | readOnly |
| `save_profile` / `list_profiles` / `delete_profile` | Profile (Phase 3) | write / readOnly / destructive |
| `save_reflection_questions` / `answer_reflection` / `list_reflections` | Reflexions-Begleiter (Phase 3) | write / write / readOnly |
| `export_my_data` / `delete_my_data` | DSGVO (Phase 3) | readOnly / destructive |

**Wie die Analyse entsteht:** Das Modell schreibt wie bisher der GPT. Der Leitfaden (Persona „Herzlich-klar“, Teile A–I, Stilkontrolle, Wissensbasis) kommt aus den bestehenden Textdateien und wird im `content` von `calculate_chart` mitgeliefert (Tokenmenge in Phase 1 messen, ggf. teilweise über `get_chapter_guide` nachladen). Das Profilfeld „Wessen Horoskop? Meins / andere Person“ ersetzt die bisherige Anrede-Rückfrage. Ohne Profil fragt das Modell nach Leitfaden einmal.

## Wiederverwendung (Quellpaket)

Basis: `C:\Users\AlphaSioux\Downloads\AstroTiefenprofil_CodeInterpreter_v2.0.0\AstroTiefenprofil_CodeInterpreter_v2\`

- `engine\astro_engine.py`: `calculate`, `aspects`, `orb_limit`, `house_for`, `local_to_utc`, `zodiac`, `report_text`. Mathe/Orb-Regeln unverändert übernehmen. **Anpassen:** `calculate()` ruft `bootstrap_astro.bootstrap()` (Code-Interpreter-spezifisch) → durch Server-Initialisierung ersetzen (`set_ephe_path`, SWIEPH-Selbsttest wie in `bootstrap_astro.py:63-67` beibehalten). Swiss Ephemeris hat globalen Zustand → Berechnungen über einen Lock serialisieren.
- `engine\seph\*.se1`, `sefstars.txt` (1800–2399), SHA-256 aus `engine\dependencies.sha256.json`.
- `engine\wheels\pyswisseph-2.10.3.2-cp313-cp313-manylinux2014_x86_64.manylinux_2_17_x86_64.whl` (am 21.09. in Python 3.13/glibc 2.41 getestet), hash-gepinnt installieren. Build-Rezept: `quellen\build_manylinux_wheels.sh`.
- `tests\test_astro.py`: 13 Tests inkl. Referenzhoroskop 06.09.1988 14:30 Wien → nach pytest portieren.
- `GPT_ANWEISUNGEN.txt`, `wissen\01_ASTROLOGISCHE_WISSENSBASIS.md`, `wissen\02_AUSGABESTANDARD.md` → `guidance/` (Quelle der Wahrheit für Ton und Struktur; GPT-spezifische Teile wie ZIP/Bootstrap entfernen).
- Lizenzen: `LICENSE.txt` (AGPL-3.0-or-later), `quellen\*_LICENSE.txt`, `quellen\HERKUNFT_UND_BUILD.md`.

## Phase 0 – Vorbereitung (Claude, nach Freigabe dieses Plans)

1. **User** (Zugangsdaten gibt nur der User ein): `winget install GitHub.cli` + `gh auth login`; ngrok-Konto anlegen, `ngrok` installieren, `ngrok config add-authtoken …`, kostenlose feste Domain notieren; in ChatGPT Einstellungen → Sicherheit und Login → Entwicklermodus einschalten.
2. **Claude:** in `C:\PROJEKTE\Enki-All About YOU` `git init`, Grundgerüst anlegen:
   - `vorlage\` = Kopie der oben genannten Quelldateien (Referenz, nur lesen)
   - `docs\PLAN.md` = dieser Plan (Kontext für Codex über alle Phasen)
   - `AGENTS.md` = Projektregeln für Codex (Deutsch, AGPL, keine Secrets im Repo, Mathe unverändert, Prüfbefehle, Pfad mit Leerzeichen immer quoten)
   - `.gitignore` (u. a. `AUFTRAG.md`, `.env`, `data/`, `node_modules/`, `dist/`), `README.md`-Stub, `LICENSE` (AGPL)
   - Initial-Commit, privates Repo `enki-all-about-you` per `gh repo create --private`, Push.
3. Nach Abschluss: Notiz im Vault (`30_Notizen/`) und Meldung, dass das Projekt im Register (`00_System/projekte.json`) fehlt → gesonderte Pflegeaufgabe.

## Phase 1 – Rechenkern + MCP-Server (Codex)

- Python-Paket `server/` (Python 3.13, `mcp` SDK, Streamable HTTP), Pfad `/mcp/<ENKI_URL_SECRET>` (geheimes Pfadsegment als Schutz in der Privatphase).
- Engine-Port inkl. Lock und SWIEPH-Prüfung; Offline-Ortssuche aus GeoNames `cities500` (Build-Schritt lädt und indexiert; deutsche Alternativnamen wie „Wien“; mehrdeutig → mehrere Kandidaten mit Land/Region/Einwohnern).
- `calculate_chart` + `search_places` + `get_chapter_guide` + `enki_open` mit einfachem Platzhalter-Widget (Datenkarte als Tabelle), um den Weg ChatGPT → Widget zu beweisen. UI-Ressource: `ui://enki/app-v1.html`, MIME `text/html;profile=mcp-app`, Verknüpfung über `_meta.ui.resourceUri` (+ Alias `openai/outputTemplate`).
- Logging ohne personenbezogene Daten; Präsenz von `openai/subject` nur als „ja/nein“ protokollieren.
- `Dockerfile` (python:3.13-slim-trixie, Wheel hash-gepinnt), `compose.yaml`, `scripts/smoke_mcp.py`, Anleitung ngrok + Entwicklermodus in `README.md`.
- **Prüfkriterium:** `docker compose build`; `docker compose run --rm server pytest -q` grün (13 portierte Engine-Tests + Ortssuche: „Wien“ → Europe/Vienna, „Frankfurt“ → ≥ 2 Kandidaten; Tool-Verträge); `scripts/smoke_mcp.py` gegen laufenden Container: Tools gelistet, Referenzhoroskop Sonne 14°07′ Jungfrau.
- **Stopp:** User verbindet über ngrok in ChatGPT und testet: Referenzperson, „Ewelinka, 22.01.1985, 11:05, Wien“, mehrdeutiger Ort. Prüfen: Widget erscheint, Analyse folgt dem Leitfaden, `openai/subject` kommt an.

## Phase 2 – Oberfläche (Codex, Designfreiheit)

- **2a Entwürfe:** Codex entwirft 2–3 eigenständige Designrichtungen (Farben, Typografie, Stil des Horoskop-Rads, Formular, Kapitel-Menü) in einer lokalen Vorschau mit Mock-`window.openai`/Bridge und dem Referenzhoroskop; Playwright-Screenshots hell/dunkel/mobil. **Stopp:** User wählt.
- **2b Ausbau** der gewählten Richtung: React + TypeScript, Bundle als ein Inline-Modul (esbuild/Vite), Datenempfang über MCP-Apps-Bridge (`ui/notifications/tool-result`), `window.openai` nur als Fallback. Ansichten: Eingabe mit Ortssuche (`callTool search_places`) und „Wessen Horoskop?“, Horoskop-Rad (SVG) + Datenkarte, Kapitel-Navigation A–I (Klick → `sendFollowUpMessage` „Vertiefe Teil …“), Vollbild für das Rad.
- **Leitplanken (nicht verhandelbar):** folgt ChatGPT-Theme hell/dunkel, WCAG AA, 375 px mobil, `prefers-reduced-motion`, 8pt-Raster, semantische Farbtokens, keine externen CDNs/Fonts ohne CSP-Eintrag (bevorzugt selbst enthalten), deutsch. Stil, Palette und Bibliotheken wählt Codex (Vorschlag: Tailwind, lucide-react, dezente Motion; `@openai/apps-sdk-ui` optional).
- **Prüfkriterium:** `npm run build`, `npm test` (vitest), `npx playwright test` (Screenshots hell/dunkel/mobil), Server liefert die Ressource, `pytest` weiterhin grün.

## Phase 3 – Profile + Reflexions-Begleiter (Codex)

- SQLite im Volume `data/`; Subject → HMAC-SHA256 mit `ENKI_SUBJECT_KEY`; Name/Geburtsdaten/Antworten mit Fernet (`ENKI_DATA_KEY`) verschlüsselt; Schlüssel nur über `.env`.
- Tools aus der Tabelle; Widget-Ansichten „Profile“ und „Reflexion“; Hinweis + Häkchen „Einverständnis der Person“ bei fremden Profilen.
- Leitfaden-Erweiterung: am Gesprächsanfang Profile/offene Reflexionsfragen abrufen; Teil I speichert die Fragen; spätere Sessions greifen offene Fragen auf.
- Fehlt `openai/subject`: schreibende Tools lehnen mit klarer Meldung ab, Rechnen funktioniert weiter.
- **Prüfkriterium:** `pytest` inkl. Isolation (Nutzer A sieht B nie), Klartext-Name nicht in der DB-Datei, `delete_my_data` entfernt alles, Export vollständig; Widget-Tests; Smoke-Test.

## Phase 4 – Veröffentlichungsreife (Codex bereitet vor, User entscheidet)

- `fly.toml` (Region fra, Volume, Secrets) – Deployment erst nach User-OK (Kosten).
- Seiten `/datenschutz`, `/impressum` als Entwurf (rechtlich vom User zu prüfen), Quellcode-Angebot nach AGPL §13, Attribution GeoNames (CC BY 4.0) und Swiss Ephemeris.
- Rate-Limit pro Subject, Domain-Verifizierung `/.well-known/openai-apps-challenge`, Audit von Tool-Annotations und CSP, 5 positive + 3 negative Review-Testfälle.
- **Entscheidungspunkt für den User:** Für die Veröffentlichung reichen geheimer Pfad + Subject nicht als Schutz der gespeicherten Daten → eigenes OAuth (z. B. Auth0/Stytch) vs. öffentliche Version ohne Speicherung. Einreichung selbst macht der User.

## Handoff-Mechanik (je Phase, gemäß `~/.claude/skills/handoff/SKILL.md`)

1. Sauberer Tree, Branch `codex/phase-N-…`, Ausgangs-Commit merken.
2. Claude schreibt `AUFTRAG.md` (gitignored): Ziel, Dateien, Ist, Soll, Abgrenzung, Prüfkriterium; verweist auf `docs/PLAN.md` und `AGENTS.md`.
3. PowerShell: `node $cc task --background --write --fresh "Lies die Datei AUFTRAG.md im Projektverzeichnis und setze sie vollstaendig um. Halte dich exakt an Abgrenzung und Pruefkriterium."` (ab Phase 2 `--resume`, wenn der Thread passt). Modell: Standard aus `~/.codex/config.toml`.
4. `status`/`result` einsammeln, `git diff` materiell prüfen, `adversarial-review --wait --scope working-tree`, danach Subagent `reviewer` mit AUFTRAG als Maßstab.
5. Bericht an den User (verifiziert/nicht verifiziert, Rollback-Commit, Codex-Session-ID) → User testet → Merge nach `main`, Push.

## Risiken und offene Punkte

- `openai/subject` muss stabil pro Konto sein → in Phase 1 real prüfen, sonst Speicherkonzept anpassen.
- Leitfaden-Qualität: Das Plugin hat keine GPT-Systemanweisung, der Leitfaden kommt aus Tool-Ergebnissen → Analysequalität mit der GPT-Ausgabe vergleichen.
- Jede Speicheraktion zeigt in ChatGPT eine Bestätigung (Plattformverhalten).
- AGPL (pyswisseph/Swiss Ephemeris): bei öffentlichem Betrieb Quellcode für Nutzer anbieten oder kommerzielle Lizenz.
- Geburtsdaten Dritter = personenbezogene Daten → Einverständnis-Hinweis, Löschung, Verschlüsselung.
- Projektpfad enthält Leerzeichen → überall quoten.

## Verifikation (End-to-End)

1. Pro Phase die Prüfbefehle oben (tatsächlich ausgeführt, Output im Bericht).
2. MCP Inspector (`npx @modelcontextprotocol/inspector`, Streamable HTTP) gegen den lokalen Server: Tools, Schemas, Annotations, Ressource.
3. ChatGPT-Szenario nach Phase 3: neuer Chat → Enki öffnen → Profil „Ewelinka“ anlegen (andere Person) → Rad + Datenkarte → Analyse A–C, „weiter“, bis Teil I → Fragen gespeichert → neuer Chat → Enki greift offene Frage auf → Antwort speichern → `delete_my_data` → Profile leer.
