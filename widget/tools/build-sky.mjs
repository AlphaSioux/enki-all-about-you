// SPDX-License-Identifier: AGPL-3.0-or-later
// Baut aus den Rohdaten von d3-celestial ein kompaktes Himmelspaket für das 3D-Widget.
//   node tools/build-sky.mjs <rohdaten-ordner>
// Rohdaten (einmalig laden):
//   https://raw.githubusercontent.com/ofrohn/d3-celestial/master/data/stars.6.json
//   https://raw.githubusercontent.com/ofrohn/d3-celestial/master/data/constellations.lines.json
//   https://raw.githubusercontent.com/ofrohn/d3-celestial/master/data/constellations.json
// Sterne: HYG-Datenbank (CC BY-SA 4.0). Linien und Namen: d3-celestial (BSD-3-Clause).
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const source = process.argv[2];
if (!source) throw new Error("Bitte den Ordner mit den Rohdaten angeben.");
const read = async name => JSON.parse(await readFile(join(source, name), "utf8"));

const ra = value => ((value % 360) + 360) % 360;
const round = (value, digits = 3) => Number(value.toFixed(digits));

const stars = await read("stars.6.json");
const lines = await read("constellations.lines.json");
const names = await read("constellations.json");

// Sterne als Float32: RA, Dec, Helligkeit, Farbindex B-V.
const values = [];
for (const star of stars.features) {
  const [x, y] = star.geometry.coordinates;
  const mag = Number(star.properties.mag);
  if (!Number.isFinite(mag) || mag > 6.0) continue;
  values.push(ra(x), y, mag, Number(star.properties.bv) || 0);
}
const buffer = Buffer.from(new Float32Array(values).buffer);

const german = new Map(names.features.map(f => [f.id, f.properties.de || f.properties.la || f.id]));
const ZODIAC = new Set(["Ari", "Tau", "Gem", "Cnc", "Leo", "Vir", "Lib", "Sco", "Sgr", "Cap", "Aqr", "Psc"]);

const constellations = lines.features.map(feature => ({
  id: feature.id,
  name: german.get(feature.id) ?? feature.id,
  zodiac: ZODIAC.has(feature.id),
  // Linienzüge als [ra, dec, ra, dec, …]
  lines: feature.geometry.coordinates.map(line => line.flatMap(([x, y]) => [round(ra(x)), round(y)])),
}));

const payload = {
  quelle: {
    sterne: "HYG-Datenbank über d3-celestial, CC BY-SA 4.0",
    linien: "d3-celestial (Olaf Frohn), BSD-3-Clause",
    erzeugt: new Date().toISOString().slice(0, 10),
  },
  sterne: { anzahl: values.length / 4, felder: ["ra", "dec", "mag", "bv"], daten: buffer.toString("base64") },
  sternbilder: constellations,
};

const out = new URL("../assets/sky.json", import.meta.url);
await writeFile(out, JSON.stringify(payload));
const size = (JSON.stringify(payload).length / 1024).toFixed(0);
console.log(`Himmelspaket: ${payload.sterne.anzahl} Sterne, ${constellations.length} Sternbilder, ${size} KB`);
