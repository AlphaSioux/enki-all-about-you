// SPDX-License-Identifier: AGPL-3.0-or-later
// Beobachterzentrierter Geburtshimmel: Texturhimmel, Katalogsterne, beleuchtete Körper und Horizont.
import {
  ACESFilmicToneMapping, AdditiveBlending, AmbientLight, BackSide, BufferAttribute, BufferGeometry,
  CanvasTexture, CircleGeometry, Color, DirectionalLight, DoubleSide, Group, Line, LineBasicMaterial,
  LineLoop, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, Points, Raycaster,
  RingGeometry, Scene, ShaderMaterial, SphereGeometry, Sprite, SpriteMaterial, SRGBColorSpace, Texture,
  Vector2, Vector3, WebGLRenderer,
} from "three";
import type { ChartOutput, FullChart } from "../types";
import { SIGN_GLYPHS, glyph } from "../astro";
import { altitude, fromEcliptic, fromEquatorial, horizonFrame, starColor } from "./astro3d";
import { illuminatedFraction } from "./sky-math.js";
import sky from "../../assets/sky.json";

const R_SKY = 100, R_BODIES = 72, R_BAND = 58, RAD = Math.PI / 180;
const PHYSICAL = new Set(["Sonne", "Mond", "Merkur", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptun", "Pluto"]);
// Nur diese zeigen von der Erde aus eine sichtbare Phase: der Mond und die beiden inneren
// Planeten. Alles ab Mars steht so weit hinter der Erdbahn, dass wir es praktisch voll
// beleuchtet sehen – es wird deshalb ungeschattet gezeichnet.
const PHASED = new Set(["Mond", "Merkur", "Venus"]);
const ASSET_BASE = "__ENKI_ASSET_BASE__";
const ASSET_MANIFEST = JSON.parse(atob("__ENKI_ASSET_MANIFEST__")) as Record<string, string>;
const FALLBACK = "__ENKI_FALLBACK_TEXTURE__";
const ASSET_KEY: Record<string, string> = { Sonne: "sonne", Mond: "mond", Merkur: "merkur", Venus: "venus", Mars: "mars", Jupiter: "jupiter", Saturn: "saturn", Uranus: "uranus", Neptun: "neptun", Pluto: "pluto" };
const BODY: Record<string, { color: number; radius: number; point: number }> = {
  Sonne: { color: 0xffd889, radius: 1.8, point: 7.5 }, Mond: { color: 0xe9e8e2, radius: 1.35, point: 5.2 },
  Merkur: { color: 0xb9b2a7, radius: .72, point: 3.1 }, Venus: { color: 0xe6c886, radius: .94, point: 4.2 },
  Mars: { color: 0xc85f3d, radius: .82, point: 3.4 }, Jupiter: { color: 0xd8b88d, radius: 1.35, point: 4.4 },
  Saturn: { color: 0xd6c183, radius: 1.18, point: 4.1 }, Uranus: { color: 0x8bcbd4, radius: .92, point: 3.2 },
  Neptun: { color: 0x476fc0, radius: .9, point: 3.1 }, Pluto: { color: 0xa48e80, radius: .58, point: 2.4 },
};
const ASPECT_COLOR: Record<string, number> = { Trigon: 0x75b9e8, Sextil: 0x75b9e8, Quadrat: 0xe87c68, Opposition: 0xe87c68, Quinkunx: 0xd9b264 };

export type Quality = "hoch" | "mittel" | "niedrig";
export interface SkyChart { chart: ChartOutput; full: FullChart }
export interface Pick { name: string; sign: string; display: string; house: number | null; retrograde: boolean; phase?: number }

function decodeStars() {
  const raw = atob(sky.sterne.daten), bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return { count: raw.length / 16, values: new Float32Array(bytes.buffer) };
}
function canvasDisc(color = "255,240,205") {
  const canvas = document.createElement("canvas"); canvas.width = canvas.height = 96; const context = canvas.getContext("2d")!;
  const gradient = context.createRadialGradient(48, 48, 0, 48, 48, 48); gradient.addColorStop(0, `rgba(${color},1)`);
  gradient.addColorStop(.16, `rgba(${color},.92)`); gradient.addColorStop(.48, `rgba(${color},.2)`); gradient.addColorStop(1, `rgba(${color},0)`);
  context.fillStyle = gradient; context.fillRect(0, 0, 96, 96); return new CanvasTexture(canvas);
}
function label(text: string, color = "#efe8d7", size = 38) {
  const canvas = document.createElement("canvas"), context = canvas.getContext("2d")!; context.font = `600 ${size}px Inter, sans-serif`;
  canvas.width = Math.ceil(context.measureText(text).width + 28); canvas.height = Math.ceil(size * 1.7); const draw = canvas.getContext("2d")!;
  draw.font = `600 ${size}px Inter, sans-serif`; draw.textAlign = "center"; draw.textBaseline = "middle"; draw.shadowColor = "#000"; draw.shadowBlur = 10; draw.fillStyle = color;
  draw.fillText(text, canvas.width / 2, canvas.height / 2); const sprite = new Sprite(new SpriteMaterial({ map: new CanvasTexture(canvas), transparent: true, depthTest: false }));
  sprite.scale.set(canvas.width / canvas.height * 2.4, 2.4, 1); return sprite;
}
function line(points: Vector3[]) { return new BufferGeometry().setFromPoints(points); }
function eclipticCircle(radius: number, segments = 240) { const points: Vector3[] = []; for (let i = 0; i <= segments; i++) points.push(fromEcliptic(i / segments * 360, 0, radius)); return line(points); }
function wrap(source: ImageBitmap | HTMLImageElement): Texture {
  const texture = new Texture(source); texture.colorSpace = SRGBColorSpace; texture.needsUpdate = true; return texture;
}
/** Eingebettete Notfalltextur: ohne Netzaufruf, denn fetch auf data: verbietet die CSP von ChatGPT. */
async function embeddedTexture(dataUrl: string): Promise<Texture> {
  const [head, payload] = dataUrl.split(",", 2);
  if (!head || payload === undefined) throw new Error("Notfalltextur unlesbar.");
  const type = head.slice(5, head.indexOf(";") > 0 ? head.indexOf(";") : undefined) || "image/webp";
  if (!head.includes(";base64")) return wrap(await createImageBitmap(new Blob([decodeURIComponent(payload)], { type })));
  const binary = atob(payload), bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return wrap(await createImageBitmap(new Blob([bytes], { type })));
}
/** Vom eigenen Server: erst fetch (setzt den ngrok-Kopf), sonst als Bild – beides erlaubt die CSP. */
async function remoteTexture(url: string): Promise<Texture> {
  try {
    const response = await fetch(url, { headers: { "ngrok-skip-browser-warning": "1" }, mode: "cors" });
    if (!response.ok) throw new Error(String(response.status));
    return wrap(await createImageBitmap(await response.blob()));
  } catch {
    const image = new Image(); image.crossOrigin = "anonymous"; image.src = url;
    await image.decode(); return wrap(image);
  }
}
async function assetTexture(key: string, fallback?: string) {
  const file = ASSET_MANIFEST[key];
  if (ASSET_BASE && file) try { return await remoteTexture(ASSET_BASE + file); } catch { /* Notfall weiter unten. */ }
  if (!fallback) return null;
  try { return await embeddedTexture(fallback); } catch { return null; }
}

export function createSky(canvas: HTMLCanvasElement, data: SkyChart, handlers: {
  onPick: (pick: Pick | null) => void; onCaption: (caption: string | null) => void; onQuality: (quality: Quality) => void;
}, options: { reducedMotion: boolean; quality?: Quality }) {
  const { chart, full } = data, renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.toneMapping = ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; const scene = new Scene(); scene.background = new Color(0x02040a);
  const camera = new PerspectiveCamera(65, 1, .05, 180), axes = horizonFrame(full.jd_ut1 ?? 2451545, full.input?.lat ?? 0, full.input?.lon ?? 0), south = axes.north.clone().negate();
  let yaw = 0, pitch = 25 * RAD, targetFov = 65; camera.position.copy(axes.up.clone().multiplyScalar(.2)); camera.up.copy(axes.up);
  const look = () => south.clone().multiplyScalar(Math.cos(pitch) * Math.cos(yaw)).add(axes.east.clone().multiplyScalar(Math.cos(pitch) * Math.sin(yaw))).add(axes.up.clone().multiplyScalar(Math.sin(pitch))).normalize();

  // Grundfarbe fast schwarz: scheitert jede Textur, bleibt ein Nachthimmel statt einer hellen Wand.
  // Der bläuliche Farbton kommt erst dazu, wenn wirklich eine Milchstraße darüberliegt.
  const skyMaterial = new MeshBasicMaterial({ side: BackSide, transparent: true, color: 0x05070e }), sphere = new Mesh(new SphereGeometry(R_SKY, 64, 32), skyMaterial); sphere.rotation.y = Math.PI / 2; scene.add(sphere);
  void assetTexture(options.quality === "niedrig" ? "milchstrasse-mittel" : "milchstrasse-hoch", FALLBACK)
    .then(texture => { if (texture) { skyMaterial.map = texture; skyMaterial.color.set(0xb7c4dc); skyMaterial.needsUpdate = true; } });

  const stars = decodeStars(), positions = new Float32Array(stars.count * 3), colors = new Float32Array(stars.count * 3), sizes = new Float32Array(stars.count);
  for (let i = 0; i < stars.count; i++) { const o = i * 4, p = fromEquatorial(stars.values[o], stars.values[o + 1], R_SKY * .985); positions.set(p.toArray(), i * 3);
    const [r, g, b] = starColor(stars.values[o + 3]); colors.set([r, g, b], i * 3); sizes[i] = Math.max(1.5, 7.4 - stars.values[o + 2] * .82); }
  const starGeometry = new BufferGeometry(); starGeometry.setAttribute("position", new BufferAttribute(positions, 3)); starGeometry.setAttribute("color", new BufferAttribute(colors, 3)); starGeometry.setAttribute("aSize", new BufferAttribute(sizes, 1));
  const starMaterial = new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uTime: { value: 0 }, uUp: { value: axes.up }, uTwinkle: { value: options.reducedMotion ? 0 : 1 }, uOpacity: { value: 1 } },
    vertexShader: `attribute float aSize;attribute vec3 color;varying vec3 vColor;varying float vAlpha;uniform float uTime;uniform vec3 uUp;uniform float uTwinkle;uniform float uOpacity;void main(){vec3 d=normalize(position);float h=dot(d,uUp);float nearH=1.0-smoothstep(.08,.5,abs(h));float flicker=1.0+uTwinkle*nearH*.16*sin(uTime*3.0+position.x*1.7+position.z*.9);vColor=color;vAlpha=(h<-.18?.16:1.0)*flicker*uOpacity;vec4 mv=modelViewMatrix*vec4(position,1.0);gl_PointSize=aSize*flicker;gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `varying vec3 vColor;varying float vAlpha;void main(){float d=length(gl_PointCoord-.5);float a=smoothstep(.5,0.0,d);a*=a;gl_FragColor=vec4(vColor*a*1.35,a*vAlpha);}` });
  scene.add(new Points(starGeometry, starMaterial), new AmbientLight(0x7180a0, .12));

  const sunDirection = fromEcliptic(full.planets.Sonne?.longitude ?? 0, full.planets.Sonne?.latitude ?? 0, 1), sunlight = new DirectionalLight(0xfff0ce, 4.2); sunlight.position.copy(sunDirection.clone().multiplyScalar(100)); scene.add(sunlight, sunlight.target);
  const bodyGroup = new Group(), pointGroup = new Group(), markerGroup = new Group(), pickable: { mesh: Mesh; pick: Pick }[] = [];
  for (const [name, body] of Object.entries(full.planets)) {
    const compact = chart.planets[name], position = fromEcliptic(body.longitude, body.latitude ?? 0, R_BODIES);
    if (!PHYSICAL.has(name)) { const mark = label(`${glyph(name)} ${name}`, "rgba(205,196,221,.85)", 30); mark.position.copy(fromEcliptic(body.longitude, 0, R_BAND)); mark.scale.multiplyScalar(.58); markerGroup.add(mark); continue; }
    const style = BODY[name], material = PHASED.has(name)
      ? new MeshStandardMaterial({ color: style.color, roughness: .88 })
      : new MeshBasicMaterial({ color: style.color });
    const mesh = new Mesh(new SphereGeometry(style.radius, 40, 24), material); mesh.position.copy(position); bodyGroup.add(mesh);
    pickable.push({ mesh, pick: { name, sign: compact?.sign ?? "", display: compact?.display ?? "", house: compact?.house ?? null, retrograde: compact?.retrograde ?? false,
      phase: name === "Mond" ? illuminatedFraction(body.longitude, full.planets.Sonne?.longitude ?? 0) : undefined } });
    const halo = new Sprite(new SpriteMaterial({ map: canvasDisc(name === "Sonne" ? "255,211,126" : "235,229,210"), transparent: true, blending: AdditiveBlending, depthWrite: false, depthTest: false })); halo.position.copy(position); halo.scale.setScalar(style.point); pointGroup.add(halo);
    const text = label(`${glyph(name)} ${name}`, "rgba(245,240,228,.88)", 28); text.position.copy(position.clone().multiplyScalar(.965)); text.scale.multiplyScalar(.55); pointGroup.add(text);
    // Mit echter Textur darf die Grundfarbe nicht mehr zusätzlich abdunkeln.
    void assetTexture(ASSET_KEY[name]).then(texture => { if (texture) { material.map = texture; material.color.set(0xffffff); material.needsUpdate = true; } });
    if (name === "Saturn") { const ringMaterial = new MeshBasicMaterial({ color: 0xdac795, transparent: true, opacity: .82, side: DoubleSide, depthWrite: false });
      const inner = style.radius * 1.25, outer = style.radius * 2.15, ringGeometry = new RingGeometry(inner, outer, 96);
      // RingGeometry legt die Texturkoordinaten flächig an; die Ringtextur ist aber ein
      // radialer Streifen (2048x125). Deshalb u = Abstand von innen nach außen.
      const place = ringGeometry.attributes.position, uv = ringGeometry.attributes.uv;
      for (let i = 0; i < place.count; i++) uv.setXY(i, (Math.hypot(place.getX(i), place.getY(i)) - inner) / (outer - inner), .5);
      const ring = new Mesh(ringGeometry, ringMaterial); ring.position.copy(position); ring.lookAt(new Vector3()); ring.rotateX(.35); bodyGroup.add(ring);
      void assetTexture("saturnring").then(texture => { if (texture) { ringMaterial.map = texture; ringMaterial.needsUpdate = true; } }); }
  }
  scene.add(bodyGroup, pointGroup, markerGroup);

  const astrology = new Group(); astrology.add(new LineLoop(eclipticCircle(R_BAND), new LineBasicMaterial({ color: 0xe1bd72, transparent: true, opacity: .52 })));
  for (let sign = 0; sign < 12; sign++) { const mark = label(SIGN_GLYPHS[sign], "rgba(236,199,126,.92)", 42); mark.position.copy(fromEcliptic(sign * 30 + 15, 0, R_BAND)); mark.scale.multiplyScalar(.55); astrology.add(mark); }
  for (const cusp of full.cusps) astrology.add(new Line(line([fromEcliptic(cusp, 0, R_BAND - .8), fromEcliptic(cusp, 0, R_BAND + .8)]), new LineBasicMaterial({ color: 0xe1bd72, transparent: true, opacity: .42 })));
  for (const [name, longitude] of [["AC", full.axes.AC.longitude], ["DC", full.axes.AC.longitude + 180], ["MC", full.axes.MC.longitude], ["IC", full.axes.MC.longitude + 180]] as [string, number][]) {
    const at = fromEcliptic(longitude, 0, R_BAND); astrology.add(new Line(line([at.clone().multiplyScalar(.82), at.clone().multiplyScalar(1.13)]), new LineBasicMaterial({ color: 0xf3cf86, transparent: true, opacity: .8 })));
    const text = label(name, "#f1cf8b", 30); text.position.copy(at.clone().multiplyScalar(1.08)); text.scale.multiplyScalar(.62); astrology.add(text); }
  scene.add(astrology); const aspects = new Group(); aspects.visible = false;
  for (const aspect of full.aspects) { const a = full.planets[aspect.a]?.longitude, b = full.planets[aspect.b]?.longitude, color = ASPECT_COLOR[aspect.aspect]; if (a === undefined || b === undefined || !color) continue;
    aspects.add(new Line(line([fromEcliptic(a, 0, R_BAND * .75), fromEcliptic(b, 0, R_BAND * .75)]), new LineBasicMaterial({ color, transparent: true, opacity: .38 }))); }
  scene.add(aspects);

  // Der Boden darf nur andeuten, nicht zumauern: was zur Geburtszeit unter dem Horizont stand,
  // bleibt gedämpft sichtbar, statt hinter einer fast undurchsichtigen Scheibe zu verschwinden.
  const horizon = new Group(), plane = new Mesh(new CircleGeometry(110, 96), new MeshBasicMaterial({ color: 0x08131b, side: DoubleSide, transparent: true, opacity: .5 }));
  plane.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), axes.up); plane.position.copy(axes.up.clone().multiplyScalar(-.35)); horizon.add(plane); const horizonPoints: Vector3[] = [];
  const haze = new Mesh(new RingGeometry(82, 99, 128), new MeshBasicMaterial({ color: 0x8cb4c4, side: DoubleSide, transparent: true, opacity: .08, depthWrite: false }));
  haze.quaternion.copy(plane.quaternion); haze.position.copy(axes.up.clone().multiplyScalar(.08)); horizon.add(haze);
  for (let i = 0; i <= 180; i++) horizonPoints.push(axes.north.clone().multiplyScalar(Math.cos(i / 180 * Math.PI * 2) * 96).add(axes.east.clone().multiplyScalar(Math.sin(i / 180 * Math.PI * 2) * 96)));
  horizon.add(new LineLoop(line(horizonPoints), new LineBasicMaterial({ color: 0x94afbd, transparent: true, opacity: .48 })));
  for (const [text, direction] of [["N", axes.north], ["O", axes.east], ["S", south], ["W", axes.east.clone().negate()]] as [string, Vector3][]) { const sprite = label(text, "rgba(211,225,228,.86)", 36); sprite.position.copy(direction.clone().multiplyScalar(90).add(axes.up.clone().multiplyScalar(2.2))); horizon.add(sprite); }
  scene.add(horizon);

  // Erster Blick auf etwas Sehenswertes statt in eine beliebige, oft leere Himmelsgegend:
  // der erste Himmelskörper, der zur Geburtszeit deutlich über dem Horizont stand.
  const aim = (direction: Vector3) => { pitch = Math.max(0, Math.min(72 * RAD, Math.asin(direction.dot(axes.up)))); yaw = Math.atan2(direction.dot(axes.east), direction.dot(south)); };
  const start = ["Sonne", "Mond", "Jupiter", "Venus", "Mars", "Saturn"]
    .map(name => full.planets[name] && fromEcliptic(full.planets[name].longitude, full.planets[name].latitude ?? 0, 1))
    .find(direction => direction && altitude(direction, axes.up) > 12);
  if (start) aim(start);
  const startYaw = yaw, startPitch = pitch;

  const sunAltitude = altitude(sunDirection, axes.up), dayStart = sunAltitude > 0 && !options.reducedMotion ? performance.now() : -1;
  if (dayStart > 0) handlers.onCaption("So hell war der Himmel in diesem Augenblick – jetzt werden die Sterne sichtbar.");
  const ray = new Raycaster(), pointer = new Vector2(), active = new Map<number, Vector2>(); let down = new Vector2(), dragging = false, last = new Vector2(), pinch = 0;
  function pointerDown(event: PointerEvent) { canvas.setPointerCapture(event.pointerId); active.set(event.pointerId, new Vector2(event.clientX, event.clientY)); down.set(event.clientX, event.clientY); last.copy(down); dragging = false; }
  function pointerMove(event: PointerEvent) { if (!active.has(event.pointerId)) return; active.set(event.pointerId, new Vector2(event.clientX, event.clientY)); if (active.size === 2) { const [a, b] = [...active.values()]; const distance = a.distanceTo(b); if (pinch) targetFov = Math.max(8, Math.min(65, targetFov * pinch / distance)); pinch = distance; return; }
    const dx = event.clientX - last.x, dy = event.clientY - last.y; if (Math.abs(event.clientX - down.x) + Math.abs(event.clientY - down.y) > 4) dragging = true; yaw -= dx * .0042; pitch = Math.max(-5 * RAD, Math.min(88 * RAD, pitch + dy * .0038)); last.set(event.clientX, event.clientY); }
  function pointerUp(event: PointerEvent) { active.delete(event.pointerId); pinch = 0; if (dragging) return; const rect = canvas.getBoundingClientRect(); pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1);
    ray.setFromCamera(pointer, camera); const hit = ray.intersectObjects(pickable.map(item => item.mesh), false)[0]; handlers.onPick(hit ? pickable.find(item => item.mesh === hit.object)?.pick ?? null : null); }
  function wheel(event: WheelEvent) { event.preventDefault(); targetFov = Math.max(8, Math.min(65, targetFov + Math.sign(event.deltaY) * 4)); }
  canvas.addEventListener("pointerdown", pointerDown); canvas.addEventListener("pointermove", pointerMove); canvas.addEventListener("pointerup", pointerUp); canvas.addEventListener("wheel", wheel, { passive: false });

  let measured = false, warmed = false, frames = 0, measureStart = performance.now(), running = true;
  function resize() { const rect = canvas.getBoundingClientRect(); renderer.setSize(Math.max(1, rect.width), Math.max(1, rect.height), false); camera.aspect = Math.max(1, rect.width) / Math.max(1, rect.height); camera.updateProjectionMatrix(); }
  function setQuality(next: Quality) { const count = next === "niedrig" ? Math.floor(stars.count * .55) : next === "mittel" ? Math.floor(stars.count * .78) : stars.count; starGeometry.setDrawRange(0, count);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, next === "hoch" ? 2 : next === "mittel" ? 1.5 : 1)); handlers.onQuality(next); resize(); }
  setQuality(options.quality ?? "hoch"); const observer = new ResizeObserver(resize); observer.observe(canvas); resize();
  function frame(now: number) { if (!running) return; frames++; starMaterial.uniforms.uTime.value = now / 1000; camera.fov += (targetFov - camera.fov) * .13; camera.lookAt(camera.position.clone().add(look())); camera.updateProjectionMatrix();
    const close = camera.fov < 22; bodyGroup.visible = close; pointGroup.visible = !close;
    if (dayStart > 0) { const progress = Math.min(1, (now - dayStart) / 2500); scene.background = new Color().lerpColors(new Color(0x78b4de), new Color(0x02040a), progress); skyMaterial.opacity = .15 + .85 * progress; starMaterial.uniforms.uOpacity.value = progress; if (progress === 1) handlers.onCaption(null); }
    // Die erste Sekunde geht für Shader und Texturen drauf und sagt nichts über das Gerät aus.
    if (!warmed && now - measureStart >= 1000) { warmed = true; frames = 0; measureStart = now; }
    else if (warmed && !measured && now - measureStart >= 1800) { const fps = frames * 1000 / (now - measureStart); measured = true; setQuality(fps < 30 ? "niedrig" : fps < 50 ? "mittel" : "hoch"); }
    renderer.render(scene, camera); requestAnimationFrame(frame); }
  requestAnimationFrame(frame);

  return { sunAltitude, debug: { scene, camera, horizon, bodyGroup, pointGroup, markerGroup, axes }, setAspects: (visible: boolean) => { aspects.visible = visible; }, setHorizon: (visible: boolean) => { horizon.visible = visible; }, setQuality,
    focus(name: string) { const body = full.planets[name]; if (!body || !PHYSICAL.has(name)) return; const direction = fromEcliptic(body.longitude, body.latitude ?? 0, 1);
      pitch = Math.asin(direction.dot(axes.up)); yaw = Math.atan2(direction.dot(axes.east), direction.dot(south)); targetFov = 9;
      // Unter dem Horizont sieht man durch den Boden: das gehört erklärt, nicht verschwiegen.
      handlers.onCaption(altitude(direction, axes.up) < 0
        ? `${name} stand zur Geburtszeit unter dem Horizont – du blickst durch den Boden. Mit „Horizont“ blendest du ihn aus.` : null); },
    reset() { yaw = startYaw; pitch = startPitch; targetFov = 65; handlers.onPick(null); },
    dispose() { running = false; observer.disconnect(); canvas.removeEventListener("pointerdown", pointerDown); canvas.removeEventListener("pointermove", pointerMove); canvas.removeEventListener("pointerup", pointerUp); canvas.removeEventListener("wheel", wheel); renderer.dispose(); } };
}
