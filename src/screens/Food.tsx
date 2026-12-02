import { useLiveQuery } from 'dexie-react-hooks';
import { db, getMeta } from '../db';
import { parseGoals } from '../dayValues';
import { dayBars } from '../statsCharts';
import { fmtInt, fmtShortDate, WEEKDAYS } from '../util';
import { dayTs } from '../weight';

const show = (n: number | null) => (n === null ? '–' : fmtInt(n));

export function Food() {
  const days = useLiveQuery(() => db.days.toArray(), []);
  const goals = useLiveQuery(async () => parseGoals(await getMeta<unknown>('goals', undefined)), []);
  if (!days || !goals) return <div className="screen" />;
  const now = Date.now();
  const kcal = dayBars(days, 'kcal', now).reverse();
  const protein = dayBars(days, 'proteinG', now).reverse();

  return (
    <div className="screen">
      <h1>Essen</h1>
      <section className="card">
        <h2>Heute</h2>
        <div className="row">
          <span>Kalorien</span>
          <span className="push-right">{show(kcal[0].value)} / {fmtInt(goals.kcal)} kcal</span>
        </div>
        <div className="row">
          <span>Protein</span>
          <span className="push-right">{show(protein[0].value)} / {fmtInt(goals.proteinG)} g</span>
        </div>
      </section>
      <h2 className="mt">Letzte 7 Tage</h2>
      <ul className="list">
        {kcal.map((k, i) => (
          <li key={k.date} className="cardio-row">
            <span>{WEEKDAYS[new Date(dayTs(k.date)).getDay()]} {fmtShortDate(dayTs(k.date))}</span>
            <span className="muted">{show(k.value)} kcal · {show(protein[i].value)} g</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
