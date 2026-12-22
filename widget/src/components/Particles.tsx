// SPDX-License-Identifier: AGPL-3.0-or-later
import { useEffect, useRef } from "react";

interface Particle {
  x: number;
  y: number;
  radius: number;
  alpha: number;
  speed: number;
  sway: number;
  phase: number;
  frequency: number;
  depth: number;
}

const DPR_LIMIT = 1.5;
const MIN_RATIO = 0.2;   // nur gegen entartete Bitmaps, nicht als Schaerfegarantie
const PIXEL_BUDGET = 2_200_000;
const MIN_PARTICLES = 24;
const MAX_PARTICLES = 70;
const CSS_PIXELS_PER_PARTICLE = 26_000;

export function Particles() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let width = 0;
    let height = 0;
    let ratio = 1;
    let frame = 0;
    let previous = 0;
    let scrollY = window.scrollY;
    let sprite = document.createElement("canvas");
    let particles: Particle[] = [];

    const makeParticle = (atBottom = false): Particle => ({
      x: Math.random() * width,
      y: atBottom ? height + 8 + Math.random() * 24 : Math.random() * height,
      radius: 1 + Math.random() * 3,
      alpha: 0.08 + Math.random() * 0.27,
      speed: 3 + Math.random() * 9,
      sway: 5 + Math.random() * 18,
      phase: Math.random() * Math.PI * 2,
      frequency: 0.05 + Math.random() * 0.13,
      depth: 0.25 + Math.random() * 0.75,
    });

    const prepareSprite = () => {
      const styles = getComputedStyle(document.documentElement);
      // Ein leerer Token würde addColorStop werfen und den ganzen Effekt lautlos abschalten.
      const token = (name: string, fallback: string) => styles.getPropertyValue(name).trim() || fallback;
      const auroraA = token("--aurora-a", "rgba(72, 58, 140, 0.5)");
      const auroraB = token("--aurora-b", "rgba(120, 72, 128, 0.42)");
      const glow = token("--glow", "rgba(220, 183, 114, 0.55)");
      const side = Math.ceil(32 * ratio);
      sprite = document.createElement("canvas");
      sprite.width = side;
      sprite.height = side;
      const spriteContext = sprite.getContext("2d");
      if (!spriteContext) return;
      const center = side / 2;
      const gradient = spriteContext.createRadialGradient(center, center, 0, center, center, center);
      try {
        gradient.addColorStop(0, glow);
        gradient.addColorStop(0.3, auroraA);
        gradient.addColorStop(0.68, auroraB);
        gradient.addColorStop(1, "rgba(0, 0, 0, 0)");
      } catch { return; }  // Unbrauchbare Farbangabe: lieber kein Staub als eine tote Ansicht.
      spriteContext.fillStyle = gradient;
      spriteContext.fillRect(0, 0, side, side);
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const area = Math.max(1, width * height);
      // Das Budget ist eine harte Obergrenze und darf nicht von einer Mindestschärfe
      // ausgehebelt werden: bei sehr großer Fläche wird der Staub eben weicher.
      // MIN_RATIO verhindert nur eine entartete Bitmap.
      ratio = Math.max(MIN_RATIO, Math.min(window.devicePixelRatio || 1, DPR_LIMIT,
        Math.sqrt(PIXEL_BUDGET / area)));
      canvas.width = Math.max(1, Math.round(width * ratio));
      canvas.height = Math.max(1, Math.round(height * ratio));
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      // Telefon: halb so viel Staub, damit Text und Akku Vorrang haben.
      const coarse = window.matchMedia?.("(pointer: coarse)").matches ?? false;
      const targetCount = Math.max(coarse ? 10 : MIN_PARTICLES, Math.min(MAX_PARTICLES,
        Math.round(area / CSS_PIXELS_PER_PARTICLE * (coarse ? 0.5 : 1))));
      while (particles.length < targetCount) particles.push(makeParticle());
      if (particles.length > targetCount) particles.length = targetCount;
      for (const particle of particles) {
        particle.x = Math.min(particle.x, width);
        particle.y = Math.min(particle.y, height);
      }
      prepareSprite();
      if (motion.matches) draw(0);
    };

    const draw = (time: number) => {
      context.clearRect(0, 0, width, height);
      context.save();
      context.globalCompositeOperation = "lighter";
      for (const particle of particles) {
        const x = particle.x + Math.sin(time * 0.001 * particle.frequency + particle.phase) * particle.sway;
        const y = particle.y - scrollY * particle.depth * 0.12;
        const size = particle.radius * 6;
        context.globalAlpha = particle.alpha;
        context.drawImage(sprite, x - size / 2, y - size / 2, size, size);
      }
      context.restore();
    };

    const stop = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      previous = 0;
    };

    const tick = (time: number) => {
      const delta = previous ? Math.min((time - previous) / 1000, 0.1) : 0;
      previous = time;
      for (const particle of particles) {
        particle.y -= particle.speed * delta;
        if (particle.y + particle.radius * 3 < 0) Object.assign(particle, makeParticle(true));
      }
      draw(time);
      frame = requestAnimationFrame(tick);
    };

    const start = () => {
      stop();
      if (motion.matches || document.visibilityState === "hidden") {
        draw(0);
        return;
      }
      frame = requestAnimationFrame(tick);
    };

    const onVisibility = () => document.visibilityState === "hidden" ? stop() : start();
    const onMotion = () => start();
    const onScroll = () => { scrollY = window.scrollY; };
    const onTheme = () => {
      prepareSprite();
      if (motion.matches) draw(0);
    };
    const themeObserver = new MutationObserver(onTheme);

    resize();
    start();
    window.addEventListener("resize", resize);
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    motion.addEventListener("change", onMotion);
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    return () => {
      stop();
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", onVisibility);
      motion.removeEventListener("change", onMotion);
      themeObserver.disconnect();
    };
  }, []);

  return <canvas ref={canvasRef} className="light-dust" aria-hidden="true" />;
}
