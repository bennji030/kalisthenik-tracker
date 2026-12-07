import { useEffect, useRef, useState } from 'react';
import { cleanDistance, logCardio } from '../cardio';
import { NumInput } from './NumInput';
import { CardHead } from './CardHead';
import { Sheet } from './Sheet';
import { startIntervalTimer } from './IntervalTimer';
import { unlockAudio } from './RestTimer';
import { getMeta, setMeta, type Template } from '../db';
import { clampInterval, parseIntervalConfig, totalMs, type IntervalConfig } from '../interval';
import { SEC_STEP } from '../stepper';
import { fmtClock } from '../lockScreen';
import { native } from '../native';
import { parseHealthConfig } from '../health';
import { prefillDistance, readTodayDistance } from '../workoutDistance';

type Setup = { config: IntervalConfig } | null;

const ROWS: { field: keyof IntervalConfig; label: string; step: number }[] = [
  { field: 'rounds', label: 'Runden', step: 1 },
  { field: 'workSec', label: 'Belastung (s)', step: SEC_STEP },
  { field: 'restSec', label: 'Pause (s)', step: SEC_STEP },
];

/** Cardio-Tag abhaken: Dauer, Strecke und Notiz sind optional, ein Tipp auf "Erledigt" reicht. */
export function CardioCheck({ template, day, canLog = true, onLogged }: {
  template: Template;
  day?: string; // anderer Tag (YYYY-MM-DD); ohne = heute
  canLog?: boolean;
  onLogged?: () => void;
}) {
  const [minutes, setMinutes] = useState<number | null>(null);
  const [distance, setDistance] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [setup, setSetup] = useState<Setup>(null);
  const touched = useRef(false);

  // Native App: leere Strecke einmal mit der heutigen Strecke aus Apple Fitness vorausfüllen, still bei jedem Problem.
  useEffect(() => {
    if (day !== undefined || !canLog) return;
    let cancelled = false;
    void (async () => {
      const config = parseHealthConfig(await getMeta<unknown>('health', undefined));
      if (cancelled || !native.healthAvailable() || config.healthKit !== true) return;
      const km = await readTodayDistance(native.readWorkouts, Date.now());
      if (!cancelled) setDistance((current) => prefillDistance(current, touched.current, km));
    })();
    return () => { cancelled = true; };
  }, [day, canLog]);

  const openSetup = async () => setSetup({ config: parseIntervalConfig(await getMeta<unknown>('interval', undefined)) });
  const start = async () => {
    if (!setup) return;
    unlockAudio();
    await setMeta('interval', setup.config);
    startIntervalTimer(template, setup.config, onLogged);
    setSetup(null);
  };
  const change = (field: keyof IntervalConfig, delta: number) =>
    setSetup((s) => s && { config: clampInterval({ ...s.config, [field]: s.config[field] + delta }) });

  const badDistance = distance != null && cleanDistance(distance) === undefined;

  const done = async () => {
    if (busy || badDistance) return;
    setBusy(true);
    await logCardio(template, day, minutes, note, distance);
    setMinutes(null);
    setDistance(null);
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
          <span>Strecke (km)</span>
          <NumInput value={distance} onChange={(v) => { touched.current = true; setDistance(v); }} decimal placeholder="optional" />
        </label>
        <label className="field">
          <span>Notiz</span>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="z. B. Laufen" maxLength={60} enterKeyHint="done" />
        </label>
      </div>
      {badDistance && <p className="muted small" role="status">0,1–200 km</p>}
      <button className="btn btn-primary btn-big" disabled={busy || badDistance} onClick={done}>Erledigt</button>
      {day === undefined && (
        <button className="btn btn-big" onClick={() => void openSetup()}>Intervall-Timer</button>
      )}
      {setup && (
        <Sheet title="Intervall-Timer" onClose={() => setSetup(null)}>
          {ROWS.map(({ field, label, step }) => (
            <div key={field} className="interval-row">
              <span>{label}</span>
              <button className="step-btn" aria-label={`${label} weniger`} onClick={() => change(field, -step)}>−</button>
              <span className="interval-val">{setup.config[field]}</span>
              <button className="step-btn" aria-label={`${label} mehr`} onClick={() => change(field, step)}>+</button>
            </div>
          ))}
          <p className="muted small">Gesamt {fmtClock(totalMs(setup.config) / 1000)}</p>
          <div className="sheet-actions">
            <button className="btn btn-primary" onClick={() => void start()}>Start</button>
            <button className="btn" onClick={() => setSetup(null)}>Abbrechen</button>
          </div>
        </Sheet>
      )}

    </div>
  );
}
