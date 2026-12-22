// SPDX-License-Identifier: AGPL-3.0-or-later
// Auffälligkeiten, die sich direkt aus den Serverwerten ablesen lassen. Nichts wird hier neu berechnet
// oder geschätzt: es wird nur gezählt, sortiert und verglichen.
import type { Aspect, ChartOutput, FullChart } from "./types";
import { ELEMENTS, MAIN_PLANETS, SIGNS, balance, signIndex, type Element } from "./astro";

/** Kurzer Sinn je Faktor, für Tooltips und das Planetenfeld. */
export const BODY_THEMES: Record<string, string> = {
  Sonne: "Wesenskern und Lebenskraft", Mond: "Gefühle und Geborgenheit", Merkur: "Denken und Sprechen",
  Venus: "Liebe, Genuss und Werte", Mars: "Antrieb und Durchsetzung", Jupiter: "Wachstum und Zuversicht",
  Saturn: "Struktur und Verantwortung", Uranus: "Freiheit und Wandel", Neptun: "Sehnsucht und Intuition",
  Pluto: "Tiefe und Wandlung", Mondknoten: "Entwicklungsrichtung", Chiron: "Verletzung und Heilkraft",
  Lilith: "Ungezähmtes und Eigensinn", AC: "Ausstrahlung und erster Eindruck", MC: "Ziele und öffentliche Rolle",
};

export const ASPECT_MEANING: Record<string, string> = {
  Konjunktion: "verschmelzen zu einer gemeinsamen Kraft",
  Sextil: "ergänzen sich, wenn man es bewusst nutzt",
  Quadrat: "reiben sich und treiben einander an",
  Trigon: "fließen mühelos zusammen",
  Quinkunx: "passen schwer zusammen und wollen abgestimmt werden",
  Opposition: "ziehen in zwei Richtungen und suchen Ausgleich",
};

/** Grad innerhalb des Zeichens: exakter Wert aus _meta.chart, sonst aus der Anzeige „14°07′“. */
function degreeInSign(display: string, exact?: number): number | null {
  if (exact !== undefined) return ((exact % 30) + 30) % 30;
  const m = display.match(/(\d+)°\s*(\d+)?/);
  return m ? Number(m[1]) + Number(m[2] ?? 0) / 60 : null;
}

export interface CuspWarning { sign: string; neighbor: string; display: string; approximate: boolean }

/** Aszendent näher als 2° an einer Zeichengrenze: dann kann schon eine kleine Zeitabweichung das Zeichen wechseln. */
export function ascendantNearCusp(chart: ChartOutput, full: FullChart | null, limit = 2): CuspWarning | null {
  const ac = chart.axes.AC;
  if (!ac) return null;
  const deg = degreeInSign(ac.display, full?.axes.AC?.longitude);
  if (deg === null || (deg >= limit && deg <= 30 - limit)) return null;
  const i = signIndex(ac.sign);
  if (i < 0) return null;
  const neighbor = SIGNS[(i + (deg < limit ? 11 : 1)) % 12];
  return { sign: ac.sign, neighbor, display: ac.display, approximate: chart.input.time_quality === "approximate" };
}

export type Highlight =
  | { kind: "house"; house: number; bodies: string[] }
  | { kind: "sunMoon"; sun: string; moon: string }
  | { kind: "stellium"; sign: string; bodies: string[] }
  | { kind: "element"; element: Element; count: number; total: number }
  | { kind: "aspect"; aspect: Aspect }
  | { kind: "retro"; bodies: string[] };

const ASPECT_POINTS = new Set([...MAIN_PLANETS, "AC", "MC"]);

/** Häufung (mindestens drei Hauptplaneten) nach einem Merkmal, größte zuerst. */
function cluster<K>(chart: ChartOutput, key: (p: ChartOutput["planets"][string]) => K): [K, string[]] | undefined {
  const groups = new Map<K, string[]>();
  for (const name of MAIN_PLANETS) {
    const p = chart.planets[name];
    if (p) groups.set(key(p), [...(groups.get(key(p)) ?? []), name]);
  }
  return [...groups.entries()].filter(([, b]) => b.length >= 3).sort((a, b) => b[1].length - a[1].length)[0];
}

/**
 * Höchstens vier Auffälligkeiten, nur wenn sie zutreffen: Häufung in einem Haus, Sonne und Mond,
 * Häufung in einem Zeichen, engster Aspekt, klar vorherrschendes Element, mehrere rückläufige Planeten.
 */
export function highlights(chart: ChartOutput, aspects: Aspect[]): Highlight[] {
  const out: Highlight[] = [];

  const house = cluster(chart, p => p.house);
  if (house) out.push({ kind: "house", house: house[0], bodies: house[1] });

  const sun = chart.planets.Sonne, moon = chart.planets.Mond;
  if (sun && moon) out.push({ kind: "sunMoon", sun: sun.sign, moon: moon.sign });

  const sign = cluster(chart, p => p.sign);
  if (sign) out.push({ kind: "stellium", sign: sign[0], bodies: sign[1] });

  const tight = aspects.filter(a => ASPECT_POINTS.has(a.a) && ASPECT_POINTS.has(a.b) && ASPECT_MEANING[a.aspect])
    .sort((a, b) => a.orb_deg - b.orb_deg)[0];
  if (tight) out.push({ kind: "aspect", aspect: tight });

  const { elements } = balance(chart);
  const sorted = [...ELEMENTS].sort((a, b) => elements[b] - elements[a]);
  const total = ELEMENTS.reduce((s, e) => s + elements[e], 0);
  // Nur bei eindeutigem Vorsprung, sonst wäre die Aussage beliebig.
  if (elements[sorted[0]] >= 4 && elements[sorted[0]] > elements[sorted[1]]) {
    out.push({ kind: "element", element: sorted[0], count: elements[sorted[0]], total });
  }

  const retro = MAIN_PLANETS.filter(n => chart.planets[n]?.retrograde);
  if (retro.length >= 2) out.push({ kind: "retro", bodies: retro });
  return out.slice(0, 4);
}

/** Alle Aspekte eines Faktors, engster zuerst. */
export function aspectsOf(name: string, aspects: Aspect[]) {
  return aspects.filter(a => a.a === name || a.b === name)
    .map(a => ({ other: a.a === name ? a.b : a.a, aspect: a.aspect, orb: a.orb_deg }))
    .sort((a, b) => a.orb - b.orb);
}

export const formatOrb = (orb: number) => `${orb.toFixed(1).replace(".", ",")}°`;
