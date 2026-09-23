// SPDX-License-Identifier: AGPL-3.0-or-later
import assert from "node:assert/strict";
import test from "node:test";
import { illuminatedFraction } from "../src/sky/sky-math.js";

test("Mondphase folgt dem Winkelabstand zu Sonne", () => {
  assert.equal(illuminatedFraction(10, 10), 0);
  assert.equal(illuminatedFraction(190, 10), 1);
  // Referenz 06.09.1988: Sonne 164,1226°, Mond 113,0856°; abnehmende Sichel rund 18,5 %.
  assert.ok(Math.abs(illuminatedFraction(113.08557666821113, 164.12258325849305) - 0.1855) < 0.0002);
});

test("Sonnenhöhe der Wiener Referenz bleibt 43,2 Grad", () => {
  const rad = Math.PI / 180, jd = 2447411.020833779, longitude = 164.12258325849305;
  const obliquity = 23.439291 * rad, eclipticY = Math.sin(longitude * rad);
  const sun = [Math.cos(longitude * rad), eclipticY * Math.sin(obliquity), -eclipticY * Math.cos(obliquity)];
  const gmst = ((280.46061837 + 360.98564736629 * (jd - 2451545)) % 360 + 360) % 360;
  const localSidereal = (gmst + 16.37208) * rad, latitude = 48.20849 * rad;
  const up = [Math.cos(latitude) * Math.cos(localSidereal), Math.sin(latitude), -Math.cos(latitude) * Math.sin(localSidereal)];
  const altitude = Math.asin(sun.reduce((sum, value, index) => sum + value * up[index], 0)) / rad;
  assert.equal(Number(altitude.toFixed(1)), 43.2);
});
