// SPDX-License-Identifier: AGPL-3.0-or-later
// Die 3D-Szene: Sternenkugel, Sternbilder, Astrolabium in der Ekliptikebene,
// Planeten an ihren berechneten Positionen und der Horizont des Geburtsorts.
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, CircleGeometry, Color, DoubleSide, Group,
  Line, LineBasicMaterial, LineDashedMaterial, LineLoop, LineSegments, Mesh, MeshBasicMaterial, PerspectiveCamera,
  Points, PointsMaterial, Raycaster, Scene, SphereGeometry, Sprite, SpriteMaterial, Vector2, Vector3, WebGLRenderer,
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { ChartOutput, FullChart } from "../types";
import { SIGNS, SIGN_GLYPHS, glyph } from "../astro";
import { altitude, fromEcliptic, fromEquatorial, horizonFrame, starColor } from "./astro3d";
import sky from "../../assets/sky.json";

const R_STARS = 120, R_PLANETS = 30, R_RING_IN = 14.6, R_RING_OUT = 17.4, R_ASPECT = 10.5, R_HORIZON = 46;
const RAD = Math.PI / 180;

const BODY_STYLE: Record<string, { color: number; size: number }> = {
  Sonne: { color: 0xffd98a, size: 1.7 }, Mond: { color: 0xe8e6df, size: 1.3 }, Merkur: { color: 0xc9c2b4, size: 0.72 },
  Venus: { color: 0xf3d9a6, size: 0.9 }, Mars: { color: 0xe08a6a, size: 0.8 }, Jupiter: { color: 0xe6c99a, size: 1.15 },
  Saturn: { color: 0xd8c48a, size: 1.05 }, Uranus: { color: 0x9fd0d8, size: 0.85 }, Neptun: { color: 0x8fb0e0, size: 0.85 },
  Pluto: { color: 0xbba5b0, size: 0.6 }, Mondknoten: { color: 0xb9a6d8, size: 0.5 }, Lilith: { color: 0x9a8fb5, size: 0.45 },
  Chiron: { color: 0xa8c0a0, size: 0.45 }, Pholus: { color: 0xa09a8a, size: 0.4 },
};
const ASPECT_COLOR: Record<string, { color: number; dashed: boolean }> = {
  Trigon: { color: 0x86b8ea, dashed: false }, Sextil: { color: 0x86b8ea, dashed: true },
  Quadrat: { color: 0xea8f7c, dashed: false }, Opposition: { color: 0xea8f7c, dashed: true },
  Quinkunx: { color: 0xdcb772, dashed: true },
};

export interface SkyChart { chart: ChartOutput; full: FullChart }
export interface Pick { name: string; sign: string; display: string; house: number | null; retrograde: boolean }
export interface FlightStep { caption: string }

interface Stars { count: number; ra: Float32Array; dec: Float32Array; mag: Float32Array; bv: Float32Array }

function decodeStars(): Stars {
  const raw = atob(sky.sterne.daten);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  const values = new Float32Array(bytes.buffer);
  const count = values.length / 4;
  const ra = new Float32Array(count), dec = new Float32Array(count), mag = new Float32Array(count), bv = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    ra[i] = values[i * 4]; dec[i] = values[i * 4 + 1]; mag[i] = values[i * 4 + 2]; bv[i] = values[i * 4 + 3];
  }
  return { count, ra, dec, mag, bv };
}

function discTexture(inner = "rgba(255,255,255,1)", outer = "rgba(255,255,255,0)") {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, inner);
  gradient.addColorStop(0.35, inner);
  gradient.addColorStop(1, outer);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  return new CanvasTexture(canvas);
}

function textSprite(text: string, options: { size?: number; color?: string; font?: string; weight?: number } = {}) {
  const { size = 44, color = "#f5f0e4", font = '"Inter", system-ui, sans-serif', weight = 600 } = options;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  ctx.font = `${weight} ${size}px ${font}`;
  const width = Math.ceil(ctx.measureText(text).width) + 16;
  canvas.width = width; canvas.height = Math.ceil(size * 1.5);
  const draw = canvas.getContext("2d")!;
  draw.font = `${weight} ${size}px ${font}`;
  draw.textBaseline = "middle";
  draw.textAlign = "center";
  draw.shadowColor = "rgba(0,0,0,0.85)";
  draw.shadowBlur = 8;
  draw.fillStyle = color;
  draw.fillText(text, canvas.width / 2, canvas.height / 2);
  const material = new SpriteMaterial({ map: new CanvasTexture(canvas), transparent: true, depthTest: false, depthWrite: false });
  const sprite = new Sprite(material);
  sprite.scale.set((canvas.width / canvas.height) * 2.2, 2.2, 1);
  return sprite;
}

function lineGeometry(points: Vector3[]) {
  return new BufferGeometry().setFromPoints(points);
}

function circle(radius: number, normalBasis: { u: Vector3; v: Vector3 }, segments = 256) {
  const points: Vector3[] = [];
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    points.push(normalBasis.u.clone().multiplyScalar(Math.cos(a) * radius).add(normalBasis.v.clone().multiplyScalar(Math.sin(a) * radius)));
  }
  return lineGeometry(points);
}

export function createSky(canvas: HTMLCanvasElement, data: SkyChart, handlers: {
  onPick: (pick: Pick | null) => void;
  onCaption: (caption: string | null) => void;
}) {
  const { chart, full } = data;
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new Scene();
  scene.background = new Color(0x05060d);
  const camera = new PerspectiveCamera(55, 1, 0.1, 400);
  camera.position.set(0, 18, 52);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 4;
  controls.maxDistance = 220;
  controls.rotateSpeed = 0.5;

  // Ekliptik-Basis: Richtung des Frühlingspunkts und die dazu senkrechte Richtung in der Ekliptikebene.
  const eclipticBasis = { u: fromEcliptic(0, 0), v: fromEcliptic(90, 0) };

  // ── Sterne ──────────────────────────────────────────────────────────────
  const stars = decodeStars();
  const positions = new Float32Array(stars.count * 3);
  const colors = new Float32Array(stars.count * 3);
  const sizes = new Float32Array(stars.count);
  for (let i = 0; i < stars.count; i++) {
    const p = fromEquatorial(stars.ra[i], stars.dec[i], R_STARS);
    positions.set([p.x, p.y, p.z], i * 3);
    const [r, g, b] = starColor(stars.bv[i]);
    const brightness = Math.max(0.28, Math.min(1, 1.25 - stars.mag[i] * 0.16));
    colors.set([r * brightness, g * brightness, b * brightness], i * 3);
    sizes[i] = Math.max(1.1, 5.4 - stars.mag[i] * 0.62);
  }
  const starGeometry = new BufferGeometry();
  starGeometry.setAttribute("position", new BufferAttribute(positions, 3));
  starGeometry.setAttribute("color", new BufferAttribute(colors, 3));
  const starMaterial = new PointsMaterial({
    size: 2.6, sizeAttenuation: false, vertexColors: true, map: discTexture(), transparent: true,
    alphaTest: 0.02, depthWrite: false, blending: AdditiveBlending,
  });
  scene.add(new Points(starGeometry, starMaterial));

  // ── Sternbilder ─────────────────────────────────────────────────────────
  const constellations = new Group();
  const zodiacNames = new Group();
  for (const group of sky.sternbilder) {
    const points: Vector3[] = [];
    let sum = new Vector3();
    let n = 0;
    for (const line of group.lines) {
      for (let i = 0; i + 3 < line.length; i += 2) {
        points.push(fromEquatorial(line[i], line[i + 1], R_STARS * 0.995));
        points.push(fromEquatorial(line[i + 2], line[i + 3], R_STARS * 0.995));
      }
      for (let i = 0; i + 1 < line.length; i += 2) { sum = sum.add(fromEquatorial(line[i], line[i + 1], 1)); n++; }
    }
    if (!points.length) continue;
    const material = new LineBasicMaterial({
      color: group.zodiac ? 0xdcb772 : 0x7f90c4, transparent: true, opacity: group.zodiac ? 0.5 : 0.22, depthWrite: false,
    });
    constellations.add(new LineSegments(lineGeometry(points), material));
    if (group.zodiac && n) {
      // Blau wie die Sternbildlinien, damit sie nicht mit den goldenen Tierkreiszeichen verwechselt werden.
      const label = textSprite(group.name, { size: 34, color: "rgba(164,182,224,0.85)" });
      label.position.copy(sum.multiplyScalar(1 / n).normalize().multiplyScalar(R_STARS * 0.93));
      zodiacNames.add(label);
    }
  }
  constellations.add(zodiacNames);
  scene.add(constellations);

  // ── Astrolabium in der Ekliptikebene ────────────────────────────────────
  const astrolabe = new Group();
  const ringVertices: number[] = [];
  const ringColors: number[] = [];
  for (let sign = 0; sign < 12; sign++) {
    const tone = sign % 2 ? [0.86, 0.72, 0.45] : [0.55, 0.45, 0.3];
    for (let step = 0; step < 15; step++) {
      const a0 = (sign * 30 + step * 2) * RAD, a1 = (sign * 30 + (step + 1) * 2) * RAD;
      const at = (angle: number, radius: number) =>
        eclipticBasis.u.clone().multiplyScalar(Math.cos(angle) * radius).add(eclipticBasis.v.clone().multiplyScalar(Math.sin(angle) * radius));
      const p1 = at(a0, R_RING_IN), p2 = at(a1, R_RING_IN), p3 = at(a1, R_RING_OUT), p4 = at(a0, R_RING_OUT);
      for (const p of [p1, p2, p3, p1, p3, p4]) { ringVertices.push(p.x, p.y, p.z); ringColors.push(tone[0], tone[1], tone[2]); }
    }
  }
  const ringGeometry = new BufferGeometry();
  ringGeometry.setAttribute("position", new BufferAttribute(new Float32Array(ringVertices), 3));
  ringGeometry.setAttribute("color", new BufferAttribute(new Float32Array(ringColors), 3));
  astrolabe.add(new Mesh(ringGeometry, new MeshBasicMaterial({
    vertexColors: true, transparent: true, opacity: 0.16, side: DoubleSide, depthWrite: false,
  })));
  for (const radius of [R_RING_IN, R_RING_OUT]) {
    astrolabe.add(new LineLoop(circle(radius, eclipticBasis), new LineBasicMaterial({ color: 0xdcb772, transparent: true, opacity: 0.55 })));
  }
  const at = (lonDeg: number, radius: number) => fromEcliptic(lonDeg, 0, radius);
  for (let sign = 0; sign < 12; sign++) {
    astrolabe.add(new Line(lineGeometry([at(sign * 30, R_RING_IN), at(sign * 30, R_RING_OUT)]),
      new LineBasicMaterial({ color: 0xdcb772, transparent: true, opacity: 0.45 })));
    const label = textSprite(SIGN_GLYPHS[sign], { size: 46, color: "rgba(240,207,138,0.95)", font: '"Enki Symbols", sans-serif', weight: 400 });
    label.position.copy(at(sign * 30 + 15, (R_RING_IN + R_RING_OUT) / 2));
    label.scale.multiplyScalar(0.62);
    astrolabe.add(label);
    const name = textSprite(SIGNS[sign], { size: 26, color: "rgba(220,183,114,0.6)" });
    name.position.copy(at(sign * 30 + 15, R_RING_OUT + 1.6));
    name.scale.multiplyScalar(0.55);
    astrolabe.add(name);
  }
  // Häuser und Achsen
  for (const [index, cusp] of full.cusps.entries()) {
    astrolabe.add(new Line(lineGeometry([at(cusp, R_ASPECT), at(cusp, R_RING_IN)]),
      new LineBasicMaterial({ color: 0xdcb772, transparent: true, opacity: index % 3 === 0 ? 0.5 : 0.22 })));
  }
  for (const [name, lon] of [["AC", full.axes.AC.longitude], ["DC", full.axes.AC.longitude + 180],
    ["MC", full.axes.MC.longitude], ["IC", full.axes.MC.longitude + 180]] as [string, number][]) {
    astrolabe.add(new Line(lineGeometry([at(lon, R_ASPECT * 0.2), at(lon, R_RING_OUT + 1)]),
      new LineBasicMaterial({ color: 0xf0cf8a, transparent: true, opacity: name === "AC" || name === "MC" ? 0.85 : 0.45 })));
    const label = textSprite(name, { size: 32, color: "rgba(240,207,138,0.95)" });
    label.position.copy(at(lon, R_RING_OUT + 3.2));
    label.scale.multiplyScalar(0.7);
    astrolabe.add(label);
  }
  // Aspekte als Sehnen im Inneren
  const byName = new Map(Object.entries(full.planets));
  for (const aspect of full.aspects) {
    const style = ASPECT_COLOR[aspect.aspect];
    const lonA = aspect.a === "AC" ? full.axes.AC.longitude : aspect.a === "MC" ? full.axes.MC.longitude : byName.get(aspect.a)?.longitude;
    const lonB = aspect.b === "AC" ? full.axes.AC.longitude : aspect.b === "MC" ? full.axes.MC.longitude : byName.get(aspect.b)?.longitude;
    if (!style || lonA === undefined || lonB === undefined) continue;
    const geometry = lineGeometry([at(lonA, R_ASPECT), at(lonB, R_ASPECT)]);
    const material = style.dashed
      ? new LineDashedMaterial({ color: style.color, transparent: true, opacity: 0.5, dashSize: 0.8, gapSize: 0.6 })
      : new LineBasicMaterial({ color: style.color, transparent: true, opacity: 0.5 });
    const line = new Line(geometry, material);
    if (style.dashed) line.computeLineDistances();
    astrolabe.add(line);
  }
  scene.add(astrolabe);

  // ── Planeten ────────────────────────────────────────────────────────────
  const planets = new Group();
  const pickable: { mesh: Mesh; pick: Pick }[] = [];
  for (const [name, body] of Object.entries(full.planets)) {
    const style = BODY_STYLE[name] ?? { color: 0xcccccc, size: 0.6 };
    const position = fromEcliptic(body.longitude, body.latitude ?? 0, R_PLANETS);
    const mesh = new Mesh(new SphereGeometry(style.size, 24, 16), new MeshBasicMaterial({ color: style.color }));
    mesh.position.copy(position);
    planets.add(mesh);
    const compact = chart.planets[name];
    pickable.push({ mesh, pick: { name, sign: compact?.sign ?? "", display: compact?.display ?? "", house: compact?.house ?? null, retrograde: compact?.retrograde ?? false } });
    const minor = !["Sonne", "Mond", "Merkur", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptun", "Pluto"].includes(name);
    const halo = new Sprite(new SpriteMaterial({
      map: discTexture(`rgba(255,240,200,${name === "Sonne" ? 0.5 : 0.22})`, "rgba(255,220,160,0)"),
      transparent: true, blending: AdditiveBlending, depthWrite: false, depthTest: false,
    }));
    halo.position.copy(position);
    halo.scale.setScalar(name === "Sonne" ? 7 : style.size * 2.6);
    planets.add(halo);
    const label = textSprite(`${glyph(name)} ${name}`, {
      size: 30, color: minor ? "rgba(200,196,186,0.7)" : "rgba(245,240,228,0.9)", font: '"Enki Symbols", "Inter", sans-serif',
    });
    label.position.copy(position.clone().multiplyScalar(1.05));
    label.scale.multiplyScalar(minor ? 0.45 : 0.58);
    planets.add(label);
    // Lot auf die Ekliptik zeigt die Breite über oder unter der Bahnebene.
    planets.add(new Line(lineGeometry([position, fromEcliptic(body.longitude, 0, R_PLANETS)]),
      new LineBasicMaterial({ color: style.color, transparent: true, opacity: 0.35 })));
  }
  scene.add(planets);

  // ── Horizont des Geburtsorts ────────────────────────────────────────────
  const horizon = new Group();
  const horizonAxes = horizonFrame(full.jd_ut1 ?? 2451545, full.input?.lat ?? 0, full.input?.lon ?? 0);
  const basis = { u: horizonAxes.north, v: horizonAxes.east };
  horizon.add(new LineLoop(circle(R_HORIZON, basis), new LineBasicMaterial({ color: 0xbcd2d6, transparent: true, opacity: 0.8 })));
  horizon.add(new LineLoop(circle(R_HORIZON * 0.985, basis), new LineBasicMaterial({ color: 0x6f8a90, transparent: true, opacity: 0.4 })));
  const ground = new Mesh(new CircleGeometry(R_HORIZON, 96), new MeshBasicMaterial({
    color: 0x101c26, transparent: true, opacity: 0.55, side: DoubleSide, depthWrite: false,
  }));
  ground.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), horizonAxes.up);
  horizon.add(ground);
  for (const [label, direction] of [["N", horizonAxes.north], ["O", horizonAxes.east],
    ["S", horizonAxes.north.clone().negate()], ["W", horizonAxes.east.clone().negate()]] as [string, Vector3][]) {
    const sprite = textSprite(label, { size: 34, color: "rgba(188,210,214,0.95)" });
    sprite.position.copy(direction.clone().multiplyScalar(R_HORIZON + 3));
    sprite.scale.multiplyScalar(0.9);
    horizon.add(sprite);
  }
  const sunBody = full.planets.Sonne;
  const sunDirection = sunBody ? fromEcliptic(sunBody.longitude, 0, 1) : new Vector3(0, 1, 0);
  const sunAltitude = altitude(sunDirection, horizonAxes.up);
  if (sunAltitude > 0) {
    // Tageslicht nur andeuten, damit die Sterne sichtbar bleiben.
    const daylight = new Sprite(new SpriteMaterial({
      map: discTexture("rgba(120,170,255,0.12)", "rgba(110,160,255,0)"),
      transparent: true, blending: AdditiveBlending, depthWrite: false, depthTest: false,
    }));
    daylight.position.copy(sunDirection.clone().multiplyScalar(R_PLANETS * 1.6));
    daylight.scale.setScalar(55);
    horizon.add(daylight);
  }
  scene.add(horizon);

  // ── Auswahl per Klick ───────────────────────────────────────────────────
  const raycaster = new Raycaster();
  raycaster.params.Points = { threshold: 2 };
  const pointer = new Vector2();
  let downAt = { x: 0, y: 0, time: 0 };
  const onDown = (event: PointerEvent) => { downAt = { x: event.clientX, y: event.clientY, time: performance.now() }; stopFlight(); };
  const onUp = (event: PointerEvent) => {
    if (Math.hypot(event.clientX - downAt.x, event.clientY - downAt.y) > 6 || performance.now() - downAt.time > 600) return;
    const rect = canvas.getBoundingClientRect();
    pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(pickable.map(p => p.mesh), false)[0];
    handlers.onPick(hit ? pickable.find(p => p.mesh === hit.object)?.pick ?? null : null);
  };
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointerup", onUp);

  // ── Geführter Flug ──────────────────────────────────────────────────────
  type Key = { position: Vector3; target: Vector3; caption: string; seconds: number };
  let flight: { keys: Key[]; index: number; elapsed: number; from: Vector3; fromTarget: Vector3 } | null = null;
  const towards = (direction: Vector3, distance: number, lift = 0.25) =>
    direction.clone().normalize().multiplyScalar(distance).add(new Vector3(0, distance * lift, 0));

  function flightKeys(): Key[] {
    const sun = full.planets.Sonne ? fromEcliptic(full.planets.Sonne.longitude, 0, 1) : new Vector3(1, 0, 0);
    const moon = full.planets.Mond ? fromEcliptic(full.planets.Mond.longitude, 0, 1) : new Vector3(0, 0, 1);
    const ac = fromEcliptic(full.axes.AC.longitude, 0, 1);
    const name = chart.input.name ? `${chart.input.name}s Himmel` : "Dein Himmel";
    return [
      { position: new Vector3(0, 40, 150), target: new Vector3(), seconds: 5,
        caption: `${name}: der Sternenhimmel am ${chart.input.date.split("-").reverse().join(".")} über ${chart.input.place.split(",")[0]}.` },
      { position: new Vector3(0, 22, 62), target: new Vector3(), seconds: 5,
        caption: "In der Mitte dein Horoskop: der Tierkreis als goldener Ring, die Achsen und die Aspektlinien." },
      { position: towards(sun, 46), target: sun.clone().multiplyScalar(R_PLANETS), seconds: 5,
        caption: `Deine Sonne steht in ${chart.planets.Sonne?.sign ?? ""} – dein Wesenskern.` },
      { position: towards(moon, 42), target: moon.clone().multiplyScalar(R_PLANETS), seconds: 5,
        caption: `Dein Mond in ${chart.planets.Mond?.sign ?? ""} – deine Gefühlswelt.` },
      { position: towards(ac, 40, 0.1), target: ac.clone().multiplyScalar(R_RING_OUT), seconds: 5,
        caption: `Dein Aszendent in ${chart.axes.AC?.sign ?? ""} – hier ging der Tierkreis auf, als du geboren wurdest.` },
      { position: new Vector3(0, 26, 70), target: new Vector3(), seconds: 4,
        caption: "Sieh dich frei um: ziehen zum Drehen, zwei Finger oder Mausrad zum Zoomen. Tippe einen Planeten an." },
    ];
  }

  function startFlight() {
    flight = { keys: flightKeys(), index: 0, elapsed: 0, from: camera.position.clone(), fromTarget: controls.target.clone() };
    controls.enabled = false;
    handlers.onCaption(flight.keys[0].caption);
  }
  function stopFlight() {
    if (!flight) return;
    flight = null;
    controls.enabled = true;
    handlers.onCaption(null);
  }

  const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  let last = performance.now();
  let running = true;

  function frame(now: number) {
    if (!running) return;
    const delta = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (flight) {
      const key = flight.keys[flight.index];
      flight.elapsed += delta;
      const t = ease(Math.min(1, flight.elapsed / key.seconds));
      camera.position.lerpVectors(flight.from, key.position, t);
      controls.target.lerpVectors(flight.fromTarget, key.target, t);
      camera.lookAt(controls.target);
      if (flight.elapsed >= key.seconds) {
        flight.index += 1;
        flight.elapsed = 0;
        flight.from = camera.position.clone();
        flight.fromTarget = controls.target.clone();
        if (flight.index >= flight.keys.length) stopFlight();
        else handlers.onCaption(flight.keys[flight.index].caption);
      }
    } else {
      controls.update();
    }
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(1, rect.width), height = Math.max(1, rect.height);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  return {
    startFlight,
    stopFlight,
    sunAltitude,
    debug: { scene, camera, controls, horizon, planets, pickable, horizonAxes },
    setConstellations: (visible: boolean) => { constellations.visible = visible; },
    setHorizon: (visible: boolean) => { horizon.visible = visible; },
    focus(name: string) {
      const body = full.planets[name];
      if (!body) return;
      stopFlight();
      const direction = fromEcliptic(body.longitude, 0, 1);
      controls.target.copy(direction.clone().multiplyScalar(R_PLANETS));
      camera.position.copy(towards(direction, 44));
      camera.lookAt(controls.target);
    },
    reset() {
      stopFlight();
      controls.target.set(0, 0, 0);
      camera.position.set(0, 22, 62);
      camera.lookAt(controls.target);
    },
    dispose() {
      running = false;
      observer.disconnect();
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointerup", onUp);
      controls.dispose();
      renderer.dispose();
    },
  };
}
