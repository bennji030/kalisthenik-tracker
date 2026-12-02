import type { ReactNode } from 'react';
import { FlameIcon } from './Icons';

/** Seitenkopf: Titel links, rechts optional die Kapsel mit Flamme, Zahl und weiterem Inhalt (Zahnrad auf Home). */
export function PageHead({ title, flames, children }: { title: string; flames?: number; children?: ReactNode }) {
  return (
    <header className="page-head">
      <h1 className="page-title">{title}</h1>
      {flames != null && (
        <div className="flame-pill">
          <div
            className={flames > 0 ? 'flame-count' : 'flame-count flame-zero'}
            role="img"
            aria-label={`${flames} Training${flames === 1 ? '' : 's'} in Folge`}
          >
            <FlameIcon />
            <span>{flames}</span>
          </div>
          {children}
        </div>
      )}
    </header>
  );
}
