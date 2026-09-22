// SPDX-License-Identifier: AGPL-3.0-or-later
// Produktions-Einstieg der 3D-Ansicht (eigenes Widget, eigenes Bündel).
import { createRoot } from "react-dom/client";
import "./styles/tokens.css";
import "./styles/sky.css";
import { SkyApp } from "./sky/SkyApp";
import { startBridge } from "./bridge";
import { loadFonts } from "./fonts";

export function bootSky() {
  document.documentElement.dataset.theme = "dark";
  loadFonts();
  startBridge();
  createRoot(document.getElementById("root")!).render(<SkyApp />);
}

if (!(window as { __ENKI_PREVIEW__?: boolean }).__ENKI_PREVIEW__) bootSky();
