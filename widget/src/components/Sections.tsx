// SPDX-License-Identifier: AGPL-3.0-or-later
import { useState, type ReactNode } from "react";
import { CalendarDays, Check, ChevronRight, Clock, Droplets, Flame, MapPin, Maximize2, Mountain, Wind } from "lucide-react";
import banner from "../../assets/enki-banner-1200.webp";
import type { ChartOutput, Direction, Perspective } from "../types";
import { ELEMENTS, SIGN_GLYPHS, SIGN_KEYWORDS, balance, formatDate, glyph, signIndex, type Element } from "../astro";
import { requestFullscreen, sendMessage } from "../bridge";

const BANNER_ALT = "Enki – All about You: Menschen ganzheitlich durch ihr Geburtshoroskop verstehen";

export function Hero({ full = false }: { full?: boolean }) {
  return (
    <figure className={`hero${full ? " hero--full" : ""}`} style={{ margin: 0 }}>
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
  const kicker = perspective === "self" ? "Dein Geburtshoroskop" : "Geburtshoroskop";
  const title = input.name || (perspective === "self" ? "Dein Horoskop" : "Horoskop");
  return (
    <header className="person rise">
      <span className="kicker">{kicker}</span>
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
  { key: "Sonne", role: "Wesenskern", from: "planets" },
  { key: "Mond", role: "Gefühlswelt", from: "planets" },
  { key: "AC", role: "Ausstrahlung", from: "axes" },
] as const;

export function BigThree({ chart }: { chart: ChartOutput }) {
  return (
    <section aria-labelledby="three-h">
      <div className="section-head">
        <h2 id="three-h">{chart.perspective === "self" ? "Deine großen Drei" : "Die großen Drei"}</h2>
        <span className="note">Sonne · Mond · Aszendent</span>
      </div>
      <div className="three">
        {ROLES.map(({ key, role, from }, i) => {
          const p = from === "planets" ? chart.planets[key] : chart.axes[key];
          if (!p) return null;
          const house = from === "planets" ? chart.planets[key].house : null;
          return (
            <article key={key} className="card trait rise" style={{ animationDelay: `${80 + i * 60}ms` }}>
              <span className="role"><span className="glyph" aria-hidden="true">{glyph(key)}</span>{key === "AC" ? "Aszendent" : key} · {role}</span>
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

const ELEMENT_ICON: Record<Element, typeof Flame> = { Feuer: Flame, Erde: Mountain, Luft: Wind, Wasser: Droplets };
const ELEMENT_TEXT: Record<Element, string> = {
  Feuer: "Antrieb und Begeisterung", Erde: "Beständigkeit und Sinn fürs Praktische",
  Luft: "Austausch und Perspektive", Wasser: "Gefühl und Verbundenheit",
};

export function Elements({ chart }: { chart: ChartOutput }) {
  const { elements, qualities } = balance(chart);
  const max = Math.max(...Object.values(elements));
  const top = ELEMENTS.filter(e => elements[e] === max);
  return (
    <section aria-labelledby="el-h">
      <div className="section-head"><h2 id="el-h">Elemente-Balance</h2></div>
      <div className="elements" role="list">
        {ELEMENTS.map((e, i) => {
          const Icon = ELEMENT_ICON[e];
          const color = `var(--el-${e.toLowerCase()})`;
          return (
            <div className="element-row" role="listitem" key={e} aria-label={`${e}: ${elements[e]} von 10 Planeten`}>
              <Icon aria-hidden="true" style={{ color }} />
              <div>
                <span className="name">{e}</span>
                <div className="bar"><div className="fill" style={{ width: `${elements[e] * 10}%`, background: color, animationDelay: `${200 + i * 80}ms` }} /></div>
              </div>
              <span className="count">{elements[e]}/10</span>
            </div>
          );
        })}
      </div>
      <p className="element-summary"><strong>Betont: {top.join(" & ")}</strong> – {top.map(e => ELEMENT_TEXT[e]).join(", ")}.</p>
      <div className="qualities small muted">
        {Object.entries(qualities).map(([q, n]) => <span className="chip" key={q}>{q} {n}</span>)}
      </div>
      <p className="small muted" style={{ marginTop: 8 }}>Ungewichtete Zählung der zehn Hauptplaneten – ein Stimmungsbild, kein Messwert.</p>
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
  { id: "A", self: "Deine Horoskopdaten", other: n => `${/[sßxz]$/i.test(n) ? `${n}’` : `${n}s`} Horoskopdaten`, sub: "Was sofort auffällt" },
  { id: "B", self: "Wer du bist", other: n => `Wer ${n} ist`, sub: "Persönlichkeit, Gefühle, Denken" },
  { id: "C", self: "Wie du liebst", other: n => `Wie ${n} liebt`, sub: "Nähe, Vertrauen, Intimität" },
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

const DIRECTIONS: { id: Direction; label: string }[] = [
  { id: "kosmos", label: "Kosmos" }, { id: "tagebuch", label: "Tagebuch" }, { id: "abzu", label: "Abzu" },
];

export function DraftSwitch({ value, onChange }: { value: Direction; onChange: (d: Direction) => void }) {
  return (
    <div className="draft-switch">
      <span className="label" id="draft-label">Entwurf wählen</span>
      <div className="segmented" role="radiogroup" aria-labelledby="draft-label">
        {DIRECTIONS.map(d => (
          <label key={d.id}>
            <input type="radio" name="direction" value={d.id} checked={value === d.id} onChange={() => onChange(d.id)} />
            {d.label}
          </label>
        ))}
      </div>
    </div>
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
