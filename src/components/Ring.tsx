import type { ReactNode } from 'react';

export interface RingPart {
  tone: string; // CSS-Klasse ring-<tone>
  start: number; // Anteil 0…1 des Kreises, ab 12 Uhr im Uhrzeigersinn
  length: number;
}

/** Ring aus Segmenten mit Text in der Mitte; Farben nur über CSS-Klassen. */
export function Ring({ parts, children }: { parts: RingPart[]; children: ReactNode }) {
  return (
    <div className="ring">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="42" className="ring-track" />
        {parts.filter((p) => p.length > 0).map((p) => (
          <circle
            key={p.tone} cx="50" cy="50" r="42" pathLength={100} className={`ring-seg ring-${p.tone}`}
            strokeDasharray={`${p.length * 100} 100`} transform={`rotate(${-90 + p.start * 360} 50 50)`}
          />
        ))}
      </svg>
      <div className="ring-mid">{children}</div>
    </div>
  );
}
