// SPDX-License-Identifier: AGPL-3.0-or-later
import { useEffect, useState, type ReactNode } from "react";
import { Anchor, ArrowRight, CalendarDays, Check, ChevronRight, Clock, Droplets, Flame, MapPin, Maximize2,
  Mountain, Play, Shuffle, Sparkles, Wind } from "lucide-react";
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
export function shortPlace(place: string) {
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
  { key: "Sonne", label: "Sonne", role: "Wesenskern",
    self: "Wer du im Innersten bist und was dich antreibt.", other: "Wer diese Person im Innersten ist und was sie antreibt." },
  { key: "Mond", label: "Mond", role: "Gefühlswelt",
    self: "Was du brauchst, um dich sicher und geborgen zu fühlen.", other: "Was diese Person braucht, um sich sicher und geborgen zu fühlen." },
  { key: "AC", label: "Aszendent", role: "Ausstrahlung",
    self: "Wie du auf andere wirkst und auf Neues zugehst.", other: "Wie diese Person auf andere wirkt und auf Neues zugeht." },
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
        {ROLES.map(({ key, label, role, self, other }, i) => {
          const p = key === "AC" ? chart.axes.AC : chart.planets[key];
          if (!p) return null;
          const house = key === "AC" ? null : chart.planets[key].house;
          return (
            <article key={key} className="card trait rise" style={{ animationDelay: `${80 + i * 60}ms` }}>
              <span className="role"><span className="glyph" aria-hidden="true">{glyph(key)}</span>{label} · {role}</span>
              <p className="explain">{v.self ? self : other}</p>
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
  const [kw1, kw2] = SIGN_KEYWORDS[dc.sign] ?? [];
  const ask = async () => {
    setSent(true);
    await sendMessage(v.self
      ? `Erkläre mir bitte meinen Deszendenten in ${dc.sign} genauer: Welche eigene Seite meines Innenlebens zeigt er, wie erkenne ich sie im Spiegel anderer Menschen, und wie kann ich sie selbst mehr leben?`
      : `Erkläre mir bitte den Deszendenten in ${dc.sign} von ${chart.input.name ?? "dieser Person"} genauer: Welche Seite des Innenlebens zeigt er, wie wird sie im Spiegel anderer Menschen sichtbar, und wie kann diese Person sie selbst mehr leben?`);
  };
  return (
    <section className="card rise" aria-labelledby="dc-h" style={{ animationDelay: "120ms" }}>
      <div className="section-head">
        <h2 id="dc-h">{v.your("Deszendent")}</h2>
        <span className="note">Innenleben · Spiegel</span>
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
              <span className="value"><span className="glyph" aria-hidden="true">{glyph(ruler)}</span> {ruler} in {rulerPos.sign}, Haus {rulerPos.house}</span>
              <span className="muted small">Zeigt, in welchem Lebensbereich diese Seite angesprochen wird.</span></div>
          )}
          <div className="fact"><span className="label">Im 7. Haus</span>
            <span className="value">{inSeventh.length ? inSeventh.join(", ") : "keine Planeten"}</span>
            <span className="muted small">{inSeventh.length ? "Diese Planeten färben die Seite zusätzlich." : "Kein Mangel – dann sprechen Zeichen und Herrscher."}</span></div>
        </div>
        <div className="dc-text">
          <p>Der Deszendent liegt dem Aszendenten genau gegenüber. Der Aszendent zeigt, wie {v.subject} nach außen {v.self ? "wirkst" : "wirkt"}. Der Deszendent zeigt <strong>eine Seite in {v.self ? "dir" : "dieser Person"}, die weniger gelebt wird</strong> – und die deshalb oft zuerst bei anderen Menschen auffällt.</p>
          <p className="hint"><strong>Wichtig:</strong> Hier geht es nicht darum, diese Eigenschaften bei einem Partner zu suchen, sondern um {v.self ? "dein" : "das eigene"} Innenleben. Was {v.self ? "dich" : "diese Person"} an anderen anzieht, begeistert oder auch stört, zeigt eine eigene Seite, die sich entfalten möchte.</p>
          <p>{v.self ? "Bei dir" : "Hier"}: {ac.sign} am Aszendenten, {dc.sign} am Deszendenten. {kw1 && kw2 ? `${kw1} und ${kw2} stecken auch in ${v.self ? "dir" : "dieser Person"} – ${v.self ? "du entdeckst sie oft zuerst bei anderen" : "sie werden oft zuerst bei anderen sichtbar"}.` : ""}</p>
          <button type="button" className="primary invite" onClick={() => void ask()} disabled={sent}>
            {sent ? <Check aria-hidden="true" /> : <Sparkles aria-hidden="true" />}
            {sent ? "Enki erklärt es im Chat" : "Deszendent genauer erklären"}
            {!sent && <ArrowRight aria-hidden="true" />}
          </button>
        </div>
      </div>
    </section>
  );
}

const ELEMENT_ICON: Record<Element, typeof Flame> = { Feuer: Flame, Erde: Mountain, Luft: Wind, Wasser: Droplets };
// Auch die Handlungsweisen bekommen ein Symbol, damit beide Spalten gleich gebaut sind.
const QUALITY_ICON: Record<(typeof QUALITIES)[number], typeof Flame> = { kardinal: Play, fix: Anchor, "veränderlich": Shuffle };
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

// Einfache Sprache für die Kernaussagen.
const ELEMENT_HAVE: Record<Element, string> = {
  Feuer: "viel Antrieb und Begeisterung", Erde: "viel Bodenhaftung und Ausdauer",
  Luft: "viel Neugier und Freude am Austausch", Wasser: "viel Gefühl und ein gutes Gespür für Stimmungen",
};
const ELEMENT_PRACTICE: Record<Element, string> = {
  Feuer: "Mut und Tatkraft", Erde: "Geduld und Planung", Luft: "Abstand nehmen und darüber reden", Wasser: "Gefühle zulassen und zeigen",
};
const QUALITY_SIMPLE: Record<(typeof QUALITIES)[number], { verb: string; self: string; other: string }> = {
  kardinal: { verb: "gern anfangen", self: "Du ergreifst gern die Initiative und bringst Dinge ins Rollen.", other: "Initiative ergreifen und Dinge ins Rollen bringen fällt hier leicht." },
  fix: { verb: "gern dranbleiben", self: "Du ziehst Dinge durch und bleibst beständig.", other: "Dinge durchziehen und beständig bleiben fällt hier leicht." },
  veränderlich: { verb: "sich gern anpassen", self: "Du bist flexibel und findest dich schnell in Neues ein.", other: "Flexibel bleiben und sich in Neues einfinden fällt hier leicht." },
};

/** „Du hast viel Antrieb und Begeisterung – und ebenso viel Gefühl …“ */
function strengths(top: Element[], who: string, verb: string) {
  const phrases = top.map(e => ELEMENT_HAVE[e]);
  const list = phrases.length === 2 ? `${phrases[0]} – und ebenso ${phrases[1]}` : joinDe(phrases);
  return `Das heißt: ${who} ${verb} ${list}.`;
}

const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/** Zählt einmal von null auf den Wert hoch; bei reduzierter Bewegung steht er sofort da. */
function useCountUp(target: number, delay: number) {
  const [shown, setShown] = useState(() => (reducedMotion() ? target : 0));
  useEffect(() => {
    if (reducedMotion()) { setShown(target); return; }
    let frame = 0;
    const start = performance.now() + delay;
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / 800));
      setShown(Math.round(target * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    // Sicherheitsnetz: Liegt das Widget beim Laden außerhalb des Sichtbereichs, ruht
    // requestAnimationFrame. Ohne diesen Wecker bliebe dann für immer null stehen.
    const settle = window.setTimeout(() => setShown(target), delay + 1000);
    return () => { cancelAnimationFrame(frame); window.clearTimeout(settle); };
  }, [target, delay]);
  return shown;
}

/** Eine Zeile der Balance: Symbol, Name, Balken und Wert auf einer Linie. */
function BalanceRow({ icon: Icon, name, meaning, value, color, delay, top }: {
  icon: typeof Flame; name: ReactNode; meaning: string; value: number; color: string; delay: number; top: boolean;
}) {
  const shown = useCountUp(value, delay);
  return (
    <div className={`row${top ? " is-top" : ""}`} role="listitem">
      <Icon aria-hidden="true" style={{ color }} />
      <span className="label"><span className="name">{name}</span><span className="meaning">{meaning}</span></span>
      <span className="bar" aria-hidden="true"><span className="fill" style={{ width: `${value * 10}%`, background: color, animationDelay: `${delay}ms` }} /></span>
      <span className="count"><strong>{shown}</strong><span className="of">von 10</span></span>
    </div>
  );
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
      <p className="lead">Jedes Tierkreiszeichen gehört zu einem Element: Feuer, Erde, Luft oder Wasser. Hier {v.self ? "siehst du, wie sich deine" : "siehst du, wie sich die"} zehn Planeten darauf verteilen. Je mehr Planeten in einem Element stehen, desto stärker {v.self ? "prägt dich" : "prägt"} diese Energie.</p>
      <div className="balance">
        <div className="panel">
          <div className="panel-head">
            <h3>Elemente</h3>
            <p className="scale">{v.self ? "Deine" : "Die"} Grundenergie. &#8222;3 von 10&#8220; heißt: 3 der 10 Planeten stehen in einem Zeichen dieses Elements.</p>
          </div>
          <div className="rows" role="list">
            {ELEMENTS.map((e, i) => (
              <BalanceRow key={e} icon={ELEMENT_ICON[e]} name={e} meaning={ELEMENT_MEANING[e]} value={elements[e]}
                color={`var(--el-${e.toLowerCase()})`} delay={250 + i * 80} top={elements[e] === maxE} />
            ))}
          </div>
          <div className="panel-foot">
            <p className="takeaway"><strong>Die meisten Planeten stehen in {joinDe(topE)}.</strong> {v.self ? strengths(topE, "Du", "hast") : strengths(topE, chart.input.name ?? "Diese Person", "hat")}</p>
            {lowE.length > 0 && (
              <p className="takeaway soft"><strong>{joinDe(lowE)} {lowE.length > 1 ? "kommen" : "kommt"} seltener vor.</strong> Das ist keine Schwäche, sondern ein Bereich, den {v.subject} bewusst üben {v.self ? "kannst" : "kann"}: {lowE.map(e => `${ELEMENT_PRACTICE[e]} (${e})`).join(" sowie ")}.</p>
            )}
          </div>
        </div>
        <div className="panel">
          <div className="panel-head">
            <h3>Handlungsweise</h3>
            <p className="scale">Wie {v.subject} Dinge {v.self ? "angehst" : "angeht"}. Jedes Zeichen hat eine Art zu handeln: anfangen, dranbleiben oder anpassen.</p>
          </div>
          <div className="rows" role="list">
            {QUALITIES.map((q, i) => (
              <BalanceRow key={q} icon={QUALITY_ICON[q]} value={qualities[q]} color="var(--accent)"
                name={<>{QUALITY_MEANING[q][0]} <span className="muted small">({q})</span></>}
                meaning={QUALITY_MEANING[q][1]} delay={250 + i * 80} top={qualities[q] === maxQ} />
            ))}
          </div>
          <div className="panel-foot">
            <p className="takeaway"><strong>Die meisten Planeten ({maxQ} von 10) stehen in Zeichen, die {joinDe(topQ.map(q => QUALITY_SIMPLE[q].verb))}.</strong> {topQ.map(q => (v.self ? QUALITY_SIMPLE[q].self : QUALITY_SIMPLE[q].other)).join(" ")}</p>
          </div>
        </div>
      </div>
      <details className="howto">
        <summary><ChevronRight aria-hidden="true" />So liest {v.self ? "du" : "man"} das</summary>
        <ul>
          <li>Gezählt werden die zehn Planeten von Sonne bis Pluto. Jeder zählt gleich viel.</li>
          <li>Gleichmäßig verteilt wären es etwa 2 bis 3 pro Element und 3 bis 4 pro Handlungsweise.</li>
          <li><strong>Mehr</strong> heißt: Diese Energie ist {v.dative} vertraut. <strong>Weniger</strong> heißt: Hier gibt es etwas zu entdecken.</li>
          <li>Das Ganze zeigt eine Tendenz. In der Analyse zählen Sonne, Mond und Aszendent mehr.</li>
        </ul>
      </details>
    </section>
  );
}

export function WheelActions() {
  return (
    <div className="wheel-actions">
      <button type="button" className="icon-btn" onClick={() => void requestFullscreen()}>
        <Maximize2 aria-hidden="true" />Vollbild
      </button>
    </div>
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

export function Chapters({ perspective, name, written = [] }: { perspective: Perspective; name: string | null; written?: string[] }) {
  const [sent, setSent] = useState<string | null>(null);
  const done = new Set(written);
  const titleOf = (p: (typeof PARTS)[number]) => (perspective === "other" && name ? p.other(name) : p.self);
  const ask = async (p: (typeof PARTS)[number]) => {
    setSent(p.id);
    await sendMessage(done.has(p.id)
      ? `Schreib bitte Teil ${p.id} · ${titleOf(p)} noch einmal.`
      : `Schreib bitte Teil ${p.id} · ${titleOf(p)}.`);
  };
  const open = PARTS.filter(p => !done.has(p.id));
  return (
    <section aria-labelledby="ch-h">
      <div className="section-head">
        <h2 id="ch-h">Deine Analyse · wähle ein Kapitel</h2>
        <span className="note">Enki schreibt es dann im Chat</span>
      </div>
      {done.size > 0 ? (
        <p className="lead">
          <strong>{done.size} von {PARTS.length} Kapiteln gelesen.</strong>{" "}
          {open.length ? `Als Nächstes zum Beispiel: ${titleOf(open[0])}.` : "Du hast alle Kapitel gelesen – gern noch einmal vertiefen."}
        </p>
      ) : (
        <p className="lead">Du bestimmst die Reihenfolge. Jedes Kapitel ist eine eigene Antwort – beginne mit dem, was dich gerade am meisten interessiert.</p>
      )}
      <div className="chapters">
        {PARTS.map(p => {
          const isDone = done.has(p.id);
          return (
            <button key={p.id} type="button" className={`chapter${isDone ? " is-done" : ""}`} aria-pressed={sent === p.id}
              onClick={() => void ask(p)} title={isDone ? "Bereits geschrieben – noch einmal lesen" : undefined}>
              <span className={`letter${isDone ? " done" : ""}`} aria-hidden="true">{isDone || sent === p.id ? <Check size={18} /> : p.id}</span>
              <span>
                <span className="title">{titleOf(p)}</span>
                <span className="sub">{isDone ? "gelesen · noch einmal?" : p.sub}</span>
              </span>
            </button>
          );
        })}
      </div>
      <p className="sr-only" aria-live="polite">{sent ? `Teil ${sent} wurde im Chat angefragt.` : ""}</p>
      {done.size > 0 && <p className="sr-only">Bereits geschrieben: {[...done].join(", ")}.</p>}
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
