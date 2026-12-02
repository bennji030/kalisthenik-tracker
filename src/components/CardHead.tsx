import type { Slot } from '../db';
import { estimateMinutes } from '../today';
import { CardioIcon, ClockIcon, DumbbellIcon, ListIcon, MoonIcon } from './Icons';

const ICONS = { strength: DumbbellIcon, cardio: CardioIcon, rest: MoonIcon };

/** Kartenkopf: rundes Symbol (Kraft, Cardio, Ruhetag) links vom Titel. */
export function CardHead({ kind, title }: { kind: keyof typeof ICONS; title: string }) {
  const Icon = ICONS[kind];
  return (
    <div className="card-head">
      <span className={`card-icon card-icon-${kind}`}><Icon /></span>
      <h2>{title}</h2>
    </div>
  );
}

/** Zeile "ca. m Minuten" und "n Übungen" mit Symbolen; die Minuten fehlen ohne Schätzung. */
export function PlanMeta({ slots }: { slots: Pick<Slot, 'sets' | 'restSec'>[] }) {
  const m = estimateMinutes(slots);
  return (
    <p className="card-meta">
      {m > 0 && <span><ClockIcon />ca. {m} Minuten</span>}
      <span><ListIcon />{slots.length === 1 ? '1 Übung' : `${slots.length} Übungen`}</span>
    </p>
  );
}
