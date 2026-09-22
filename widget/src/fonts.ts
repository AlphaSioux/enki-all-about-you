// SPDX-License-Identifier: AGPL-3.0-or-later
// Schriften werden aus eingebetteten Bytes per FontFace-API registriert.
// Grund: ChatGPT blockiert data:-URLs in @font-face (CSP font-src); Bytes ohne URL sind davon nicht betroffen.
// Lizenzen: SIL Open Font License 1.1 (Inter, Cinzel, Noto Sans Symbols).
import inter400 from "@fontsource/inter/files/inter-latin-400-normal.woff2";
import inter500 from "@fontsource/inter/files/inter-latin-500-normal.woff2";
import inter600 from "@fontsource/inter/files/inter-latin-600-normal.woff2";
import cinzel600 from "@fontsource/cinzel/files/cinzel-latin-600-normal.woff2";
import cinzel700 from "@fontsource/cinzel/files/cinzel-latin-700-normal.woff2";
import symbols from "@fontsource/noto-sans-symbols/files/noto-sans-symbols-symbols-400-normal.woff2";

const FACES: [string, Uint8Array<ArrayBuffer>, FontFaceDescriptors][] = [
  ["Inter", inter400, { weight: "400" }],
  ["Inter", inter500, { weight: "500" }],
  ["Inter", inter600, { weight: "600" }],
  ["Cinzel", cinzel600, { weight: "600" }],
  ["Cinzel", cinzel700, { weight: "700" }],
  ["Enki Symbols", symbols, { weight: "400" }],
];

export function loadFonts() {
  if (!("fonts" in document) || typeof FontFace === "undefined") return;
  for (const [family, bytes, descriptors] of FACES) {
    try {
      const face = new FontFace(family, bytes, { display: "swap", ...descriptors });
      document.fonts.add(face);
      void face.load().catch(() => undefined);
    } catch {
      // Ohne Schrift greifen die Systemschriften aus den Token-Fallbacks.
    }
  }
}
