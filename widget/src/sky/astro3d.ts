// SPDX-License-Identifier: AGPL-3.0-or-later
// Umrechnungen für die 3D-Ansicht. Gerechnet wird weiterhin auf dem Server;
// hier werden die Ergebnisse nur in Richtungen im Raum übersetzt.
import { Vector3 } from "three";

export const OBLIQUITY = (23.439291 * Math.PI) / 180; // Schiefe der Ekliptik, für 1800–2400 ausreichend genau.
const RAD = Math.PI / 180;

/** Äquatoriale Richtung als Einheitsvektor; Norden ist +Y. */
export function fromEquatorial(raDeg: number, decDeg: number, radius = 1): Vector3 {
  const ra = raDeg * RAD, dec = decDeg * RAD;
  return new Vector3(Math.cos(dec) * Math.cos(ra) * radius, Math.sin(dec) * radius, -Math.cos(dec) * Math.sin(ra) * radius);
}

/** Ekliptikale Länge/Breite (Grad) → äquatoriale Richtung. */
export function fromEcliptic(lonDeg: number, latDeg = 0, radius = 1): Vector3 {
  const lon = lonDeg * RAD, lat = latDeg * RAD;
  const x = Math.cos(lat) * Math.cos(lon);
  const y = Math.cos(lat) * Math.sin(lon);
  const z = Math.sin(lat);
  const yEq = y * Math.cos(OBLIQUITY) - z * Math.sin(OBLIQUITY);
  const zEq = y * Math.sin(OBLIQUITY) + z * Math.cos(OBLIQUITY);
  // Gleiche Achsenordnung wie fromEquatorial: (x, Nord, -y)
  return new Vector3(x * radius, zEq * radius, -yEq * radius);
}

/** Mittlere Sternzeit in Greenwich (Grad) aus dem julianischen Datum. */
export function gmst(jdUt: number): number {
  const value = 280.46061837 + 360.98564736629 * (jdUt - 2451545.0);
  return ((value % 360) + 360) % 360;
}

/** Zenitrichtung am Geburtsort zum Geburtszeitpunkt. */
export function zenith(jdUt: number, latDeg: number, lonEastDeg: number): Vector3 {
  return fromEquatorial(gmst(jdUt) + lonEastDeg, latDeg);
}

/** Horizontsystem: Zenit, Norden und Osten als orthogonale Richtungen. */
export function horizonFrame(jdUt: number, latDeg: number, lonEastDeg: number) {
  const up = zenith(jdUt, latDeg, lonEastDeg);
  const pole = new Vector3(0, 1, 0);
  const north = pole.clone().sub(up.clone().multiplyScalar(pole.dot(up)));
  // Am Pol steht der Himmelspol im Zenit; dann irgendeine Richtung wählen.
  if (north.lengthSq() < 1e-8) north.set(1, 0, 0);
  north.normalize();
  const east = new Vector3().crossVectors(north, up).normalize();
  return { up, north, east };
}

/** Höhe über dem Horizont in Grad (negativ = unter dem Horizont). */
export function altitude(direction: Vector3, up: Vector3): number {
  return Math.asin(Math.max(-1, Math.min(1, direction.clone().normalize().dot(up)))) / RAD;
}

/** Sternfarbe aus dem Farbindex B-V (blau-weiß bis orange-rot). */
export function starColor(bv: number): [number, number, number] {
  const t = Math.max(-0.4, Math.min(2.0, bv));
  if (t < 0) return [0.72 + t * 0.3, 0.8 + t * 0.2, 1];
  if (t < 0.6) return [1 - t * 0.05, 0.98 - t * 0.12, 1 - t * 0.35];
  if (t < 1.4) return [1, 0.92 - (t - 0.6) * 0.18, 0.78 - (t - 0.6) * 0.3];
  return [1, 0.78 - (t - 1.4) * 0.12, 0.54 - (t - 1.4) * 0.16];
}
