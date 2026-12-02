import { useLiveQuery } from 'dexie-react-hooks';
import { db, getMeta, type DayValues } from '../db';
import { dotGrid, lastDayKeys, sessionDayKeys, weekSessionCount } from '../habits';
import { WeightCard } from './Weight';
import { Ring } from './Ring';
import { macroSegments, stepsDays } from '../steps';
import { cardioOnly, strengthOnly } from '../cardio';
import { goalProgress, parseGoals, type Goals } from '../dayValues';
import { fmtBalance, kcalBalance } from '../healthKit';
import { fmtInt } from '../util';
import { dayKey } from '../weight';
import { isConfigured, parseHealthConfig, shortcutUrl } from '../health';
import { forceNextSync } from '../healthSync';
import type { HabitKind } from '../screens/HabitMonths';

function HabitCard({ title, dots, count, target, tab, onOpen }: {
  title: string;
  dots: string[]; // CSS-Klasse je Punkt
  count?: number; // ohne count/target: nur die Punkte
  target?: number;
  tab: HabitKind;
  onOpen: (tab: HabitKind) => void;
}) {
  const counted = count != null && target != null;
  const fill = counted && target > 0 ? Math.min(count / target, 1) : 0;
  return (
    <section className="habit">
      <div className="habit-title">{title}</div>
      <div className="muted small">Letzte 30 Tage</div>
      <div className="habit-dots" aria-hidden="true">
        {dots.map((c, i) => <span key={i} className={c} />)}
      </div>
      {counted && (
        <>
          <div className="habit-bar" aria-hidden="true"><span style={{ width: `${fill * 100}%` }} /></div>
          <div className="habit-count" aria-hidden="true">
            <span className="habit-num">{count}/{target}</span> <span className="muted small">diese Woche</span>
          </div>
        </>
      )}
      <button
        className="habit-hit"
        onClick={() => onOpen(tab)}
        aria-label={counted ? `${title}, ${count} von ${target} diese Woche, Monatsübersicht öffnen` : `${title}, Monatsübersicht öffnen`}
      />
    </section>
  );
}

/** Liegt über dem habit-hit (z-index), ein Tipp öffnet nur die Einstellungen. */
function SetupButton({ goSettings }: { goSettings: () => void }) {
  return <button className="btn btn-small habit-setup" onClick={goSettings}>Einrichten</button>;
}

/** Startet den Kurzbefehl; nach der Rückkehr in die App wird sofort abgeholt. */
function RefreshButton({ shortcut }: { shortcut: string }) {
  const run = () => {
    forceNextSync();
    window.location.href = shortcutUrl(shortcut);
  };
  return <button className="btn btn-small habit-setup" onClick={run}>Jetzt aktualisieren</button>;
}

function StepsCard({ days, goals, now, shortcut, onOpen, goSettings }: {
  days: DayValues[];
  goals: Goals;
  now: number;
  shortcut: string | null; // gesetzt, wenn Apple Health eingerichtet ist
  onOpen: () => void;
  goSettings: () => void;
}) {
  const steps = stepsDays(days, 1, now)[0].steps;
  const fill = goalProgress(steps, goals.steps);
  return (
    <section className="habit">
      <div className="habit-title">Schritte heute</div>
      <Ring parts={[{ tone: fill >= 1 ? 'ok' : 'kcal', start: 0, length: fill }]}>
        <span className="ring-num">{steps != null ? fmtInt(steps) : '–'}</span>
        <span className="muted ring-sub">von {fmtInt(goals.steps)}</span>
      </Ring>
      {shortcut != null ? <RefreshButton shortcut={shortcut} /> : steps == null && <SetupButton goSettings={goSettings} />}
      <button
        className="habit-hit"
        onClick={onOpen}
        aria-label={steps != null ? `Schritte heute: ${fmtInt(steps)} von ${fmtInt(goals.steps)}, Schritte öffnen` : 'Schritte heute: noch keine, Schritte öffnen'}
      />
    </section>
  );
}

function KcalCard({ today, goals, onOpen, goSettings }: {
  today: DayValues | undefined;
  goals: Goals;
  onOpen: () => void;
  goSettings: () => void;
}) {
  const kcal = today?.kcal ?? null;
  const protein = today?.proteinG ?? null;
  const empty = kcal == null && protein == null;
  const carbs = today?.carbsG ?? null;
  const fat = today?.fatG ?? null;
  const show = (n: number | null) => (n == null ? '–' : fmtInt(n));
  const bal = kcalBalance(today);
  const burned = bal && `verbraucht ${fmtInt(bal.burned)} kcal`;
  const balance = bal?.balance != null ? `Bilanz ${fmtBalance(bal.balance)}` : null;
  const said = burned ? `, ${burned}${balance ? `, ${balance}` : ''}` : '';
  return (
    <section className="habit">
      <div className="habit-title">Kalorien heute</div>
      {empty ? (
        <>
          <p className="muted small">Noch keine Kalorien</p>
          <SetupButton goSettings={goSettings} />
        </>
      ) : (
        <>
          <Ring parts={macroSegments(today, goals.kcal)}>
            <span className="ring-num">{show(kcal)}</span>
            <span className="muted ring-sub">von {fmtInt(goals.kcal)} kcal</span>
          </Ring>
          <div className="small">Protein <b className="habit-val habit-protein">{show(protein)}</b> <span className="muted">/ {fmtInt(goals.proteinG)} g</span></div>
        </>
      )}
      {burned && <div className="muted small">{burned}{balance && <> · <span className="nowrap">{balance}</span></>}</div>}
      <button
        className="habit-hit"
        onClick={onOpen}
        aria-label={empty
          ? `Kalorien heute: noch keine${said}, Essen öffnen`
          : `Kalorien heute: ${show(kcal)} von ${fmtInt(goals.kcal)} kcal, Protein ${show(protein)} von ${fmtInt(goals.proteinG)} g, Kohlenhydrate ${show(carbs)} g, Fett ${show(fat)} g${said}, Essen öffnen`}
      />
    </section>
  );
}

export function Habits({ templateCount, goHabit, goWeight, goSteps, goFood, goSettings }: {
  templateCount: number;
  goHabit: (kind: HabitKind) => void;
  goWeight: () => void;
  goSteps: () => void;
  goFood: () => void;
  goSettings: () => void;
}) {
  const weights = useLiveQuery(() => db.weights.toArray(), []);
  const sessions = useLiveQuery(() => db.sessions.toArray(), []);
  const days = useLiveQuery(() => db.days.toArray(), []);
  const goals = useLiveQuery(async () => parseGoals(await getMeta<unknown>('goals', undefined)), []);
  const health = useLiveQuery(async () => parseHealthConfig(await getMeta<unknown>('health', undefined)), []);
  if (!weights || !sessions || !days || !goals || !health) return null;
  const now = Date.now();
  const weighed = new Set(weights.map((w) => w.date));
  // Cardio zählt nicht fürs Wochenziel; reine Cardio-Tage bekommen eigene Punkte.
  const strength = strengthOnly(sessions);
  const trained = sessionDayKeys(strength);
  const cardio = sessionDayKeys(cardioOnly(sessions));
  const trainDots = lastDayKeys(now).map((k) => (trained.has(k) ? 'dot dot-on' : cardio.has(k) ? 'dot dot-cardio' : 'dot'));
  return (
    <section>
      <h2 className="habits-head">Gewohnheiten</h2>
      <div className="cards cards-habits">
        <HabitCard
          title="Weigh-In" tab="weights" onOpen={goHabit}
          dots={dotGrid(weighed, now).map((on) => (on ? 'dot dot-on' : 'dot'))}
        />
        <HabitCard
          title="Trainings" tab="sessions" onOpen={goHabit}
          dots={trainDots} count={weekSessionCount(strength, now)} target={templateCount}
        />
        <StepsCard days={days} goals={goals} now={now} shortcut={isConfigured(health) ? health.shortcut : null} onOpen={goSteps} goSettings={goSettings} />
        <KcalCard today={days.find((d) => d.date === dayKey(now))} goals={goals} onOpen={goFood} goSettings={goSettings} />
        <WeightCard entries={weights} onOpen={goWeight} />
      </div>
    </section>
  );
}
