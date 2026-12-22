// SPDX-License-Identifier: AGPL-3.0-or-later
// Variante A: kompakte Karte im Chat, ausführliche Ansicht im Vollbild (Rad links, Reiter rechts).
import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { AlertTriangle, ArrowRight, CalendarDays, Clock, MapPin, Maximize2, Minimize2, Pencil, Pointer, RotateCcw, X } from "lucide-react";
import type { Aspect, ChartOutput, FullChart } from "../types";
import { SIGN_KEYWORDS, formatDate, glyph, wheelData } from "../astro";
import { BODY_THEMES, ascendantNearCusp, aspectsOf, formatOrb } from "../insights";
import { Highlights, Positions } from "./Panels";
import { positionText } from "../texts";
import { loadWidgetState, requestFullscreen, requestInline, saveWidgetState, sendMessage, type DisplayMode } from "../bridge";
import { Wheel, WheelLegend } from "./Wheel";
import type { WheelIntro } from "./WheelFx";
import { Balance, BigThree, Chapters, Descendant, Footer, Hero, nextPart, partTitle, shortPlace } from "./Sections";

/* ── Gemeinsame Hilfen ── */

/** Kurzer Schlüssel pro Horoskop, ohne Klartextdaten. */
function chartHash(chart: ChartOutput) {
  let h = 5381;
  for (const ch of `${chart.input.utc}|${chart.input.place}`) h = ((h << 5) + h + ch.charCodeAt(0)) >>> 0;
  return h.toString(36);
}

type IntroSeen = Partial<Record<"card" | "full", boolean>>;

/** Die große Einspielung des Rads läuft pro Horoskop und Ansicht einmal, danach leuchtet das Rad nur auf.
    Als gesehen gilt sie erst, wenn sie sichtbar begonnen hat (Rückmeldung des Rads). */
function useIntro(chart: ChartOutput, view: "card" | "full", first: WheelIntro): [WheelIntro, () => void] {
  const key = `intro-${chartHash(chart)}`;
  const [intro] = useState<WheelIntro>(() => loadWidgetState<IntroSeen>(key)?.[view] ? "glow" : first);
  const markSeen = useCallback(() => {
    const seen = loadWidgetState<IntroSeen>(key) ?? {};
    if (!seen[view]) saveWidgetState(key, { ...seen, [view]: true });
  }, [key, view]);
  return [intro, markSeen];
}

const LONG_DATE = new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** Widmung in der Mitte des Rads: Geburtstag, Uhrzeit und Ort (nur der Ortsname, ohne Land). */
function dedication({ input }: ChartOutput): [string, string] {
  const born = new Date(`${input.date}T00:00:00Z`);
  const day = Number.isNaN(born.getTime()) ? formatDate(input.date) : LONG_DATE.format(born);
  return [day, `${input.time_quality === "approximate" ? "ca. " : ""}${input.time.slice(0, 5)} · ${shortPlace(input.place).split(",")[0]}`];
}

/** Merkt sich pro Horoskop, welche Kapitel schon angefragt wurden (ohne Klartextdaten im Schlüssel). */
function useAsked(chart: ChartOutput) {
  const key = useMemo(() => `asked-${chartHash(chart)}`, [chart]);
  const [asked, setAsked] = useState<string[]>(() => loadWidgetState<string[]>(key) ?? []);
  const mark = useCallback((id: string) => {
    setAsked(prev => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      saveWidgetState(key, next);
      return next;
    });
  }, [key]);
  return { asked, mark };
}

function useMedia(query: string) {
  const [match, setMatch] = useState(() => window.matchMedia?.(query).matches ?? false);
  useEffect(() => {
    const m = window.matchMedia?.(query);
    if (!m) return;
    const on = () => setMatch(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, [query]);
  return match;
}

function wheelLabel(chart: ChartOutput) {
  const ac = chart.axes.AC, mc = chart.axes.MC;
  const planets = Object.entries(chart.planets).slice(0, 10)
    .map(([n, p]) => `${n} ${p.sign} ${p.display}, Haus ${p.house}${p.retrograde ? ", rückläufig" : ""}`);
  return `Aszendent ${ac.sign} ${ac.display}, MC ${mc.sign} ${mc.display}. ${planets.join("; ")}.`;
}

function NextButton({ chart, asked, onAsk, className = "primary" }: {
  chart: ChartOutput; asked: string[]; onAsk: (id: string) => void; className?: string;
}) {
  const part = nextPart(asked);
  if (!part) return null;
  const title = partTitle(part, chart.perspective, chart.input.name);
  return (
    <button type="button" className={className} onClick={() => { onAsk(part.id); void sendMessage(`Schreib bitte Teil ${part.id} · ${title}.`); }}>
      Weiter mit Teil {part.id} · {title}<ArrowRight aria-hidden="true" />
    </button>
  );
}

function ChangeData() {
  return (
    <button type="button" className="text-btn" onClick={() => void sendMessage("Ich möchte die Geburtsdaten ändern.")}>
      <Pencil aria-hidden="true" />Daten ändern
    </button>
  );
}

function Meta({ chart }: { chart: ChartOutput }) {
  const { input } = chart;
  return (
    <div className="meta">
      <span><CalendarDays aria-hidden="true" />{formatDate(input.date)}</span>
      <span><Clock aria-hidden="true" />{input.time_quality === "approximate" ? "ca. " : ""}{input.time.slice(0, 5)} Uhr</span>
      <span><MapPin aria-hidden="true" />{shortPlace(input.place)}</span>
    </div>
  );
}

/* ── Genauigkeit und Auffälligkeiten ── */

export function AccuracyNote({ chart, full, short = false }: { chart: ChartOutput; full: FullChart | null; short?: boolean }) {
  const w = ascendantNearCusp(chart, full);
  if (!w) return null;
  const self = chart.perspective === "self";
  return (
    <aside className={`accuracy${short ? " short" : ""}`} role="note">
      <AlertTriangle aria-hidden="true" />
      <div>
        <strong>Uhrzeit prüfen</strong>
        {short ? (
          <p>Aszendent {w.display} {w.sign}, nah an {w.neighbor}.</p>
        ) : (
          <p>
            Der Aszendent steht bei {w.display} {w.sign}, nah an der Grenze zu {w.neighbor}. Schon wenige Minuten
            Unterschied in der Geburtszeit können das Zeichen wechseln.{" "}
            {w.approximate ? "Die Zeit ist als ungefähr angegeben, " : ""}
            {self ? "prüfe sie, falls du unsicher bist" : "prüft sie, falls ihr unsicher seid"} – etwa in der Geburtsurkunde.
          </p>
        )}
      </div>
    </aside>
  );
}

/* ── Planetenfeld ── */

function PlanetDetails({ chart, name, aspects, explain = false }: { chart: ChartOutput; name: string; aspects: Aspect[]; explain?: boolean }) {
  const p = chart.planets[name] ?? chart.axes[name];
  if (!p) return null;
  const house = "house" in p ? p.house : null;
  const retro = "retrograde" in p && p.retrograde;
  const links = aspectsOf(name, aspects).slice(0, 4);
  return (
    <div className="planet-details">
      <div className="pd-head">
        <span className="pd-medal glyph" aria-hidden="true">{glyph(name)}</span>
        <div>
          <strong className="pd-name">{name} in {p.sign}</strong>
          <span className="pos">{p.display}{house ? ` · Haus ${house}` : ""}{retro ? " · rückläufig" : ""}</span>
        </div>
      </div>
      {explain
        ? <p className="pd-explain">{positionText(name, p.sign, house ?? null, retro || null, chart.perspective)}</p>
        : BODY_THEMES[name] && <p className="small"><span className="muted">Steht für </span>{BODY_THEMES[name]}.</p>}
      {SIGN_KEYWORDS[p.sign] && (
        <div className="keywords">{SIGN_KEYWORDS[p.sign].map(k => <span key={k} className="chip">{k}</span>)}</div>
      )}
      {links.length > 0 && (
        <ul className="pd-aspects">
          {links.map(l => (
            <li key={l.other + l.aspect}><span className={`dot ${aspectTone(l.aspect)}`} aria-hidden="true" />{l.aspect} {l.other}<span className="muted"> · Orb {formatOrb(l.orb)}</span></li>
          ))}
        </ul>
      )}
    </div>
  );
}

const aspectTone = (a: string) => (a === "Trigon" || a === "Sextil" ? "harmonic" : a === "Quadrat" || a === "Opposition" ? "tense" : "neutral");

function PlanetSheet({ chart, name, aspects, onClose }: { chart: ChartOutput; name: string; aspects: Aspect[]; onClose: () => void }) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <>
      <div className="sheet-backdrop" onClick={onClose} aria-hidden="true" />
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <span className="sheet-grip" aria-hidden="true" />
        <span id={titleId} className="sr-only">{name}</span>
        <button ref={closeRef} type="button" className="sheet-close" onClick={onClose} aria-label="Schließen"><X aria-hidden="true" /></button>
        <PlanetDetails chart={chart} name={name} aspects={aspects} explain />
      </div>
    </>
  );
}

/* ── Chat-Karte ── */

export function CompactCard({ chart, full, onExpand }: { chart: ChartOutput; full: FullChart | null; onExpand: () => void }) {
  const data = useMemo(() => wheelData(chart, full), [chart, full]);
  const aspects = full?.aspects ?? chart.aspects;
  const self = chart.perspective === "self";
  const [intro, introSeen] = useIntro(chart, "card", "short");
  return (
    <main className="enki" data-mode="inline">
      <Hero />
      <section className="card compact rise" aria-labelledby="cc-h">
        <button type="button" className="compact-wheel" onClick={onExpand} aria-label="Ganzes Horoskop öffnen">
          <Wheel data={data} aspects={aspects} label={wheelLabel(chart)} intro={intro} onIntroStart={introSeen} />
        </button>
        <div className="compact-body">
          <span className="kicker">{self ? "Dein Geburtshoroskop" : "Geburtshoroskop"}</span>
          <h1 id="cc-h">{chart.input.name || (self ? "Dein Horoskop" : "Horoskop")}</h1>
          <Meta chart={chart} />
          <AccuracyNote chart={chart} full={full} short />
        </div>
        {/* Schlank (Variante 2): Die großen Drei und die Kapitelwahl stehen im ChatGPT-Text bzw. im Vollbild. */}
        <div className="compact-actions">
          <button type="button" className="primary" onClick={onExpand}><Maximize2 aria-hidden="true" />Ganzes Horoskop öffnen</button>
        </div>
      </section>
    </main>
  );
}

/* ── Vollbild ── */

const TABS = [
  { id: "overview", label: "Überblick" },
  { id: "balance", label: "Balance" },
  { id: "positions", label: "Positionen" },
  { id: "chapters", label: "Kapitel" },
] as const;
type TabId = (typeof TABS)[number]["id"];

export function FullView({ chart, full, mode, onCollapse }: {
  chart: ChartOutput; full: FullChart | null; mode: DisplayMode | "expanded"; onCollapse: () => void;
}) {
  const data = useMemo(() => wheelData(chart, full), [chart, full]);
  const aspects = full?.aspects ?? chart.aspects;
  const { asked, mark } = useAsked(chart);
  const [intro, introSeen] = useIntro(chart, "full", "full");
  const [replay, setReplay] = useState(0);
  // Steht das Rad, leuchtet der Tipp-Hinweis einmal auf und ein Planet pulsiert.
  const [ready, setReady] = useState(false);
  const onReady = useCallback(() => setReady(true), []);
  const [tab, setTab] = useState<TabId>(() => loadWidgetState<TabId>("tab") ?? "overview");
  // Eine gemeinsame Auswahl für Rad und Positionen: Was im Rad gedrückt wird, klappt die Zeile auf und umgekehrt.
  const [selected, setSelected] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);
  const wide = useMedia("(min-width: 860px)");
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const self = chart.perspective === "self";

  const choose = (id: TabId) => { setTab(id); saveWidgetState("tab", id); };
  const onTabKey = (e: ReactKeyboardEvent, i: number) => {
    const dir = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    const next = (i + dir + TABS.length) % TABS.length;
    choose(TABS[next].id);
    tabRefs.current[next]?.focus();
  };
  const active = selected;
  const closeSheet = useCallback(() => { setSheet(false); setSelected(null); }, []);
  const pick = (name: string) => {
    // Desktop: Der Reiter „Positionen“ öffnet sich mit der passenden Zeile. Handy: Karte von unten mit Deutung.
    if (wide) {
      if (selected === name) { setSelected(null); return; }
      setSelected(name);
      if (tab !== "positions") choose("positions");
      return;
    }
    setSelected(name);
    setSheet(true);
  };

  return (
    <main className="enki" data-mode={mode === "expanded" ? "expanded" : "fullscreen"}>
      <Hero />
      <header className="fv-head rise">
        <div className="person">
          <span className="kicker">{self ? "Dein Geburtshoroskop" : "Geburtshoroskop"}</span>
          <h1>{chart.input.name || (self ? "Dein Horoskop" : "Horoskop")}</h1>
          <Meta chart={chart} />
        </div>
        <div className="fv-head-actions">
          <ChangeData />
          <button type="button" className="icon-btn" onClick={onCollapse}><Minimize2 aria-hidden="true" />Zurück zum Chat</button>
        </div>
      </header>

      <div className="fv">
        <aside className="fv-wheel" aria-label="Horoskop-Rad">
          <div className="card wheel-card">
            <button type="button" className="icon-btn wheel-replay" onClick={() => { setReady(false); setReplay(n => n + 1); }} aria-label="Animation nochmal abspielen">
              <RotateCcw aria-hidden="true" />Nochmal
            </button>
            <Wheel key={replay} data={data} aspects={aspects} label={wheelLabel(chart)} active={active}
              onPick={pick} intro={replay ? "full" : intro} skippable dedication={dedication(chart)} onIntroStart={introSeen} beckon onReady={onReady} />
            <WheelLegend />
            {wide && (
              <div className="planet-panel" aria-live="polite">
                {active ? <PlanetDetails chart={chart} name={active} aspects={aspects} />
                  : <p className={`small muted${ready ? " is-ready" : ""}`}><Pointer aria-hidden="true" />Drücke auf einen Planeten: Zeichen, Haus und seine Aspekte erscheinen hier.</p>}
              </div>
            )}
            {!wide && <p className={`wheel-hint${ready ? " is-ready" : ""}`}><Pointer aria-hidden="true" />Tippe auf einen Planeten für Details.</p>}
          </div>
        </aside>

        <div className="fv-main">
          <div className="tabs" role="tablist" aria-label="Bereiche">
            {TABS.map((t, i) => (
              <button key={t.id} ref={el => { tabRefs.current[i] = el; }} type="button" role="tab" id={`tab-${t.id}`}
                aria-selected={tab === t.id} aria-controls={`panel-${t.id}`} tabIndex={tab === t.id ? 0 : -1}
                className="tab" onClick={() => choose(t.id)} onKeyDown={e => onTabKey(e, i)}>
                {t.label}
              </button>
            ))}
          </div>

          <div className="tab-panel" role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} key={tab}>
            {tab === "overview" && (
              <>
                <AccuracyNote chart={chart} full={full} />
                <Highlights chart={chart} aspects={aspects} onChapters={() => { choose("chapters"); tabRefs.current[0]?.parentElement?.scrollIntoView({ block: "start" }); }} />
                <BigThree chart={chart} />
                <Descendant chart={chart} />
                <div className="next-row"><NextButton chart={chart} asked={asked} onAsk={mark} className="primary invite" /></div>
              </>
            )}
            {tab === "balance" && <Balance chart={chart} />}
            {tab === "positions" && <Positions chart={chart} open={selected} onToggle={setSelected} />}
            {tab === "chapters" && (
              <section className="card">
                <Chapters perspective={chart.perspective} name={chart.input.name} written={asked} onAsk={mark} />
              </section>
            )}
          </div>
        </div>
      </div>
      <Footer chart={chart} />
      {!wide && sheet && selected && <PlanetSheet chart={chart} name={selected} aspects={aspects} onClose={closeSheet} />}
    </main>
  );
}

/** Schaltet zwischen Chat-Karte und Vollbild. Bestätigt der Host das Vollbild nicht, öffnet sich die Ansicht im Chat. */
export function ChartScreen({ chart, full, mode }: { chart: ChartOutput; full: FullChart | null; mode: DisplayMode | null }) {
  const [expanded, setExpanded] = useState(false);
  // Meldet der Host das Vollbild verspätet, übernimmt es; danach geht es zurück zur Karte.
  useEffect(() => { if (mode === "fullscreen") setExpanded(false); }, [mode]);
  if (mode === "fullscreen") return <FullView chart={chart} full={full} mode="fullscreen" onCollapse={() => void requestInline()} />;
  if (expanded) return <FullView chart={chart} full={full} mode="expanded" onCollapse={() => { setExpanded(false); window.scrollTo(0, 0); }} />;
  const expand = async () => {
    const ok = await requestFullscreen();
    if (!ok) setExpanded(true);
  };
  return <CompactCard chart={chart} full={full} onExpand={() => void expand()} />;
}
