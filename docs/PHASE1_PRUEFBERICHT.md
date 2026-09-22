# Phase 1 – Umsetzung und Prüfbericht

Stand: 22.09.2026. Auftrag: `AUFTRAG.md`, einschließlich der nachgetragenen Ortsauflösung mit 10:1-Verhältnis **und** weniger als 50.000 Einwohnern beim zweiten Treffer.

Phase 1 ist implementiert. Die ursprünglichen Docker-Prüfungen waren **in der Codex-Sandbox blockiert und wurden extern durch Claude nachgeholt** (siehe eigenen Abschnitt). Claudes Abnahme gilt für den Stand vor Nachbesserung 1. Die nachgebesserte Fassung wird von Codex lokal geprüft; ihre erneute Docker-Abnahme übernimmt anschließend Claude. Die Widget-Anzeige in ChatGPT bleibt manuell zu prüfen.

## Neue und geänderte Dateien

Alle folgenden Pfade sind relativ zu `C:\PROJEKTE\Enki-All About YOU`.

| Datei | Änderung |
|---|---|
| `README.md` | Start-, Test-, ngrok- und ChatGPT-Anleitung sowie Grenzen und Datenherkunft ergänzt. |
| `.dockerignore` | Secrets, Git-Metadaten und lokale Artefakte aus dem Build-Kontext ausgeschlossen. |
| `.env.example` | Secret-Erzeugung, Log-Level und optionale Datenpfade dokumentiert. |
| `Dockerfile` | Python 3.13/trixie, hashpflichtiges Offline-Wheel, GeoNames-Build und Nicht-root-Betrieb eingerichtet. |
| `compose.yaml` | Dienst auf Port 8000 mit lokaler `.env` und Healthcheck definiert. |
| `server/pyproject.toml` | Python-3.13-Paket mit gepinnten direkten Laufzeit-/Testabhängigkeiten definiert. |
| `server/wheel-requirements.txt` | Mitgeliefertes cp313-Wheel über Dateipfad und SHA-256 festgelegt. |
| `server/enki/__init__.py` | Python-Paket mit Lizenzheader angelegt. |
| `server/enki/config.py` | Secret, Log-Level und Datenpfade validiert. |
| `server/enki/schemas.py` | Explizite Ein- und Ausgabemodelle für die vier Tools angelegt. |
| `server/enki/app.py` | MCP-Tools, Ressource, Fehlerbehandlung, Logging und Streamable-HTTP-App implementiert. |
| `server/enki/engine/__init__.py` | Engine-Unterpaket angelegt. |
| `server/enki/engine/astro.py` | Rechenkern mit unveränderter Mathematik und serverbezogenen Laufzeitmetadaten portiert. |
| `server/enki/engine/runtime.py` | SHA-Prüfung, SWIEPH-Selbsttest, fester Worker-Thread und gemeinsamer Lock ergänzt. |
| `server/enki/geo/__init__.py` | Geo-Unterpaket angelegt. |
| `server/enki/geo/build_index.py` | GeoNames-Download, Herkunftsnachweis und SQLite-FTS5-Indexbau implementiert. |
| `server/enki/geo/search.py` | Offline-Suche, Normalisierung, Einwohnerregel und Alternativen implementiert. |
| `server/enki/guidance/__init__.py` | Leitfaden-Unterpaket angelegt. |
| `server/enki/guidance/persona.md` | Persona und Ablauf auf Tool-Berechnung und perspective umgestellt. |
| `server/enki/guidance/output.md` | Ausgabestandard mit 27 Abschnitten und Teilen A–I übernommen und an Tools angepasst. |
| `server/enki/guidance/knowledge.md` | Deutungswissen übernommen und den Rechenkern-Verweis aktualisiert. |
| `server/enki/guidance/builder.py` | Vollständigen Leitfaden und selektive Kapitel mit gemeinsamen Deutungsregeln aufgebaut. |
| `server/enki/widget/placeholder.html` | Einzeldatei-Datenkarte mit MCP-Apps-Bridge, Fallback und Hell-/Dunkelmodus angelegt. |
| `server/tests/__init__.py` | Testpaket angelegt. |
| `server/tests/support.py` | Referenzdaten, Pfadkonfiguration und sichere temporäre Testverzeichnisse bereitgestellt. |
| `server/tests/test_reference.py` | Alle 13 Referenztests sinngemäß portiert. |
| `server/tests/test_config.py` | Startverweigerung bei ungültigem Secret geprüft. |
| `server/tests/test_contracts.py` | In-Memory-MCP-Verträge, Metadaten, Ressource und Fehler geprüft. |
| `server/tests/test_geo_unit.py` | Indexbau mit Referenzkoordinaten, FTS und Grenzwerte der Einwohnerregel geprüft. |
| `server/tests/test_guidance.py` | Vollständigkeit, Teilselektion und Token-Schätzung geprüft. |
| `server/tests/test_http.py` | HTTP-Routing, Healthcheck und MCP-Transport mit kontrollierter Initialisierung geprüft. |
| `server/tests/test_integration.py` | Echte Referenzberechnung, Parallelität, GeoNames und berechnende MCP-Verträge abgedeckt. |
| `server/tests/test_runtime.py` | Integrität, Selbsttest-Abbruch und festen Rechenthread geprüft. |
| `server/tests/test_place_contracts.py` | Nachbesserung: ID-Auswahl, ähnliche Treffer und namensfreien Rechenpayload lokal geprüft. |
| `server/tests/test_smoke.py` | Nachbesserung: HTTP 503 auf die Initialisierungsnotification ohne Secret-/Pfadausgabe geprüft. |
| `scripts/check_engine_port.py` | AST-Vergleich der vollständigen Rechenlogik gegen die Vorlage ergänzt. |
| `scripts/smoke_mcp.py` | Streamable-HTTP-Rauchtest gegen den laufenden Container ergänzt. |
| `docs/PHASE1_PRUEFBERICHT.md` | Ergebnisse, Fehler und offene Abnahme dokumentiert. |

Zusätzlich wurde die ausdrücklich beauftragte lokale, gitignorierte `.env` mit zufälligem Secret erstellt. Ihr Wert wird nicht im Bericht oder in Logs ausgegeben. Lokale Hilfsartefakte liegen gitignoriert in `.venv/`, `data/` und Python-Caches; sie gehören nicht zum auszuliefernden Quellcode.

`vorlage/`, `docs/PLAN.md`, `LICENSE` und `AGENTS.md` wurden nicht geändert. Keine Git-Commits, Branch-Wechsel, Pushes, Deployments oder ngrok-Automatisierung.

## Tatsächlich ausgeführte Prüfungen

### Lokale Teilmenge: 26 Tests bestanden

Installierte lokale Laufzeit: Windows, Python 3.11.15, MCP 1.26.0. Dies ist keine Abnahme der geforderten Linux-/Python-3.13-Laufzeit. Die direkte Quellcode-Teilprüfung benötigt kein installiertes Enki-Paket.

```powershell
$env:TMP = (Resolve-Path -LiteralPath 'data/test-temp').Path
$env:TEMP = $env:TMP
$env:PYTHONPATH = (Resolve-Path -LiteralPath 'server').Path
$env:PYTHONIOENCODING = 'utf-8'
python -m unittest tests.test_reference.ArithmeticTests tests.test_config tests.test_guidance tests.test_geo_unit tests.test_contracts tests.test_runtime tests.test_http -v
```

Ergebnis: `Ran 26 tests ... OK`. Die HTTP-Prüfung verwendet den echten MCP-Streamable-HTTP-Client über einen In-Process-ASGI-Transport; Engine-Initialisierung und Geo-Startprüfung werden dafür gezielt ersetzt. Die numerische Engine wird damit **nicht** geprüft. Der Geo-Unit-Test baut einen kleinen Testindex mit den Referenzkoordinaten und prüft die Suchlogik; er ist **kein** Test des heruntergeladenen cities500-Datensatzes. Die Ephemeriden-SHA-Prüfung verwendet die echten vier Dateien aus der Vorlage.

Leitfaden-Testausgabe: **30.806 Zeichen, ungefähr 7.702 Tokens** (`Zeichen/4`, vollständiger Leitfaden bei `perspective=unknown`).

### Weitere erfolgreiche Checks

- `python 'scripts/check_engine_port.py'`: vollständige Berechnungslogik und sieben Hilfsfunktionen per AST gleich der Vorlage; ausschließlich deklarierte Servermetadaten werden beim Vergleich normalisiert.
- `docker compose config --quiet`: Compose-Konfiguration gültig, ohne Secret-Ausgabe.
- `node --check 'data/widget-check.js'`: Syntax des aus der HTML-Datei extrahierten Inline-Skripts gültig; kein Node-Build.
- Python-Dateien unter `server/` und `scripts/` mit `ast.parse` eingelesen: Syntax gültig.
- `git diff --check`: keine Whitespace-Fehler in den versionierten Änderungen.
- `git diff --exit-code -- 'vorlage/' 'docs/PLAN.md' 'LICENSE' 'AGENTS.md'`: keine Änderungen an den ausdrücklich ausgeschlossenen Dateien.
- `Get-FileHash -Algorithm SHA256 -LiteralPath 'vorlage/engine/wheels/pyswisseph-2.10.3.2-cp313-cp313-manylinux2014_x86_64.manylinux_2_17_x86_64.whl'`: entspricht `e00f421cb5f6384fb3511218ed60a04e860612851f0d0886e387c8d92f8fa166`.
- `unittest.TestLoader().discover('server/tests', top_level_dir='server').countTestCases()`: 37 Tests vorhanden; davon 26 lokal ausgeführt und 11 wegen echter Engine-/GeoNames-Voraussetzungen nicht ausgeführt.

### Ursprüngliche Docker-Prüfungen: in Codex-Sandbox blockiert, extern nachgeholt

| Ausgeführter Befehl | Tatsächliches Ergebnis |
|---|---|
| `docker compose build` | Exit 1: `open C:\Users\AlphaSioux\.docker\buildx\.lock: Zugriff verweigert`. Kein Image gebaut. |
| `docker compose run --rm server pytest -q` | Exit 1: `open //./pipe/dockerDesktopLinuxEngine: Das System kann die angegebene Datei nicht finden.` Keine Container-Tests ausgeführt. |
| `docker compose up -d` | Exit 1: Image-Abfrage scheitert an derselben fehlenden Docker-Pipe. Kein Server gestartet. |
| `docker compose exec server python /app/scripts/smoke_mcp.py` | Exit 1: Container-Abfrage scheitert an derselben fehlenden Docker-Pipe. Der Rauchtest konnte nicht beginnen. |
| `docker compose down` | Exit 1: Container-Abfrage scheitert ebenfalls an der fehlenden Docker-Pipe. Es wurden durch diesen Lauf keine Container gestartet. |

`docker version` bestätigte den vorhandenen Client 29.2.0, meldete jedoch ebenfalls den nicht erreichbaren Linux-Daemon.

### Weitere ausgeführte, fehlgeschlagene Versuche

- `uv venv --system-site-packages --python <vorhandener Python-Pfad> '.venv'` und der erste `uv pip install ... pytest==9.0.2` scheiterten am Standardcache: `Failed to initialize cache ...\uv\cache`, `Zugriff verweigert (os error 5)`.
- Mit `uv --cache-dir 'data/uv-cache' venv ... '.venv'` wurde die lokale Umgebung erstellt. `uv --cache-dir 'data/uv-cache' pip install --python '.venv/Scripts/python.exe' pytest==9.0.2` scheiterte nach drei Versuchen an `https://pypi.org/simple/pytest/`: `tunnel error: failed to create underlying connection`, `Zielcomputer ... Verbindung verweigerte (os error 10061)`. Pytest wurde nicht installiert.
- `$env:PYTHONPATH = (Resolve-Path -LiteralPath 'server').Path; python -m enki.geo.build_index 'data/geo'` scheiterte bei GeoNames mit `urllib.error.URLError: <urlopen error [WinError 10061] ... Zielcomputer die Verbindung verweigerte>`. Kein echter Ortsindex wurde lokal gebaut.
- Frühe lokale Testläufe meldeten `28 != 27` wegen eines mitgezählten Formatbeispiels, mehrere Kapitel statt eines wegen einer zu breiten Überschriftensuche, einen akzeptierten booleschen `fold`-Wert und `Attempted to exit cancel scope in a different task than it was entered in` im Testaufbau. Testaufbau, Abgrenzung und Validierung wurden korrigiert; die betroffenen Tests sind in den 26 bestandenen Tests enthalten.
- Temporäre Testverzeichnisse meldeten zunächst `PermissionError: [Errno 13] Permission denied` wegen Windows-ACLs bei Modus 0700. Der Testhelfer verwendet nun normal vererbte ACLs. Anschließend deckte `PermissionError: [WinError 32] ... places.sqlite` nicht geschlossene SQLite-Verbindungen auf; diese werden jetzt explizit geschlossen. Der Indexbau-/Suchtest besteht.
- Ein erster ad-hoc-AST-Vergleich mit festen Statement-Indizes endete in `AssertionError`, da er auch die bewusst geänderte Metadatenwarnung einschloss. Der nachvollziehbare Vergleich in `scripts/check_engine_port.py` normalisiert genau die erlaubten Anpassungen und besteht.

## Docker-Abnahme durch Claude (22.09.2026)

Quelle: die vom Nutzer ergänzte Review-Rückmeldung im Abschnitt „Nachbesserung 1“ von `AUFTRAG.md`. Diese Ergebnisse wurden von Claude ausgeführt, nicht von Codex; sie betreffen den Stand **vor** dieser Nachbesserung.

- `docker compose build`: erfolgreich.
- `docker compose run --rm server pytest -q`: **37 passed, 48 subtests passed**; eine Warnung wegen fehlendem Schreibrecht für den pytest-Cache.
- `smoke_mcp.py`: erfolgreich, vier Tools und Sonne **14°07′ Jungfrau**.
- `/healthz`: `ok`.
- Falscher MCP-Pfad: HTTP 404.
- Serverlog: ausschließlich `openai/subject vorhanden: nein`.

Damit wurden die zuvor in der Codex-Sandbox blockierten Docker-/Engine-/GeoNames-Prüfungen extern nachgeholt. Die Docker-Kette wird nach Nachbesserung 1 von Claude erneut ausgeführt.

## Nicht verifiziert und offene Punkte

1. Docker-Image-Build, Abhängigkeitsinstallation und vollständige `pytest`-Suite in Python 3.13/Linux: in Codex-Sandbox blockiert, extern durch Claude nachgeholt. Die geänderte Fassung benötigt eine erneute Docker-Abnahme. Das cp313-Linux-Wheel wird unter Windows nicht durch ein Ersatzpaket ersetzt.
2. Numerische Referenzwerte, SWIEPH-Berechnung mit dem echten Wheel und identische Ergebnisse aus acht parallelen Aufrufern: nicht lokal von Codex ausgeführt, in Claudes vollständiger Suite vor Nachbesserung 1 extern nachgeholt.
3. Realer GeoNames-Datensatz und Wien-/Frankfurt-Treffer: in Codex-Sandbox wegen des Downloadfehlers blockiert, in Claudes vollständiger Suite extern nachgeholt. Die nachgebesserte ID-Auswahl wird lokal mit einem echten kleinen SQLite-Testindex und ersetzter Engine geprüft; der neue Integrationstest mit echter Engine bleibt für Claude.
4. Die echte Kette ChatGPT → ngrok → Container → Widget sowie `openai/subject` und die Qualität der Analyse nach Leitfaden müssen nach den Containerprüfungen manuell getestet werden. Keine ngrok-Verbindung oder externe Veröffentlichung wurde vorgenommen. Das Widget wurde auf JavaScript-Syntax, aber nicht visuell im Browser/ChatGPT geprüft.
5. `C:\PROJEKTE\Codex & Claude\00_System\projekte.json` enthält keinen passenden Eintrag für diesen Projektpfad. Deshalb keine Wissensnotiz unter einer fremden Projektkennung und kein neuer Registereintrag; dieser Bericht dient als lokale Übergabe.

## Zur Gegenpruefung

- **Fester Worker-Thread plus Lock:** gewählt, weil das mitgelieferte Quellarchiv in `libswe/sweodef.h` unter Linux `TLS` als `__thread` definiert und `sweph.h` den Zustand als `extern TLS` führt. Ein Lock mit wechselnden `asyncio.to_thread`-Threads allein schützt diesen Zustand nicht. Alternative: Initialisierung pro Rechenthread; verworfen zugunsten des einmaligen Starts und eines eindeutigen Zustands. Umstimmen würde ein abweichender verbindlicher Laufzeitnachweis oder eine Anforderung an echte parallele Ephemeridenberechnung; die bestehende Mathematik bleibt in beiden Fällen unverändert.
- **20 engste Aspekte in der Modellzusammenfassung:** gewählt, um den ausdrücklich kompakten Vertrag einzuhalten; das Widget erhält alle Aspekte in `_meta.chart`. Alternative: sämtliche Aspekte im Modellkontext; verworfen wegen des Umfangs. Umstimmen würde ein ChatGPT-Test, bei dem eine relevante Signatur aus der kompakten Liste fehlt.
- **Vollständiger Leitfaden trotz etwa 7.702 Tokens:** gemäß Auftrag immer an `calculate_chart` angehängt. Alternative: ausschließlich kapitelweise nachladen; derzeit nicht auftragskonform. Eine ausdrückliche Folgeentscheidung nach Qualitäts-/Kontexttests könnte die Aufteilung ändern.
- **Rückgabe des Ortsnamens bei manuellen Koordinaten:** die Zusammenfassung nennt dort weiterhin „Angegebene Koordinaten“. Die in Nachbesserung 1 ergänzte Ortswahl per `place_id` übernimmt die bestätigte Ortsbezeichnung aus dem Index. Aus Koordinaten wird weiterhin kein Ort geschätzt.

Die Nutzervorgabe zur Einwohnerregel ist verbindlich umgesetzt und bedarf keiner erneuten Entscheidung. Keine Sonderfälle für einzelne Ortsnamen.

## Nachbesserung 1 – Umsetzung und eigene Prüfungen durch Codex

Alle sieben Reviewpunkte umgesetzt. Die folgenden Angaben beziehen sich auf die Nachbesserung; die zuvor dokumentierte Docker-Abnahme durch Claude betrifft den älteren Stand.

### Änderungen dieser Nachbesserung

| Pfad | Änderung |
|---|---|
| `scripts/smoke_mcp.py` | Logging vor dem Clientstart gesperrt und Fehlerausgabe auf einen festen deutschen Text ohne Exception-/URL-Inhalt begrenzt. |
| `server/enki/schemas.py` | Optionales `place_id`, genau eine von drei Ortsangaben und Kandidatenfelder `place_id`/`match` definiert. |
| `server/enki/app.py` | Oberste Eingabeschema-Kombinatoren entfernt, ID-Auswahl und verständliche Auswahlhinweise ergänzt sowie `name` aus allen Engine-Payloads ausgeschlossen. |
| `server/enki/geo/search.py` | Bestehende SQLite-ID als `place_id` ausgegeben, ID-Nachschlagen ergänzt und exakte/ähnliche Kandidaten gekennzeichnet. |
| `server/enki/guidance/persona.md` | Auswahl per `place_id` und Bedeutung ähnlicher Treffer erklärt sowie Listenreste d)–g) bereinigt. |
| `server/pyproject.toml` | pytest-Cacheprovider mit `-p no:cacheprovider` deaktiviert. |
| `server/tests/test_contracts.py` | Flaches Eingabeschema, optionale Ortsfelder und gemischte Ortsangaben geprüft. |
| `server/tests/test_geo_unit.py` | IDs, Trefferart, ID-Nachschlagen und Präfixauflösung geprüft. |
| `server/tests/test_integration.py` | Echten Engine-Test um namensfreie Metadaten und Berechnung per gewählter GeoNames-ID erweitert. |
| `server/tests/test_guidance.py` | Neue Auswahlanweisungen und Entfernung der Listenreste geprüft. |
| `server/tests/test_place_contracts.py` | Neue In-Memory-MCP-Tests mit echtem kleinen SQLite-Index für ID-Auswahl, Fehler, ähnliche Treffer und Namensminimierung ergänzt. |
| `server/tests/test_smoke.py` | Neuen Subprozess-Regressionscheck mit echtem SDK, MockTransport und HTTP 503 auf `notifications/initialized` ergänzt. |
| `server/enki/engine/astro.py` | Überflüssige Leerzeilen am Dateiende entfernt; Rechenlogik per AST unverändert bestätigt. |
| `server/enki/guidance/knowledge.md` | Überflüssige Leerzeile am Dateiende entfernt; Inhalt gegen die Vorlage mit bestehender Tool-Verweisanpassung geprüft. |
| `server/enki/guidance/output.md` | Zeilenenden auf LF vereinheitlicht, Inhalt unverändert. |
| `server/tests/test_reference.py` | Zeilenenden auf LF vereinheitlicht, Testinhalt unverändert. |
| `README.md` | Ortswahl, Trefferart, Namensminimierung und Stand der externen Docker-Abnahme aktualisiert. |
| `docs/PHASE1_PRUEFBERICHT.md` | Externe Erstabnahme und eigene Nachbesserungsprüfungen getrennt dokumentiert. |

Die bestehenden GeoNames-Datenbanken bleiben kompatibel: intern heißt die Spalte weiterhin `id`; nur die öffentliche Kandidatenausgabe heißt `place_id`. Keine Datenmigration und keine Änderung am Build-Datensatz nötig. Die ID-Auswahl übernimmt auch die Ortsbezeichnung und kennzeichnet die Koordinaten weiterhin als Stadtzentrum.

### Tatsächlich ausgeführte Prüfungen

Gezielter erster Lauf:

```powershell
python -m unittest tests.test_contracts tests.test_geo_unit tests.test_place_contracts tests.test_smoke -v
```

Ergebnis: **13 Tests bestanden**. Anschließend alle ohne Docker lauffähigen Tests mit folgenden Umgebungswerten und Befehlen:

```powershell
$env:PYTHONPATH = (Resolve-Path -LiteralPath 'server').Path
$env:PYTHONIOENCODING = 'utf-8'
$env:TMP = (Resolve-Path -LiteralPath 'data/test-temp').Path
$env:TEMP = $env:TMP
python -m unittest tests.test_reference.ArithmeticTests tests.test_config tests.test_guidance tests.test_geo_unit tests.test_contracts tests.test_runtime tests.test_http tests.test_place_contracts tests.test_smoke -v
python 'scripts/check_engine_port.py'
git diff --check
```

Ergebnis: **31 Tests bestanden** (`Ran 31 tests ... OK`), AST-Vergleich bestanden, `git diff --check` ohne Ausgabe und mit Exit 0. Der neue Rauchtest-Regressionscheck weist die tatsächlich simulierte 503-Notification nach; stdout und stderr enthalten weder Testsecret noch `/mcp/`, vollständige URL oder Traceback. Die Ortsvertragstests verwenden einen tatsächlich aufgebauten Testindex mit Referenzkoordinaten; die Engine ist dort ausdrücklich ersetzt und liefert keine astronomischen Testwerte.

Neue Leitfaden-Messung: **31.112 Zeichen, ungefähr 7.778 Tokens** (`Zeichen/4`, `perspective=unknown`). Die frühere Zahl 7.702 bleibt oben als historisches Ergebnis stehen.

Weitere ausgeführte Checks:

- `ast.parse` für sämtliche Python-Dateien unter `server/` und `scripts/`: **26 Dateien syntaktisch gültig**.
- `tomllib.loads` für `server/pyproject.toml`, Assertion auf `tool.pytest.ini_options.addopts == "-p no:cacheprovider"`: bestanden. Das tatsächliche Ausbleiben der Cache-Warnung im Container wird mit Claudes nächstem pytest-Lauf geprüft.
- `unittest.TestLoader().discover('server/tests', top_level_dir='server').countTestCases()`: **43 Tests vorhanden**, davon 31 lokal ausgeführt und 12 mit echten Engine-/GeoNames-Voraussetzungen für die erneute Docker-Prüfung vorgesehen.
- `git diff --exit-code -- 'vorlage/' 'docs/PLAN.md' 'LICENSE' 'AGENTS.md'`: Exit 0, geschützte Dateien unverändert.
- Direkter Textvergleich von `knowledge.md` mit der unveränderten Wissensvorlage, ausschließlich bestehender Tool-Verweis und abschließende Leerzeile normalisiert: bestanden.

Beim anfänglichen `git diff --check` wurden die Reviewbefunde `new blank line at EOF` in `astro.py` und `knowledge.md` reproduziert; nach Bereinigung ist der Check sauber. Während dieser EOF-Bereinigung wurden die beiden Zieldateien durch einen fehlerhaften Hilfsbefehl kurzzeitig geleert und unmittelbar aus den unveränderten Vorlagen mit den bestehenden Serveranpassungen wiederhergestellt. Der anschließend bestandene vollständige AST-Vergleich, der Textvergleich der Wissensbasis und der vollständige lokale Testlauf prüfen den wiederhergestellten Stand. Keine Referenzdatei wurde dabei verändert.

### Nicht selbst verifiziert und Übergabe

Die Docker-Kette wurde gemäß Nachbesserungsauftrag nicht erneut durch Codex ausgeführt; Claude übernimmt sie. Lokal sind weiterhin weder `pytest` noch `swisseph` installiert, und `data/geo/places.sqlite` existiert nicht (mit `importlib.util.find_spec` und `Path.is_file` geprüft). Deshalb läuft die lokale Teilmenge mit `unittest`; die echte neue ID-Berechnung bleibt für die Containerprüfung. Die reale ChatGPT-Anzeige und die Analysequalität wurden nicht getestet.

Die `.env`, Lockfiles, `.git/` und die ausdrücklich geschützten Referenzdateien wurden in dieser Nachbesserung nicht verändert. Im Wissensregister gibt es weiterhin keinen passenden Projektpfad; keine Vault-Notiz unter einer fremden Projektkennung erstellt.

### Zur Gegenpruefung

- **Logging-Sperre im separaten Rauchtest-Prozess:** vollständige Sperre vor Clientstart und feste Fehlerausgabe gewählt. Eine nachträgliche Ersetzung des Secret-Strings in einzelnen Meldungen wurde verworfen, weil SDK-/httpx-Logger und verschachtelte Transportfehler mehrere Ausgabewege haben. Eine Anforderung an detaillierte Diagnoseausgaben würde eine zentral getestete Redigierung rechtfertigen.
- **Intern `id`, öffentlich `place_id`:** gewählt, damit der vorhandene Offline-Index ohne Migration nutzbar bleibt. Eine Umbenennung der SQLite-Spalte hätte unnötig einen neuen Index erfordert. Ein ausdrücklich beauftragter Versionswechsel des Datenformats wäre Anlass, dies neu zu entscheiden.
- **Ähnliche Treffer bleiben bestätigungspflichtig:** `match=similar` kennzeichnet die Präfixsuche, auch bei nur einem Kandidaten; erst die ausgewählte `place_id` erlaubt die Berechnung. Automatische Auswahl eines einzelnen Präfixtreffers wurde verworfen, weil er kein exakter Namensnachweis ist. Nur eine neue ausdrückliche Auflösungsregel würde das ändern.
