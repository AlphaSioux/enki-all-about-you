// SPDX-License-Identifier: AGPL-3.0-or-later
// Horoskop-Rad: AC links, Tierkreis gegen den Uhrzeigersinn, Aspekte im Inneren.
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import type { Aspect } from "../types";
import { MAIN_PLANETS, SIGNS, SIGN_GLYPHS, glyph, type WheelData } from "../astro";
import { INTRO, WheelFx, at, igniteAt, type WheelIntro } from "./WheelFx";

const C = 200;
const R = { outer: 192, sign: 162, planet: 140, tick: 158, houseNum: 97, aspect: 84 };
const ON_WHEEL = ["Sonne", "Mond", "Merkur", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptun", "Pluto", "Mondknoten", "Chiron", "Lilith"];

const ASPECT_STYLE: Record<string, { color: string; dash?: string }> = {
  Trigon: { color: "var(--aspect-harmonic)" },
  Sextil: { color: "var(--aspect-harmonic)", dash: "5 3" },
  Quadrat: { color: "var(--aspect-tense)" },
  Opposition: { color: "var(--aspect-tense)", dash: "5 3" },
  Quinkunx: { color: "var(--aspect-neutral)", dash: "1.5 3" },
};

const norm = (a: number) => ((a % 360) + 360) % 360;
const reducedMotion = () => typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

interface WheelProps {
  data: WheelData;
  aspects: Aspect[];
  label: string;
  /** Hervorgehobener Faktor (Überfahren, Fokus oder Antippen). */
  active?: string | null;
  onActive?: (name: string | null) => void;
  onPick?: (name: string) => void;
  /** Einspielung beim Erscheinen: groß, im Zeitraffer, nur Aufleuchten oder keine. */
  intro?: WheelIntro;
  /** Widmung in der Mitte, nur bei der großen Einspielung. */
  dedication?: readonly [string, string];
  /** Antippen während der Einspielung springt ans Ende. */
  skippable?: boolean;
  /** Nach der Einspielung pulsiert ein Planet einmal sanft: Zeichen, dass man dort drücken kann. */
  beckon?: boolean;
  /** Meldet, sobald das Rad fertig steht. */
  onReady?: () => void;
  /** Meldet, sobald die Einspielung sichtbar beginnt: erst dann gilt sie als gesehen. */
  onIntroStart?: () => void;
}

export function Wheel({ data, aspects, label, active = null, onActive, onPick, intro = "none", dedication, skippable = false, onIntroStart, beckon = false, onReady }: WheelProps) {
  const interactive = Boolean(onActive || onPick);
  // Bei reduzierter Bewegung steht das Rad sofort; der Modus bleibt für die Lebensdauer des Rads fest.
  const [mode] = useState<WheelIntro>(() => reducedMotion() ? "none" : intro);
  const [done, setDone] = useState(mode === "none");
  // Die Einspielung wartet, bis das Rad zu sehen ist: Im Vollbild liegt es anfangs oft unter dem Banner.
  const [visible, setVisible] = useState(false);
  const stage = useRef<HTMLSpanElement>(null);
  const onStart = useRef(onIntroStart);
  useEffect(() => { onStart.current = onIntroStart; });
  useEffect(() => {
    if (mode === "none") return;
    const begin = () => { setVisible(true); onStart.current?.(); };
    const node = stage.current;
    if (!node || typeof IntersectionObserver === "undefined") { begin(); return; }
    const io = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting && e.intersectionRatio >= 0.3)) { io.disconnect(); begin(); }
    }, { threshold: [0, 0.3, 0.6] });
    io.observe(node);
    return () => io.disconnect();
  }, [mode]);
  const playing = !done && mode !== "glow";
  // Antippen springt ans Ende, aber weich: Das fertige Rad blendet in 300 ms auf statt hart zu schneiden.
  const [landed, setLanded] = useState(false);
  const ready = useRef(onReady);
  useEffect(() => { ready.current = onReady; });
  useEffect(() => { if (done) ready.current?.(); }, [done]);
  const skip = (e: MouseEvent) => { e.stopPropagation(); e.preventDefault(); setLanded(true); setDone(true); };

  const angle = (lon: number) => (180 + lon - data.ac) * Math.PI / 180;
  const pt = (lon: number, r: number) => [C + r * Math.cos(angle(lon)), C - r * Math.sin(angle(lon))] as const;
  const f = (n: number) => n.toFixed(2);
  /** Zündmoment für eine ekliptikale Länge: wann der Funke sie auf seinem Umlauf erreicht. */
  const ignite = (lon: number) => at(igniteAt(lon - data.ac));

  const sector = (i: number) => {
    const [a1, b1] = pt(i * 30, R.outer), [a2, b2] = pt(i * 30 + 30, R.outer);
    const [c1, d1] = pt(i * 30 + 30, R.sign), [c2, d2] = pt(i * 30, R.sign);
    // Gegen den Uhrzeigersinn auf dem Bildschirm = sweep-flag 0.
    return `M${f(a1)} ${f(b1)} A${R.outer} ${R.outer} 0 0 0 ${f(a2)} ${f(b2)} L${f(c1)} ${f(d1)} A${R.sign} ${R.sign} 0 0 1 ${f(c2)} ${f(d2)}Z`;
  };

  const bodies = data.bodies.filter(b => ON_WHEEL.includes(b.name)).sort((a, b) => norm(a.lon - data.ac) - norm(b.lon - data.ac));
  const placed = spread(bodies.map(b => norm(b.lon - data.ac)), 8.5).map(a => norm(a + data.ac));
  const position: Record<string, number> = Object.fromEntries(data.bodies.map(b => [b.name, b.lon]));
  position.AC = data.ac;
  position.MC = data.mc;

  // Linien nur zwischen Hauptplaneten und AC/MC, wie im klassischen Radix; Nebenpunkte stehen in der Tabelle.
  const lineable = new Set([...MAIN_PLANETS, "AC", "MC"]);
  const lines = aspects.filter(a => ASPECT_STYLE[a.aspect] && lineable.has(a.a) && lineable.has(a.b)
    && position[a.a] !== undefined && position[a.b] !== undefined);
  // Beim Hervorheben: beteiligte Linien und Partner bleiben hell, der Rest tritt zurück.
  const partners = new Set(active ? lines.filter(a => a.a === active || a.b === active).flatMap(a => [a.a, a.b]) : []);
  const axes = [
    { lon: data.ac, label: "AC" }, { lon: data.ac + 180, label: "DC" },
    { lon: data.mc, label: "MC" }, { lon: data.mc + 180, label: "IC" },
  ];
  const introClass = done ? (landed ? " intro-land" : "") : mode === "glow" ? " intro-glow" : ` intro intro-${mode}`;
  const aspectStep = Math.min(40, 500 / Math.max(1, lines.length));

  return (
    <span ref={stage} className={`wheel-stage${!done && !visible ? " is-waiting" : ""}`} onClickCapture={skippable && playing ? skip : undefined}>
      <svg className={`wheel${active ? " has-active" : ""}${introClass}`} viewBox="-24 -24 448 448" role="img" aria-labelledby="wheel-title wheel-desc">
        <title id="wheel-title">Horoskop-Rad</title>
        <desc id="wheel-desc">{label}</desc>
        <defs>
          {/* Relief mit Licht von oben: Ring erhaben, Innenkreis vertieft, Planeten als Medaillons. */}
          <radialGradient id="enki-ring" cx={C} cy={C} r={R.outer} gradientUnits="userSpaceOnUse">
            <stop offset={R.sign / R.outer} style={{ stopColor: "var(--wheel-raise-dark)" }} />
            <stop offset={(R.sign + 8) / R.outer} style={{ stopColor: "var(--wheel-raise-light)" }} />
            <stop offset={(R.outer - 8) / R.outer} style={{ stopColor: "transparent" }} />
            <stop offset="1" style={{ stopColor: "var(--wheel-raise-dark)" }} />
          </radialGradient>
          <linearGradient id="enki-rim-raised" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: "var(--accent-strong)" }} />
            <stop offset="1" style={{ stopColor: "var(--wheel-raise-dark)" }} />
          </linearGradient>
          <linearGradient id="enki-rim-recessed" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: "var(--wheel-raise-dark)" }} />
            <stop offset="1" style={{ stopColor: "var(--wheel-raise-light)" }} />
          </linearGradient>
          <radialGradient id="enki-well" cx={C} cy={C - 10} r={R.aspect + 10} gradientUnits="userSpaceOnUse">
            <stop offset="0.55" style={{ stopColor: "transparent" }} />
            <stop offset="1" style={{ stopColor: "var(--wheel-well)" }} />
          </radialGradient>
          <radialGradient id="enki-medal" cx="0.38" cy="0.3" r="0.75">
            <stop offset="0" style={{ stopColor: "var(--medal-top)" }} />
            <stop offset="1" style={{ stopColor: "var(--medal-bottom)" }} />
          </radialGradient>
          <radialGradient id="enki-sun">
            <stop offset="0.5" style={{ stopColor: "var(--sun-ray)", stopOpacity: 0.4 }} />
            <stop offset="1" style={{ stopColor: "var(--sun-ray)", stopOpacity: 0 }} />
          </radialGradient>
          <filter id="enki-lift" x="-40%" y="-40%" width="180%" height="180%">
            <feDropShadow dx="0" dy="1.6" stdDeviation="1.6" style={{ floodColor: "var(--shadow-color)" }} />
          </filter>
          <filter id="enki-ring-shadow" x="-10%" y="-10%" width="120%" height="125%">
            <feDropShadow dx="0" dy="5" stdDeviation="6" style={{ floodColor: "var(--shadow-color)" }} floodOpacity="0.55" />
          </filter>
        </defs>
        <circle cx={C} cy={C} r={R.outer} fill="var(--card-bottom)" filter="url(#enki-ring-shadow)" />
        <g className="zodiac">
          <circle className="ring-part" cx={C} cy={C} r={R.outer} fill="none" stroke="var(--wheel-line)" strokeWidth="1.2" />
          {SIGNS.map((s, i) => (
            <g key={s} style={ignite(i * 30 + 15)}>
              <path className="sector" d={sector(i)} fill={i % 2 ? "var(--wheel-sector-b)" : "var(--wheel-sector-a)"} stroke="var(--wheel-soft)" strokeWidth="1" />
              <text className="sign" {...xy(pt(i * 30 + 15, (R.outer + R.sign) / 2))} fontSize="17" fill="var(--accent)" textAnchor="middle" dominantBaseline="central">{SIGN_GLYPHS[i]}</text>
            </g>
          ))}
          <path className="ring-part" d={`M${C - R.outer} ${C}a${R.outer} ${R.outer} 0 1 0 ${2 * R.outer} 0a${R.outer} ${R.outer} 0 1 0 ${-2 * R.outer} 0Z M${C - R.sign} ${C}a${R.sign} ${R.sign} 0 1 1 ${2 * R.sign} 0a${R.sign} ${R.sign} 0 1 1 ${-2 * R.sign} 0Z`}
            fill="url(#enki-ring)" fillRule="evenodd" pointerEvents="none" />
          <circle className="ring-part" cx={C} cy={C} r={R.outer} fill="none" stroke="url(#enki-rim-raised)" strokeWidth="1.6" />
          <circle className="ring-part" cx={C} cy={C} r={R.sign} fill="none" stroke="var(--wheel-line)" strokeWidth="1" />
          {Array.from({ length: 72 }, (_, k) => {
            const lon = k * 5, len = k % 2 ? 3 : 6;
            const [x1, y1] = pt(lon, R.sign), [x2, y2] = pt(lon, R.sign - len);
            return <line key={k} className="tick" style={ignite(lon)} x1={f(x1)} y1={f(y1)} x2={f(x2)} y2={f(y2)} stroke="var(--wheel-line)" strokeWidth="0.8" />;
          })}
        </g>

        <g className="houses">
          <circle cx={C} cy={C} r={R.aspect} fill="url(#enki-well)" stroke="url(#enki-rim-recessed)" strokeWidth="1.6" />
          {data.cusps.map((lon, i) => {
            // Von außen nach innen: so zeichnet die Einspielung die Spitze vom Ring her ein.
            const [x1, y1] = pt(lon, R.sign), [x2, y2] = pt(lon, R.aspect);
            const next = data.cusps[(i + 1) % 12];
            const mid = lon + norm(next - lon) / 2;
            return (
              <g key={i} style={ignite(lon)}>
                <line className="cusp" x1={f(x1)} y1={f(y1)} x2={f(x2)} y2={f(y2)} pathLength={1} stroke="var(--wheel-soft)" strokeWidth="1" />
                <text className="house-num" {...xy(pt(mid, R.houseNum))} fontSize="10" textAnchor="middle" dominantBaseline="central">{i + 1}</text>
              </g>
            );
          })}
          {axes.map(({ lon, label }) => {
            const [x1, y1] = pt(lon, R.aspect), [x2, y2] = pt(lon, R.outer + 6), [lx, ly] = pt(lon, R.outer + 16);
            return (
              <g key={label} className="axis" style={at(label === "AC" || label === "DC" ? INTRO.close : INTRO.close + 120)}>
                <line x1={f(x1)} y1={f(y1)} x2={f(x2)} y2={f(y2)} pathLength={1} stroke="var(--accent)" strokeWidth={label === "AC" || label === "MC" ? 1.8 : 1} />
                <text className="label" x={f(lx)} y={f(ly)} fontSize="11" fill="var(--accent)" textAnchor="middle" dominantBaseline="central">{label}</text>
              </g>
            );
          })}
        </g>

        <g className="aspects">
          {lines.map((a, i) => {
            const [x1, y1] = pt(position[a.a], R.aspect), [x2, y2] = pt(position[a.b], R.aspect);
            const style = ASPECT_STYLE[a.aspect];
            const width = Math.max(0.7, Math.min(1.8, 1.9 - a.orb_deg * 0.2));
            // pathLength=1 macht alle Linien gleich lang: so zeichnen sie sich im Stylesheet
            // gleichmäßig nach, unabhängig davon, wie weit die Planeten auseinanderstehen.
            const on = active !== null && (a.a === active || a.b === active);
            return <line key={i} className={on ? "on" : undefined} x1={f(x1)} y1={f(y1)} x2={f(x2)} y2={f(y2)} stroke={style.color} strokeWidth={width}
              strokeDasharray={style.dash} pathLength={style.dash ? undefined : 1} strokeLinecap="round" opacity="0.85"
              style={at(INTRO.aspects + Math.round(i * aspectStep))} />;
          })}
        </g>

        <g className="planets">
          {bodies.map((b, i) => {
            const [tx1, ty1] = pt(b.lon, R.sign), [tx2, ty2] = pt(b.lon, R.tick - 4);
            const [gx, gy] = pt(placed[i], R.planet);
            const minor = !MAIN_PLANETS.includes(b.name);
            return (
              <g key={b.name} className={`planet${b.name === active ? " is-active" : partners.has(b.name) ? " is-partner" : ""}`}
                style={ignite(placed[i])}
                {...(interactive ? {
                  role: "button", tabIndex: 0,
                  "aria-label": `${b.name}${b.retrograde ? ", rückläufig" : ""} – Details zeigen`,
                  onMouseEnter: () => onActive?.(b.name), onMouseLeave: () => onActive?.(null),
                  onFocus: () => onActive?.(b.name), onBlur: () => onActive?.(null),
                  onClick: () => onPick?.(b.name),
                  onKeyDown: (e: KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPick?.(b.name); } },
                } : {})}>
                {/* Unsichtbare, größere Trefferfläche (≈ 44 px auf dem Telefon). */}
                {interactive && <circle className="hit" cx={f(gx)} cy={f(gy)} r="17" fill="transparent" />}
                {beckon && done && interactive && b.name === "Sonne" && <circle className="beckon" cx={f(gx)} cy={f(gy)} r="16" aria-hidden="true" />}
                <line x1={f(tx1)} y1={f(ty1)} x2={f(tx2)} y2={f(ty2)} stroke="var(--accent)" strokeWidth="1.4" />
                {/* Der unsichtbare Kreis legt die Mitte des Aufblühens auf das Medaillon. */}
                <g className="pop">
                  <circle cx={f(gx)} cy={f(gy)} r="18" fill="none" />
                  {b.name === "Sonne" && (
                    <g className="sun-rays" stroke="var(--sun-ray)" strokeWidth="1.3" strokeLinecap="round" opacity="0.7">
                      <circle cx={f(gx)} cy={f(gy)} r="18" fill="url(#enki-sun)" stroke="none" />
                      {Array.from({ length: 12 }, (_, k) => {
                        const a = k * Math.PI / 6, r2 = k % 2 ? 15.8 : 17.6;
                        return <line key={k} x1={f(gx + 13.6 * Math.cos(a))} y1={f(gy + 13.6 * Math.sin(a))} x2={f(gx + r2 * Math.cos(a))} y2={f(gy + r2 * Math.sin(a))} />;
                      })}
                    </g>
                  )}
                  {b.name === "Mond" && (
                    <g className="moon-halo" fill="none" stroke="var(--moon-silver)">
                      <circle cx={f(gx)} cy={f(gy)} r="15.6" strokeWidth="3" opacity="0.16" />
                      <circle cx={f(gx)} cy={f(gy)} r="13.6" strokeWidth="1" opacity="0.8" />
                    </g>
                  )}
                  <circle cx={f(gx)} cy={f(gy)} r={minor ? 9.5 : 11.5} fill="url(#enki-medal)" stroke="var(--hairline)" strokeWidth="1" filter="url(#enki-lift)" />
                  <text x={f(gx)} y={f(gy)} fontSize={minor ? 12 : 15} fill={minor ? "var(--text-muted)" : "var(--text)"} textAnchor="middle" dominantBaseline="central">{glyph(b.name)}</text>
                </g>
                {b.retrograde && <text className="label" x={f(gx + 10)} y={f(gy - 8)} fontSize="8" fill="var(--aspect-tense)">R</text>}
              </g>
            );
          })}
        </g>
      </svg>
      {!done && mode !== "none" && (
        <WheelFx mode={mode} mc={norm(data.mc - data.ac)} dedication={mode === "full" ? dedication : undefined} onEnd={() => setDone(true)} />
      )}
    </span>
  );
}

function xy([x, y]: readonly [number, number]) { return { x: x.toFixed(2), y: y.toFixed(2) }; }

/** Schiebt zu dicht stehende Symbole auseinander (Mindestabstand in Grad), Reihenfolge bleibt erhalten. */
function spread(angles: number[], min: number): number[] {
  const out = [...angles];
  for (let round = 0; round < 60; round++) {
    let moved = false;
    for (let i = 0; i < out.length; i++) {
      const j = (i + 1) % out.length;
      if (out.length < 2) break;
      const gap = j === 0 ? out[0] + 360 - out[i] : out[j] - out[i];
      if (gap < min) {
        const push = (min - gap) / 2;
        out[i] -= push;
        out[j] += push;
        moved = true;
      }
    }
    if (!moved) break;
  }
  return out;
}

export function WheelLegend() {
  const item = (label: string, color: string, dash?: string) => (
    <span><svg viewBox="0 0 22 8" aria-hidden="true"><line x1="1" y1="4" x2="21" y2="4" stroke={color} strokeWidth="2" strokeDasharray={dash} strokeLinecap="round" /></svg>{label}</span>
  );
  return (
    <div className="legend" aria-label="Legende der Aspektlinien">
      {item("Trigon", "var(--aspect-harmonic)")}
      {item("Sextil", "var(--aspect-harmonic)", "5 3")}
      {item("Quadrat", "var(--aspect-tense)")}
      {item("Opposition", "var(--aspect-tense)", "5 3")}
      {item("Quinkunx", "var(--aspect-neutral)", "1.5 3")}
    </div>
  );
}
