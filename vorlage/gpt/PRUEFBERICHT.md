# Prüfung des Uploads und Ergebnis der Astro-Erweiterung

Stand: 21.09.2026. Quelle: HD+Astro NEU-20260921T132640Z-1-001.zip.
Das Original wurde nur gelesen und in ein temporäres Verzeichnis entpackt. Die neue Version ist ein separates Paket.

## Was im Original enthalten ist

16 Dateien: fünf Python-Skripte, HD-Mapping, zwei Prompts, eine README, eine Asteroidenliste, Ephemeriden plus eine zusätzliche Kopie als seph.zip und ein pyswisseph-Wheel für CPython 3.11 / Linux x86_64.

Wiederverwendet: sepl_18.se1, semo_18.se1, seas_18.se1, sefstars.txt und das unveränderte cp311-Wheel. Die Herkunft der Dateien ist dein Upload; die exakte JPL-Datenversion dieser Ephemeriden wurde nicht nachgewiesen. Aktuelle Aussagen über Swiss Ephemeris im Internet identifizieren nicht automatisch den Stand deiner vorhandenen Dateien.

## Relevante Befunde im Originalcode

| Stelle | Befund | Bedeutung für das neue Vorhaben |
|---|---|---|
| bootstrap.py | Sucht nur unter /mnt/data und installiert das zuletzt gefundene Wheel. | Erkennt Python-/ABI-/Plattformunterschiede nicht vorab; ein unverändert entpackter übergeordneter Ordner wird nicht gefunden. |
| bootstrap.py | Prüft die Form der calc_ut-Rückgabe, ignoriert retflag. | Kann einen Ersatz durch Moshier übersehen. |
| hd_intake_offline.py | Versucht requests zu GeoNames, bevor die kleine Ortsliste verwendet wird. | Das ist kein vollständig offline arbeitender Ortsatlas; normales Code Interpreter hat keinen solchen Netzwerkzugang. |
| hd_intake_offline.py | Nimmt den ersten Ortstreffer; die Offline-Liste verwirft den Landesteil. | Gleichnamige Orte werden nicht zuverlässig unterschieden. Hernals und Melk sind nicht in der Liste. |
| hd_engine.py | Nutzt einen mittleren Mondknoten; keine explizite Wahl in der Nutzereingabe. | Abgleich mit einem anderen Rechner erfordert dieselbe Knotendefinition. |
| hd_engine.py | Speichert Häuser, aber verwirft ascmc; keine Aspekte und keine Planeten-Hauszuordnung. | Für eine vollständige Astro-Auswertung fehlt ein eigener Ausgabekern. |
| hd_engine.py | Setzt timezone per replace, ohne Prüfung doppelter/nicht existierender Ortszeiten. | Übergänge Sommer-/Winterzeit sind nicht abgesichert. |
| HD-Designzeit | Subtrahiert fest 88 Kalendertage. | Ist kein numerisch gelöster Sonnenwinkel; die HD-Ergebnisse wurden hier nicht fachlich freigegeben. |
| HD-Klassifikation | Zusatzfunktionen vorhanden, aber run_calc verwendet weiterhin die ursprüngliche Klassifikation. | Ein README über ergänzte Diagnostik beweist nicht, dass diese im Hauptablauf genutzt wird. |
| bodygraph_svg.py | Schematische Zentrumskreise und Kanallinien, keine vollständige Umsetzung der im Prompt beschriebenen Tore. | Ausgabeumfang entspricht nicht allen Versprechen des Prompts. |
| Systemprompts | Beschreiben eine GeoNames-Action, aber kein OpenAPI-Schema in der ZIP. | Eine Beschreibung allein richtet keine Action ein. |

Die HD-Befunde sind eine Codeprüfung und keine vollständige Validierung des Human-Design-Systems. Diese Astro-Version importiert die alte HD-Engine nicht.

## Neu implementiert

- Bibliotheksinstallation offline mit passender Python-/ABI-/Plattform-Auswahl und klarer Fehlergrenze.
- Prüfsummen für Wheels und Ephemeriden.
- Prüfung, dass SWIEPH verwendet wird und kein stiller Moshier-Ersatz stattfindet.
- Umrechnung lokaler Zeit über IANA-Zeitzone; Erkennung von DST-Lücken und doppelten Zeiten.
- UTC nach Julianischem TT/UT1 über Swiss Ephemeris.
- Tropische, geozentrische Positionen, explizites Placidus, vier Achsen und zwölf Spitzen.
- Hausnummer durch ekliptische Länge zwischen Spitzen; Abstände zu Hausspitzen separat.
- Rückläufigkeit aus Längengeschwindigkeit.
- Wahrer oder mittlerer Mondknoten, mittlere Lilith, Chiron, Pholus.
- Aspekte und Orben sowie Abstand zu jeder Hauptachse.
- Strukturierte JSON-Datei, lesbare Datentabelle und Anleitung für die Chat-Ausgabe.
- Die zwei Wissensdateien aus der früheren Vorbereitung werden genutzt; widersprechende ältere Installationsanleitungen werden nicht übernommen.

## Praktische Tests

Getestet hier unter CPython 3.12.14, Linux x86_64, glibc 2.39. Die bereitgestellte cp311-Datei ist in dieser Umgebung nicht importierbar. Für den Test wurde deshalb ein zusätzlicher cp312-Linux-Build derselben Bibliotheksversion 2.10.3.2 aus dem offiziellen PyPI-Quellarchiv erstellt. Beide Wheels liegen im Paket.

Nachtrag 21.09.2026: Der erste Test im eigenen GPT lief unter CPython 3.13.5 (Linux x86_64, glibc 2.41). Dort brach bootstrap() erwartungsgemäß mit „Kein kompatibles Offline-Wheel“ ab; 7 Rechentests bestanden, die 6 Ephemeridentests liefen nicht. Daraufhin wurden manylinux-Wheels für cp313 und cp314 aus demselben Quellarchiv gebaut (siehe quellen/HERKUNFT_UND_BUILD.md). Das neue Laufzeit-ZIP wurde ohne Netzwerkzugang (`docker run --network none`) wie in ERSTER_TEST.txt geprüft: frisch entpackt, bootstrap() in neuem Prozess, danach `python -m unittest discover -s tests -v`.

| Umgebung | bootstrap() | Tests |
|---|---|---|
| CPython 3.13.15, Debian trixie, glibc 2.41 | OK, SWIEPH, Modul aus .vendor_cpython-313 | 13/13 OK |
| CPython 3.14.7, Debian trixie, glibc 2.41 | OK, SWIEPH, Modul aus .vendor_cpython-314 | 13/13 OK |

13 Tests bestanden: Winkelsprung 359°/1°, Merkur–Mars-Opposition, Saturn–Uranus-Konjunktion, keine falsche Neptun–AC-Konjunktion, Hausspitzen-Grenze, historische Wiener Sommerzeit, nicht existente und doppelte Ortszeiten, zehn Hauptplaneten gegen die abgelesene Referenztabelle, Zeichen der Achsen, Rückläufigkeiten, SWIEPH-Flags, ungültige Koordinate, fehlende Ephemeridendatei und unbekannte Uhrzeit. Mehrere Prüfungen sind in einem Test zusammengefasst.

### Vergleich mit deinem Referenzbild

Berechnung: 06.09.1988, 14:30 Europe/Vienna. Für diesen Test ausdrücklich Wiener Stadtmittelpunkt 48.2082 / 16.3738 statt genauer Geburtskoordinaten von Hernals.

| Faktor | Neues Ergebnis | Bildreferenz |
|---|---|---|
| Sonne | 14°07′21″ Jungfrau | 14°07′ Jungfrau |
| Mond | 23°05′08″ Krebs | 23°05′ Krebs |
| Merkur | 09°07′03″ Waage | 09°07′ Waage |
| Mars | 10°37′43″ Widder, rückläufig | 10°37′ Widder, R |
| Neptun | 07°27′39″ Steinbock, rückläufig | 07°27′ Steinbock, R |

Alle zehn Hauptplaneten liegen innerhalb der Testtoleranz von zwei Bogenminuten gegenüber der auf Minuten angegebenen Bildreferenz. Das validiert diesen Referenzfall, nicht alle denkbaren Geburtsdaten.

AC/MC werden nicht als identisch zur Bildreferenz behauptet: Der Stadtmittelpunkt liefert AC 13°34′15″ Schütze und MC 10°32′36″ Waage. Abweichende Ortskoordinaten können die Differenz zu Hernals erklären; die exakten Referenzkoordinaten sind nicht dokumentiert. Auch „Haus 9/10“ des Ausgangssystems ist nicht dasselbe wie eine mathematische Hausnummer ohne Vorverlegungsregel.

## Noch im eigenen GPT zu prüfen

- Direkter Dateizugriff auf das hochgeladene Laufzeit-ZIP.
- Erlaubte Offline-Installation und tatsächliche Python-Version.
- cp311: kompatibler manylinux-Build mitgeliefert, hier nicht ausgeführt.
- cp312: hier gebaut und ausgeführt; kein universell portabler manylinux-Build. Andere Linux-Systembibliotheken können das Laden verhindern. Die Installation/Importprüfung muss im Zielsystem bestehen.
- cp313/cp314: portable manylinux_2_17-Builds, in Containern mit glibc 2.41 offline ausgeführt (siehe Nachtrag oben). Im Ziel-GPT noch per ERSTER_TEST.txt zu bestätigen.
- Andere Python-Versionen und Architekturen benötigen eigene passende Wheels; die Version versucht keine Umgehung durch Umbenennen.
- Vollständige 27-teilige Chatausgabe mit dem dort gewählten Modell. Hier wurde der Rechenkern getestet, kein bereitgestelltes Custom GPT.

## Quellen

- Offizielle Python-Bibliothek / Quelle: https://pypi.org/project/pyswisseph/2.10.3.2/
- Swiss-Ephemeris-Programmierschnittstelle: https://www.astro.com/swisseph/swephprg.htm
- Code Interpreter: https://help.openai.com/en/articles/8437071-data-analysis-with-chatgpt
