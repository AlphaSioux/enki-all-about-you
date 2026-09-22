# Der Geburtshimmel als echter Himmel (Neubau der 3D-Ansicht)

Stand 22.09.2026. Ersetzt die erste 3D-Ansicht aus Commit `4fbd945` vollständig.

## Warum neu

Die erste Fassung ist eine Schemazeichnung im Raum: Liniensternbilder, ein massives goldenes
Rad, flache Punkte als Planeten. Sie erklärt, aber sie beeindruckt nicht. Gewünscht ist das
Gegenteil: ein Himmel, der echt aussieht, und Planeten, die man als Körper erkennt.

## Entscheidungen des Nutzers

| Frage | Entscheidung |
|---|---|
| Optik | Fotorealistischer Himmel; Planeten aus der Ferne Lichtpunkte, beim Heranzoomen texturierte Kugeln |
| Vollbild | Im ChatGPT-Fenster, Texturen von der eigenen Domain |
| Standpunkt | Vom Geburtsort aus, Blick nach oben |
| Inhalte | Milchstraße und Nebel gesetzt; alles Weitere nach fachlichem Urteil |
| Sternbilder | **Entfallen ersatzlos** (Linien und Namen) |

Aus dem freien Teil der Inhaltsfrage folgt diese Auswahl, begründet in Abschnitt 4:
Horizont **ja** (ohne ihn ergibt der Standpunkt keinen Sinn), Ekliptik und Tierkreis **ja, aber
als feines Lichtband statt als Scheibe**, Aspektlinien **nur auf Schalter**, Häuserlinien
**nur als Marken am Band**.

## 1. Bildquellen

Alle drei Quellen sind geprüft erreichbar (22.09.2026) und frei verwendbar.

| Was | Datei | Größe | Lizenz |
|---|---|---|---|
| Milchstraße und Nebel, äquatorial J2000, **ohne** helle Einzelsterne | `milkyway_2020_4k.exr` (NASA SVS, Deep Star Maps 2020) | 36,4 MB | NASA, Bildnachweis: NASA/Goddard SVS; Gaia DR2: ESA/Gaia/DPAC |
| Planetenoberflächen, Mond, Sonne, Saturnring | `2k_*.jpg` / `2k_saturn_ring_alpha.png` (Solar System Scope) | 0,08–1,05 MB je Datei | CC BY 4.0, INOVE / Solar System Scope |
| Sternpositionen, Helligkeit, Farbindex | `widget/assets/sky.json` (vorhanden, HYG) | 126 KB | CC BY-SA 4.0 |

Die NASA-Karte enthält die Milchstraße und die Nebel, aber bewusst nicht die hellen
Einzelsterne. Genau deshalb passt sie: die hellen Sterne zeichnen wir selbst aus dem Katalog,
mit echten Farben aus dem B-V-Index. Beides überlagert ergibt einen Himmel ohne Doppelbilder.

## 2. Texturen ausliefern

Texturen dürfen nicht ins Bündel: die HTML-Datei geht bei jedem Werkzeugaufruf über MCP.
Sie kommen deshalb über HTTPS vom eigenen Server.

- **Aufbereitung beim Docker-Build**, wie schon bei den GeoNames-Ortsdaten: eigene Build-Stufe,
  Download, Umrechnung, `provenance.json` mit URL, SHA-256, Zeitpunkt und Lizenz je Datei.
  Zur Laufzeit kein Netzzugriff.
  - Milchstraße: EXR ist Hochkontrast-Material und muss belichtet werden (Belichtungsfaktor,
    danach Reinhard `x/(x+1)` und sRGB-Kurve; die verwendeten Werte gehören dokumentiert).
    Ergebnis: `4096×2048` und `2048×1024` als WebP, dazu `512×256` zum Einbetten.
  - Planeten: je `1024×512` WebP, Saturnring als PNG mit Alphakanal.
- **Öffentlicher Pfad** `/himmel/<datei>`, ohne Geheimnis, ohne personenbezogene Daten, mit
  Inhaltshash im Dateinamen (`milchstrasse-4k.<hash>.webp`), `Cache-Control: immutable`,
  `Access-Control-Allow-Origin: *`. Ausgeliefert wird **nur** aus einer festen Namensliste aus
  dem Manifest; kein Pfadanteil aus der Anfrage darf in den Dateipfad gelangen.
- **Neue Einstellung** `ENKI_PUBLIC_ORIGIN` (z. B. die feste ngrok-Domain). Beim Ausliefern der
  Ressource wird der Platzhalter `__ENKI_ASSET_BASE__` im HTML ersetzt und dieselbe Domain in
  `openai/widgetCSP` unter `resource_domains` **und** `connect_domains` eingetragen. Der Wert
  wird geprüft: `https`, kein Pfad, keine Abfrage.
- **Ohne die Einstellung** bleibt alles leer: kein externer Abruf, CSP-Listen leer, die Ansicht
  läuft mit der eingebetteten 512er-Notfalltextur. Das ist ein Prüffall, kein Randfall.
- **ngrok-Warnseite umgehen:** Texturen über `fetch` mit dem Kopf `ngrok-skip-browser-warning`
  holen, dann `createImageBitmap`. Deshalb die Domain auch unter `connect_domains`.

## 3. Aufbau der Szene

Standpunkt ist der Geburtsort. Die Kamera steht auf dem Boden, blickt anfangs nach Süden, etwa
25° über den Horizont. Zoomen verengt den Blickwinkel von 65° auf 8°, wie ein Fernglas; unter
den Boden kann man nicht fliegen.

1. **Himmelskugel** innen texturiert mit der Milchstraße, in J2000 korrekt ausgerichtet.
2. **Sterne** aus `sky.json`, als eigener Shader gezeichnet: Größe aus der Helligkeit,
   weicher Halo, Farbe aus B-V. Sichtbares Funkeln nur nahe am Horizont, wo es auch in echt
   auftritt, und nur ohne `prefers-reduced-motion`.
3. **Planeten in zwei Stufen.** Fern: Lichtpunkt mit Halo, Helligkeit nach scheinbarer
   Helligkeit. Nah: texturierte Kugel, beleuchtet **aus der Richtung der Sonne dieses
   Horoskops**. Damit zeigt der Mond die echte Phase des Geburtstags, Venus und Merkur
   ebenfalls; Saturn bekommt seinen Ring, die Sonne eine Korona. Der Übergang läuft über die
   Entfernung der Kamera, zusätzlich holt ein Klick den Planeten heran.
4. **Horizont:** Bodenebene, zum Horizont hin sanfter Dunst, Himmelsrichtungen dezent
   beschriftet. Unter dem Horizont wird der Himmel abgedunkelt statt hart abgeschnitten.
5. **Ekliptik und Tierkreis** bleiben, aber als feines Lichtband mit zwölf kleinen Marken.
   Die vier Achsen AC, DC, MC, IC stehen als dünne Lichtsäulen bis zum Horizont, die
   Hausspitzen nur als Marken am Band. Das massive goldene Rad entfällt.
6. **Aspektlinien** sind standardmäßig aus und per Schalter zuschaltbar.
7. **Tageslicht.** War es zur Geburt Tag, beginnt die Szene mit blauem Himmel und der Sonne
   am richtigen Platz und blendet nach etwa 2,5 Sekunden zur Nacht über, mit einer kurzen
   Bildunterschrift. Bei reduzierter Bewegung beginnt sie sofort nachts. Das löst den
   Widerspruch, den die erste Fassung nur als Hinweistext behandelt hat.

Mondknoten, Lilith und Chiron bekommen **keine** Kugel, nur eine Marke am Band: es sind
Rechenpunkte, keine Himmelskörper. Diese Ehrlichkeit gehört zum Projekt.

## 4. Begründung der freien Auswahl

Der Horizont ist ohne Alternative, sobald man vom Geburtsort aus schaut: ohne Boden schwebt man
im Nichts und die Aussage „das stand damals über dir“ verliert ihren Bezug. Tierkreis und
Achsen bleiben, weil ohne sie die Verbindung zum Horoskop fehlt und die Ansicht zur reinen
Sternkarte würde; sie schrumpfen aber zu einer Linie, weil eine goldene Scheibe im
fotorealistischen Himmel wie ein Fremdkörper wirkt. Aspektlinien zerschneiden das Bild und
bleiben deshalb ein Schalter. Häuserlinien als Speichen entfallen aus demselben Grund.

## 5. Werkzeuge

Die Ansicht wird bei jedem Öffnen als eine HTML-Datei über MCP übertragen. Jedes Kilobyte zählt,
deshalb kein zusätzliches Szenen-Rahmenwerk (React Three Fiber und drei kosten rund 250 KB und
würden den gesamten Aufbau umstellen). Stattdessen gezielt gute Bausteine:

- `three` 0.180 (vorhanden), WebGL2, `ACESFilmicToneMapping`, Pixelverhältnis auf 2 gedeckelt
- `postprocessing` (pmndrs): selektives Leuchten nur auf Sterne, Planeten und Sonne, dazu
  dezente Vignette und feines Korn gegen Farbstufen im Verlauf
- `camera-controls`: weiche Dämpfung, ruhige Kamerafahrten zu einem Planeten
- eigene Shader für Sterne, Dunst und Tageshimmel
- React 19 nur für die Bedienoberfläche darüber, `lucide-react` wie bisher

Qualitätsstufen: die ersten zwei Sekunden messen die Bildrate und wählen hoch, mittel oder
niedrig (kleinere Textur, kein Leuchten, weniger Sterne). Von Hand umschaltbar.

## 6. Vollbild

`requestDisplayMode({ mode: "fullscreen" })` beim Öffnen wie bisher. Lehnt der Host ab, erscheint
eine Leiste mit einem Knopf, der es erneut versucht und ersatzweise `requestFullscreen()` des
Dokuments nutzt. Das Layout muss in allen drei Größen funktionieren: klein im Chat, Vollbild und
als Bild-im-Bild. Auf dem Telefon liegen die Bedienelemente unten in Daumenreichweite; ein
Finger dreht, zwei Finger zoomen.

## 7. Was entfernt wird

- Sternbildlinien und -namen aus `sky.json` und aus `widget/tools/build-sky.mjs`
- der Schalter „Sternbilder“ in der Oberfläche
- `widget/src/sky/scene.ts` wird ersetzt
- der Präzessionshinweis bleibt, aber gekürzt: er erklärt jetzt nur noch, dass die
  Tierkreiszeichen den Jahreszeiten folgen und nicht dem, was man am Himmel sieht

## 8. Prüfkriterien

Fachlich, nicht nur formal:

1. `npm run typecheck`, `node --test`, `npm run build` grün; die gebaute `enki-sky.html`
   bleibt **unter 1,6 MB** (harte Schranke im Build-Skript).
2. Sonnenhöhe für die Referenz (Wien, 06.09.1988, 14:30) weiterhin 43,2°.
3. **Mondphase:** aus dem Winkelabstand zwischen Mond und Sonne berechneter beleuchteter
   Anteil, gegen einen bekannten Wert geprüft.
4. **Ausrichtung der Milchstraße:** die Richtung zum galaktischen Zentrum
   (RA 266,417°, Dec −29,008°) muss in der aufbereiteten Textur in den hellsten fünf Prozent
   aller Bildpunkte liegen. Automatisch geprüft, damit eine verdrehte Karte auffällt.
5. Screenshots über Playwright: Nacht und Tagesübergang, Telefon 375 px und Schreibtisch,
   dazu ein Bild mit herangezoomtem Saturn und eines mit dem Mond in seiner Phase.
6. `pytest` grün, dazu neu: die statische Route liefert nur Dateien aus der Namensliste, ein
   Versuch mit `../` scheitert, die CSP-Liste enthält die Domain nur bei gesetzter Einstellung,
   und ohne Einstellung läuft die Ansicht ohne externen Abruf.
7. Rauchtest unverändert mit sechs Werkzeugen.

## 9. Nachweise und Lizenzen

`README.md` bekommt einen Abschnitt mit: NASA/Goddard Space Flight Center Scientific
Visualization Studio, Gaia DR2 (ESA/Gaia/DPAC), Solar System Scope (INOVE) unter CC BY 4.0,
HYG-Datenbank unter CC BY-SA 4.0. Im Bild selbst bleiben die Nachweise hinter dem vorhandenen
Hinweisknopf erreichbar.
