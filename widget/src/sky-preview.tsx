// SPDX-License-Identifier: AGPL-3.0-or-later
// Nur lokale Vorschau der 3D-Ansicht; nie im ausgelieferten Widget gebündelt.
import "./preview-flag";
import mock from "./mock-data.json";
import { bootSky } from "./sky";
import { injectPreview } from "./bridge";
import type { FullChart, ToolOutput } from "./types";

bootSky();
const entry = structuredClone(mock.calculated) as unknown as { structuredContent: ToolOutput; _meta?: { chart?: FullChart } };
// Reproduzierbare visuelle Prüfszene: zwölf Stunden später liegt die Sonne unter dem Horizont.
if (new URLSearchParams(location.search).get("scene") === "night" && entry._meta?.chart?.jd_ut1) entry._meta.chart.jd_ut1 += .5;
injectPreview({ output: entry.structuredContent, full: entry._meta?.chart ?? null, theme: "dark" });
