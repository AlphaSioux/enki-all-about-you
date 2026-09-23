// SPDX-License-Identifier: AGPL-3.0-or-later
// Produktions-Einstieg. Enthält bewusst keine Vorschaudaten (siehe preview.tsx).
import { createRoot } from "react-dom/client";
import "./styles/tokens.css";
import "./styles/base.css";
import { App } from "./App";
import { startBridge } from "./bridge";
import { Particles } from "./components/Particles";
import { loadFonts } from "./fonts";

export function boot() {
  // Vor dem ersten Rendern setzen, damit kein Farbblitz entsteht.
  document.documentElement.dataset.theme = window.matchMedia?.("(prefers-color-scheme: light)").matches ? "light" : "dark";
  loadFonts();
  startBridge();
  createRoot(document.getElementById("root")!).render(<><App /><Particles /></>);
}

if (!(window as { __ENKI_PREVIEW__?: boolean }).__ENKI_PREVIEW__) boot();
