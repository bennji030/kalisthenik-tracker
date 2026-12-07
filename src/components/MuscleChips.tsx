import { MUSCLES, type Muscle } from '../muscles';

export function MuscleChips({ value, onToggle }: { value: Muscle[]; onToggle: (m: Muscle) => void }) {
  return (
    <>
      <span className="muted small">Muskeln</span>
      <div className="chips chips-wrap" role="group" aria-label="Muskeln">
        {MUSCLES.map((m) => {
          const on = value.includes(m.id);
          return (
            <button key={m.id} type="button" className={`chip ${on ? 'chip-on' : ''}`} aria-pressed={on} onClick={() => onToggle(m.id)}>{m.label}</button>
          );
        })}
      </div>
    </>
  );
}
