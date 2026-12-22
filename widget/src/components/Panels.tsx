// SPDX-License-Identifier: AGPL-3.0-or-later
// Inhalte der Vollbild-Reiter: „Was dich besonders macht“ und die aufklappbaren Positionen.
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ArrowRight, BookOpen, Check, ChevronDown, Lightbulb, Link2, MessageCircle, Sparkles } from "lucide-react";
import { descendantPrompt } from "./Sections";
import type { Aspect, ChartOutput } from "../types";
import { SIGN_GLYPHS, SIGN_KEYWORDS, glyph, signIndex } from "../astro";
import { ASPECT_MEANING, BODY_THEMES, formatOrb, highlights, type Highlight } from "../insights";
import { HOUSE_AREA, SIGN_NEED, SIGN_STYLE, factorName, houseEveryday, positionText } from "../texts";
import { sendMessage } from "../bridge";

const joinDe = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} und ${xs[xs.length - 1]}`);
const COUNT_WORD: Record<number, string> = { 3: "Drei", 4: "Vier", 5: "Fünf", 6: "Sechs" };
const ASPECT_PREP: Record<string, string> = {
  Konjunktion: "in Konjunktion", Sextil: "im Sextil", Quadrat: "im Quadrat", Trigon: "im Trigon", Quinkunx: "im Quinkunx", Opposition: "in Opposition",
};

interface HighlightView { icon: ReactNode; title: string; badge: string; text: string; everyday?: string | null }

/** Kurzes Hauptwort pro Faktor, damit der Aspekt-Satz persönlich und einfach klingt. g: grammatisches Geschlecht. */
const FACTOR_NOUN: Record<string, { n: string; g: "m" | "f" | "n" }> = {
  Sonne: { n: "Wesenskern", g: "m" }, Mond: { n: "Gefühlsleben", g: "n" }, Merkur: { n: "Denken", g: "n" },
  Venus: { n: "Liebesstil", g: "m" }, Mars: { n: "Antrieb", g: "m" }, Jupiter: { n: "Optimismus", g: "m" },
  Saturn: { n: "Pflichtgefühl", g: "n" }, Uranus: { n: "Freiheitsdrang", g: "m" }, Neptun: { n: "Intuition", g: "f" },
  Pluto: { n: "Tiefgang", g: "m" }, Mondknoten: { n: "Entwicklungsweg", g: "m" }, Chiron: { n: "Heilungsthema", g: "n" },
  Lilith: { n: "Eigensinn", g: "m" }, AC: { n: "Ausstrahlung", g: "f" }, MC: { n: "Lebensziel", g: "n" },
};
const det = (g: "m" | "f" | "n", self: boolean, cap = true) => {
  const w = self ? (g === "f" ? "deine" : "dein") : g === "f" ? "die" : g === "n" ? "das" : "der";
  return cap ? w[0].toUpperCase() + w.slice(1) : w;
};
const ASPECT_LINK: Record<string, { self: string; other: string }> = {
  Konjunktion: { self: "Beides ist eng verbunden und wirkt bei dir wie eine einzige Kraft.", other: "Beides ist eng verbunden und wirkt wie eine einzige Kraft." },
  Sextil: { self: "Beides ergänzt sich gut, wenn du es bewusst einsetzt.", other: "Beides ergänzt sich gut, wenn es bewusst eingesetzt wird." },
  Quadrat: { self: "Beides reibt sich. Das kostet manchmal Kraft, treibt dich aber auch an.", other: "Beides reibt sich. Das kostet manchmal Kraft, treibt aber auch an." },
  Trigon: { self: "Beides fließt leicht zusammen und ist eine natürliche Stärke von dir.", other: "Beides fließt leicht zusammen und ist eine natürliche Stärke." },
  Quinkunx: { self: "Beides passt nicht von selbst zusammen und will von dir immer wieder abgestimmt werden.", other: "Beides passt nicht von selbst zusammen und will immer wieder abgestimmt werden." },
  Opposition: { self: "Beides zieht dich in verschiedene Richtungen. Deine Aufgabe ist, einen Ausgleich zu finden.", other: "Beides zieht in verschiedene Richtungen. Die Aufgabe ist, einen Ausgleich zu finden." },
};
const ASPECT_EVERYDAY: Record<string, { self: string; other: string }> = {
  Konjunktion: { self: "Was du hier tust, tust du mit ganzer Kraft – im Guten wie im Übertriebenen.", other: "Hier wird mit ganzer Kraft gehandelt – im Guten wie im Übertriebenen." },
  Sextil: { self: "Kleine bewusste Schritte bringen hier schnell viel.", other: "Kleine bewusste Schritte bringen hier schnell viel." },
  Quadrat: { self: "Wenn es hakt, hilft oft genau diese Reibung, um weiterzukommen.", other: "Wenn es hakt, hilft oft genau diese Reibung, um weiterzukommen." },
  Trigon: { self: "Das gelingt dir oft, ohne dass du darüber nachdenkst.", other: "Das gelingt oft, ohne lange darüber nachzudenken." },
  Quinkunx: { self: "Kleine Anpassungen wirken hier besser als große Entscheidungen.", other: "Kleine Anpassungen wirken hier besser als große Entscheidungen." },
  Opposition: { self: "Du pendelst manchmal zwischen beiden Seiten – die Mitte findest du im Austausch mit anderen.", other: "Es pendelt manchmal zwischen beiden Seiten – die Mitte entsteht im Austausch mit anderen." },
};
const tightness = (orb: number) => (orb < 1 ? "sehr eng" : orb < 3 ? "eng" : "spürbar");

function describe(h: Highlight, self: boolean, chart: ChartOutput): HighlightView {
  switch (h.kind) {
    case "house":
      return {
        icon: <span className="glyph">{h.house}</span>,
        title: `${COUNT_WORD[h.bodies.length] ?? h.bodies.length} Planeten im ${h.house}. Haus`,
        badge: h.bodies.join(" · "),
        text: `Viel Energie sammelt sich ${HOUSE_AREA[h.house]}. Dieser Lebensbereich ist für ${self ? "dich" : "diese Person"} ein zentrales Thema.`,
        everyday: houseEveryday(h.house, self),
      };
    case "sunMoon":
      return {
        icon: <span className="glyph">{glyph("Sonne")}</span>,
        title: `${h.sun}-Sonne, ${h.moon}-Mond`,
        badge: "Sonne · Mond",
        text: self
          ? `Im Kern bist du ${SIGN_STYLE[h.sun]}. Um dich wohlzufühlen, brauchst du ${SIGN_NEED[h.moon]}.`
          : `Im Kern ist diese Person ${SIGN_STYLE[h.sun]}. Um sich wohlzufühlen, braucht sie ${SIGN_NEED[h.moon]}.`,
      };
    case "stellium": {
      const [k1, k2] = SIGN_KEYWORDS[h.sign] ?? [];
      return {
        icon: <span className="glyph">{SIGN_GLYPHS[signIndex(h.sign)]}</span>,
        title: `${COUNT_WORD[h.bodies.length] ?? h.bodies.length} Planeten in ${h.sign}`,
        badge: h.bodies.join(" · "),
        text: `Vieles zeigt sich ${SIGN_STYLE[h.sign]}.${k1 && k2 ? ` Themen wie ${k1} und ${k2} ziehen sich durch ${self ? "dein" : "das ganze"} Leben.` : ""}`,
      };
    }
    case "aspect": {
      const a = h.aspect;
      const signOf = (n: string) => chart.planets[n]?.sign ?? chart.axes[n]?.sign;
      // Ein Satz pro Seite mit dem Zeichen aus diesem Horoskop; fehlt etwas, bleibt der allgemeine Satz.
      const side = (n: string) => {
        const noun = FACTOR_NOUN[n];
        const sign = signOf(n);
        const style = sign ? SIGN_STYLE[sign] : undefined;
        return noun && sign && style ? `${det(noun.g, self)} ${noun.n} (${factorName(n)} in ${sign}) ist ${style}.` : null;
      };
      const sa = side(a.a);
      const sb = side(a.b);
      const link = ASPECT_LINK[a.aspect];
      const daily = ASPECT_EVERYDAY[a.aspect];
      return {
        icon: <Link2 />,
        title: `${factorName(a.a)} und ${factorName(a.b)} ${ASPECT_PREP[a.aspect] ?? a.aspect}`,
        badge: tightness(a.orb_deg),
        text: sa && sb && link
          ? `${sa} ${sb} ${self ? link.self : link.other} Es ist der engste Aspekt ${self ? "in deinem" : "im"} Horoskop (Orb ${formatOrb(a.orb_deg)}).`
          : `${factorName(a.a)} (${BODY_THEMES[a.a] ?? a.a}) und ${factorName(a.b)} (${BODY_THEMES[a.b] ?? a.b}): Die beiden ${ASPECT_MEANING[a.aspect]}. Es ist der engste Aspekt im Horoskop und wirkt deshalb besonders stark.`,
        everyday: daily ? (self ? daily.self : daily.other) : null,
      };
    }
    case "element":
      return {
        icon: <Sparkles />,
        title: `Viel ${h.element}`,
        badge: `${h.count} von ${h.total}`,
        text: `${h.count} von ${h.total} Planeten stehen in ${h.element}zeichen. Das prägt ${self ? "deinen" : "den"} Grundton deutlich, mehr dazu unter „Balance“.`,
      };
    case "retro":
      return {
        icon: <span className="glyph">R</span>,
        title: `${COUNT_WORD[h.bodies.length] ?? h.bodies.length} rückläufige Planeten`,
        badge: h.bodies.join(" · "),
        text: `Bei ${joinDe(h.bodies)} wirkt die Kraft eher nach innen: erst nachdenken, dann handeln.`,
        everyday: self ? "Manches braucht bei dir einen zweiten Anlauf, dafür sitzt es dann wirklich." : "Manches braucht einen zweiten Anlauf, dafür sitzt es dann wirklich.",
      };
  }
}

export function Highlights({ chart, aspects, onChapters }: { chart: ChartOutput; aspects: Aspect[]; onChapters?: () => void }) {
  const [sent, setSent] = useState(false);
  const [dcSent, setDcSent] = useState(false);
  const items = highlights(chart, aspects);
  if (!items.length) return null;
  const self = chart.perspective !== "other";
  const views = items.map(h => describe(h, self, chart));
  const dcPrompt = descendantPrompt(chart);
  const askDc = async () => {
    if (!dcPrompt) return;
    setDcSent(true);
    await sendMessage(dcPrompt);
  };
  const ask = async () => {
    setSent(true);
    const list = views.map(v => v.title).join("; ");
    await sendMessage(self
      ? `Erkläre mir bitte genauer, was mein Horoskop besonders macht: ${list}. Wie zeigt sich das in meinem Alltag?`
      : `Erkläre mir bitte genauer, was das Horoskop von ${chart.input.name ?? "dieser Person"} besonders macht: ${list}. Wie zeigt sich das im Alltag?`);
  };
  return (
    <section className="card rise" aria-labelledby="hl-h">
      <div className="section-head">
        <h2 id="hl-h">{self ? "Was dich besonders macht" : "Was besonders auffällt"}</h2>
        <span className="note">direkt aus den Daten</span>
      </div>
      <ul className="hl-list">
        {views.map((v, i) => (
          <li key={i} className="hl-card">
            {/* Symbol klein in der Titelzeile: Der Text darunter nutzt die volle Breite der Kachel. */}
            <div className="hl-top">
              <span className="hl-icon" aria-hidden="true">{v.icon}</span>
              <h3 className="hl-title">{v.title}</h3>
              <span className="hl-badge">{v.badge}</span>
            </div>
            <p className="hl-text">{v.text}</p>
            {v.everyday && <p className="hl-everyday"><Lightbulb aria-hidden="true" /><span><strong>Im Alltag:</strong> {v.everyday}</span></p>}
          </li>
        ))}
      </ul>
      <div className="hl-actions">
        <button type="button" className="primary invite hl-ask" onClick={() => void ask()} disabled={sent}>
          {sent ? <Check aria-hidden="true" /> : <Sparkles aria-hidden="true" />}
          {sent ? "Enki vertieft es im Chat" : "Im Chat vertiefen"}
          {!sent && <ArrowRight aria-hidden="true" />}
        </button>
        <div className="hl-more">
          {dcPrompt && (
            <button type="button" className="icon-btn accent" onClick={() => void askDc()} disabled={dcSent}>
              {dcSent ? <Check aria-hidden="true" /> : <MessageCircle aria-hidden="true" />}
              {dcSent ? "Enki erklärt es im Chat" : "Deszendent genau erklären"}
            </button>
          )}
          {onChapters && (
            <button type="button" className="icon-btn accent beckon-btn" onClick={onChapters}>
              <BookOpen aria-hidden="true" />Kapitel auswählen
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

/** Alle Positionen als Liste: Ein Klick klappt eine kurze Deutung auf, immer nur eine Zeile ist offen. */
export function Positions({ chart, open, onToggle }: { chart: ChartOutput; open: string | null; onToggle: (name: string | null) => void }) {
  const baseId = useId();
  const listRef = useRef<HTMLUListElement>(null);
  // Wird ein Planet im Rad gedrückt, rückt seine Zeile ins Bild.
  useEffect(() => {
    if (!open) return;
    const li = listRef.current?.querySelector<HTMLElement>(`[data-name="${CSS.escape(open)}"]`);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    li?.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
  }, [open]);
  const rows = [
    ...Object.entries(chart.planets).map(([n, p]) => ({ name: n, sign: p.sign, display: p.display, house: p.house as number | null, retrograde: p.retrograde as boolean | null })),
    ...Object.entries(chart.axes).map(([n, p]) => ({ name: n, sign: p.sign, display: p.display, house: null, retrograde: null })),
  ];
  return (
    <section className="card rise positions" aria-labelledby="pos-h">
      <div className="section-head">
        <h2 id="pos-h">Alle Positionen</h2>
        <span className="note">Zeile oder Planet im Rad antippen</span>
      </div>
      <div className="pos-row pos-head" aria-hidden="true">
        <span /><span>Faktor</span><span>Zeichen</span><span>Grad</span><span>Haus</span><span />
      </div>
      <ul className="pos-list" ref={listRef}>
        {rows.map(r => {
          const isOpen = open === r.name;
          const panelId = `${baseId}-${r.name}`;
          return (
            <li key={r.name} data-name={r.name} className={isOpen ? "is-open" : undefined}>
              <button type="button" className="pos-row" aria-expanded={isOpen} aria-controls={panelId}
                onClick={() => onToggle(isOpen ? null : r.name)}>
                <span className="glyph pos-glyph" aria-hidden="true">{glyph(r.name)}</span>
                <span className="pos-name">{factorName(r.name)}{r.retrograde && <span className="pos-r" aria-label="rückläufig">R</span>}</span>
                <span>{r.sign}</span>
                <span className="pos-deg">{r.display}</span>
                <span><span className="sr-only">Haus </span>{r.house ?? "–"}</span>
                <ChevronDown className="pos-chev" aria-hidden="true" />
              </button>
              <div id={panelId} className="pos-detail" hidden={!isOpen}>
                <p>{positionText(r.name, r.sign, r.house, r.retrograde, chart.perspective)}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
