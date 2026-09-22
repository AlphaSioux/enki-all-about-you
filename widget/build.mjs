// SPDX-License-Identifier: AGPL-3.0-or-later
// Baut das Widget als EINE HTML-Datei (JS, CSS, Schriften und Banner eingebettet).
import { build } from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const OUT = new URL("./dist/", import.meta.url);
await mkdir(OUT, { recursive: true });

async function bundle(entry) {
  const result = await build({
    entryPoints: [entry], bundle: true, minify: true, format: "iife", target: "es2020",
    // Schriften als Bytes (FontFace-API), Bild als data:-URL (in ChatGPT erlaubt).
    jsx: "automatic", loader: { ".woff2": "binary", ".webp": "dataurl" },
    define: { "process.env.NODE_ENV": '"production"' }, legalComments: "none",
    outdir: "dist", write: false, logLevel: "warning",
  });
  const js = result.outputFiles.find(f => f.path.endsWith(".js")).text;
  const css = result.outputFiles.find(f => f.path.endsWith(".css"))?.text ?? "";
  // Kein vorzeitiges Schließen der eingebetteten Blöcke zulassen.
  return { js: js.replaceAll("</script", "<\\/script"), css: css.replaceAll("</style", "<\\/style") };
}

const page = ({ js, css }, title) => `<!doctype html>
<!-- SPDX-License-Identifier: AGPL-3.0-or-later · Quellcode: siehe Projekt-Repository -->
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>${css}</style>
</head>
<body>
<div id="root"></div>
<script>${js}</script>
</body>
</html>
`;

const production = page(await bundle("src/main.tsx"), "Enki – All about You");
const sky = page(await bundle("src/sky.tsx"), "Enki – Himmel in 3D");
// Vorschaudaten (echte Geburtsdaten) dürfen nie im ausgelieferten Widget landen.
const mock = JSON.parse(await readFile(new URL("./src/mock-data.json", import.meta.url), "utf8"));
for (const marker of [mock.calculated.structuredContent.input.date, mock.calculated.structuredContent.input.utc]) {
  for (const [name, html] of [["Widget", production], ["3D-Ansicht", sky]]) {
    if (html.includes(marker)) throw new Error(`Abbruch: Vorschaudaten in der ausgelieferten ${name} gefunden.`);
  }
}
await writeFile(new URL("enki-widget.html", OUT), production);
await writeFile(new URL("enki-sky.html", OUT), sky);
await writeFile(new URL("preview.html", OUT), page(await bundle("src/preview.tsx"), "Enki – Vorschau"));
await writeFile(new URL("sky-preview.html", OUT), page(await bundle("src/sky-preview.tsx"), "Enki – 3D-Vorschau"));

const frames = ["dark", "light"].map(theme =>
  `<figure><figcaption>Kosmos · ${theme === "dark" ? "dunkel" : "hell"}</figcaption>` +
  `<iframe title="Kosmos ${theme}" src="preview.html?mock&theme=${theme}&state=STATE"></iframe></figure>`);
await writeFile(new URL("gallery.html", OUT), `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Enki – Entwürfe</title>
<style>body{margin:0;padding:24px;background:#222;color:#eee;font:14px system-ui}h1{font-size:18px;margin:0 0 8px}
nav a{color:#9cf;margin-right:12px}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:24px;margin-top:16px}
figure{margin:0}figcaption{margin-bottom:6px;text-transform:capitalize}iframe{width:100%;height:1500px;border:0;border-radius:12px;background:#fff}</style></head>
<body><h1>Enki – Kosmos</h1><nav><a href="?state=calculated">Horoskop</a><a href="?state=empty">Begrüßung</a><a href="?state=choice">Ortsauswahl</a></nav>
<div class="grid">${frames.join("")}</div>
<script>const s=new URLSearchParams(location.search).get("state")||"calculated";document.querySelectorAll("iframe").forEach(f=>f.src=f.src.replace("STATE",s));</script>
</body></html>`);

const kb = (text) => (Buffer.byteLength(text) / 1024).toFixed(0);
console.log(`Widget gebaut: dist/enki-widget.html (${kb(production)} KB), 3D-Ansicht: dist/enki-sky.html (${kb(sky)} KB), `
  + "Vorschau: dist/preview.html und dist/sky-preview.html, Galerie: dist/gallery.html");
