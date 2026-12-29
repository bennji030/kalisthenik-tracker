import { useEffect, useState } from 'react';
import { holdState } from '../holdTimer';
import { fmtClock } from '../lockScreen';

export interface Hold {
  slotId: string;
  si: number;
  startedAt: number;
  duration: number | null;
  done: boolean;
}

const LABEL = { countdown: 'Gleich geht’s los', hold: 'Halten', done: 'Zeit geschafft' };

interface Props {
  hold: Hold;
  onStop: () => void;
  onRestart: () => void;
  onEnd: () => void;
}

/** Halte-Timer am Satz; die Zeit kommt nur aus der Uhr. */
export function HoldPanel({ hold, onStop, onRestart, onEnd }: Props) {
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    if (hold.done) return;
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 250);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, [hold.startedAt, hold.done]);

  const st = hold.done ? { phase: 'done' as const, shownSec: 0 } : holdState(hold.duration, now - hold.startedAt);
  const ended = st.phase === 'done';

  useEffect(() => {
    if (ended && !hold.done) onEnd();
  }, [ended]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={`hold hold-${st.phase}`}>
      <span className="hold-label" aria-live="polite">{LABEL[st.phase]}</span>
      <span className="hold-time">{st.phase === 'countdown' ? st.shownSec : fmtClock(st.shownSec)}</span>
      {ended
        ? <button className="btn btn-big" onClick={onRestart}>Nochmal</button>
        : <button className="btn btn-primary btn-big" onClick={onStop}>Stopp</button>}
    </div>
  );
}
