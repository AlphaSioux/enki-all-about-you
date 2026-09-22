# AstroTiefenprofil für Code Interpreter – Version 2.0

## Was ist als Nächstes zu tun?

Entpacke das Gesamtpaket in Windows 11: Rechtsklick auf die ZIP-Datei → Alle extrahieren → Extrahieren.

Diese Version verwendet die Ephemeriden aus deiner ZIP für eine separate astrologische Berechnung. Die ursprünglichen Dateien bleiben unverändert. Der Assistent soll anschließend die 27-teilige Analyse direkt im Chat schreiben. Das Paket erstellt kein GPT automatisch in deinem Konto.

## Bestehendes eigenes GPT konfigurieren

1. Öffne https://chatgpt.com/gpts im Browser.
2. Öffne „Meine GPTs“, wähle ein eigenes GPT und „GPT bearbeiten“. Ein produktiv genutztes GPT nur dann ersetzen, wenn du es tatsächlich umwidmen möchtest; sichere vorher seine Anweisungen.
3. Unter „Konfigurieren“ den Namen „AstroTiefenprofil“ und diese Beschreibung eintragen: „Berechnet und prüft Horoskopdaten mit Python und erstellt ausführliche astrologische Persönlichkeitsanalysen.“
4. Öffne GPT_ANWEISUNGEN.txt im Windows-Editor, Strg+A → Strg+C. Füge den vollständigen Inhalt im Feld „Anweisungen“ mit Strg+V ein.
5. Unter „Wissen“ lade wissen/01_ASTROLOGISCHE_WISSENSBASIS.md und wissen/02_AUSGABESTANDARD.md hoch.
6. Aktiviere „Code Interpreter & Datenanalyse“. Websuche ist optional für Ortsrecherchen; sie ist nicht derselbe Netzwerkzugang wie Python. Bildgenerierung ist nicht nötig.
7. Nutze als Gesprächsstarter: „Prüfe zuerst deine Berechnungsumgebung.“ und „Ich möchte eine vollständige Persönlichkeitsanalyse aus meinen Geburtsdaten.“
8. Öffne die Vorschau. Lade dort AstroTiefenprofil_Runtime_v2.zip als Chat-Anhang hoch. Nicht das Gesamtpaket mit Anleitung/Tests verwenden.
9. Sende den Text aus ERSTER_TEST.txt. Erst wenn der Test bestanden ist, teste eigene Geburtsdaten und danach die Analyse.
10. Speichere mit „Aktualisieren“. Wiederhole den Laufzeittest in einem frischen Chat. Das ist nötig, weil Dateien und installierte Module der Python-Sitzung nicht automatisch dauerhaft installiert bleiben.

Wenn die Oberfläche das Laufzeit-ZIP als dauerhaftes Wissen akzeptiert, darfst du dies ausprobieren. Wissensindexierung ist jedoch kein Beweis dafür, dass Python Zugriff auf die Originalbytes hat. Der zuverlässige Rückfall ist der erneute ZIP-Upload im Chat.

Menünamen und Verfügbarkeit hängen von Konto und Oberfläche ab. Laut der am 21.09.2026 geöffneten offiziellen Hilfe ist das Bearbeiten vorhandener GPTs weiterhin möglich; neue GPTs hängen vom Kontotyp ab. Bei abweichender Kontodarstellung sind die tatsächlich angebotenen Funktionen maßgeblich.
Quelle: https://help.openai.com/en/articles/8554397-creating-and-editing-gpts

## Alternative: Eigenes ChatGPT-Projekt

1. Links „Neues Projekt“ → Name „AstroTiefenprofil“.
2. Projektmenü „…“ → „Projekteinstellungen“ → Inhalt von GPT_ANWEISUNGEN.txt als Projektanweisungen einfügen.
3. Die beiden Dateien aus wissen/ als Quellen hinzufügen.
4. Für verschiedene Personen nach Möglichkeit getrennte Projekte nutzen: „Nur Projekt“-Speicher trennt das Projekt von anderen Projekten, nicht die Chats innerhalb desselben Projekts.
5. Neuen Chat starten, AstroTiefenprofil_Runtime_v2.zip anhängen, ERSTER_TEST.txt senden.
6. Erst nach erfolgreichem Laufzeittest Geburtsdaten verwenden.

Quelle: https://help.openai.com/en/articles/10169521-projects-in-chatgpt

## Was genau enthalten ist

- engine/astro_engine.py: Planeten, wahrer/mittlerer Mondknoten, mittlere Lilith, Chiron, Pholus, AC/DC/MC/IC, zwölf Hausspitzen, Hauszuordnung, Rückläufigkeit, Aspekte mit Orb und Achsenabstände.
- engine/bootstrap_astro.py: Offline-Installation, Prüfung von Python/Plattform und Datei-Prüfsummen, Test der verwendeten Ephemeriden.
- engine/seph/: originale Ephemeriden aus deinem Upload; unverändert übernommen.
- engine/wheels/: originale Linux-Python-3.11-Bibliothek plus die in PRUEFBERICHT.md ausgewiesenen zusätzlichen Builds für Python 3.12, 3.13 und 3.14. bootstrap_astro.py wählt automatisch das passende.
- tests/: Rechen- und Fehlerfalltests.
- wissen/: 27-teiliger Ausgabestandard und Deutungsreferenz.
- quellen/: Lizenzhinweise und Quellcode der mitgelieferten Bibliothek.

## Grenzen bewusst festgelegt

- Geburtsjahre 1800–2399; vollständige Datensätze erfordern die mitgelieferten Dateien.
- Tropisch, geozentrisch, Placidus. Kein stiller Wechsel des Häusersystems. Polnahe Orte ab 66° Breite werden abgelehnt.
- Kein weltweiter Ortsatlas. Koordinaten und IANA-Zeitzone müssen belegt/geliefert werden. Ein Stadtzentrum ist nur eine Näherung des Geburtsortes.
- Bei unbekannter Uhrzeit keine Vollberechnung. Bei ungefährer Zeit werden Häuser/Achsen ausdrücklich vorläufig ausgegeben; noch keine automatische Zeitintervallanalyse.
- Keine HD-Typen, Tore oder Bodygraphen. Das Original-HD-System wurde geprüft, aber nicht repariert.
- Keine serverseitige Anwendung: Swiss Ephemeris verwendet globale Einstellungen; das Modul ist für einen sequenziellen Notebook-Prozess vorgesehen.
- Das Programm erzeugt Daten; die sprachliche Analyse erstellt ChatGPT. Mathematische Präzision ist keine wissenschaftliche Bestätigung astrologischer Persönlichkeitsdeutung.

## Ausführen innerhalb von Code Interpreter

Dies führt ChatGPT aus; du musst es nicht selbst programmieren:

```python
import sys
from pathlib import Path
root = Path('/mnt/data/astro_runtime')  # tatsächlicher Entpackpfad
sys.path.insert(0, str(root / 'engine'))
from bootstrap_astro import bootstrap
print(bootstrap())
from astro_engine import run
# payload enthält die vorher bestätigten Geburtsdaten, Koordinaten und Einstellungen.
result = run(payload, root / 'output' / 'person_01')
```

Die mitgelieferten Wheels laufen in Linux-Python; Windows ist nur dein Browser-/Download-Gerät. Nicht versuchen, das Linux-Wheel direkt in Windows-Python zu installieren.

## Bewertung der ursprünglichen Dateien

Siehe PRUEFBERICHT.md. Insbesondere sind eine erfolgreiche Installation, ein korrektes Geburtshoroskop und ein korrektes Human Design drei verschiedene Prüfschritte.
