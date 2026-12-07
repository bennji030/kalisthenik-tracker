import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { BarChart } from '../components/BarChart';
import { Calendar } from '../components/Calendar';
import { PageHead } from '../components/PageHead';
import { SupplementCards } from '../components/SupplementCards';
import { COUNT_UP_MS, countUpProgress, countUpValue } from '../countUp';
import { fmtBalance, kcalBalance } from '../healthKit';
import { foodDayKeys, hasNutritionData, macroGoals, remaining, weekAverage, weekAverages } from '../nutrition';
import { dayBars } from '../statsCharts';
import { useNutritionGoals } from '../useNutritionGoals';
import { fmtInt, fmtShortDate, WEEKDAYS } from '../util';
import { dayKey, dayTs } from '../weight';

const dash = (n: number | null) => (n === null ? '–' : fmtInt(n));

function Gauge({ eaten, goal, t }: { eaten: number; goal: number; t: number }) {
  const rest = remaining(eaten, goal);
  const fill = Math.min(1, eaten / goal) * countUpProgress(t);
  return (
    <div className="gauge-box">
      <svg viewBox="0 0 200 110" className="food-gauge" aria-hidden="true">
        <path d="M 20 100 A 80 80 0 0 1 180 100" pathLength={100} className="gauge-track" />
        {fill > 0 && <path d="M 20 100 A 80 80 0 0 1 180 100" pathLength={100} strokeDasharray={`${fill * 100} 100`} className={`gauge-fill${rest.over ? ' over' : ''}`} />}
      </svg>
      <div className="gauge-mid">
        <span className="gauge-num">{fmtInt(countUpValue(rest.value, t))}</span>
        <span className="muted small">{rest.over ? 'drüber' : 'übrig'}</span>
      </div>
    </div>
  );
}

// Elapsed ms since mount, driving the count-up once; stays at the end with reduced motion.
function useCountUp() {
  const [t, setT] = useState(() => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? COUNT_UP_MS : 0));
  useEffect(() => {
    if (t >= COUNT_UP_MS) return;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const el = now - start;
      setT(el);
      if (el < COUNT_UP_MS) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return t;
}

function FoodTop({ eaten, goal }: { eaten: number; goal: number }) {
  const t = useCountUp();
  return (
    <div className="food-top">
      <span className="food-side"><b>{fmtInt(eaten)}</b><span className="muted small">Gegessen</span></span>
      <Gauge eaten={eaten} goal={goal} t={t} />
      <span className="food-side"><b>{fmtInt(countUpValue(goal, t))}</b><span className="muted small">Ziel</span></span>
    </div>
  );
}

function Macro({ name, tone, value, goal }: { name: string; tone: 'protein' | 'carbs' | 'fat'; value: number; goal: number }) {
  return (
    <div className="macro">
      <span className="macro-val">{fmtInt(value)} / {fmtInt(goal)} g</span>
      <div className="macro-track" role="img" aria-label={`${name} ${fmtInt(value)} von ${fmtInt(goal)} g`}>
        <div className={`macro-fill macro-${tone}`} style={{ width: `${goal > 0 ? Math.min(1, value / goal) * 100 : 0}%` }} />
      </div>
      <span className="muted small">{name}</span>
    </div>
  );
}

export function Food({ goSettings, onSupplements }: { goSettings: () => void; onSupplements: () => void }) {
  const days = useLiveQuery(() => db.days.toArray(), []);
  const goals = useNutritionGoals()?.goals;
  const [selected, setSelected] = useState(() => dayKey(Date.now()));
  const [range, setRange] = useState<'days' | 'weeks'>('days');
  if (!days || !goals) return <div className="screen" />;

  if (!hasNutritionData(days)) {
    return (
      <div className="screen screen-calm">
        <PageHead title="Essen" />
        <section className="card">
          <h2>Noch keine Daten aus Apple Health</h2>
          <p className="muted small">Kalorien und Makros kommen aus Apple Health und werden hier nicht von Hand eingetragen.</p>
          <button className="btn btn-primary" onClick={goSettings}>Apple Health einrichten</button>
        </section>
        <SupplementCards day={dayKey(Date.now())} todayKey={dayKey(Date.now())} onOpen={onSupplements} />
      </div>
    );
  }

  const now = Date.now();
  const todayKey = dayKey(now);
  const foodDays = foodDayKeys(days);
  const day = days.find((d) => d.date === selected);
  const macros = macroGoals(goals);
  const bal = kcalBalance(day);
  const avg = weekAverage(days, selected);

  const kcalBars = range === 'days'
    ? dayBars(days, 'kcal', now).map((b) => ({ label: WEEKDAYS[new Date(dayTs(b.date)).getDay()], value: b.value }))
    : weekAverages(days, 'kcal', now).map((w) => ({ label: fmtShortDate(dayTs(w.start)), value: w.value }));
  const proteinBars = range === 'days'
    ? dayBars(days, 'proteinG', now).map((b) => ({ label: WEEKDAYS[new Date(dayTs(b.date)).getDay()], value: b.value }))
    : weekAverages(days, 'proteinG', now).map((w) => ({ label: fmtShortDate(dayTs(w.start)), value: w.value }));

  return (
    <div className="screen screen-calm">
      <div className="cal-surface">
        <PageHead title="Essen" />
        <Calendar selected={selected} todayKey={todayKey} statusOf={(k) => (foodDays.has(k) ? 'food' : 'none')} onSelect={setSelected} />
      </div>
      <h2 className="section-head">Übersicht</h2>
      <div className="cards">
        <section className="card food-overview">
          <FoodTop eaten={day?.kcal ?? 0} goal={goals.kcal} />
          <div className="macro-cols">
            <Macro name="Protein" tone="protein" value={day?.proteinG ?? 0} goal={macros.proteinG} />
            <Macro name="Kohlenhydrate" tone="carbs" value={day?.carbsG ?? 0} goal={macros.carbsG} />
            <Macro name="Fett" tone="fat" value={day?.fatG ?? 0} goal={macros.fatG} />
          </div>
          {bal && (
            <p className="muted small">
              verbraucht {fmtInt(bal.burned)} kcal{bal.balance != null && <> · <span className="nowrap">Bilanz {fmtBalance(bal.balance)}</span></>}
            </p>
          )}
        </section>
      </div>
      <SupplementCards day={selected} todayKey={todayKey} onOpen={onSupplements} />
      <h2 className="section-head">Verlauf</h2>
      <div className="seg seg-tall">
        <button className={range === 'days' ? 'on' : ''} aria-pressed={range === 'days'} onClick={() => setRange('days')}>7 Tage</button>
        <button className={range === 'weeks' ? 'on' : ''} aria-pressed={range === 'weeks'} onClick={() => setRange('weeks')}>8 Wochen</button>
      </div>
      <div className="cards">
        <section className="card">
          <h2>Kalorien</h2>
          <BarChart bars={kcalBars} fmt={fmtInt} goal={goals.kcal} label="Kalorien" />
        </section>
        <section className="card">
          <h2>Protein</h2>
          <BarChart bars={proteinBars} fmt={fmtInt} goal={macros.proteinG} label="Protein in g" />
        </section>
        <section className="card">
          <h2>Durchschnitt dieser Woche</h2>
          <div className="avg-grid">
            <span><b>{dash(avg.kcal)}</b>kcal</span>
            <span className="avg-protein"><b>{dash(avg.proteinG)}</b>P (g)</span>
            <span className="avg-carbs"><b>{dash(avg.carbsG)}</b>K (g)</span>
            <span className="avg-fat"><b>{dash(avg.fatG)}</b>F (g)</span>
          </div>
        </section>
      </div>
    </div>
  );
}
