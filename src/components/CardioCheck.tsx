import { useState } from 'react';
import type { Template } from '../db';
import { logCardio } from '../cardio';
import { NumInput } from './NumInput';
import { CardHead } from './CardHead';
import { Sheet } from './Sheet';
import { IntervalTimer } from './IntervalTimer';
import { unlockAudio } from './RestTimer';
import { getMeta, setMeta } from '../db';
import { clampInterval, parseIntervalConfig, type IntervalConfig } from '../interval';
import { SEC_STEP } from '../stepper';
import { fmtClock } from '../lockScreen';

type Setup = { config: IntervalConfig } | null;

const ROWS: { field: keyof IntervalConfig; label: string; step: number }[] = [
  { field: 'rounds', label: 'Runden', step: 1 },
  { field: 'workSec', label: 'Belastung (s)', step: SEC_STEP },
  { field: 'restSec', label: 'Pause (s)', step: SEC_STEP },
];

/** Cardio-Tag abhaken: Dauer und Notiz sind optional, ein Tipp auf "Erledigt" reicht. */
export function CardioCheck({ template, day, canLog = true, onLogged }: {
  template: Template;
  day?: string; // anderer Tag (YYYY-MM-DD); ohne = heute
  canLog?: boolean;
  onLogged?: () => void;
}) {
  const [minutes, setMinutes] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [setup, setSetup] = useState<Setup>(null);
  const [running, setRunning] = useState<IntervalConfig | null>(null);

  const openSetup = async () => setSetup({ config: parseIntervalConfig(await getMeta<unknown>('interval', undefined)) });
  const start = async () => {
    if (!setup) return;
    unlockAudio();
    await setMeta('interval', setup.config);
    setRunning(setup.config);
    setSetup(null);
  };
  const change = (field: keyof IntervalConfig, delta: number) =>
    setSetup((s) => s && { config: clampInterval({ ...s.config, [field]: s.config[field] + delta }) });

  const done = async () => {
    if (busy) return;
    setBusy(true);
    await logCardio(template, day, minutes, note);
    setMinutes(null);
    setNote('');
    setBusy(false);
    onLogged?.();
  };

  if (!canLog) {
    return (
      <div className="cardio-check">
        <CardHead kind="cardio" title={template.name} />
        <p className="muted small">Cardio · abhaken</p>
      </div>
    );
  }
  return (
    <div className="cardio-check">
      <CardHead kind="cardio" title={template.name} />
      <div className="cardio-fields">
        <label className="field">
          <span>Dauer (min)</span>
          <NumInput value={minutes} onChange={setMinutes} placeholder="optional" />
        </label>
        <label className="field">
          <span>Notiz</span>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="z. B. Laufen" maxLength={60} enterKeyHint="done" />
        </label>
      </div>
      <button className="btn btn-primary btn-big" disabled={busy} onClick={done}>Erledigt</button>
      {day === undefined && (
        <button className="btn btn-big" onClick={() => void openSetup()}>Intervall-Timer</button>
      )}
      {setup && (
        <Sheet title="Intervall-Timer">
          {ROWS.map(({ field, label, step }) => (
            <div key={field} className="interval-row">
              <span>{label}</span>
              <button className="step-btn" aria-label={`${label} weniger`} onClick={() => change(field, -step)}>−</button>
              <span className="interval-val">{setup.config[field]}</span>
              <button className="step-btn" aria-label={`${label} mehr`} onClick={() => change(field, step)}>+</button>
            </div>
          ))}
          <p className="muted small">Gesamt {fmtClock(((setup.config.rounds * setup.config.workSec) + (setup.config.rounds - 1) * setup.config.restSec))}</p>
          <div className="sheet-actions">
            <button className="btn btn-primary" onClick={() => void start()}>Start</button>
            <button className="btn" onClick={() => setSetup(null)}>Abbrechen</button>
          </div>
        </Sheet>
      )}
      {running && (
        <IntervalTimer template={template} config={running} onClose={(l) => { setRunning(null); if (l) onLogged?.(); }} />
      )}
    </div>
  );
}
