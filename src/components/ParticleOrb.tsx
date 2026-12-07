import { useEffect, useRef, useState } from 'react';
import type { Template } from '../db';
import { edgeEntered, touchAxis } from '../calendarGesture';
import { native } from '../native';
import {
  EDGE_PAD, PUSH_RADIUS, PUSH_STRENGTH, edgeFade, isDrag, jitter, jitterAngle, jitterFactor, repel, springStep,
} from '../orbTouch';
import {
  MAX_PARTICLES, fitFont, fitWord, project, scatterPhase, scrollFade, sphereAlpha, spherePoints,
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
/** Das Wort in der Kugel: Partikel-Budget, Breite und Schrift als Anteil der Kugelbreite, Punkt als Anteil des Rasters. */
const WORD_SHAPE: TextShape = { budget: TEXT_MAX, width: TEXT_WIDTH, font: BASE_FONT, dot: 1 };
/** Die Momentum-Zahl steht allein: alle Partikel, große Schrift („100“ passt in die Breite), Punkte mit Lücke. */
const NUMBER_SHAPE: TextShape = { budget: MAX_PARTICLES, width: 0.92, font: 0.8, dot: 0.62 };
const SCATTER_SHARE = 0.45;
const TOKENS = ['--orb-dot', '--orb-dot-dim', '--accent', '--ok', '--cardio'] as const;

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
/** Eigene Abweichung pro Partikel beim Wegschieben, einmal gerechnet. */
const JITTER_COS = Float32Array.from({ length: MAX_PARTICLES }, (_, i) => Math.cos(jitterAngle(i)));
const JITTER_SIN = Float32Array.from({ length: MAX_PARTICLES }, (_, i) => Math.sin(jitterAngle(i)));
const JITTER_FACTOR = Float32Array.from({ length: MAX_PARTICLES }, (_, i) => jitterFactor(i));

interface TextShape { budget: number; width: number; font: number; dot: number }
interface TextParticles { count: number; size: number; x: Float32Array; y: Float32Array; dx: Float32Array; dy: Float32Array }

/** Zeichnet das Wort unsichtbar und macht aus seinen deckenden Pixeln höchstens shape.budget Partikel (Koordinaten in CSS-Pixeln). */
function sampleText(word: string, size: number, screenDpr: number, color: string, family: string, shape: TextShape): TextParticles {
  // Mindestens dreifach abtasten, damit das Raster auch auf einfachen Displays fein wählbar ist.
  const dpr = Math.max(3, screenDpr);
  const tp: TextParticles = {
    count: 0, size: 1, x: new Float32Array(shape.budget), y: new Float32Array(shape.budget), dx: new Float32Array(shape.budget), dy: new Float32Array(shape.budget),
  };
  const off = document.createElement('canvas');
  const w = Math.round(size * dpr);
  off.width = w;
  off.height = w;
  const ctx = off.getContext('2d', { willReadFrequently: true });
  if (!ctx || w === 0) return tp;

  const font = (px: number) => `700 ${px * dpr}px ${family}`;
  const available = size * shape.width * dpr;
  const base = Math.round(size * shape.font);
  const measure = (s: string) => ctx.measureText(s).width;
  ctx.font = font(base);
  ctx.font = font(fitFont(measure(word), base, available));
  const text = fitWord(word, measure, available);
  if (text !== word) {
    // Die Schrift passt zu dem, was wirklich gezeichnet wird: ohne Häkchen darf sie wieder größer sein.
    ctx.font = font(base);
    ctx.font = font(fitFont(measure(text), base, available));
  }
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
    if (n <= shape.budget) break;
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
  tp.size = (step / dpr) * shape.dot;
  return tp;
}

/** Partikel-Kugel mit dem heutigen Training in der Mitte; mit Momentum bilden die Partikel stattdessen die Zahl, und Antippen tut nichts. */
export function ParticleOrb({ content, momentum, openWorkout, goTraining }: {
  content: OrbContent<Template>;
  momentum: number | null;
  openWorkout: (id: string) => void;
  goTraining: () => void;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const orbRef = useRef<HTMLElement | null>(null);
  const setOrb = (el: HTMLElement | null) => { orbRef.current = el; };
  const canvasRef = useRef<HTMLCanvasElement>(null);
  /** Die laufende Berührung wurde zum Ziehen: der Klick danach startet nichts. */
  const dragged = useRef(false);
  const [busy, setBusy] = useState(false);
  const { word, chip, action } = content;
  const isNumber = momentum !== null;
  const shown = isNumber ? String(momentum) : word;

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

  const tap = () => {
    if (dragged.current) dragged.current = false;
    else void run();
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
    // Gezeichnete Kugelpunkte eines Bildes, damit die Farbdurchgänge nicht neu rechnen.
    const sx = new Float32Array(SPHERE_COUNT);
    const sy = new Float32Array(SPHERE_COUNT);
    const depth = new Float32Array(SPHERE_COUNT);
    // Versatz und Tempo pro Partikel durch den Finger: erst die Kugel, ab SPHERE_COUNT das Wort; die Zahl beginnt bei 0.
    const textStart = isNumber ? 0 : SPHERE_COUNT;
    const ox = new Float32Array(MAX_PARTICLES);
    const oy = new Float32Array(MAX_PARTICLES);
    const vx = new Float32Array(MAX_PARTICLES);
    const vy = new Float32Array(MAX_PARTICLES);
    const push = { x: 0, y: 0 };
    const spring = { pos: 0, vel: 0 };
    const finger = { active: false, x: 0, y: 0 };
    let touch: { x: number; y: number; drag: boolean } | null = null;
    let last = 0;
    let family = '';
    let wordColor = '';
    let floor = 0.2;
    let size = 0;
    let pad = 0;
    let text: TextParticles | null = null;
    let inView = false;
    let raf = 0;

    const readTheme = () => {
      const cs = getComputedStyle(document.documentElement);
      TOKENS.forEach((t, i) => { colors[i] = cs.getPropertyValue(t).trim(); });
      wordColor = cs.getPropertyValue('--orb-word').trim();
      floor = Number.parseFloat(cs.getPropertyValue('--orb-alpha-floor')) || 0.2;
      family = getComputedStyle(document.body).fontFamily;
    };

    const layout = () => {
      size = orb.clientWidth;
      const dpr = window.devicePixelRatio || 1;
      // Die Leinwand ist rundum um pad größer als die Kugel (wie im CSS); gerechnet wird weiter ab der Kugel-Ecke.
      pad = size * EDGE_PAD;
      canvas.width = Math.round((size + 2 * pad) * dpr);
      canvas.height = Math.round((size + 2 * pad) * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, pad * dpr, pad * dpr);
      text = size > 0 ? sampleText(shown, size, dpr, wordColor, family, isNumber ? NUMBER_SHAPE : WORD_SHAPE) : null;
      rest();
    };

    const rest = () => {
      ox.fill(0);
      oy.fill(0);
      vx.fill(0);
      vy.fill(0);
    };

    /** Federt den Versatz von Partikel i einen Schritt: weg vom Finger oder zurück auf 0. */
    const step = (i: number, x: number, y: number, dt: number) => {
      if (finger.active) {
        repel(x, y, finger.x, finger.y, size * PUSH_RADIUS, size * PUSH_STRENGTH, push);
        jitter(push, JITTER_COS[i], JITTER_SIN[i], JITTER_FACTOR[i]);
      } else push.x = push.y = 0;
      springStep(ox[i], vx[i], push.x, dt, spring);
      ox[i] = spring.pos;
      vx[i] = spring.vel;
      springStep(oy[i], vy[i], push.y, dt, spring);
      oy[i] = spring.pos;
      vy[i] = spring.vel;
    };

    /** t = null: ruhiges Standbild ohne Drehung, Flimmern und Streuen; dt = Zeit seit dem letzten Bild. */
    const draw = (t: number | null, dt: number) => {
      ctx.clearRect(-pad, -pad, size + 2 * pad, size + 2 * pad);
      const c = size / 2;
      const radius = c - 2;
      const angle = t === null ? 0 : t * ROTATION_PER_MS;
      // Jeder Punkt wird einmal pro Bild gefedert, nicht einmal pro Farbe.
      const points = isNumber ? 0 : SPHERE.length;
      for (let i = 0; i < points; i++) {
        project(SPHERE[i], angle, radius, c, c, p);
        if (t !== null) step(i, p.x, p.y, dt);
        sx[i] = p.x + ox[i];
        sy[i] = p.y + oy[i];
        depth[i] = p.depth;
      }
      for (let k = 0; k < TOKENS.length; k++) {
        ctx.fillStyle = colors[k];
        for (let i = 0; i < points; i++) {
          if (SPHERE_COLOR[i] !== k) continue;
          const flicker = t === null ? 0.85 : 0.7 + 0.3 * Math.sin(t * 0.004 + SPHERE_FLICKER[i]);
          ctx.globalAlpha = sphereAlpha(depth[i], floor) * flicker * edgeFade(sx[i], sy[i], size, pad);
          const s = 0.9 + 1.1 * depth[i];
          ctx.fillRect(sx[i] - s / 2, sy[i] - s / 2, s, s);
        }
      }
      if (!text) return;
      const phase = t === null ? 0 : scatterPhase(t);
      ctx.fillStyle = wordColor;
      const s = text.size;
      for (let i = 0; i < text.count; i++) {
        const j = textStart + i;
        const x = text.x[i] + text.dx[i] * phase;
        const y = text.y[i] + text.dy[i] * phase;
        if (t !== null) step(j, x, y, dt);
        const alpha = phase !== 0 && (text.dx[i] !== 0 || text.dy[i] !== 0) ? 1 - 0.6 * phase : 1;
        ctx.globalAlpha = alpha * edgeFade(x + ox[j], y + oy[j], size, pad);
        ctx.fillRect(x + ox[j], y + oy[j], s, s);
      }
    };

    const frame = (t: number) => {
      draw(t, last === 0 ? 0 : t - last);
      last = t;
      raf = requestAnimationFrame(frame);
    };
    /** Startet oder stoppt die Schleife; mit reduzierter Bewegung gibt es nur ein Standbild. */
    const sync = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      last = 0;
      if (motion.matches) {
        finger.active = false;
        rest();
        draw(null, 0);
      } else if (inView && document.visibilityState !== 'hidden') raf = requestAnimationFrame(frame);
    };

    // Finger auf der Kugel: ab TAP_SLOP verstreut er die Partikel in seiner Nähe. Nur zuhören: Scrollen sperrt der Wrap (touch-action: none plus nicht passives touchmove, siehe unten).
    const onStart = (e: TouchEvent) => {
      finger.active = false;
      dragged.current = false;
      touch = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, drag: false } : null;
    };
    const onMove = (e: TouchEvent) => {
      if (!touch) return;
      if (e.touches.length !== 1) { onEnd(); return; }
      const { clientX, clientY } = e.touches[0];
      if (!touch.drag) {
        if (!isDrag(clientX - touch.x, clientY - touch.y)) return;
        touch.drag = true;
        dragged.current = true;
        if (!motion.matches) void native.edge();
      }
      if (motion.matches) return;
      // Jedes Mal neu messen: stimmt auch, während die Seite scrollt oder die Kugel federt.
      const rect = orb.getBoundingClientRect();
      finger.x = clientX - rect.left;
      finger.y = clientY - rect.top;
      finger.active = true;
    };
    const onEnd = () => {
      finger.active = false;
      touch = null;
    };
    /** Nach einem Abbruch (die Seite scrollt) kommt kein Klick mehr. */
    const onCancel = () => {
      onEnd();
      dragged.current = false;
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
    orb.addEventListener('touchstart', onStart, { passive: true });
    orb.addEventListener('touchmove', onMove, { passive: true });
    orb.addEventListener('touchend', onEnd, { passive: true });
    orb.addEventListener('touchcancel', onCancel, { passive: true });

    return () => {
      orb.removeEventListener('touchstart', onStart);
      orb.removeEventListener('touchmove', onMove);
      orb.removeEventListener('touchend', onEnd);
      orb.removeEventListener('touchcancel', onCancel);
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      mo.disconnect();
      document.removeEventListener('visibilitychange', sync);
      motion.removeEventListener('change', sync);
    };
  }, [shown, isNumber]);

  // Scrollen blendet aus; ganz oben nach unten ziehen federt die Kugel, aber nur bei Berührungen außerhalb der Zone.
  useEffect(() => {
    const wrap = wrapRef.current;
    const orb = orbRef.current;
    if (!wrap || !orb) return;

    // Die ganze Zone sperrt die Seite: ohne reduzierte Bewegung scrollt dort nichts. Muss vor der Berührung nicht passiv sein, damit preventDefault wirkt; touchstart bleibt unberührt, Taps gehen weiter.
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const block = (e: TouchEvent) => {
      if (!motion.matches && e.cancelable) e.preventDefault();
    };
    wrap.addEventListener('touchmove', block, { passive: false });

    const onScroll = () => {
      // Ein offenes Sheet fixiert den body, scrollY ist dann 0: Wert behalten, das Sheet-Ende scrollt zurück und rechnet neu.
      if (document.body.style.position === 'fixed') return;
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
      if (e.target instanceof Node && wrap.contains(e.target)) return;
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      start = { x: e.touches[0].clientX, y: e.touches[0].clientY, axis: null };
      edge = false;
    };
    // Nur passiv zuhören: Tab-Wischen und normales Scrollen außerhalb der Zone bleiben unberührt.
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
      wrap.removeEventListener('touchmove', block);
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('touchstart', onStart);
      document.removeEventListener('touchmove', onMove);
      document.removeEventListener('touchend', settle);
      document.removeEventListener('touchcancel', settle);
    };
  }, [isNumber]);

  return (
    <div className="orb-wrap" ref={wrapRef} data-no-swipe>
      {isNumber ? (
        <div className="orb" ref={setOrb} role="img" aria-label={`Momentum ${momentum} von 100`}>
          <canvas ref={canvasRef} aria-hidden="true" />
        </div>
      ) : (
        <button className="orb" ref={setOrb} onClick={tap} disabled={busy} aria-label={`${word}: ${chip.replace(' ›', '')}`}>
          <canvas ref={canvasRef} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
