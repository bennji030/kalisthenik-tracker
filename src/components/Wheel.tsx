import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { AMOUNT_MAX, AMOUNT_MIN, wheelValue } from '../supplements';

const ITEM_HEIGHT = 40; // px, wie .wheel-item in styles.css
const SETTLE_MS = 120;
const VALUES = Array.from({ length: AMOUNT_MAX - AMOUNT_MIN + 1 }, (_, i) => AMOUNT_MIN + i);

/** Drehrad 1–100: senkrechte Liste mit Scroll-Snap; der Wert wird gelesen, wenn das Scrollen zur Ruhe kommt. */
export function Wheel({ value, label, valueText, onChange }: {
  value: number;
  label: string;
  valueText: string; // für Screenreader, z. B. "5 g"
  onChange: (v: number) => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  const settle = useRef<number | undefined>(undefined);
  // Die Zeile unter dem Band, schon während des Scrollens.
  const [shown, setShown] = useState(value);

  useLayoutEffect(() => {
    if (list.current) list.current.scrollTop = (value - AMOUNT_MIN) * ITEM_HEIGHT;
    return () => window.clearTimeout(settle.current);
    // Nur beim Öffnen: danach folgt der Wert dem Rad, nicht umgekehrt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onScroll = () => {
    const el = list.current;
    if (!el) return;
    const v = wheelValue(el.scrollTop, ITEM_HEIGHT);
    setShown(v);
    window.clearTimeout(settle.current);
    settle.current = window.setTimeout(() => onChange(v), SETTLE_MS);
  };

  const onKey = (e: KeyboardEvent) => {
    const step = { ArrowUp: -1, ArrowDown: 1, PageUp: -10, PageDown: 10 }[e.key];
    const to = e.key === 'Home' ? AMOUNT_MIN : e.key === 'End' ? AMOUNT_MAX : step ? shown + step : null;
    if (to == null || !list.current) return;
    e.preventDefault();
    list.current.scrollTop = (Math.min(AMOUNT_MAX, Math.max(AMOUNT_MIN, to)) - AMOUNT_MIN) * ITEM_HEIGHT;
  };

  return (
    <div className="wheel" data-no-swipe>
      <div
        className="wheel-list" ref={list} tabIndex={0} role="spinbutton" aria-label={label}
        aria-valuemin={AMOUNT_MIN} aria-valuemax={AMOUNT_MAX} aria-valuenow={shown} aria-valuetext={valueText}
        onScroll={onScroll} onKeyDown={onKey}
      >
        {VALUES.map((v) => <div key={v} className={v === shown ? 'wheel-item on' : 'wheel-item'} aria-hidden="true">{v}</div>)}
      </div>
    </div>
  );
}
