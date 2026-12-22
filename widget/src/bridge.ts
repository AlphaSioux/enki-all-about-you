// SPDX-License-Identifier: AGPL-3.0-or-later
// Verbindung zum Host: MCP-Apps-Bridge (postMessage, JSON-RPC) mit window.openai als Fallback.
import type { FullChart, Theme, ToolOutput } from "./types";

export type DisplayMode = "inline" | "fullscreen" | "pip";

interface OpenAiGlobals {
  theme?: Theme;
  displayMode?: DisplayMode;
  toolOutput?: ToolOutput | null;
  toolResponseMetadata?: { chart?: FullChart } | null;
  widgetState?: Record<string, unknown> | null;
  setWidgetState?: (state: Record<string, unknown>) => Promise<void> | void;
  sendFollowUpMessage?: (args: { prompt: string }) => Promise<void>;
  callTool?: (name: string, args: Record<string, unknown>) => Promise<{ structuredContent?: unknown }>;
  requestDisplayMode?: (args: { mode: "inline" | "fullscreen" | "pip" }) => Promise<unknown>;
  notifyIntrinsicHeight?: (height: number) => void;
  safeArea?: { insets?: Insets } | null;
}

type Insets = { top?: number; right?: number; bottom?: number; left?: number };

/** Vom Host gemeldete Freiräume (z. B. das Eingabefeld von ChatGPT) als CSS-Variablen --host-inset-*. */
function applyInsets(value: unknown) {
  if (!value || typeof value !== "object") return;
  const v = value as Insets;
  for (const side of ["top", "right", "bottom", "left"] as const) {
    const n = v[side];
    if (typeof n === "number" && Number.isFinite(n) && n >= 0) document.documentElement.style.setProperty(`--host-inset-${side}`, `${Math.round(n)}px`);
  }
}

declare global {
  interface Window { openai?: OpenAiGlobals }
}

export interface HostSnapshot {
  output: ToolOutput | null;
  full: FullChart | null;
  theme: Theme | null;
  /** Anzeigemodus laut Host; null, solange der Host nichts gemeldet hat. */
  mode: DisplayMode | null;
  error: boolean;
}

type Listener = (snapshot: HostSnapshot) => void;

const INIT_ID = "enki-initialize";
let hostOrigin = "*";
let nextId = 1;
const pending = new Map<number | string, (value: unknown) => void>();
const listeners = new Set<Listener>();
let snapshot: HostSnapshot = { output: null, full: null, theme: null, mode: null, error: false };
let bridgeResult = false;

const inFrame = () => window.parent !== window;

function emit(patch: Partial<HostSnapshot>) {
  snapshot = { ...snapshot, ...patch };
  listeners.forEach(l => l(snapshot));
}

function post(message: Record<string, unknown>) {
  if (inFrame()) window.parent.postMessage({ jsonrpc: "2.0", ...message }, hostOrigin);
}

function request<T>(method: string, params: Record<string, unknown>, timeoutMs = 15000): Promise<T> {
  const id = `enki-${nextId++}`;
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => { pending.delete(id); reject(new Error("Zeitüberschreitung")); }, timeoutMs);
    pending.set(id, value => { window.clearTimeout(timer); resolve(value as T); });
    post({ id, method, params });
  });
}

function asTheme(value: unknown): Theme | null {
  return value === "light" || value === "dark" ? value : null;
}

function asMode(value: unknown): DisplayMode | null {
  return value === "inline" || value === "fullscreen" || value === "pip" ? value : null;
}

function readGlobals() {
  const o = window.openai;
  if (!o) return;
  const patch: Partial<HostSnapshot> = {};
  const theme = asTheme(o.theme);
  if (theme) patch.theme = theme;
  const mode = asMode(o.displayMode);
  if (mode && mode !== snapshot.mode) patch.mode = mode;
  applyInsets(o.safeArea?.insets);
  if (!bridgeResult && o.toolOutput) {
    patch.output = o.toolOutput;
    patch.full = o.toolResponseMetadata?.chart ?? null;
  }
  if (Object.keys(patch).length) emit(patch);
}

export function connect(listener: Listener) {
  listeners.add(listener);
  listener(snapshot);
  return () => { listeners.delete(listener); };
}

export function startBridge() {
  window.addEventListener("message", event => {
    if (event.source !== window.parent || !event.data || event.data.jsonrpc !== "2.0") return;
    if (hostOrigin !== "*" && event.origin !== hostOrigin) return;
    const msg = event.data;
    if (msg.id === INIT_ID && msg.result) {
      if (event.origin !== "null") hostOrigin = event.origin;
      const theme = asTheme(msg.result.hostContext?.theme);
      if (theme) emit({ theme });
      const mode = asMode(msg.result.hostContext?.displayMode);
      if (mode) emit({ mode });
      applyInsets(msg.result.hostContext?.safeAreaInsets);
      post({ method: "ui/notifications/initialized", params: {} });
      return;
    }
    if (msg.id !== undefined && pending.has(msg.id)) {
      pending.get(msg.id)!(msg.result ?? null);
      pending.delete(msg.id);
      return;
    }
    if (msg.method === "ui/notifications/tool-result") {
      bridgeResult = true;
      const p = msg.params ?? {};
      emit({ error: Boolean(p.isError), output: p.isError ? null : (p.structuredContent ?? null), full: p._meta?.chart ?? null });
    } else if (msg.method === "ui/notifications/host-context-changed") {
      const theme = asTheme(msg.params?.theme);
      if (theme) emit({ theme });
      const mode = asMode(msg.params?.displayMode);
      if (mode) emit({ mode });
      applyInsets(msg.params?.safeAreaInsets);
    }
  });
  // Browser-Vollbild (Ersatzweg ohne Host) zählt ebenfalls als Vollbild.
  document.addEventListener("fullscreenchange", () => emit({ mode: document.fullscreenElement ? "fullscreen" : "inline" }));
  window.addEventListener("openai:set_globals", readGlobals);
  readGlobals();
  if (inFrame()) post({ id: INIT_ID, method: "ui/initialize", params: {
    appInfo: { name: "Enki – All about You", version: "0.2.0" }, appCapabilities: {}, protocolVersion: "2026-01-26",
  } });
  // Höhe melden, damit der Host das Widget ohne innere Scrollbalken zeigt.
  const report = () => {
    const height = Math.ceil(document.documentElement.scrollHeight);
    window.openai?.notifyIntrinsicHeight?.(height);
    post({ method: "ui/notifications/size-changed", params: { height } });
  };
  new ResizeObserver(report).observe(document.documentElement);
}

/** Schreibt eine Nachricht als Nutzer in den Chat, damit Enki darauf antwortet. */
export async function sendMessage(text: string) {
  if (window.openai?.sendFollowUpMessage) return window.openai.sendFollowUpMessage({ prompt: text });
  if (inFrame()) return request("ui/message", { role: "user", content: [{ type: "text", text }] });
  console.info("[Vorschau] Nachricht an den Chat:", text);
}

export async function callTool<T>(name: string, args: Record<string, unknown>): Promise<T | null> {
  if (window.openai?.callTool) return ((await window.openai.callTool(name, args))?.structuredContent ?? null) as T | null;
  if (inFrame()) return ((await request<{ structuredContent?: T }>("tools/call", { name, arguments: args }))?.structuredContent ?? null);
  return null;
}

/** Bittet den Host um Vollbild. Liefert true, wenn der Wechsel bestätigt wurde. */
export async function requestFullscreen(): Promise<boolean> {
  try {
    if (window.openai?.requestDisplayMode) {
      const result = await window.openai.requestDisplayMode({ mode: "fullscreen" }) as { mode?: unknown } | undefined;
      const mode = asMode(result?.mode) ?? asMode(window.openai.displayMode);
      if (mode) emit({ mode });
      return mode === "fullscreen";
    }
    if (inFrame()) {
      const result = await request<{ mode?: unknown } | null>("ui/request-display-mode", { mode: "fullscreen" }, 4000).catch(() => null);
      const mode = asMode(result?.mode);
      if (mode) { emit({ mode }); return mode === "fullscreen"; }
    }
  } catch { /* Browser-Vollbild ist der dokumentierte Ersatz. */ }
  if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
    return document.documentElement.requestFullscreen().then(() => true, () => false);
  }
  return false;
}

/** Zurück in den Chat-Modus. */
export async function requestInline() {
  try {
    if (document.fullscreenElement) { await document.exitFullscreen(); return; }
    if (window.openai?.requestDisplayMode) { await window.openai.requestDisplayMode({ mode: "inline" }); emit({ mode: "inline" }); return; }
    if (inFrame()) {
      const result = await request<{ mode?: unknown } | null>("ui/request-display-mode", { mode: "inline" }, 4000).catch(() => null);
      emit({ mode: asMode(result?.mode) ?? "inline" });
    }
  } catch { /* Der Host bietet eigene Schließen-Knöpfe. */ }
}

export function loadWidgetState<T>(key: string): T | null {
  const fromHost = window.openai?.widgetState?.[key];
  if (fromHost !== undefined) return fromHost as T;
  try { const raw = window.localStorage.getItem(`enki.${key}`); return raw ? JSON.parse(raw) as T : null; } catch { return null; }
}

export function saveWidgetState(key: string, value: unknown) {
  try { void window.openai?.setWidgetState?.({ ...(window.openai.widgetState ?? {}), [key]: value }); } catch { /* optional */ }
  try { window.localStorage.setItem(`enki.${key}`, JSON.stringify(value)); } catch { /* optional */ }
}

/** Nur für die lokale Vorschau: Daten ohne Host einspeisen. */
export function injectPreview(data: Partial<HostSnapshot>) { emit(data); }
