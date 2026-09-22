# Projektregeln: Enki – All about You

Enki ist ein ChatGPT-Plugin (MCP-Server + UI-Widget) für astrologische Persönlichkeitsanalysen auf Deutsch. Gesamtplan und Architektur: `docs/PLAN.md`. Konkrete Aufträge kommen als `AUFTRAG.md` im Projektwurzelverzeichnis.

## Grundregeln

- Sprache: UI-Texte, Tool-Beschreibungen, Fehlermeldungen und Doku auf Deutsch. Code-Bezeichner auf Englisch.
- `vorlage/` ist Referenzmaterial und wird **nie verändert**. Binärdateien (Ephemeriden, Wheel, Quellarchiv) von dort in Builds einbinden, nicht duplizieren.
- Die Astro-Mathematik aus `vorlage/engine/astro_engine.py` bleibt unverändert: `separation`, `zodiac`, `local_to_utc`, `house_for`, `orb_limit`, `aspects` und die Berechnungslogik in `calculate`. Erlaubt sind nur die Anpassungen für den Serverbetrieb (Ephemeriden-Initialisierung statt `bootstrap_astro`, Lock gegen parallele Swiss-Ephemeris-Aufrufe).
- Kein stiller Ersatz: keine Moshier-Fallbacks, keine geschätzten Werte, keine erfundenen Koordinaten. Die SWIEPH-Prüfung aus `vorlage/engine/bootstrap_astro.py` bleibt erhalten.
- Keine Secrets im Repository. Konfiguration über Umgebungsvariablen; `.env` ist lokal und gitignored, `.env.example` enthält nur Platzhalter.
- Keine personenbezogenen Daten (Namen, Geburtsdaten, Orte, `openai/subject`-Werte) in Logs. Tests verwenden nur die Referenzdaten aus `vorlage/tests/test_astro.py`.
- Neue Quelldateien erhalten den Header `SPDX-License-Identifier: AGPL-3.0-or-later`.
- Der Projektpfad enthält Leerzeichen (`C:\PROJEKTE\Enki-All About YOU`). Pfade in Skripten und Befehlen immer quoten.
- Keine Git-Commits, keine Branch-Wechsel, kein Push. Das übernimmt Claude nach dem Review.

## Prüfen und berichten

- Nur als bestanden melden, was tatsächlich gelaufen ist, mit Befehl und Ergebnis.
- Kann ein Prüfbefehl in der Sandbox nicht laufen (z. B. kein Docker- oder Netzwerkzugriff), genau benennen, welcher Befehl, welche Fehlermeldung, und nicht weiter raten.
- Jeder Abschlussbericht enthält den Abschnitt **„Zur Gegenpruefung“**: Entwurfsentscheidungen, bei denen du unsicher warst, jeweils mit der verworfenen Alternative.

## Referenzen

- ChatGPT-Plugins / Apps SDK: https://developers.openai.com/apps-sdk/build/mcp-server, https://developers.openai.com/apps-sdk/build/custom-ux, https://developers.openai.com/apps-sdk/reference
- Beispiele: https://github.com/openai/openai-apps-sdk-examples
- MCP Python SDK: https://github.com/modelcontextprotocol/python-sdk
