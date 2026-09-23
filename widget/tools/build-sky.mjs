// SPDX-License-Identifier: AGPL-3.0-or-later
// Baut aus dem HYG-Katalog ein kompaktes Sternpaket ohne Sternbildlinien oder -namen.
// Aufruf: node tools/build-sky.mjs <ordner-mit-stars.6.json>
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const source = process.argv[2];
if (!source) throw new Error("Bitte den Ordner mit stars.6.json angeben.");
const stars = JSON.parse(await readFile(join(source, "stars.6.json"), "utf8"));
const normalizeRa = value => ((value % 360) + 360) % 360;
const values = [];
for (const star of stars.features) {
  const [ra, dec] = star.geometry.coordinates, magnitude = Number(star.properties.mag);
  if (!Number.isFinite(magnitude) || magnitude > 6) continue;
  values.push(normalizeRa(ra), dec, magnitude, Number(star.properties.bv) || 0);
}
const payload = {
  quelle: { sterne: "HYG-Datenbank über d3-celestial, CC BY-SA 4.0", erzeugt: new Date().toISOString().slice(0, 10) },
  sterne: { anzahl: values.length / 4, felder: ["ra", "dec", "mag", "bv"], daten: Buffer.from(new Float32Array(values).buffer).toString("base64") },
};
const out = new URL("../assets/sky.json", import.meta.url); await writeFile(out, JSON.stringify(payload));
console.log(`Himmelspaket: ${payload.sterne.anzahl} Sterne, ${(JSON.stringify(payload).length / 1024).toFixed(0)} KB`);
