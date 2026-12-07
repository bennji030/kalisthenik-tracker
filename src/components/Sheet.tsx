import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** Bottom-Sheet (breit: Panel in der Mitte); schließt nur über die Knöpfe im Inhalt. */
export function Sheet({ title, children }: { title: string; children: ReactNode }) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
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
  // In body, damit weder Transforms von <main> noch die Tab-Leiste das Sheet einfangen.
  return createPortal(
    <div className="scrim" data-no-swipe>
      <div className="sheet" ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId} data-no-swipe>
        <div className="sheet-body">
          <h2 id={titleId} className="sheet-title">{title}</h2>
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}
