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
let fallback = "data:image/svg+xml;base64," + Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="256"><defs><radialGradient id="g"><stop stop-color="#8da6c8"/><stop offset=".2" stop-color="#65517b"/><stop offset=".55" stop-color="#182441"/><stop offset="1" stop-color="#02040b"/></radialGradient><filter id="n"><feTurbulence baseFrequency=".018 .08" numOctaves="3" seed="19"/></filter></defs><rect width="512" height="256" fill="#02040b"/><ellipse cx="310" cy="145" rx="280" ry="45" fill="url(#g)" transform="rotate(-15 310 145)"/><rect width="512" height="256" filter="url(#n)" opacity=".18"/></svg>`).toString("base64");
try {
  const manifest = JSON.parse(await readFile(new URL("./assets-generated/manifest.json", import.meta.url), "utf8"));
  const file = manifest.files?.["milchstrasse-notfall"]?.filename;
  if (file) fallback = "data:image/webp;base64," + (await readFile(new URL(`./assets-generated/${file}`, import.meta.url))).toString("base64");
} catch { /* Lokaler Build ohne Download: eingebettete 512er-SVG-Notfalltextur. */ }
const sky = page(await bundle("src/sky.tsx"), "Enki – Himmel in 3D")
  .replaceAll("__ENKI_FALLBACK_TEXTURE__", fallback);
const skyBytes = Buffer.byteLength(sky);
if (skyBytes >= 1.6 * 1024 * 1024) {
  throw new Error(`Abbruch: dist/enki-sky.html wäre ${(skyBytes / 1024).toFixed(0)} KB groß (Grenze: unter 1638,4 KB).`);
}
// Vorschaudaten (echte Geburtsdaten) dürfen nie im ausgelieferten Widget landen.
const mock = JSON.parse(await readFile(new URL("./src/mock-data.json", import.meta.url), "utf8"));
for (const marker of [mock.calculated.structuredContent.input.date, mock.calculated.structuredContent.input.utc]) {
  for (const [name, html] of [["Widget", production], ["3D-Ansicht", sky]]) {
    if (html.includes(marker)) throw new Error(`Abbruch: Vorschaudaten in der ausgelieferten ${name} gefunden.`);
  }
}
await writeFile(new URL("enki-widget.html", OUT), production);
await writeFile(new URL("enki-sky.html", OUT), sky);
await writeFile(new URL("preview.html", OUT),
  page(await bundle("src/preview.tsx"), "Enki – Vorschau").replaceAll("__ENKI_PUBLIC_ORIGIN__", ""));
// Die Vorschau soll den echten Himmel zeigen, nicht den Notbehelf: liegen aufbereitete
// Texturen vor, werden sie neben die Vorschau gelegt und von dort geladen.
let previewBase = "", previewManifest = "e30=";
try {
  const manifest = JSON.parse(await readFile(new URL("./assets-generated/manifest.json", import.meta.url), "utf8"));
  const names = Object.fromEntries(Object.entries(manifest.files).map(([key, entry]) => [key, entry.filename]));
  await mkdir(new URL("./dist/himmel/", import.meta.url), { recursive: true });
  for (const file of Object.values(names)) {
    await writeFile(new URL(`./dist/himmel/${file}`, import.meta.url),
      await readFile(new URL(`./assets-generated/${file}`, import.meta.url)));
  }
  previewBase = "himmel/";
  previewManifest = Buffer.from(JSON.stringify(names)).toString("base64");
} catch { /* Ohne aufbereitete Texturen bleibt die Vorschau beim Notbehelf. */ }
const skyPreview = page(await bundle("src/sky-preview.tsx"), "Enki – 3D-Vorschau")
  .replaceAll("__ENKI_FALLBACK_TEXTURE__", fallback)
  .replaceAll("__ENKI_ASSET_BASE__", previewBase)
  .replaceAll("__ENKI_ASSET_MANIFEST__", previewManifest)
  .replaceAll("__ENKI_PUBLIC_ORIGIN__", "");
await writeFile(new URL("sky-preview.html", OUT), skyPreview);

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
