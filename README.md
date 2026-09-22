# Enki – All about You

ChatGPT-Plugin für astrologische Persönlichkeitsanalysen auf Deutsch. Enki berechnet Geburtshoroskope mit Swiss Ephemeris auf einem eigenen Server und zeigt sie in einer eigenen Oberfläche direkt in ChatGPT. Die Analyse selbst schreibt ChatGPT nach dem Enki-Leitfaden.

- Plan und Architektur: [docs/PLAN.md](docs/PLAN.md)
- Regeln für Codex: [AGENTS.md](AGENTS.md)
- Referenzmaterial aus dem bisherigen GPT-Paket: [vorlage/](vorlage/)

Status: Phase 1 implementiert: Rechenkern, Offline-Ortssuche, vier MCP-Tools und eine einfache Datenkarte. Claude hat den Stand vor Nachbesserung 1 am 22.09.2026 in Docker abgenommen; die erneute Docker-Prüfung der Nachbesserung folgt. Keine Profile oder Speicherung von Geburtsdaten.

## Lokal starten

Voraussetzungen: Docker Desktop mit Linux-Containern und ngrok mit bereits eingerichtetem Konto und fester Domain. Im Projektverzeichnis eine PowerShell öffnen. Der erste Build lädt Python-Abhängigkeiten und GeoNames-Ortsdaten; die laufende Anwendung benötigt dafür keinen Internetzugang.

1. Eine lokale Konfiguration erstellen (eine bestehende `.env` nicht überschreiben):

   ```powershell
   Copy-Item -LiteralPath '.env.example' -Destination '.env'
   python -c "import secrets;print(secrets.token_urlsafe(24))"
   ```

   Die erzeugte Zeichenfolge in `.env` hinter `ENKI_URL_SECRET=` einsetzen, ohne spitze Klammern. Mindestens 24 Zeichen aus Buchstaben, Ziffern, `_` und `-`. `LOG_LEVEL=info` beibehalten. Die `.env` bleibt lokal und wird weder versioniert noch ins Image kopiert. Das Secret schützt den privaten MCP-Pfad; die vollständige URL vertraulich behandeln.

2. Docker Desktop starten und dann:

   ```powershell
   docker compose up -d --build
   docker compose ps
   ```

   Auf `healthy` warten. `http://localhost:8000/healthz` liefert nur `ok`. Beim Start prüft der Server die Ephemeriden und den Ortsindex. Ohne gültiges Secret oder verifizierte Ephemeriden startet er nicht.

3. In einem weiteren Terminal ngrok starten und den Platzhalter durch die eigene feste Domain ersetzen:

   ```powershell
   ngrok http 8000 --url=<deine-feste-ngrok-domain>
   ```

4. In ChatGPT **Einstellungen → Sicherheit und Login → Entwicklermodus** aktivieren. Unter **Plugins** mit **+** ein Entwicklermodus-Plugin anlegen. Als URL `https://<domain>/mcp/<secret>` eintragen; bei Authentifizierung **Keine Authentifizierung** wählen. Domain und Secret durch die eigenen Werte ersetzen. [Offizielle Anleitung](https://developers.openai.com/plugins/deploy/connect-chatgpt).

5. Einen neuen Chat beginnen, Enki auswählen und Geburtsdatum, Uhrzeit und Ort angeben. Nach Serveränderungen neu bauen, im Plugin **Refresh** ausführen und einen **neuen Chat** beginnen. Zum Stoppen:

   ```powershell
   docker compose down
   ```

## Prüfen

Mit vorhandener `.env`, aus dem Projektverzeichnis:

```powershell
docker compose build
docker compose run --rm server pytest -q
docker compose up -d
docker compose exec server python /app/scripts/smoke_mcp.py
docker compose down
```

Vor dem Rauchtest auf `healthy` warten; `down` auch nach einem fehlgeschlagenen Rauchtest ausführen. Der Rauchtest verbindet sich tatsächlich über Streamable HTTP, listet vier Tools und prüft die Referenzsonne auf **14°07′ Jungfrau**. Er gibt weder das Secret noch die Geburtsdaten aus.

Die Tests verwenden die Referenzdaten aus `vorlage/tests/test_astro.py`, einschließlich der dortigen Zeitumstellungsfälle. Der vollständige Leitfaden wird auf 27 Abschnitte und Teile A–I geprüft. Seine Token-Schätzung sieht man separat mit:

```powershell
docker compose run --rm server pytest -q -s tests/test_guidance.py
```

Die Tests sind auch mit `unittest` kompatibel. Ohne Linux/Python 3.13 und das mitgelieferte Wheel kann nur die vom Rechenkern unabhängige Teilmenge lokal ausgeführt werden. Fehlende Ephemeriden- oder GeoNames-Voraussetzungen werden in der vollständigen Suite nicht still übersprungen. Tatsächliche Ergebnisse dieses Umsetzungsstands: [Phase-1-Prüfbericht](docs/PHASE1_PRUEFBERICHT.md).

## Verhalten und technische Grenzen

- `enki_open` öffnet die leere Datenkarte; `search_places` sucht offline; `calculate_chart` rechnet; `get_chapter_guide` liefert Teile A–I zum Vertiefen.
- `calculate_chart` erwartet `date` als `YYYY-MM-DD`, `time` als `HH:MM[:SS]` und genau eine Ortsangabe: `place_query`, `place_id` oder `lat`, `lon`, `timezone` zusammen. `time_quality` ist `exact` oder `approximate`; `perspective` ist `unknown`, `self` oder `other`; `node_mode` ist `true` oder `mean`. Bei doppelter lokaler Uhrzeit zusätzlich `fold=0` oder `fold=1` angeben. Der optionale Name dient nur der Anzeige in `structuredContent.input.name` und wird nicht an den Rechenkern übergeben.
- Exakte Ortsnamen werden über Hauptname, ASCII-Name und Alternativnamen gesucht, unabhängig von Großschreibung und Akzenten. Ein einzelner Treffer ist eindeutig. Bei mehreren Treffern muss der größte mindestens zehnmal so viele Einwohner haben und der zweite unter 50.000 liegen. Andernfalls folgt eine Kandidatenliste. Kandidaten enthalten `place_id` (GeoNames-ID) und `match` (`exact` oder `similar`); nur ähnliche Treffer erfordern immer eine bestätigte Auswahl. Nach `needs_place_choice` die `place_id` des gewählten Kandidaten verwenden. Koordinaten, Zeitzone und Ortsbezeichnung kommen dann aus dem Index. Sowohl Namensauflösung als auch ID-Auswahl nennen „Stadtzentrum“; die automatische Wahl liefert außerdem bis zu sieben verworfene Alternativen. Keine Koordinaten werden geschätzt.
- Berechnung: tropisch, geozentrisch, Placidus, Jahre 1800–2399 und geografische Breite strikt zwischen −66° und +66°. Unbekannte Uhrzeiten werden nicht durch Ersatzzeiten ergänzt. Ungefähre Uhrzeiten führen zu einem Hinweis auf vorläufige Achsen/Häuser.
- Vollständige Rechendaten liegen ausschließlich im Tool-Ergebnis `_meta.chart`. Das Modell erhält eine kompakte Zusammenfassung, die 20 engsten Aspekte und den vollständigen Leitfaden. Die Ausgabe bleibt im Chat; Phase 1 bietet keine Download- oder Profilverwaltung.
- Die HTML-Datenkarte verwendet die [MCP-Apps-Bridge](https://developers.openai.com/plugins/build/chatgpt-ui) und als Fallback `window.openai.toolOutput`. Werkzeug-/UI-Metadaten folgen der [Plugin-Referenz](https://developers.openai.com/plugins/reference). Sie benötigt keine externen Ressourcen.
- Serverlogs enthalten nur `openai/subject vorhanden: ja/nein`. Access- und SDK-Logs sind ausgeschaltet, auch bei `LOG_LEVEL=debug`. Nicht aufgezeichnet werden Secret-Pfade, Namen, Geburtsdaten, Orte, Koordinaten oder Subject-Werte. Der tatsächliche Empfang von Subject und Widget in ChatGPT muss dort manuell geprüft werden.
- Das Image läuft als Nicht-root-Nutzer mit dem unveränderten Linux-amd64-cp313-Wheel aus `vorlage/`; dessen Installation verlangt den hinterlegten SHA-256. Für andere Architekturen wird Docker-amd64-Emulation benötigt. Der Paketcode installiert niemals ein Ersatz-Wheel.
- Initialisierung und sämtliche Swiss-Ephemeris-Aufrufe laufen auf einem festen Worker-Thread mit gemeinsamem Lock. Das schützt auch den unter Linux möglichen threadlokalen Ephemeridenzustand. Die Rechenmathematik bleibt unverändert; `python scripts/check_engine_port.py` prüft dies gegen die Vorlage.

## Himmelsdaten für die 3D-Ansicht

`open_sky_3d` öffnet den Geburtshimmel als eigene Vollbild-Ansicht (`ui://enki/sky-v1.html`): echte Sterne bis zur 6. Größenklasse, Sternbildlinien, das Horoskop als Astrolabium in der Ekliptikebene, die Planeten an ihren berechneten Positionen und der Horizont des Geburtsorts. Die Positionen stammen wie im 2D-Rad ausschließlich aus dem Rechenergebnis.

Die Sterndaten liegen als `widget/assets/sky.json` im Repository (5044 Sterne, 89 Sternbilder, rund 124 KB). Erzeugt wurden sie mit `node tools/build-sky.mjs <rohdaten-ordner>` aus:

- `stars.6.json` – HYG-Datenbank über [d3-celestial](https://github.com/ofrohn/d3-celestial), **CC BY-SA 4.0**
- `constellations.lines.json`, `constellations.json` (inkl. deutscher Namen) – d3-celestial, **BSD-3-Clause**

Tierkreiszeichen und Sternbilder sind um etwa 24° gegeneinander verschoben (Präzession). Die 3D-Ansicht zeigt beides und erklärt den Unterschied ausdrücklich.

## Ortsdaten und Herkunft

Die Ortssuche nutzt [GeoNames](https://download.geonames.org/export/dump/) (`cities500.zip`, `admin1CodesASCII.txt`, `countryInfo.txt`), lizenziert unter **CC BY 4.0**. Änderungen: Normalisierung der Namen und Aufbau eines SQLite-FTS5-Indexes. Länder- und Regionsbezeichnungen entsprechen GeoNames; deutsche Alternativnamen werden durchsucht.

Im Image dokumentiert `/app/geo/provenance.json` für jede Rohdatei Downloadzeitpunkt (UTC), URL-Basis und SHA-256. Die Rohdateien bleiben unter `/app/geo/raw/`. Docker kann den Download-Schritt beim erneuten Build aus dem Cache verwenden. Ein bewusst frischer Datenstand erfordert `docker compose build --no-cache`; Änderungen am Live-Datensatz können Suchergebnisse beeinflussen.

Optionale Umgebungsvariablen für abweichende Dateipfade: `ENKI_EPHE_PATH`, `ENKI_EPHE_MANIFEST`, `ENKI_GEO_PATH`. Für den mitgelieferten Container sind keine Änderungen nötig.

## Lizenz

AGPL-3.0-or-later, siehe [LICENSE](LICENSE). Swiss Ephemeris und pyswisseph unterliegen ihren eigenen Lizenzen, siehe `vorlage/quellen/`.
