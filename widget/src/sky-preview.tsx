// SPDX-License-Identifier: AGPL-3.0-or-later
// Nur lokale Vorschau der 3D-Ansicht; nie im ausgelieferten Widget gebündelt.
import "./preview-flag";
import mock from "./mock-data.json";
import { bootSky } from "./sky";
import { injectPreview } from "./bridge";

bootSky();
const entry = mock.calculated as unknown as { structuredContent: never; _meta?: { chart?: never } };
injectPreview({ output: entry.structuredContent, full: entry._meta?.chart ?? null, theme: "dark" });
