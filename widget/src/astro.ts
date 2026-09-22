// SPDX-License-Identifier: AGPL-3.0-or-later
// Anzeige-Hilfen. Gerechnet wird ausschließlich auf dem Server; hier wird nur dargestellt.
import type { ChartOutput, FullChart } from "./types";

export const SIGNS = ["Widder", "Stier", "Zwillinge", "Krebs", "Löwe", "Jungfrau",
  "Waage", "Skorpion", "Schütze", "Steinbock", "Wassermann", "Fische"] as const;

// U+FE0E erzwingt Textdarstellung statt Emoji.
const VS = "︎";
export const SIGN_GLYPHS = ["♈", "♉", "♊", "♋", "♌", "♍", "♎", "♏", "♐", "♑", "♒", "♓"].map(g => g + VS);

export const BODY_GLYPHS: Record<string, string> = {
  Sonne: "☉", Mond: "☽", Merkur: "☿", Venus: "♀", Mars: "♂", Jupiter: "♃", Saturn: "♄",
  Uranus: "♅", Neptun: "♆", Pluto: "♇", Mondknoten: "☊", Lilith: "⚸", Chiron: "⚷", Pholus: "Ph",
  AC: "AC", MC: "MC", DC: "DC", IC: "IC",
};
export const glyph = (name: string) => (BODY_GLYPHS[name] ?? name.slice(0, 2)) + (BODY_GLYPHS[name]?.length === 1 ? VS : "");

export const MAIN_PLANETS = ["Sonne", "Mond", "Merkur", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptun", "Pluto"];

// Stichworte aus der Enki-Wissensbasis (knowledge.md, Abschnitt 4), damit Widget und Analyse dieselbe Sprache sprechen.
export const SIGN_KEYWORDS: Record<string, string[]> = {
  Widder: ["Initiative", "Direktheit", "Autonomie"],
  Stier: ["Stabilität", "Sinnlichkeit", "Verlässlichkeit"],
  Zwillinge: ["Austausch", "Beweglichkeit", "Information"],
  Krebs: ["Schutz", "Zugehörigkeit", "emotionale Sicherheit"],
  Löwe: ["schöpferischer Ausdruck", "Würde", "Anerkennung"],
  Jungfrau: ["Verbesserung", "Nützlichkeit", "Differenzierung"],
  Waage: ["Ausgleich", "Beziehung", "Fairness"],
  Skorpion: ["Tiefe", "Loyalität", "Wahrhaftigkeit"],
  Schütze: ["Sinn", "Freiheit", "Horizonterweiterung"],
  Steinbock: ["Verantwortung", "Kompetenz", "Langfristigkeit"],
  Wassermann: ["Unabhängigkeit", "Originalität", "Gemeinschaft"],
  Fische: ["Verbundenheit", "Mitgefühl", "Imagination"],
};

// Moderne Herrscher (Skorpion: Pluto, Wassermann: Uranus, Fische: Neptun).
export const RULERS: Record<string, string> = {
  Widder: "Mars", Stier: "Venus", Zwillinge: "Merkur", Krebs: "Mond", Löwe: "Sonne", Jungfrau: "Merkur",
  Waage: "Venus", Skorpion: "Pluto", Schütze: "Jupiter", Steinbock: "Saturn", Wassermann: "Uranus", Fische: "Neptun",
};

export type Element = "Feuer" | "Erde" | "Luft" | "Wasser";
export const ELEMENTS: Element[] = ["Feuer", "Erde", "Luft", "Wasser"];
export const QUALITIES = ["kardinal", "fix", "veränderlich"] as const;

export const signIndex = (sign: string) => Math.max(0, SIGNS.indexOf(sign as (typeof SIGNS)[number]));

/** "14°07′" + Zeichen → ekliptische Länge auf die Bogenminute genau. */
export function longitudeOf(sign: string, display: string): number {
  const m = display.match(/(\d+)°(\d+)/);
  const within = m ? Number(m[1]) + Number(m[2]) / 60 : 0;
  return signIndex(sign) * 30 + within;
}

export interface WheelData {
  bodies: { name: string; lon: number; retrograde: boolean }[];
  cusps: number[];
  ac: number;
  mc: number;
}

/** Bevorzugt die exakten Werte aus _meta.chart, sonst aus der kompakten Anzeige. */
export function wheelData(chart: ChartOutput, full?: FullChart | null): WheelData {
  const names = Object.keys(chart.planets);
  if (full?.planets && full.cusps?.length === 12 && full.axes?.AC) {
    return {
      bodies: names.filter(n => full.planets[n]).map(n => ({ name: n, lon: full.planets[n].longitude, retrograde: full.planets[n].retrograde })),
      cusps: full.cusps, ac: full.axes.AC.longitude, mc: full.axes.MC.longitude,
    };
  }
  return {
    bodies: names.map(n => ({ name: n, lon: longitudeOf(chart.planets[n].sign, chart.planets[n].display), retrograde: chart.planets[n].retrograde })),
    cusps: chart.cusps.map(c => longitudeOf(c.sign, c.display)),
    ac: longitudeOf(chart.axes.AC.sign, chart.axes.AC.display),
    mc: longitudeOf(chart.axes.MC.sign, chart.axes.MC.display),
  };
}

/** Ungewichtete Zählung der zehn Hauptplaneten, wie im Rechenkern (unweighted_planet_counts). */
export function balance(chart: ChartOutput) {
  const elements = Object.fromEntries(ELEMENTS.map(e => [e, 0])) as Record<Element, number>;
  const qualities = Object.fromEntries(QUALITIES.map(q => [q, 0])) as Record<(typeof QUALITIES)[number], number>;
  for (const name of MAIN_PLANETS) {
    const p = chart.planets[name];
    if (!p) continue;
    const i = signIndex(p.sign);
    elements[ELEMENTS[i % 4]] += 1;
    qualities[QUALITIES[i % 3]] += 1;
  }
  return { elements, qualities };
}

export function formatDate(iso: string) {
  const [y, m, d] = iso.split("-");
  return `${d}.${m}.${y}`;
}
