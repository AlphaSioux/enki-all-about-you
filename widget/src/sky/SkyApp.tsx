// SPDX-License-Identifier: AGPL-3.0-or-later
import { useEffect, useMemo, useRef, useState } from "react";
import { Compass, Info, MessageCircle, Orbit, Play, RotateCcw, SkipForward, Sparkles, Stars, X } from "lucide-react";
import type { ChartOutput, Theme } from "../types";
import { connect, requestFullscreen, sendMessage, type HostSnapshot } from "../bridge";
import { SIGN_KEYWORDS, formatDate, glyph } from "../astro";
import { createSky, type Pick } from "./scene";

const ROLE: Record<string, string> = {
  Sonne: "Wesenskern", Mond: "Gefühlswelt", Merkur: "Denken und Sprechen", Venus: "Zuneigung und Werte",
  Mars: "Antrieb und Durchsetzung", Jupiter: "Sinn und Wachstum", Saturn: "Verantwortung und Struktur",
  Uranus: "Eigenständigkeit", Neptun: "Vorstellungskraft", Pluto: "Tiefe und Wandlung",
  Mondknoten: "Entwicklungsrichtung", Lilith: "unangepasste Seite", Chiron: "sensible Lernstelle", Pholus: "Nebenpunkt",
};

export function SkyApp() {
  const [host, setHost] = useState<HostSnapshot>({ output: null, full: null, theme: null, error: false });
  useEffect(() => connect(setHost), []);
  const chart = host.output?.status === "calculated" ? (host.output as ChartOutput) : null;
  const full = host.full;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const skyRef = useRef<ReturnType<typeof createSky> | null>(null);
  const [caption, setCaption] = useState<string | null>(null);
  const [pick, setPick] = useState<Pick | null>(null);
  const [showConstellations, setShowConstellations] = useState(true);
  const [showHorizon, setShowHorizon] = useState(true);
  const [flying, setFlying] = useState(false);
  const [note, setNote] = useState(false);
  const [daylight, setDaylight] = useState(false);
  const reduced = useMemo(() => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false, []);

  useEffect(() => {
    if (!chart || !full || !canvasRef.current) return;
    let cancelled = false;
    let sky: ReturnType<typeof createSky> | null = null;
    // Erst wenn die Schriften da sind, werden Beschriftungen scharf gezeichnet.
    void document.fonts.ready.then(() => {
      if (cancelled || !canvasRef.current) return;
      sky = createSky(canvasRef.current, { chart, full }, {
        onPick: value => setPick(value),
        onCaption: value => { setCaption(value); if (value === null) setFlying(false); },
      });
      skyRef.current = sky;
      setDaylight(sky.sunAltitude > 0);
      // Nur in der lokalen Vorschau: Szene zum Prüfen zugänglich machen.
      if ((window as { __ENKI_PREVIEW__?: boolean }).__ENKI_PREVIEW__) (window as unknown as Record<string, unknown>).__enkiSky = sky;
      if (!reduced) { sky.startFlight(); setFlying(true); }
    });
    return () => { cancelled = true; sky?.dispose(); skyRef.current = null; };
  }, [chart, full, reduced]);

  // Eine 3D-Szene braucht Platz: einmalig Vollbild anfragen (der Host darf ablehnen).
  useEffect(() => { void requestFullscreen(); }, []);

  useEffect(() => { skyRef.current?.setConstellations(showConstellations); }, [showConstellations]);
  useEffect(() => { skyRef.current?.setHorizon(showHorizon); }, [showHorizon]);

  useEffect(() => {
    const theme: Theme = host.theme ?? "dark";
    document.documentElement.dataset.theme = theme;
  }, [host.theme]);

  if (host.error) return <Message title="Das hat nicht geklappt" text="Die Berechnung konnte nicht abgeschlossen werden. Den Hinweis findest du im Chat." />;
  if (!chart || !full) return <Message title="Kein Horoskop geladen" text="Bitte zuerst ein Geburtshoroskop berechnen lassen, dann die 3D-Ansicht öffnen." />;

  const person = chart.input.name ? `${chart.input.name}s Himmel` : "Dein Himmel";
  const ask = async () => {
    if (!pick) return;
    await sendMessage(chart.perspective === "other" && chart.input.name
      ? `Erzähl mir mehr über ${pick.name} in ${pick.sign}${pick.house ? `, Haus ${pick.house}` : ""} bei ${chart.input.name}.`
      : `Erzähl mir mehr über meinen ${pick.name} in ${pick.sign}${pick.house ? `, Haus ${pick.house}` : ""}.`);
  };

  return (
    <div className="sky">
      <canvas ref={canvasRef} className="sky-canvas" aria-label={`Dreidimensionale Himmelsansicht: ${person}`} role="img" />

      <header className="sky-head">
        <div>
          <h1>{person}</h1>
          <p className="sky-meta">{formatDate(chart.input.date)} · {chart.input.time.slice(0, 5)} Uhr · {chart.input.place.split(",")[0]}</p>
        </div>
        <div className="sky-actions">
          <button type="button" className={`sky-btn${showConstellations ? " on" : ""}`} aria-pressed={showConstellations}
            onClick={() => setShowConstellations(v => !v)}><Stars aria-hidden="true" />Sternbilder</button>
          <button type="button" className={`sky-btn${showHorizon ? " on" : ""}`} aria-pressed={showHorizon}
            onClick={() => setShowHorizon(v => !v)}><Compass aria-hidden="true" />Horizont</button>
          <button type="button" className="sky-btn" onClick={() => { skyRef.current?.reset(); setFlying(false); }}>
            <RotateCcw aria-hidden="true" />Ansicht zurück</button>
          {flying
            ? <button type="button" className="sky-btn" onClick={() => { skyRef.current?.stopFlight(); setFlying(false); }}><SkipForward aria-hidden="true" />Flug überspringen</button>
            : <button type="button" className="sky-btn" onClick={() => { skyRef.current?.startFlight(); setFlying(true); }}><Play aria-hidden="true" />Flug starten</button>}
        </div>
      </header>

      {caption && <p className="sky-caption" role="status">{caption}</p>}

      {pick && (
        <aside className="sky-card" aria-live="polite">
          <button type="button" className="sky-close" aria-label="Schließen" onClick={() => setPick(null)}><X aria-hidden="true" /></button>
          <span className="sky-role"><span className="glyph" aria-hidden="true">{glyph(pick.name)}</span>{pick.name} · {ROLE[pick.name] ?? "Punkt im Horoskop"}</span>
          <strong className="sky-sign">{pick.sign} {pick.display}</strong>
          <p className="sky-detail">
            {pick.house ? `Haus ${pick.house}` : "ohne Hauszuordnung"}{pick.retrograde ? " · rückläufig" : ""}
            {SIGN_KEYWORDS[pick.sign] ? ` · ${SIGN_KEYWORDS[pick.sign].join(", ")}` : ""}
          </p>
          <button type="button" className="sky-primary" onClick={() => void ask()}><MessageCircle aria-hidden="true" />Mehr dazu von Enki</button>
        </aside>
      )}

      <footer className="sky-foot">
        <button type="button" className="sky-note-btn" onClick={() => setNote(v => !v)} aria-expanded={note}>
          <Info aria-hidden="true" />Zeichen und Sternbilder
        </button>
        {note && (
          <div className="sky-note">
            <p><strong>Warum passt beides nicht zusammen?</strong> Die Tierkreiszeichen der Astrologie folgen den Jahreszeiten, nicht den Sternbildern.
              Weil die Erdachse langsam kreist, haben sich beide seit der Antike um etwa 24° gegeneinander verschoben.</p>
            <p>Deshalb steht deine Sonne astrologisch in {chart.planets.Sonne?.sign}, am echten Himmel aber vor einem anderen Sternbild.
              Der goldene Ring zeigt die Zeichen, die blauen Linien die echten Sternbilder.</p>
            <p className="sky-source">Sterne: HYG-Datenbank (CC BY-SA 4.0) · Sternbildlinien: d3-celestial (BSD-3) · Positionen: Swiss Ephemeris</p>
          </div>
        )}
        <span className="sky-hint"><Orbit aria-hidden="true" />Ziehen zum Drehen · Mausrad oder zwei Finger zum Zoomen · Planet antippen</span>
      </footer>

      {daylight && (
        <p className="sky-day"><Sparkles aria-hidden="true" />Zur Geburtszeit war es Tag. Die Sterne sind hier trotzdem sichtbar, damit du den ganzen Himmel siehst.</p>
      )}
    </div>
  );
}

function Message({ title, text }: { title: string; text: string }) {
  return (
    <div className="sky sky--message">
      <div className="sky-card sky-card--center">
        <strong className="sky-sign">{title}</strong>
        <p className="sky-detail">{text}</p>
      </div>
    </div>
  );
}
