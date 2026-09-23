// SPDX-License-Identifier: AGPL-3.0-or-later
// Verbindung zum Host: MCP-Apps-Bridge (postMessage, JSON-RPC) mit window.openai als Fallback.
import type { FullChart, Theme, ToolOutput } from "./types";

interface OpenAiGlobals {
  theme?: Theme;
  toolOutput?: ToolOutput | null;
  toolResponseMetadata?: { chart?: FullChart } | null;
  widgetState?: Record<string, unknown> | null;
  setWidgetState?: (state: Record<string, unknown>) => Promise<void> | void;
  sendFollowUpMessage?: (args: { prompt: string }) => Promise<void>;
  callTool?: (name: string, args: Record<string, unknown>) => Promise<{ structuredContent?: unknown }>;
  requestDisplayMode?: (args: { mode: "inline" | "fullscreen" | "pip" }) => Promise<unknown>;
  notifyIntrinsicHeight?: (height: number) => void;
}

declare global {
  interface Window { openai?: OpenAiGlobals }
}

export interface HostSnapshot {
  output: ToolOutput | null;
  full: FullChart | null;
  theme: Theme | null;
  error: boolean;
}

type Listener = (snapshot: HostSnapshot) => void;

const INIT_ID = "enki-initialize";
let hostOrigin = "*";
let nextId = 1;
const pending = new Map<number | string, (value: unknown) => void>();
const listeners = new Set<Listener>();
let snapshot: HostSnapshot = { output: null, full: null, theme: null, error: false };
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

function readGlobals() {
  const o = window.openai;
  if (!o) return;
  const patch: Partial<HostSnapshot> = {};
  const theme = asTheme(o.theme);
  if (theme) patch.theme = theme;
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
    }
  });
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

export async function requestFullscreen() {
  try {
    if (window.openai?.requestDisplayMode) return await window.openai.requestDisplayMode({ mode: "fullscreen" });
    if (inFrame()) {
      const result = await request("ui/request-display-mode", { mode: "fullscreen" }).catch(() => null);
      if (result) return result;
    }
  } catch { /* Browser-Vollbild ist der dokumentierte Ersatz. */ }
  if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
    return document.documentElement.requestFullscreen().catch(() => null);
  }
}

/**
 * Eigene Adresse des Enki-Servers, vom Server beim Ausliefern eingesetzt. Der Test auf https
 * hält gleichzeitig den nicht ersetzten Platzhalter ab und verhindert, dass der Bündler die
 * Zeichenkette wegoptimiert.
 */
const RAW_ORIGIN = "__ENKI_PUBLIC_ORIGIN__";
export const PUBLIC_ORIGIN = /^https:\/\/[^\s/]+$/.test(RAW_ORIGIN) ? RAW_ORIGIN : "";

function toBase64(bytes: Uint8Array): string {
  let text = "";
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(text);
}
function fromBase64(text: string): Uint8Array {
  const binary = atob(text), bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/**
 * Verpackt das Rechenergebnis für den Adressanker der eigenen 3D-Seite. Der Anker wird von
 * Browsern nie zum Server geschickt: die Geburtsdaten bleiben im Gerät des Nutzers.
 */
export async function packChart(value: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  if (typeof CompressionStream === "function") {
    try {
      const packed = new Blob([bytes as BlobPart]).stream().pipeThrough(new CompressionStream("deflate-raw"));
      return "z" + toBase64(new Uint8Array(await new Response(packed).arrayBuffer()));
    } catch { /* Ohne Kompression eben unverpackt. */ }
  }
  return "d" + toBase64(bytes);
}

export async function unpackChart<T>(payload: string): Promise<T | null> {
  try {
    const bytes = fromBase64(payload.slice(1));
    if (payload[0] === "z") {
      const plain = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      return JSON.parse(await new Response(plain).text()) as T;
    }
    return JSON.parse(new TextDecoder().decode(bytes)) as T;
  } catch { return null; }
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
