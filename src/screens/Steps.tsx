import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, getMeta } from '../db';
import { BarChart } from '../components/BarChart';
import { parseGoals } from '../dayValues';
import { stepsDays, stepsStats, stepsWeeks } from '../steps';
import { fmtDate, fmtInt, fmtShortDate, WEEKDAYS } from '../util';
import { dayKey, dayTs } from '../weight';

type Range = 'week' | 'month' | 'weeks';

const RANGES: { id: Range; label: string }[] = [
  { id: 'week', label: '7 Tage' },
  { id: 'month', label: '30 Tage' },
  { id: 'weeks', label: '8 Wochen' },
];

export function Steps({ onBack }: { onBack: () => void }) {
  const days = useLiveQuery(() => db.days.toArray(), []);
  const goals = useLiveQuery(async () => parseGoals(await getMeta<unknown>('goals', undefined)), []);
  const [range, setRange] = useState<Range>('week');
  if (!days || !goals) return null;

  const now = Date.now();
  const withSteps = days.filter((d) => d.steps != null).sort((a, b) => b.date.localeCompare(a.date));
  const today = days.find((d) => d.date === dayKey(now))?.steps ?? null;

  let bars: { label: string; value: number | null }[];
  let values: (number | null)[];
  if (range === 'weeks') {
    const weeks = stepsWeeks(days, now);
    bars = weeks.map((w) => ({ label: fmtShortDate(dayTs(w.start)), value: w.value }));
    const from = weeks[0].start;
    values = withSteps.filter((d) => d.date >= from).map((d) => d.steps!);
  } else {
    const n = range === 'week' ? 7 : 30;
    const list = stepsDays(days, n, now);
    bars = list.map((d, i) => ({
      label: range === 'week' ? WEEKDAYS[new Date(dayTs(d.date)).getDay()] : (n - 1 - i) % 7 === 0 ? fmtShortDate(dayTs(d.date)) : '',
      value: d.steps,
    }));
    values = list.map((d) => d.steps);
  }
  const stats = stepsStats(values, goals.steps);

  return (
    <div className="screen">
      <header className="wo-head">
        <h1>Schritte</h1>
        <button className="btn btn-ghost" onClick={onBack}>Zurück</button>
      </header>
      <div className="cards">
        <section className="card">
          <h2>Heute</h2>
          <div className="steps-today">
            <span className="steps-big">{today != null ? fmtInt(today) : '–'}</span>
            <span className="muted">von {fmtInt(goals.steps)}</span>
            {today != null && today >= goals.steps && <span className="steps-ok">Ziel erreicht</span>}
          </div>
        </section>
      </div>
      {withSteps.length === 0 ? (
        <p className="muted">Noch keine Schritte aus Apple Health.</p>
      ) : (
        <>
          <div className="seg seg-tall">
            {RANGES.map((r) => (
              <button key={r.id} className={range === r.id ? 'on' : ''} aria-pressed={range === r.id} onClick={() => setRange(r.id)}>{r.label}</button>
            ))}
          </div>
          <div className="cards">
            <section className="card">
              <BarChart
                bars={bars} fmt={fmtInt} goal={goals.steps} values={range === 'week'}
                label={range === 'weeks' ? 'Schritte pro Woche, Wochen-Schnitt' : `Schritte der letzten ${range === 'week' ? 7 : 30} Tage`}
              />
              <div className="steps-stats">
                <span className="muted small">Schnitt<b>{stats.avg != null ? fmtInt(stats.avg) : '–'}</b></span>
                <span className="muted small">Tage über dem Ziel<b>{stats.over} von {stats.counted}</b></span>
              </div>
            </section>
          </div>
          <ul className="list">
            {withSteps.map((d) => (
              <li key={d.date} className="steps-row">
                <span>{fmtDate(dayTs(d.date), true)}</span>
                <span>{fmtInt(d.steps!)}&nbsp;Schritte</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
