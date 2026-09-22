// SPDX-License-Identifier: AGPL-3.0-or-later
// Nur lokale Vorschau: echte Tool-Ergebnisse aus mock-data.json, ohne Hostverbindung.
// Wird nie in das an ChatGPT ausgelieferte Widget gebündelt.
import "./preview-flag";
import mock from "./mock-data.json";
import { boot } from "./main";
import { injectPreview } from "./bridge";
import type { Direction, Theme } from "./types";

const params = new URLSearchParams(window.location.search);
boot((params.get("direction") as Direction | null) ?? "kosmos");
const state = (params.get("state") ?? "calculated") as keyof typeof mock;
const entry = mock[state] as unknown as { structuredContent: never; _meta?: { chart?: never } };
injectPreview({ output: entry.structuredContent, full: entry._meta?.chart ?? null, theme: (params.get("theme") as Theme) ?? null });
