// SPDX-License-Identifier: AGPL-3.0-or-later
// Nur lokale Vorschau: echte Tool-Ergebnisse aus mock-data.json, ohne Hostverbindung.
// Wird nie in das an ChatGPT ausgelieferte Widget gebündelt.
import "./preview-flag";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { ChevronDown, Play, RotateCcw, SlidersHorizontal } from "lucide-react";
import mock from "./mock-data.json";
import { boot } from "./main";
import { injectPreview } from "./bridge";
import type { Theme } from "./types";

const params = new URLSearchParams(window.location.search);

/* Tempo der Rad-Einspielung: skaliert alle Zeiten der CSS-Animation über --intro-tempo. */
const TEMPI = {
  zuegig: { label: "Zügig", hint: "3 s", k: 0.714 },
  filmisch: { label: "Filmisch", hint: "4,2 s", k: 1 },
  zeremoniell: { label: "Zeremoniell", hint: "6 s", k: 1.43 },
} as const;
type Tempo = keyof typeof TEMPI;
const rawTempo = params.get("tempo") ?? "";
const tempo: Tempo = Object.prototype.hasOwnProperty.call(TEMPI, rawTempo) ? (rawTempo as Tempo) : "zeremoniell";
const fullscreen = params.get("mode") === "fullscreen";
const theme: Theme = params.get("theme") === "light" ? "light" : "dark";
const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
// Vor dem Start lesen: Das Widget merkt sich, sobald die Einspielung sichtbar beginnt, dass sie lief.
const seen = seenBefore(fullscreen ? "full" : "card");

document.documentElement.style.setProperty("--intro-tempo", String(TEMPI[tempo].k));
// Beim Neuladen nicht an die alte Stelle springen: Das Pult holt das Rad selbst ins Bild.
history.scrollRestoration = "manual";
boot();
const state = (params.get("state") ?? "calculated") as keyof typeof mock;
const entry = mock[state] as unknown as { structuredContent: never; _meta?: { chart?: never } };
injectPreview({ output: entry.structuredContent, full: entry._meta?.chart ?? null, theme,
  mode: fullscreen ? "fullscreen" : null });

const host = document.createElement("div");
document.body.append(host);
createRoot(host).render(<Director />);

function seenBefore(view: "card" | "full") {
  try {
    return Object.keys(localStorage).some(key => key.startsWith("enki.intro-")
      && Boolean((JSON.parse(localStorage.getItem(key) ?? "null") as Record<string, boolean> | null)?.[view]));
  } catch { return false; }
}

/** Lädt die Vorschau neu; „fresh“ vergisst vorher, dass die Einspielung schon lief. */
function go(patch: Record<string, string>, fresh: boolean) {
  if (fresh) {
    try { for (const key of Object.keys(localStorage)) if (key.startsWith("enki.intro-")) localStorage.removeItem(key); } catch { /* ohne Speicher */ }
  }
  const next = new URLSearchParams(window.location.search);
  for (const [k, v] of Object.entries(patch)) next.set(k, v);
  const url = `${window.location.pathname}?${next}`;
  if (url === `${window.location.pathname}${window.location.search}`) window.location.reload();
  else window.location.assign(url);
}

/** Holt das Rad in den freien Bereich über dem Pult. Erst dort startet seine Einspielung. */
function revealWheel(panel: HTMLElement | null) {
  const until = performance.now() + 4000;
  const step = () => {
    const stage = document.querySelector<HTMLElement>(".wheel-stage");
    if (!stage) { if (performance.now() < until) requestAnimationFrame(step); return; }
    const r = stage.getBoundingClientRect();
    const free = (panel?.getBoundingClientRect().top ?? window.innerHeight) - 12;
    if (r.top >= 12 && r.bottom <= free) return;
    window.scrollTo({ top: Math.max(0, window.scrollY + r.top - Math.max(12, (free - r.height) / 2)), behavior: "instant" });
  };
  requestAnimationFrame(step);
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="director-group" role="group" aria-label={label}>
      <span className="director-label">{label}</span>
      <div className="director-seg">{children}</div>
    </div>
  );
}

function Option({ on, onPick, children }: { on: boolean; onPick: () => void; children: ReactNode }) {
  return <button type="button" aria-pressed={on} onClick={onPick}>{children}</button>;
}

/** Regiepult der Vorschau: erstes oder zweites Mal, drei Tempi, Chat-Karte oder Vollbild, dunkel oder hell. */
function Director() {
  const panel = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(() => sessionStorage.getItem("enki-director") !== "zu");
  // Unter dem Inhalt so viel Platz lassen, wie das Pult hoch ist: Es verdeckt dann nichts dauerhaft.
  useLayoutEffect(() => {
    const node = panel.current;
    if (!node) return;
    const sync = () => { document.body.style.paddingBottom = `${node.offsetHeight + 24}px`; };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(node);
    return () => ro.disconnect();
  }, []);
  useEffect(() => revealWheel(panel.current), []);
  const toggle = () => {
    setOpen(!open);
    try { sessionStorage.setItem("enki-director", open ? "zu" : "auf"); } catch { /* ohne Speicher */ }
  };
  const status = seen ? "Zweites Mal · nur Aufleuchten" : fullscreen ? "Erstes Mal · volle Einspielung" : "Erstes Mal · Zeitraffer";
  return (
    <section ref={panel} className="director" data-open={open} aria-label="Regiepult der Vorschau">
      <style>{DIRECTOR_CSS}</style>
      <div className="director-head">
        <span className="director-title"><SlidersHorizontal aria-hidden="true" />Regiepult</span>
        <span className="director-chip">{status}</span>
        <button type="button" className="director-toggle" aria-expanded={open} onClick={toggle}
          aria-label={open ? "Regiepult einklappen" : "Regiepult aufklappen"}><ChevronDown aria-hidden="true" /></button>
      </div>
      {open && (
        <div className="director-body">
          <Group label="Abspielen">
            <Option on={!seen} onPick={() => go({}, true)}><Play aria-hidden="true" />Erstes Mal</Option>
            <Option on={seen} onPick={() => go({}, false)}><RotateCcw aria-hidden="true" />Zweites Mal</Option>
          </Group>
          <Group label="Tempo">
            {(Object.keys(TEMPI) as Tempo[]).map(id => (
              <Option key={id} on={id === tempo} onPick={() => go({ tempo: id }, true)}>
                {TEMPI[id].label}<small>{TEMPI[id].hint}</small>
              </Option>
            ))}
          </Group>
          <Group label="Ansicht">
            <Option on={!fullscreen} onPick={() => go({ mode: "inline" }, true)}>Chat-Karte</Option>
            <Option on={fullscreen} onPick={() => go({ mode: "fullscreen" }, true)}>Vollbild</Option>
          </Group>
          <Group label="Farbe">
            <Option on={theme === "dark"} onPick={() => go({ theme: "dark" }, true)}>Dunkel</Option>
            <Option on={theme === "light"} onPick={() => go({ theme: "light" }, true)}>Hell</Option>
          </Group>
          <p className="director-note">
            {reduced
              ? "Dein System hat „Bewegung reduzieren“ an: Das Rad bleibt dann bewusst ruhig."
              : seen ? `Beim zweiten Öffnen leuchtet das Rad nur kurz auf (0,6 s), das Tempo gilt hier nicht.${fullscreen ? " „Nochmal“ spielt die volle Einspielung." : ""}`
              : fullscreen ? "Ins Rad tippen springt ans Ende. „Nochmal“ oben rechts spielt die volle Einspielung erneut."
                : "In der Chat-Karte läuft die Einspielung im Zeitraffer, ohne Widmung."}
          </p>
        </div>
      )}
    </section>
  );
}

const DIRECTOR_CSS = `
.director {
  position: fixed; left: 50%; bottom: max(12px, env(safe-area-inset-bottom)); transform: translateX(-50%);
  z-index: 2147483000; box-sizing: border-box; width: min(860px, calc(100vw - 24px)); padding: 10px 12px 12px;
  font: 500 13px/1.3 system-ui, -apple-system, "Segoe UI", sans-serif; color: #f3efe6;
  background: rgba(13, 14, 21, 0.86); -webkit-backdrop-filter: blur(16px) saturate(1.2); backdrop-filter: blur(16px) saturate(1.2);
  border: 1px solid rgba(236, 208, 150, 0.24); border-radius: 16px;
  box-shadow: 0 16px 44px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.06);
}
.director[data-open="false"] { width: auto; padding: 6px 6px 6px 12px; border-radius: 999px; }
.director *, .director *::before, .director *::after { box-sizing: border-box; }
.director svg { width: 15px; height: 15px; flex: none; }
.director button { all: unset; box-sizing: border-box; cursor: pointer; -webkit-tap-highlight-color: transparent; }
.director button:focus-visible { outline: 2px solid #ecd096; outline-offset: 2px; }
.director-head { display: flex; align-items: center; gap: 10px; }
.director-title { display: inline-flex; align-items: center; gap: 6px; font-size: 11px; font-weight: 650; letter-spacing: 0.14em; text-transform: uppercase; color: #ecd096; }
.director-chip { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; color: rgba(243, 239, 230, 0.72); }
.director-toggle { display: grid; place-items: center; width: 32px; height: 32px; border-radius: 999px; color: #f3efe6; background: rgba(255, 255, 255, 0.07); }
.director-toggle:hover { background: rgba(255, 255, 255, 0.13); }
.director-toggle svg { transition: transform 200ms ease; }
.director[data-open="false"] .director-toggle svg { transform: rotate(180deg); }
.director-body { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 20px; margin-top: 10px; }
.director-group { display: grid; grid-template-columns: 64px minmax(0, 1fr); align-items: center; gap: 8px; min-width: 0; }
.director-label { font-size: 11px; color: rgba(243, 239, 230, 0.66); }
/* Gleich breite Knöpfe, aber nie schmaler als ihre Beschriftung: Nichts ragt über den Rand. */
.director-seg { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(max-content, 1fr); gap: 2px; padding: 3px; border-radius: 11px; background: rgba(255, 255, 255, 0.06); }
.director-seg button {
  min-height: 34px; padding: 4px 10px; border-radius: 8px;
  display: inline-flex; align-items: center; justify-content: center; gap: 6px; white-space: nowrap;
  color: rgba(243, 239, 230, 0.86); transition: background 160ms ease, color 160ms ease;
}
.director-seg button:hover { background: rgba(255, 255, 255, 0.08); }
.director-seg button[aria-pressed="true"] { background: linear-gradient(180deg, #f2dba8, #d6b064); color: #1d1608; font-weight: 650; box-shadow: 0 1px 6px rgba(214, 176, 100, 0.35); }
.director-seg small { font-size: 10.5px; opacity: 0.7; }
.director-note { grid-column: 1 / -1; margin: 2px 0 0; font-size: 12px; color: rgba(243, 239, 230, 0.7); }
@media (max-width: 900px) { .director-seg small { display: none; } }
@media (max-width: 720px) {
  .director-body { grid-template-columns: 1fr; gap: 6px; }
  .director-seg button { min-height: 32px; padding: 4px 6px; }
}
`;
