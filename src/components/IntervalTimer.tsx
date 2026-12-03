import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { getMeta, type Template } from '../db';
import { logCardio } from '../cardio';
import { fmtClock, parseTrainingPrefs } from '../lockScreen';
import {
  elapsedMs, intervalNote, intervalState, pauseClock, resumeClock, runMinutes, startClock, type IntervalConfig,
} from '../interval';
import { native } from '../native';
import { beep, successSound } from './RestTimer';

const PHASE_LABEL = { work: 'Belastung', rest: 'Pause' } as const;

/** Vollbild-Intervall-Timer; die Zeit kommt nur aus der Uhr, der Zustand lebt nur hier. */
export function IntervalTimer({ template, config, onClose }: {
  template: Template;
  config: IntervalConfig;
  onClose: (logged: boolean) => void;
}) {
  const [clock, setClock] = useState(() => startClock(Date.now()));
  const [now, setNow] = useState(Date.now());
  const [confirming, setConfirming] = useState(false);
  const [logged, setLogged] = useState<string | null>(null);
  const prefsRaw = useLiveQuery(async () => ({ value: await getMeta<unknown>('training', undefined) }), []);
  const sound = parseTrainingPrefs(prefsRaw?.value).restSound;
  const soundRef = useRef(sound);
  soundRef.current = sound;
  const finished = useRef(false);

  const elapsed = elapsedMs(clock, now);
  const st = intervalState(config, elapsed);
  const key = `${st.phase}-${st.round}`;
  const lastKey = useRef(key);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const id = setInterval(tick, 250);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, []);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);

  // Bildschirm während des Timers anlassen
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    const get = async () => {
      try { lock = await navigator.wakeLock?.request('screen'); } catch { /* nicht unterstützt */ }
    };
    const onVis = () => document.visibilityState === 'visible' && void get();
    void get();
    document.addEventListener('visibilitychange', onVis);
    return () => { document.removeEventListener('visibilitychange', onVis); void lock?.release(); };
  }, []);

  // Phasenwechsel: höchstens einmal pro neuer Phase, auch wenn Phasen übersprungen wurden
  useEffect(() => {
    if (key === lastKey.current) return;
    lastKey.current = key;
    if (st.phase === 'done') {
      void native.success();
      if (soundRef.current) successSound();
    } else {
      void native.tap();
      if (soundRef.current) beep();
    }
  }, [key, st.phase]);

  const finish = async (minutes: number) => {
    if (finished.current) return;
    finished.current = true;
    await logCardio(template, undefined, minutes, intervalNote(config));
    setLogged(minutes > 0 ? `${minutes} min · ${intervalNote(config)}` : intervalNote(config));
  };

  useEffect(() => {
    if (st.phase === 'done') void finish(runMinutes(config, elapsed));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [st.phase]);

  const paused = clock.pausedAt != null;
  const toggle = () => setClock((c) => (c.pausedAt == null ? pauseClock(c, Date.now()) : resumeClock(c, Date.now())));
  const askEnd = () => { setClock((c) => pauseClock(c, Date.now())); setConfirming(true); };
  const resume = () => { setClock((c) => resumeClock(c, Date.now())); setConfirming(false); };
  const minutesSoFar = runMinutes(config, elapsed);

  return createPortal(
    <div className={`itimer itimer-${logged ? 'done' : st.phase}`} data-no-swipe role="dialog" aria-modal="true" aria-label="Intervall-Timer">
      {logged ? (
        <div className="itimer-body">
          <p className="itimer-phase">Cardio eingetragen</p>
          <p className="muted">{logged}</p>
          <button className="btn btn-primary btn-big" onClick={() => onClose(true)}>Fertig</button>
        </div>
      ) : (
        <div className="itimer-body">
          {st.phase === 'countdown' ? (
            <>
              <p className="itimer-phase">Gleich geht’s los</p>
              <p className="itimer-time" aria-live="polite">{st.leftSec}</p>
            </>
          ) : (
            <>
              <p className="itimer-round">Runde {st.round}/{config.rounds}</p>
              <p className="itimer-phase">{PHASE_LABEL[st.phase as 'work' | 'rest']}</p>
              <p className="itimer-time">{fmtClock(st.leftSec)}</p>
            </>
          )}
          <div className="itimer-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(st.progress * 100)}>
            <div className="itimer-fill" style={{ width: `${st.progress * 100}%` }} />
          </div>
          {confirming ? (
            <div className="confirm">
              <p>Timer beenden? {minutesSoFar > 0 ? `${minutesSoFar} min gelaufen.` : 'Noch unter 1 min gelaufen.'}</p>
              <div className="row">
                <button className="btn btn-primary wo-answer" onClick={() => void finish(minutesSoFar).then(() => onClose(true))}>Eintragen</button>
                <button className="btn wo-answer" onClick={() => onClose(false)}>Nicht eintragen</button>
                <button className="btn wo-answer" onClick={resume}>Weiter</button>
              </div>
            </div>
          ) : (
            <div className="row itimer-actions">
              <button className="btn btn-big itimer-btn" onClick={toggle}>{paused ? 'Weiter' : 'Pause'}</button>
              <button className="btn btn-big itimer-btn" onClick={askEnd}>Beenden</button>
            </div>
          )}
        </div>
      )}
    </div>,
    document.body,
  );
}

// Der Timer lebt außerhalb von CardioCheck: das Speichern ersetzt die Karte, der Timer muss bleiben.
interface Running { template: Template; config: IntervalConfig; onLogged?: () => void }
let running: Running | null = null;
const listeners = new Set<() => void>();
const set = (r: Running | null) => { running = r; listeners.forEach((l) => l()); };

export const startIntervalTimer = (template: Template, config: IntervalConfig, onLogged?: () => void) =>
  set({ template, config, onLogged });

/** Einmal in App eingehängt; zeigt den laufenden Timer. */
export function IntervalHost() {
  const r = useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => running);
  if (!r) return null;
  return (
    <IntervalTimer template={r.template} config={r.config}
      onClose={(logged) => { set(null); if (logged) r.onLogged?.(); }} />
  );
}
