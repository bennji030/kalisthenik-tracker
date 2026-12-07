import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { sheetDismiss, sheetDragStart, sheetOffset } from '../sheetSwipe';

const BLOCKED = 'input, textarea, select, .wheel, [data-no-swipe]';
const SETTLE_MS = 250;

/** Bottom-Sheet (breit: Panel in der Mitte); schließt über die Knöpfe im Inhalt, auf dem Handy auch per Wisch nach unten (onClose wie „Abbrechen“). */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    panel.current?.focus({ preventScroll: true });
    // iOS scrollt das Dokument trotz overflow:hidden; body fixieren und die Position danach wiederherstellen.
    const { style } = document.body;
    const y = window.scrollY;
    const prev = { overflow: style.overflow, position: style.position, top: style.top, left: style.left, right: style.right };
    style.overflow = 'hidden';
    style.position = 'fixed';
    style.top = `-${y}px`;
    style.left = '0';
    style.right = '0';
    return () => {
      Object.assign(style, prev);
      window.scrollTo(0, y);
    };
  }, []);
  useEffect(() => {
    const el = panel.current;
    const content = body.current;
    if (!el || !content) return;
    const wide = window.matchMedia('(min-width: 700px)');
    let x0 = 0;
    let y0 = 0;
    let tracking = false;
    let dragging = false;
    let fromHeader = false;
    let samples: { y: number; t: number }[] = [];
    let timer = 0;
    const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const inField = () => {
      const a = document.activeElement;
      return !!a && a.matches('input, textarea, select');
    };
    const onStart = (e: TouchEvent) => {
      tracking = false;
      dragging = false;
      if (wide.matches || e.touches.length !== 1 || inField()) return;
      const target = e.target as Element;
      const hit = target.closest(BLOCKED);
      if (hit && content.contains(hit)) return;
      fromHeader = !!target.closest('.sheet-handle, .sheet-title');
      x0 = e.touches[0].clientX;
      y0 = e.touches[0].clientY;
      samples = [{ y: y0, t: e.timeStamp }];
      tracking = true;
    };
    const onMove = (e: TouchEvent) => {
      if (!tracking) return;
      const t = e.touches[0];
      const dy = t.clientY - y0;
      if (!dragging) {
        const dx = t.clientX - x0;
        if (Math.abs(dx) < 7 && Math.abs(dy) < 7) return;
        if (!sheetDragStart(fromHeader, content.scrollTop, dx, dy)) {
          tracking = false;
          return;
        }
        dragging = true;
        el.classList.remove('sheet-settle');
      }
      if (e.cancelable) e.preventDefault();
      samples.push({ y: t.clientY, t: e.timeStamp });
      while (samples.length > 2 && e.timeStamp - samples[0].t > 100) samples.shift();
      el.style.transform = `translateY(${sheetOffset(dy)}px)`;
    };
    const onEnd = (e: TouchEvent) => {
      if (!dragging) {
        tracking = false;
        return;
      }
      tracking = false;
      dragging = false;
      const last = e.changedTouches[0];
      const dy = last.clientY - y0;
      const first = samples[0];
      const dt = e.timeStamp - first.t;
      const vy = dt > 0 ? (last.clientY - first.y) / dt : 0;
      const height = el.offsetHeight;
      const closing = sheetDismiss(dy, vy, height);
      if (calm()) {
        el.style.transform = '';
        if (closing) close.current();
        return;
      }
      el.classList.add('sheet-settle');
      el.style.transform = closing ? `translateY(${height}px)` : '';
      if (closing) timer = window.setTimeout(() => close.current(), SETTLE_MS);
    };
    el.addEventListener('touchstart', onStart, { passive: true });
    el.addEventListener('touchmove', onMove, { passive: false });
    el.addEventListener('touchend', onEnd);
    el.addEventListener('touchcancel', onEnd);
    return () => {
      window.clearTimeout(timer);
      el.removeEventListener('touchstart', onStart);
      el.removeEventListener('touchmove', onMove);
      el.removeEventListener('touchend', onEnd);
      el.removeEventListener('touchcancel', onEnd);
    };
  }, []);
  // In body, damit weder Transforms von <main> noch die Tab-Leiste das Sheet einfangen.
  return createPortal(
    <div className="scrim" data-no-swipe>
      <div className="sheet" ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId} data-no-swipe>
        <div className="sheet-handle" aria-hidden="true" />
        <div className="sheet-body" ref={body}>
          <h2 id={titleId} className="sheet-title">{title}</h2>
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}
