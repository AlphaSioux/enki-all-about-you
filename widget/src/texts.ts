// SPDX-License-Identifier: AGPL-3.0-or-later
// Feste Textbausteine für kurze Deutungen im Widget. Sie werden nur zusammengesetzt, nie geschätzt:
// Jede Aussage hängt allein an Zeichen, Haus oder Faktor, wie sie der Server geliefert hat.
import type { Perspective } from "./types";

/** Wie sich ein Zeichen zeigt, als Adverb-Reihe: „zeigt sich das direkt, mutig und spontan“. */
export const SIGN_STYLE: Record<string, string> = {
  Widder: "direkt, mutig und spontan",
  Stier: "ruhig, beständig und genussvoll",
  Zwillinge: "neugierig, beweglich und gesprächig",
  Krebs: "fürsorglich, gefühlvoll und schützend",
  Löwe: "herzlich, selbstbewusst und großzügig",
  Jungfrau: "sorgfältig, genau und hilfsbereit",
  Waage: "ausgleichend, freundlich und auf Harmonie bedacht",
  Skorpion: "intensiv, tief und konsequent",
  Schütze: "offen, zuversichtlich und freiheitsliebend",
  Steinbock: "ernsthaft, ausdauernd und zielstrebig",
  Wassermann: "eigenständig, originell und unkonventionell",
  Fische: "einfühlsam, fantasievoll und hingebungsvoll",
};

/** Was ein Zeichen braucht, um sich wohlzufühlen (für den Mond). */
export const SIGN_NEED: Record<string, string> = {
  Widder: "Freiraum und die Möglichkeit, spontan loszulegen",
  Stier: "Ruhe, Verlässlichkeit und etwas Genuss",
  Zwillinge: "Abwechslung und gute Gespräche",
  Krebs: "Geborgenheit und Menschen, die vertraut sind",
  Löwe: "Wärme, Wertschätzung und ehrliche Anerkennung",
  Jungfrau: "Ordnung und das Gefühl, nützlich zu sein",
  Waage: "Harmonie und ein faires Miteinander",
  Skorpion: "echte Nähe und Vertrauen ohne Fassade",
  Schütze: "Weite, Sinn und neue Erfahrungen",
  Steinbock: "Struktur und das Gefühl, alles im Griff zu haben",
  Wassermann: "Freiheit und Menschen, die das Eigene stehen lassen",
  Fische: "Rückzugsorte und Raum für Träume",
};

/** Lebensbereich eines Hauses: „Im 4. Haus zeigt sich das vor allem …“. */
export const HOUSE_AREA: Record<number, string> = {
  1: "im Auftreten und im ersten Eindruck",
  2: "bei Geld, Besitz und Selbstwert",
  3: "im Austausch, beim Lernen und unter Geschwistern",
  4: "zu Hause, in der Familie und bei den eigenen Wurzeln",
  5: "in Kreativität, Spiel und Liebesfreude",
  6: "im Arbeitsalltag, bei Routinen und Gesundheit",
  7: "in Partnerschaft und engen Begegnungen",
  8: "in tiefer Nähe, in Krisen und bei geteilten Werten",
  9: "bei Reisen, Bildung und Sinnfragen",
  10: "im Beruf und in der öffentlichen Rolle",
  11: "unter Freunden, in Gruppen und bei Zukunftsplänen",
  12: "im Rückzug, in Träumen und im Unbewussten",
};

/** Ein Satz „Im Alltag“ für eine Häufung in einem Haus, je Perspektive. */
const HOUSE_EVERYDAY: Record<number, [string, string]> = {
  1: ["Man nimmt dich schnell wahr, oft noch bevor du etwas gesagt hast.", "Diese Person wird schnell wahrgenommen, oft noch bevor sie etwas gesagt hat."],
  2: ["Sicherheit und eigene Werte beschäftigen dich mehr als andere.", "Sicherheit und eigene Werte spielen hier eine größere Rolle als bei anderen."],
  3: ["Du denkst laut, fragst nach und lernst am liebsten im Gespräch.", "Diese Person denkt laut, fragt nach und lernt am liebsten im Gespräch."],
  4: ["Dein Zuhause ist dein Kraftort, und Familie ist nie ganz Nebensache.", "Das Zuhause ist ein Kraftort, und Familie ist nie ganz Nebensache."],
  5: ["Du blühst auf, wenn du etwas gestalten oder spielen darfst.", "Diese Person blüht auf, wenn sie etwas gestalten oder spielen darf."],
  6: ["Du findest Halt in guten Abläufen und in Arbeit, die Sinn hat.", "Halt geben gute Abläufe und Arbeit, die Sinn hat."],
  7: ["Viel in deinem Leben bewegt sich über enge Beziehungen.", "Viel bewegt sich hier über enge Beziehungen."],
  8: ["Oberflächlichkeit reicht dir nicht, du willst verstehen, was dahinter liegt.", "Oberflächlichkeit reicht hier nicht, es geht um das, was dahinter liegt."],
  9: ["Du brauchst einen Horizont: Reisen, Lernen oder eine Idee, die trägt.", "Es braucht einen Horizont: Reisen, Lernen oder eine Idee, die trägt."],
  10: ["Was du beruflich erreichst, ist dir wichtiger, als du vielleicht zugibst.", "Beruflicher Weg und Ansehen sind hier ein großes Thema."],
  11: ["Freundeskreis und gemeinsame Ziele geben dir viel Energie.", "Freundeskreis und gemeinsame Ziele geben viel Energie."],
  12: ["Du brauchst regelmäßig Rückzug, um wieder bei dir anzukommen.", "Regelmäßiger Rückzug hilft, wieder bei sich anzukommen."],
};

export const houseEveryday = (house: number, self: boolean) => HOUSE_EVERYDAY[house]?.[self ? 0 : 1] ?? null;

/** Sinn je Faktor, ausgeschrieben. */
export const FACTOR_THEME: Record<string, string> = {
  Sonne: "deinen Wesenskern und deine Lebenskraft", Mond: "Gefühle und das Bedürfnis nach Geborgenheit",
  Merkur: "Denken, Lernen und Sprechen", Venus: "Liebe, Genuss und das, was dir wertvoll ist",
  Mars: "Antrieb, Mut und Durchsetzung", Jupiter: "Wachstum, Zuversicht und Großzügigkeit",
  Saturn: "Struktur, Verantwortung und Ausdauer", Uranus: "Freiheit, Wandel und Eigenständigkeit",
  Neptun: "Sehnsucht, Intuition und Fantasie", Pluto: "Tiefe, Macht und Wandlung",
  Mondknoten: "die Richtung, in die deine Entwicklung gehen will", Lilith: "das Ungezähmte und Eigensinnige",
  Chiron: "eine alte Verletzung und die Heilkraft, die daraus wächst", Pholus: "Wendepunkte und kleine Auslöser mit großer Wirkung",
  AC: "deine Ausstrahlung und den ersten Eindruck", DC: "die Seite, die dir oft zuerst bei anderen begegnet",
  MC: "Ziele, Berufung und deine öffentliche Rolle", IC: "Herkunft, Zuhause und das, was dich innerlich trägt",
};

export const AXIS_NAMES: Record<string, string> = { AC: "Aszendent", DC: "Deszendent", MC: "Himmelsmitte", IC: "Himmelstiefe" };
export const factorName = (n: string) => AXIS_NAMES[n] ?? n;

/** Wandelt die Du-Form der Bausteine in eine neutrale Form („diese Person“). */
function neutral(text: string) {
  return text.replace(/\bdeinen\b/g, "den").replace(/\bdeine\b/g, "die").replace(/\bdein\b/g, "das")
    .replace(/\bdir\b/g, "dieser Person").replace(/\bdich\b/g, "diese Person").replace(/\bdu dich\b/g, "sich diese Person").replace(/\bdu\b/g, "diese Person");
}

/** 1 bis 2 Sätze für eine Zeile der Positionen. */
export function positionText(name: string, sign: string, house: number | null, retrograde: boolean | null, perspective: Perspective) {
  const self = perspective !== "other";
  const style = SIGN_STYLE[sign];
  const theme = FACTOR_THEME[name];
  const parts: string[] = [];
  if (theme && style) {
    const subject = AXIS_NAMES[name] ? `Der ${AXIS_NAMES[name]}` : name;
    parts.push(`${subject} steht für ${self ? theme : neutral(theme)}. In ${sign} zeigt sich das ${style}.`);
  } else if (style) {
    parts.push(`In ${sign} zeigt sich das ${style}.`);
  }
  if (house && HOUSE_AREA[house]) parts.push(`Im ${house}. Haus zeigt es sich vor allem ${HOUSE_AREA[house]}.`);
  if (retrograde) parts.push("Rückläufig: Diese Kraft wirkt eher nach innen und reift mit der Zeit.");
  return parts.join(" ");
}
