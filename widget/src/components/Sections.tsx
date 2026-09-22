// SPDX-License-Identifier: AGPL-3.0-or-later
import { useState, type ReactNode } from "react";
import { CalendarDays, Check, ChevronRight, Clock, Droplets, Flame, MapPin, Maximize2, MessageCircle, Mountain, Wind } from "lucide-react";
import banner from "../../assets/enki-banner-1200.webp";
import type { ChartOutput, Perspective } from "../types";
import { ELEMENTS, QUALITIES, RULERS, SIGN_GLYPHS, SIGN_KEYWORDS, balance, formatDate, glyph, signIndex, type Element } from "../astro";
import { requestFullscreen, sendMessage } from "../bridge";

const BANNER_ALT = "Enki – All about You: Menschen ganzheitlich durch ihr Geburtshoroskop verstehen";

/** Anrede-Hilfe: eigenes Horoskop → „du“, sonst Name bzw. neutral. */
function voice(chart: ChartOutput) {
  const self = chart.perspective === "self";
  const name = chart.input.name;
  return {
    self,
    your: (noun: string) => (self ? `Dein${/e$/.test(noun) ? "e" : ""} ${noun}` : name ? `${genitive(name)} ${noun}` : noun),
    subject: self ? "du" : name ?? "diese Person",
    dative: self ? "dir" : name ?? "dieser Person",
  };
}
const genitive = (n: string) => (/[sßxz]$/i.test(n) ? `${n}’` : `${n}s`);

export function Hero() {
  return (
    <figure className="hero">
      <img src={banner} alt={BANNER_ALT} width={1200} height={675} />
    </figure>
  );
}

const regionNames = (() => { try { return new Intl.DisplayNames(["de"], { type: "region" }); } catch { return null; } })();
export const countryDe = (code: string, fallback: string) => regionNames?.of(code) ?? fallback;

/** "Wien, Vienna, Austria (AT)" → "Wien, Österreich" */
function shortPlace(place: string) {
  const code = place.match(/\(([A-Z]{2})\)\s*$/)?.[1];
  const name = place.split(",")[0]?.trim() || place;
  return code ? `${name}, ${countryDe(code, code)}` : name;
}

export function Person({ chart }: { chart: ChartOutput }) {
  const { input, perspective } = chart;
  const title = input.name || (perspective === "self" ? "Dein Horoskop" : "Horoskop");
  return (
    <header className="person rise">
      <span className="kicker">{perspective === "self" ? "Dein Geburtshoroskop" : "Geburtshoroskop"}</span>
      <h1>{title}</h1>
      <div className="meta">
        <span><CalendarDays aria-hidden="true" />{formatDate(input.date)}</span>
        <span><Clock aria-hidden="true" />{input.time_quality === "approximate" ? "ca. " : ""}{input.time.slice(0, 5)} Uhr</span>
        <span><MapPin aria-hidden="true" />{shortPlace(input.place)}</span>
      </div>
    </header>
  );
}

const ROLES = [
  { key: "Sonne", label: "Sonne", role: "Wesenskern" },
  { key: "Mond", label: "Mond", role: "Gefühlswelt" },
  { key: "AC", label: "Aszendent", role: "Ausstrahlung" },
] as const;

export function BigThree({ chart }: { chart: ChartOutput }) {
  const v = voice(chart);
  return (
    <section aria-labelledby="three-h">
      <div className="section-head">
        <h2 id="three-h">{v.self ? "Deine großen Drei" : "Die großen Drei"}</h2>
        <span className="note">Sonne · Mond · Aszendent</span>
      </div>
      <div className="three">
        {ROLES.map(({ key, label, role }, i) => {
          const p = key === "AC" ? chart.axes.AC : chart.planets[key];
          if (!p) return null;
          const house = key === "AC" ? null : chart.planets[key].house;
          return (
            <article key={key} className="card trait rise" style={{ animationDelay: `${80 + i * 60}ms` }}>
              <span className="role"><span className="glyph" aria-hidden="true">{glyph(key)}</span>{label} · {role}</span>
              <div className="sign">
                <span className="glyph" aria-hidden="true">{SIGN_GLYPHS[signIndex(p.sign)]}</span>
                <div>
                  <div className="sign-name">{p.sign}</div>
                  <div className="pos">{p.display}{house ? ` · Haus ${house}` : ""}</div>
                </div>
              </div>
              <div className="keywords">{(SIGN_KEYWORDS[p.sign] ?? []).map(k => <span className="chip" key={k}>{k}</span>)}</div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

/** Deszendent: Gegenpol zum Aszendenten, Beginn des 7. Hauses (Partnerschaft, Begegnung). */
export function Descendant({ chart }: { chart: ChartOutput }) {
  const [sent, setSent] = useState(false);
  const v = voice(chart);
  const dc = chart.axes.DC;
  const ac = chart.axes.AC;
  if (!dc || !ac) return null;
  const ruler = RULERS[dc.sign];
  const rulerPos = ruler ? chart.planets[ruler] : undefined;
  const inSeventh = Object.entries(chart.planets).filter(([, p]) => p.house === 7).map(([n]) => n);
  const ask = async () => {
    setSent(true);
    await sendMessage(v.self
      ? `Erkläre mir bitte meinen Deszendenten in ${dc.sign} genauer: Was zieht mich an anderen Menschen an, was suche ich in Partnern, und wie zeigt sich das in meinen Beziehungen?`
      : `Erkläre mir bitte den Deszendenten in ${dc.sign} von ${chart.input.name ?? "dieser Person"} genauer: Was zieht diese Person an anderen an, was sucht sie in Partnern, und wie zeigt sich das in Beziehungen?`);
  };
  return (
    <section className="card rise" aria-labelledby="dc-h" style={{ animationDelay: "120ms" }}>
      <div className="section-head">
        <h2 id="dc-h">{v.your("Deszendent")}</h2>
        <span className="note">Begegnung · Partnerschaft</span>
      </div>
      <div className="dc">
        <div className="dc-facts">
          <div className="sign">
            <span className="glyph" aria-hidden="true">{SIGN_GLYPHS[signIndex(dc.sign)]}</span>
            <div>
              <div className="sign-name">{dc.sign}</div>
              <div className="pos">{dc.display} · Beginn von Haus 7</div>
            </div>
          </div>
          <div className="keywords">{(SIGN_KEYWORDS[dc.sign] ?? []).map(k => <span className="chip" key={k}>{k}</span>)}</div>
          {ruler && rulerPos && (
            <div className="fact"><span className="label">Herrscher des Deszendenten</span>
              <span className="value"><span className="glyph" aria-hidden="true">{glyph(ruler)}</span> {ruler} in {rulerPos.sign}, Haus {rulerPos.house}</span></div>
          )}
          <div className="fact"><span className="label">Im 7. Haus</span>
            <span className="value">{inSeventh.length ? inSeventh.join(", ") : "keine Planeten"}</span></div>
        </div>
        <div className="dc-text">
          <p>Der Deszendent liegt dem Aszendenten genau gegenüber. Der Aszendent zeigt, wie {v.subject} auf andere {v.self ? "wirkst" : "wirkt"}. Der Deszendent zeigt, <strong>was {v.subject} im Gegenüber {v.self ? "suchst" : "sucht"}</strong>: welche Menschen {v.self ? "dich" : "diese Person"} anziehen und welche Eigenschaften in Partnerschaften wichtig werden.</p>
          <p className="hint">Oft sind es Qualitäten, die {v.subject} selbst noch weniger {v.self ? "lebst" : "lebt"}. Hier: {ac.sign} am Aszendenten, {dc.sign} am Deszendenten – {(SIGN_KEYWORDS[dc.sign] ?? []).slice(0, 2).join(" und ")} wirken im Gegenüber besonders anziehend.</p>
          <p className="muted small">{inSeventh.length
            ? `Planeten im 7. Haus färben Begegnungen zusätzlich: ${inSeventh.join(", ")}.`
            : `Ohne Planeten im 7. Haus sprechen vor allem das Zeichen und sein Herrscher${ruler ? ` ${ruler}` : ""}.`}</p>
          <button type="button" className="text-btn" onClick={() => void ask()} disabled={sent}>
            {sent ? <Check aria-hidden="true" /> : <MessageCircle aria-hidden="true" />}
            {sent ? "Enki erklärt es im Chat" : "Deszendent genauer erklären"}
          </button>
        </div>
      </div>
    </section>
  );
}

const ELEMENT_ICON: Record<Element, typeof Flame> = { Feuer: Flame, Erde: Mountain, Luft: Wind, Wasser: Droplets };
const ELEMENT_MEANING: Record<Element, string> = {
  Feuer: "Antrieb, Begeisterung, Mut", Erde: "Beständigkeit, Praxis, Verlässlichkeit",
  Luft: "Denken, Austausch, Kontakt", Wasser: "Gefühl, Intuition, Verbundenheit",
};
const QUALITY_MEANING: Record<(typeof QUALITIES)[number], [string, string]> = {
  kardinal: ["Anfangen", "Impulse setzen, Neues starten"],
  fix: ["Dranbleiben", "Bewahren, durchhalten, vertiefen"],
  veränderlich: ["Anpassen", "Flexibel bleiben, umdenken"],
};
const joinDe = (xs: string[]) => xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} und ${xs[xs.length - 1]}`;

/** „Antrieb und Begeisterung fallen dir ebenso leicht wie Gefühl und Intuition.“ */
function strengths(top: Element[], dative: string) {
  const phrases = top.map(e => ELEMENT_MEANING[e].split(", ").slice(0, 2).join(" und "));
  if (phrases.length === 2) return `${phrases[0]} fallen ${dative} ebenso leicht wie ${phrases[1]}.`;
  return `${joinDe(phrases)} fallen ${dative} leicht.`;
}

export function Balance({ chart }: { chart: ChartOutput }) {
  const v = voice(chart);
  const { elements, qualities } = balance(chart);
  const maxE = Math.max(...Object.values(elements));
  const minE = Math.min(...Object.values(elements));
  const topE = ELEMENTS.filter(e => elements[e] === maxE);
  const lowE = ELEMENTS.filter(e => elements[e] === minE && minE < maxE);
  const maxQ = Math.max(...Object.values(qualities));
  const topQ = QUALITIES.filter(q => qualities[q] === maxQ);
  return (
    <section className="card rise" aria-labelledby="bal-h" style={{ animationDelay: "200ms" }}>
      <div className="section-head"><h2 id="bal-h">{v.self ? "Deine Energie-Balance" : "Energie-Balance"}</h2></div>
      <p className="lead">Die zehn Planeten stehen in Zeichen mit unterschiedlicher Grundenergie. Wo viele stehen, schöpft {v.subject} aus dem Vollen.</p>
      <div className="balance">
        <div>
          <h3>Elemente · woraus {v.subject} {v.self ? "schöpfst" : "schöpft"}</h3>
          <div className="rows" role="list">
            {ELEMENTS.map((e, i) => {
              const Icon = ELEMENT_ICON[e];
              const color = `var(--el-${e.toLowerCase()})`;
              return (
                <div className={`row${elements[e] === maxE ? " is-top" : ""}`} role="listitem" key={e}>
                  <Icon aria-hidden="true" style={{ color }} />
                  <div>
                    <span className="name">{e}</span>
                    <span className="meaning">{ELEMENT_MEANING[e]}</span>
                    <div className="bar" aria-hidden="true"><div className="fill" style={{ width: `${elements[e] * 10}%`, background: color, animationDelay: `${250 + i * 80}ms` }} /></div>
                  </div>
                  <span className="count">{elements[e]} von 10</span>
                </div>
              );
            })}
          </div>
          <p className="takeaway"><strong>Am stärksten: {joinDe(topE)}.</strong> {strengths(topE, v.dative)}
            {lowE.length > 0 && <> Weniger vertreten: {joinDe(lowE)} – eher ein Lernfeld als eine Schwäche.</>}</p>
        </div>
        <div>
          <h3>Handlungsweise · wie {v.subject} {v.self ? "vorgehst" : "vorgeht"}</h3>
          <div className="rows" role="list">
            {QUALITIES.map(q => (
              <div className={`row${qualities[q] === maxQ ? " is-top" : ""}`} role="listitem" key={q}>
                <span aria-hidden="true" />
                <div>
                  <span className="name">{QUALITY_MEANING[q][0]} <span className="muted small">({q})</span></span>
                  <span className="meaning">{QUALITY_MEANING[q][1]}</span>
                  <div className="bar" aria-hidden="true"><div className="fill" style={{ width: `${qualities[q] * 10}%`, background: "var(--accent)" }} /></div>
                </div>
                <span className="count">{qualities[q]} von 10</span>
              </div>
            ))}
          </div>
          <p className="takeaway"><strong>Am meisten: {joinDe(topQ.map(q => QUALITY_MEANING[q][0]))}.</strong> {joinDe(topQ.map(q => QUALITY_MEANING[q][1].split(", ")[0]))} {topQ.length > 1 ? "liegen" : "liegt"} {v.dative} besonders.</p>
        </div>
      </div>
      <p className="howto">So liest du das: Gezählt werden die zehn Planeten von Sonne bis Pluto, jeder zählt gleich viel. Das ist ein Stimmungsbild, keine Messung – die Analyse im Chat gewichtet Sonne, Mond und Aszendent stärker.</p>
    </section>
  );
}

export function WheelActions() {
  return (
    <button type="button" className="icon-btn" onClick={() => void requestFullscreen()}>
      <Maximize2 aria-hidden="true" />Vollbild
    </button>
  );
}

const PARTS: { id: string; self: string; other: (n: string) => string; sub: string }[] = [
  { id: "A", self: "Deine Horoskopdaten", other: n => `${genitive(n)} Horoskopdaten`, sub: "Was sofort auffällt" },
  { id: "B", self: "Wer du bist", other: n => `Wer ${n} ist`, sub: "Persönlichkeit, Gefühle, Denken" },
  { id: "C", self: "Wie du liebst", other: n => `Wie ${n} liebt`, sub: "Nähe, Deszendent, Vertrauen" },
  { id: "D", self: "Beruf und Berufung", other: () => "Beruf und Berufung", sub: "Arbeitsstil und Erfüllung" },
  { id: "E", self: "Verletzlichkeit", other: () => "Verletzlichkeit", sub: "Schutzmuster und Stolpersteine" },
  { id: "F", self: "Stärken und Wachstum", other: () => "Stärken und Wachstum", sub: "Ressourcen und Lebensthemen" },
  { id: "G", self: "Alltag und Umfeld", other: () => "Alltag und Umfeld", sub: "Situationen und Sätze" },
  { id: "H", self: "Auf den Punkt", other: () => "Auf den Punkt", sub: "Kernsätze und Partner-Tabelle" },
  { id: "I", self: "Reflexion", other: () => "Reflexion", sub: "Fragen zum Nachdenken" },
];

export function Chapters({ perspective, name }: { perspective: Perspective; name: string | null }) {
  const [sent, setSent] = useState<string | null>(null);
  const titleOf = (p: (typeof PARTS)[number]) => (perspective === "other" && name ? p.other(name) : p.self);
  const ask = async (p: (typeof PARTS)[number]) => {
    setSent(p.id);
    await sendMessage(`Vertiefe bitte Teil ${p.id} · ${titleOf(p)}.`);
  };
  return (
    <section aria-labelledby="ch-h">
      <div className="section-head">
        <h2 id="ch-h">Kapitel vertiefen</h2>
        <span className="note">Ein Klick – Enki schreibt im Chat weiter</span>
      </div>
      <div className="chapters">
        {PARTS.map(p => (
          <button key={p.id} type="button" className="chapter" aria-pressed={sent === p.id} onClick={() => void ask(p)}>
            <span className="letter" aria-hidden="true">{sent === p.id ? <Check size={16} /> : p.id}</span>
            <span><span className="title">{titleOf(p)}</span><span className="sub">{p.sub}</span></span>
          </button>
        ))}
      </div>
      <p className="sr-only" aria-live="polite">{sent ? `Teil ${sent} wurde im Chat angefragt.` : ""}</p>
    </section>
  );
}

export function DataTable({ chart }: { chart: ChartOutput }) {
  const rows = [...Object.entries(chart.planets), ...Object.entries(chart.axes).map(([n, p]) => [n, { ...p, house: null, retrograde: null }] as const)];
  return (
    <details className="data card">
      <summary><ChevronRight aria-hidden="true" />Alle Positionen</summary>
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Alle Positionen, horizontal scrollbar">
        <table>
          <caption className="sr-only">Planeten, Punkte und Achsen</caption>
          <thead><tr><th scope="col">Faktor</th><th scope="col">Zeichen</th><th scope="col">Grad</th><th scope="col">Haus</th><th scope="col">R</th></tr></thead>
          <tbody>
            {rows.map(([name, p]) => (
              <tr key={name}>
                <th scope="row"><span className="glyph" aria-hidden="true">{glyph(name)}</span>{name}</th>
                <td>{p.sign}</td><td>{p.display}</td><td>{p.house ?? "–"}</td>
                <td>{p.retrograde === null ? "–" : p.retrograde ? <span aria-label="rückläufig">R</span> : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

export function Footer({ chart, children }: { chart?: ChartOutput; children?: ReactNode }) {
  const assumption = chart?.input.assumption;
  const approximate = chart?.warnings.find(w => w.startsWith("Geburtszeit ungefähr"));
  return (
    <footer className="foot">
      {children}
      {chart && <p className="small muted">Tropisch · geozentrisch · Placidus{assumption ? " · Ort: Stadtzentrum als Näherung" : ""}</p>}
      {approximate && <p className="small muted">{approximate}</p>}
      <p className="small muted">Ortsdaten: GeoNames (CC BY 4.0) · Berechnung: Swiss Ephemeris</p>
    </footer>
  );
}
