// SPDX-License-Identifier: AGPL-3.0-or-later
import { useEffect, useMemo, useRef, useState } from "react";
import { Compass, Expand, Gauge, Info, MessageCircle, Orbit, RotateCcw, Sparkles, X } from "lucide-react";
import type { ChartOutput, FullChart, Theme } from "../types";
import { connect, requestFullscreen, sendMessage, unpackChart, type HostSnapshot } from "../bridge";
import { SIGN_KEYWORDS, formatDate, glyph } from "../astro";
import { createSky, type Pick, type Quality } from "./scene";

const ROLE: Record<string, string> = {
  Sonne: "Wesenskern", Mond: "Gefühlswelt", Merkur: "Denken und Sprechen", Venus: "Zuneigung und Werte",
  Mars: "Antrieb und Durchsetzung", Jupiter: "Sinn und Wachstum", Saturn: "Verantwortung und Struktur",
  Uranus: "Eigenständigkeit", Neptun: "Vorstellungskraft", Pluto: "Tiefe und Wandlung",
};
const BODIES = ["Sonne", "Mond", "Merkur", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptun", "Pluto"];

export function SkyApp() {
  const [host, setHost] = useState<HostSnapshot>({ output: null, full: null, theme: null, error: false });
  // Eigenes Fenster: die Daten stehen im Adressanker. Nur ohne Anker horcht die Brücke am Chat.
  const [standalone] = useState(() => location.hash.length > 2);
  useEffect(() => {
    if (!standalone) return connect(setHost);
    void unpackChart<{ output: ChartOutput; full: FullChart }>(location.hash.slice(1)).then(data => {
      setHost(data ? { output: data.output, full: data.full, theme: "dark", error: false }
                   : { output: null, full: null, theme: "dark", error: true });
    });
  }, [standalone]); const chart = host.output?.status === "calculated" ? host.output as ChartOutput : null, full = host.full;
  const canvasRef = useRef<HTMLCanvasElement>(null), skyRef = useRef<ReturnType<typeof createSky> | null>(null);
  const [caption, setCaption] = useState<string | null>(null), [pick, setPick] = useState<Pick | null>(null), [aspects, setAspects] = useState(false);
  const [horizon, setHorizon] = useState(true), [note, setNote] = useState(false), [quality, setQuality] = useState<Quality>("hoch");
  const reduced = useMemo(() => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false, []);

  useEffect(() => {
    if (!chart || !full || !canvasRef.current) return; let cancelled = false, sky: ReturnType<typeof createSky> | null = null;
    void document.fonts.ready.then(() => { if (cancelled || !canvasRef.current) return;
      sky = createSky(canvasRef.current, { chart, full }, { onPick: setPick, onCaption: setCaption, onQuality: setQuality }, { reducedMotion: reduced }); skyRef.current = sky;
      if ((window as { __ENKI_PREVIEW__?: boolean }).__ENKI_PREVIEW__) (window as unknown as Record<string, unknown>).__enkiSky = sky;
    }); return () => { cancelled = true; sky?.dispose(); skyRef.current = null; };
  }, [chart, full, reduced]);
  // Im Chat einmalig Vollbild anfragen; im eigenen Fenster füllt die Seite ohnehin alles.
  useEffect(() => { if (!standalone) void requestFullscreen(); }, [standalone]);
  useEffect(() => { skyRef.current?.setAspects(aspects); }, [aspects]); useEffect(() => { skyRef.current?.setHorizon(horizon); }, [horizon]);
  useEffect(() => { const theme: Theme = host.theme ?? "dark"; document.documentElement.dataset.theme = theme; }, [host.theme]);

  if (host.error) return <Message title="Das hat nicht geklappt" text="Die Berechnung konnte nicht abgeschlossen werden. Den Hinweis findest du im Chat." />;
  if (!chart || !full) return <Message title="Kein Horoskop geladen" text="Bitte zuerst ein Geburtshoroskop berechnen lassen, dann die 3D-Ansicht öffnen." />;
  const person = chart.input.name ? `${chart.input.name}s Himmel` : "Dein Himmel";
  const ask = async () => { if (!pick) return; await sendMessage(chart.perspective === "other" && chart.input.name
    ? `Erzähl mir mehr über ${pick.name} in ${pick.sign}${pick.house ? `, Haus ${pick.house}` : ""} bei ${chart.input.name}.`
    : `Erzähl mir mehr über meinen ${pick.name} in ${pick.sign}${pick.house ? `, Haus ${pick.house}` : ""}.`); };

  return <div className={`sky quality-${quality}`}>
    <canvas ref={canvasRef} className="sky-canvas" aria-label={`Fotorealistischer Geburtshimmel: ${person}`} role="img" />
    <header className="sky-head"><div><h1>{person}</h1><p className="sky-meta">{formatDate(chart.input.date)} · {chart.input.time.slice(0, 5)} Uhr · {chart.input.place.split(",")[0]}</p></div>
      <div className="sky-actions">
        <button type="button" className={`sky-btn${aspects ? " on" : ""}`} aria-pressed={aspects} onClick={() => setAspects(v => !v)}><Sparkles aria-hidden="true" />Aspekte</button>
        <button type="button" className={`sky-btn${horizon ? " on" : ""}`} aria-pressed={horizon} onClick={() => setHorizon(v => !v)}><Compass aria-hidden="true" />Horizont</button>
        <label className="sky-select"><Gauge aria-hidden="true" /><span className="sr-only">Qualität</span><select value={quality} onChange={event => { const value = event.target.value as Quality; setQuality(value); skyRef.current?.setQuality(value); }}>
          <option value="hoch">Hoch</option><option value="mittel">Mittel</option><option value="niedrig">Niedrig</option></select></label>
        <label className="sky-select"><Orbit aria-hidden="true" /><span className="sr-only">Himmelskörper heranholen</span><select defaultValue="" onChange={event => { if (event.target.value) skyRef.current?.focus(event.target.value); }}>
          <option value="">Planet wählen</option>{BODIES.map(name => <option key={name}>{name}</option>)}</select></label>
        <button type="button" className="sky-btn" onClick={() => skyRef.current?.reset()}><RotateCcw aria-hidden="true" />Zurück</button>
        <button type="button" className="sky-btn" onClick={() => void requestFullscreen()}><Expand aria-hidden="true" />Vollbild</button>
      </div></header>
    {caption && <p className="sky-caption" role="status">{caption}</p>}
    {pick && <aside className="sky-card" aria-live="polite"><button type="button" className="sky-close" aria-label="Schließen" onClick={() => setPick(null)}><X aria-hidden="true" /></button>
      <span className="sky-role"><span className="glyph" aria-hidden="true">{glyph(pick.name)}</span>{pick.name} · {ROLE[pick.name]}</span><strong className="sky-sign">{pick.sign} {pick.display}</strong>
      <p className="sky-detail">{pick.house ? `Haus ${pick.house}` : "ohne Hauszuordnung"}{pick.retrograde ? " · rückläufig" : ""}{pick.phase !== undefined ? ` · ${(pick.phase * 100).toFixed(0)} % beleuchtet` : ""}
        {SIGN_KEYWORDS[pick.sign] ? ` · ${SIGN_KEYWORDS[pick.sign].join(", ")}` : ""}</p>
      {/* Im eigenen Fenster gibt es keinen Chat, in den Enki antworten könnte. */}
      {!standalone && <button type="button" className="sky-primary" onClick={() => void ask()}><MessageCircle aria-hidden="true" />Mehr dazu von Enki</button>}</aside>}
    <footer className="sky-foot"><button type="button" className="sky-note-btn" onClick={() => setNote(v => !v)} aria-expanded={note}><Info aria-hidden="true" />Hinweise & Bildnachweise</button>
      {note && <div className="sky-note"><p>Die astrologischen Tierkreiszeichen folgen den Jahreszeiten, nicht dem heutigen Sternhimmel.</p>
        <p className="sky-source">Milchstraße: NASA/Goddard SVS · Gaia DR2: ESA/Gaia/DPAC · Planeten: INOVE / Solar System Scope, CC BY 4.0 · Sterne: HYG, CC BY-SA 4.0 · Positionen: Swiss Ephemeris</p></div>}
      <span className="sky-hint"><Orbit aria-hidden="true" />Ziehen zum Blicken · Mausrad oder zwei Finger zum Zoomen · Planet antippen</span></footer>
  </div>;
}

function Message({ title, text }: { title: string; text: string }) { return <div className="sky sky--message"><div className="sky-card sky-card--center"><strong className="sky-sign">{title}</strong><p className="sky-detail">{text}</p></div></div>; }
