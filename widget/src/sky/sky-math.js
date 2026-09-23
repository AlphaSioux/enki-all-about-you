// SPDX-License-Identifier: AGPL-3.0-or-later
/** Beleuchteter Anteil aus geozentrischem Winkelabstand zu Sonne: 0 = Neumond, 1 = Vollmond. */
export function illuminatedFraction(bodyLongitude, sunLongitude) {
  const separation = Math.abs((((bodyLongitude - sunLongitude) % 360) + 540) % 360 - 180);
  return (1 - Math.cos(separation * Math.PI / 180)) / 2;
}
