// SPDX-License-Identifier: AGPL-3.0-or-later
// Einspielung des Horoskop-Rads („Funke zieht die Bahn“): Zeitachse, Zündzeiten und Effektebene.
// Die Effekte liegen in einem eigenen SVG über dem Rad. So malt der wandernde Funke das Rad mit
// seinen Schattenfiltern nicht in jedem Bild neu. Alle Zeiten sind Grundwerte in ms; das Stylesheet
// skaliert sie mit --intro-k (Tempo, Zeitraffer in der Karte).
import { useId, useMemo, type AnimationEvent, type CSSProperties } from "react";

export type WheelIntro = "full" | "short" | "glow" | "none";

/** Zeitachse: Fall 0–900, Aufblühen bis 1100, Umlauf bis 3000, Achsen, Aspekte ab 3400, Glanz ab 4200. */
export const INTRO = { orbit: 1100, orbitDur: 1900, close: 3000, aspects: 3400, end: 5600 } as const;

const C = 200, R = 162;

/** Zeitanteil, zu dem die Umlaufkurve cubic-bezier(.6, 0, .35, 1) den Fortschritt p erreicht. */
function orbitTime(p: number) {
  // Die y-Komponente 3s² − 2s³ steigt monoton: per Bisektion umkehren, dann die x-Komponente lesen.
  let lo = 0, hi = 1;
  for (let i = 0; i < 24; i++) {
    const s = (lo + hi) / 2;
    if (3 * s * s - 2 * s * s * s < p) lo = s; else hi = s;
  }
  const s = (lo + hi) / 2, u = 1 - s;
  return 3 * u * u * s * 0.6 + 3 * u * s * s * 0.35 + s * s * s;
}

/** Moment (ms), in dem der Funke einen Winkel erreicht: Grad ab AC, gegen den Uhrzeigersinn. */
export function igniteAt(fromAc: number) {
  return Math.round(INTRO.orbit + INTRO.orbitDur * orbitTime((((fromAc % 360) + 360) % 360) / 360));
}

/** Inline-Stil mit dem Zündmoment eines Elements. */
export const at = (ms: number) => ({ "--d": ms }) as CSSProperties;

/** Punkt auf dem Rad: Winkel ab AC (gegen den Uhrzeigersinn), Radius. */
const P = (a: number, r: number) => {
  const t = (180 + a) * Math.PI / 180;
  return [C + r * Math.cos(t), C - r * Math.sin(t)] as const;
};
const f = (n: number) => n.toFixed(2);

/** Fester Zufall (mulberry32): der Sternenstaub liegt bei jedem Aufruf gleich. */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Staubkörner: starten über dem Rad, sinken mit dem Funken und legen sich knapp außerhalb des Rings ab. */
function stardust(count: number) {
  const rnd = random(7);
  return Array.from({ length: count }, () => {
    const [x, y] = P(rnd() * 360, 197 + rnd() * 17);
    const sx = C + (rnd() - 0.5) * 300, sy = -30 - rnd() * 40;
    return { x, y, dx: sx - x, dy: sy - y, size: 0.6 + rnd() * 0.9, d: Math.round(rnd() * 500), fall: Math.round(1500 + rnd() * 1100), glint: Math.round((rnd() - 0.5) * 500) };
  });
}

interface FxProps {
  mode: Exclude<WheelIntro, "none">;
  /** MC in Grad ab AC. */
  mc: number;
  dedication?: readonly [string, string];
  onEnd: () => void;
}

export function WheelFx({ mode, mc, dedication, onEnd }: FxProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const dust = useMemo(() => mode === "glow" ? [] : stardust(mode === "short" ? 20 : 36), [mode]);
  const url = (name: string) => `url(#fx${uid}${name})`;
  const end = (e: AnimationEvent) => { if (e.animationName === "fx-end") onEnd(); };
  const box = { viewBox: "-24 -24 448 448", "aria-hidden": true, focusable: false, onAnimationEnd: end } as const;

  if (mode === "glow") {
    return (
      <svg className="wheel wheel-fx fx-glow" {...box}>
        <circle className="fx-glow-ring" cx={C} cy={C} r="177" fill="none" stroke="var(--spark-glow)" strokeWidth="30" />
        <g className="fx-end" />
      </svg>
    );
  }

  // Schweif beim Fall: Bogen um den Drehpunkt (338|200) mit Radius 300; beim Umlauf: 38° des Rings.
  const fall = [338 - 300 * Math.cos(Math.PI / 10), C - 300 * Math.sin(Math.PI / 10)] as const;
  const orbit = P(-38, R), sheen = P(-60, 177);
  const gradient = (name: string, to: readonly [number, number], color: string, from = [C - R, C] as const) => (
    <linearGradient id={`fx${uid}${name}`} gradientUnits="userSpaceOnUse" x1={from[0]} y1={from[1]} x2={f(to[0])} y2={f(to[1])}>
      <stop offset="0" style={{ stopColor: color }} />
      <stop offset="1" style={{ stopColor: color, stopOpacity: 0 }} />
    </linearGradient>
  );
  const tail = (d: string, name: string) => (
    <>
      <path d={d} fill="none" stroke={url(name)} strokeWidth="6" strokeLinecap="round" opacity="0.35" />
      <path d={d} fill="none" stroke={url(name)} strokeWidth="2.2" strokeLinecap="round" />
    </>
  );
  const head = (
    <>
      <circle cx={C - R} cy={C} r="15" fill={url("halo")} />
      <circle cx={C - R} cy={C} r="4.6" fill="var(--spark-mid)" opacity="0.55" />
      <circle cx={C - R} cy={C} r="2.3" fill="var(--spark-core)" />
    </>
  );

  return (
    <svg className={`wheel wheel-fx fx-${mode}`} {...box}>
      <defs>
        <radialGradient id={`fx${uid}halo`}>
          <stop offset="0" style={{ stopColor: "var(--spark-glow)" }} />
          <stop offset="1" style={{ stopColor: "var(--spark-glow)", stopOpacity: 0 }} />
        </radialGradient>
        {gradient("fall", fall, "var(--spark-mid)")}
        {gradient("orbit", orbit, "var(--spark-mid)")}
        {gradient("sheen", sheen, "var(--ring-sheen)", [C - 177, C] as const)}
      </defs>

      {dust.map((p, i) => (
        <g key={i} className="fx-dust" style={{ "--dx": `${f(p.dx)}px`, "--dy": `${f(p.dy)}px`, "--d": p.d, "--fall": p.fall } as CSSProperties}>
          <circle cx={f(p.x)} cy={f(p.y)} r={f(p.size)} fill="var(--spark-mid)" style={{ "--g": p.glint } as CSSProperties} />
        </g>
      ))}

      {/* Spur hinter dem Funken; sie schließt den Kreis und vergeht dann. */}
      <path className="fx-track" d={`M${C - R} ${C}A${R} ${R} 0 0 0 ${C + R} ${C}A${R} ${R} 0 0 0 ${C - R} ${C}`} pathLength={1} fill="none" stroke="var(--spark-mid)" strokeWidth="1.3" />
      <circle className="fx-close" cx={C} cy={C} r={R} fill="none" stroke="var(--spark-mid)" />
      {[0, 180, mc, mc + 180].map((a, i) => {
        const [x1, y1] = P(a, 84), [x2, y2] = P(a, 198);
        const line = { x1: f(x1), y1: f(y1), x2: f(x2), y2: f(y2), pathLength: 1 };
        return (
          <g key={i} className="fx-axis" style={at(i < 2 ? INTRO.close : INTRO.close + 120)}>
            <line {...line} stroke="var(--spark-glow)" strokeWidth="5" />
            <line {...line} stroke="var(--spark-core)" strokeWidth="1.3" />
          </g>
        );
      })}

      {/* Aufblühen am AC. */}
      <circle className="fx-bloom-flash" cx={C - R} cy={C} r="14" fill={url("halo")} />
      <circle className="fx-bloom-ring" cx={C - R} cy={C} r="5" fill="none" stroke="var(--spark-mid)" />

      {/* Die unsichtbaren Kreise legen den Drehpunkt in die Mitte der Box (transform-box: fill-box). */}
      <g className="fx-fall">
        <circle cx="338" cy={C} r="320" fill="none" />
        <g className="fx-fall-fade">{tail(`M${C - R} ${C}A300 300 0 0 1 ${f(fall[0])} ${f(fall[1])}`, "fall")}{head}</g>
      </g>
      <g className="fx-orbit">
        <circle cx={C} cy={C} r="182" fill="none" />
        <g className="fx-orbit-fade">{tail(`M${C - R} ${C}A${R} ${R} 0 0 1 ${f(orbit[0])} ${f(orbit[1])}`, "orbit")}{head}</g>
      </g>
      <g className="fx-sheen">
        <circle cx={C} cy={C} r="200" fill="none" />
        <path d={`M${C - 177} ${C}A177 177 0 0 1 ${f(sheen[0])} ${f(sheen[1])}`} fill="none" stroke={url("sheen")} strokeWidth="28" />
      </g>

      {dedication && (
        <g className="fx-dedication">
          <text x={C} y={C - 7} fontSize="13" fill="var(--accent-strong)" textAnchor="middle" dominantBaseline="central">{dedication[0]}</text>
          <text x={C} y={C + 12} fontSize="10.5" fill="var(--text-muted)" textAnchor="middle" dominantBaseline="central">{dedication[1]}</text>
        </g>
      )}
      <g className="fx-end" />
    </svg>
  );
}
