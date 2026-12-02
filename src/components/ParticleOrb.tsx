import { useEffect, useRef, useState } from 'react';
import type { Template } from '../db';
import { edgeEntered, touchAxis } from '../calendarGesture';
import { native } from '../native';
import {
  MAX_PARTICLES, fitFont, project, scatterPhase, scrollFade, spherePoints, truncateText,
  type Projected,
} from '../particleOrb';
import { startSession } from '../sessions';
import { rubberAtEdge, rubberBand } from '../tabSwipe';
import type { OrbContent } from '../today';

/** Kugel und Wort teilen sich MAX_PARTICLES. */
const SPHERE_COUNT = 380;
const TEXT_MAX = MAX_PARTICLES - SPHERE_COUNT;
const ROTATION_PER_MS = 0.00022;
/** Anteil der Kugelbreite für das Wort, Basis-Schriftgröße als Anteil der Kugelbreite. */
const TEXT_WIDTH = 0.74;
const BASE_FONT = 0.2;
const SCATTER_SHARE = 0.45;
const TOKENS = ['--text', '--muted', '--accent', '--ok', '--cardio'] as const;

const SPHERE = spherePoints(SPHERE_COUNT);
/** Fester Pseudo-Zufall pro Partikel: gleiche Kugel bei jedem Start. */
const noise = (i: number) => {
  const v = Math.sin(i * 12.9898) * 43758.5453;
  return v - Math.floor(v);
};
/** Index in TOKENS: meist Text/Grau, ein paar in Akzent, Grün und Cardio-Blau. */
const SPHERE_COLOR = SPHERE.map((_, i) => {
  const n = noise(i + 0.5);
  return n < 0.04 ? 2 : n < 0.07 ? 3 : n < 0.1 ? 4 : n < 0.45 ? 0 : 1;
});
const SPHERE_FLICKER = SPHERE.map((_, i) => noise(i + 0.25) * Math.PI * 2);

interface TextParticles { count: number; size: number; x: Float32Array; y: Float32Array; dx: Float32Array; dy: Float32Array }

/** Zeichnet das Wort unsichtbar und macht aus seinen deckenden Pixeln höchstens TEXT_MAX Partikel (Koordinaten in CSS-Pixeln). */
function sampleText(word: string, size: number, screenDpr: number, color: string, family: string): TextParticles {
  // Mindestens dreifach abtasten, damit das Raster auch auf einfachen Displays fein wählbar ist.
  const dpr = Math.max(3, screenDpr);
  const tp: TextParticles = {
    count: 0, size: 1, x: new Float32Array(TEXT_MAX), y: new Float32Array(TEXT_MAX), dx: new Float32Array(TEXT_MAX), dy: new Float32Array(TEXT_MAX),
  };
  const off = document.createElement('canvas');
  const w = Math.round(size * dpr);
  off.width = w;
  off.height = w;
  const ctx = off.getContext('2d', { willReadFrequently: true });
  if (!ctx || w === 0) return tp;

  const font = (px: number) => `700 ${px * dpr}px ${family}`;
  const available = size * TEXT_WIDTH * dpr;
  const base = Math.round(size * BASE_FONT);
  ctx.font = font(base);
  const px = fitFont(ctx.measureText(word).width, base, available);
  ctx.font = font(px);
  const text = truncateText(word, (s) => ctx.measureText(s).width, available);
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, w / 2);

  const data = ctx.getImageData(0, 0, w, w).data;
  const opaque = (x: number, y: number) => data[(y * w + x) * 4 + 3] > 110;
  // Kleinstes Raster, das ins Budget passt.
  let step = Math.round(dpr);
  for (; ; step++) {
    let n = 0;
    for (let y = 0; y < w; y += step) for (let x = 0; x < w; x += step) if (opaque(x, y)) n++;
    if (n <= TEXT_MAX) break;
  }
  let i = 0;
  for (let y = 0; y < w; y += step) {
    for (let x = 0; x < w; x += step) {
      if (!opaque(x, y)) continue;
      tp.x[i] = x / dpr;
      tp.y[i] = y / dpr;
      // Nur ein Teil fliegt in der Streu-Phase weg, der Rest hält das Wort lesbar.
      if (noise(i + 0.75) < SCATTER_SHARE) {
        const a = noise(i + 0.1) * Math.PI * 2;
        const d = size * (0.08 + 0.3 * noise(i + 0.6));
        tp.dx[i] = Math.cos(a) * d;
        tp.dy[i] = Math.sin(a) * d;
      }
      i++;
    }
  }
  tp.count = i;
  tp.size = step / dpr;
  return tp;
}

/** Partikel-Kugel mit dem heutigen Training in der Mitte, darunter der Chip; beide führen zum selben Ziel. */
export function ParticleOrb({ content, openWorkout, goTraining }: {
  content: OrbContent<Template>;
  openWorkout: (id: string) => void;
  goTraining: () => void;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const orbRef = useRef<HTMLButtonElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [busy, setBusy] = useState(false);
  const { word, chip, action } = content;

  const run = async () => {
    if (action.type === 'open') openWorkout(action.sessionId);
    else if (action.type === 'training') goTraining();
    else {
      if (busy) return;
      setBusy(true);
      const id = await startSession(action.template);
      setBusy(false);
      openWorkout(id);
    }
  };

  // Zeichnen: läuft nur, solange die Kugel sichtbar und die App offen ist.
  useEffect(() => {
    const orb = orbRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!orb || !canvas || !ctx) return;

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const colors: string[] = TOKENS.map(() => '');
    const p: Projected = { x: 0, y: 0, depth: 0 };
    let family = '';
    let size = 0;
    let text: TextParticles | null = null;
    let inView = false;
    let raf = 0;

    const readTheme = () => {
      const cs = getComputedStyle(document.documentElement);
      TOKENS.forEach((t, i) => { colors[i] = cs.getPropertyValue(t).trim(); });
      family = getComputedStyle(document.body).fontFamily;
    };

    const layout = () => {
      size = orb.clientWidth;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(size * dpr);
      canvas.height = Math.round(size * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      text = size > 0 ? sampleText(word, size, dpr, colors[0], family) : null;
    };

    /** t = null: ruhiges Standbild ohne Drehung, Flimmern und Streuen. */
    const draw = (t: number | null) => {
      ctx.clearRect(0, 0, size, size);
      const c = size / 2;
      const radius = c - 2;
      const angle = t === null ? 0 : t * ROTATION_PER_MS;
      for (let k = 0; k < TOKENS.length; k++) {
        ctx.fillStyle = colors[k];
        for (let i = 0; i < SPHERE.length; i++) {
          if (SPHERE_COLOR[i] !== k) continue;
          project(SPHERE[i], angle, radius, c, c, p);
          const flicker = t === null ? 0.85 : 0.7 + 0.3 * Math.sin(t * 0.004 + SPHERE_FLICKER[i]);
          ctx.globalAlpha = (0.2 + 0.7 * p.depth) * flicker;
          const s = 0.9 + 1.1 * p.depth;
          ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
        }
      }
      if (!text) return;
      const phase = t === null ? 0 : scatterPhase(t);
      ctx.fillStyle = colors[0];
      ctx.globalAlpha = 1;
      const s = text.size;
      if (phase === 0) {
        for (let i = 0; i < text.count; i++) ctx.fillRect(text.x[i], text.y[i], s, s);
        return;
      }
      for (let i = 0; i < text.count; i++) {
        const moving = text.dx[i] !== 0 || text.dy[i] !== 0;
        ctx.globalAlpha = moving ? 1 - 0.6 * phase : 1;
        ctx.fillRect(text.x[i] + text.dx[i] * phase, text.y[i] + text.dy[i] * phase, s, s);
      }
    };

    const frame = (t: number) => {
      draw(t);
      raf = requestAnimationFrame(frame);
    };
    /** Startet oder stoppt die Schleife; mit reduzierter Bewegung gibt es nur ein Standbild. */
    const sync = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      if (motion.matches) draw(null);
      else if (inView && document.visibilityState !== 'hidden') raf = requestAnimationFrame(frame);
    };

    readTheme();
    layout();
    sync();

    const io = new IntersectionObserver((entries) => {
      inView = entries[entries.length - 1].isIntersecting;
      sync();
    });
    io.observe(orb);
    const ro = new ResizeObserver(() => {
      if (orb.clientWidth === size) return;
      layout();
      sync();
    });
    ro.observe(orb);
    const mo = new MutationObserver(() => {
      readTheme();
      layout();
      sync();
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    document.addEventListener('visibilitychange', sync);
    motion.addEventListener('change', sync);

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      mo.disconnect();
      document.removeEventListener('visibilitychange', sync);
      motion.removeEventListener('change', sync);
    };
  }, [word]);

  // Scrollen blendet aus; ganz oben nach unten ziehen federt die Kugel.
  useEffect(() => {
    const wrap = wrapRef.current;
    const orb = orbRef.current;
    if (!wrap || !orb) return;

    const onScroll = () => {
      const bottom = orb.getBoundingClientRect().bottom + window.scrollY;
      orb.style.opacity = String(scrollFade(window.scrollY, bottom));
    };
    onScroll();

    let start: { x: number; y: number; axis: 'x' | 'y' | 'none' | null } | null = null;
    let edge = false;
    const settle = () => {
      start = null;
      if (!wrap.style.transform) return;
      wrap.classList.add('orb-settle');
      wrap.style.transform = '';
    };
    const onStart = (e: TouchEvent) => {
      start = null;
      if (e.touches.length !== 1 || window.scrollY > 0) return;
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      start = { x: e.touches[0].clientX, y: e.touches[0].clientY, axis: null };
      edge = false;
    };
    // Kein preventDefault: Tab-Wischen und normales Scrollen bleiben unberührt.
    const onMove = (e: TouchEvent) => {
      if (!start) return;
      if (e.touches.length !== 1) { settle(); return; }
      const dx = e.touches[0].clientX - start.x;
      const dy = e.touches[0].clientY - start.y;
      if (start.axis === null) start.axis = touchAxis(dx, dy);
      if (start.axis === null) return;
      if (start.axis !== 'y' || window.scrollY > 0) { settle(); return; }
      wrap.classList.remove('orb-settle');
      const atEdge = dy > 0 && rubberAtEdge(dy, wrap.offsetHeight);
      if (edgeEntered(edge, atEdge)) void native.edge();
      edge = atEdge;
      wrap.style.transform = dy > 0 ? `translateY(${rubberBand(dy, wrap.offsetHeight)}px)` : '';
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('touchstart', onStart, { passive: true });
    document.addEventListener('touchmove', onMove, { passive: true });
    document.addEventListener('touchend', settle);
    document.addEventListener('touchcancel', settle);
    return () => {
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('touchstart', onStart);
      document.removeEventListener('touchmove', onMove);
      document.removeEventListener('touchend', settle);
      document.removeEventListener('touchcancel', settle);
    };
  }, []);

  return (
    <div className="orb-wrap" ref={wrapRef}>
      <button className="orb" ref={orbRef} onClick={run} disabled={busy} aria-label={`${word}: ${chip.replace(' ›', '')}`}>
        <canvas ref={canvasRef} aria-hidden="true" />
      </button>
      <button className="chip orb-chip" onClick={run} disabled={busy} aria-label={chip.replace(' ›', '')}>{chip}</button>
    </div>
  );
}
