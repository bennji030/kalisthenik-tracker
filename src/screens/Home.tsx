import { useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, getMeta, type Exercise, type Session, type Template } from '../db';
import { startSession } from '../sessions';
import { greeting, muscleNames, nextTraining, orbContent } from '../today';
import { momentum } from '../momentum';
import { dayKey } from '../weight';
import { parseProfile } from '../profile';
import { streak } from '../streak';
import { cardioSummary, isCardio, isCardioSession, strengthOnly } from '../cardio';
import { muscleLoad } from '../muscles';
import { WeighPrompt } from '../components/Weight';
import { Habits } from '../components/Habits';
import { CardioCheck } from '../components/CardioCheck';
import { BodyMap } from '../components/BodyMap';
import { ParticleOrb } from '../components/ParticleOrb';
import { PageHead } from '../components/PageHead';
import { CardHead, PlanMeta } from '../components/CardHead';
import { BodyIcon, MoonIcon } from '../components/Icons';
import type { HabitKind } from './HabitMonths';

/** Text links, Körper-Grafik rechts; ohne trainierte Muskeln nur der Text wie bisher. */
function WithBody({ load, children }: { load: ReturnType<typeof muscleLoad>; children: ReactNode }) {
  if (!Object.keys(load).length) return <>{children}</>;
  return (
    <div className="today-row">
      <div className="today-text">{children}</div>
      <BodyMap load={load} />
    </div>
  );
}

function TodayCard({ templates, sessions, exercises, openWorkout }: {
  templates: Template[];
  sessions: Session[];
  exercises: Exercise[];
  openWorkout: (id: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const active = sessions.find((s) => s.finishedAt == null);
  if (active) {
    return (
      <section className="card card-accent">
        <h2>{active.templateName} läuft</h2>
        <button className="btn btn-primary btn-big" onClick={() => openWorkout(active.id)}>Weitermachen</button>
      </section>
    );
  }

  const today = dayKey(Date.now());
  const doneToday = sessions
    .filter((s) => s.finishedAt != null && dayKey(s.startedAt) === today)
    .sort((a, b) => a.startedAt - b.startedAt);
  if (doneToday.length) {
    const load = muscleLoad(
      strengthOnly(doneToday).flatMap((s) => s.entries.map((e) => ({ exerciseId: e.exerciseId, sets: e.sets.length }))),
      exercises,
    );
    return (
      <section className="card">
        <WithBody load={load}>
          <h2 className="habit-ok">Erledigt ✓</h2>
          {doneToday.map((s) => (
            <p key={s.id} className="muted small">
              {s.templateName} · {isCardioSession(s) ? cardioSummary(s) : `${Math.round(((s.finishedAt ?? s.startedAt) - s.startedAt) / 60000)} min`}
            </p>
          ))}
        </WithBody>
      </section>
    );
  }

  const todays = templates.filter((t) => t.weekdays.includes(new Date().getDay()));
  if (todays.length) {
    const start = async (t: Template) => {
      if (busy) return;
      setBusy(true);
      const id = await startSession(t);
      setBusy(false);
      openWorkout(id);
    };
    // Eine Grafik für alle Krafttage von heute, neben dem ersten.
    const strength = strengthOnly(todays);
    const load = muscleLoad(strength.flatMap((t) => t.slots), exercises);
    return (
      <section className="card">
        {todays.map((t) => {
          if (isCardio(t)) return <CardioCheck key={t.id} template={t} />;
          const muscles = muscleNames(muscleLoad(t.slots, exercises));
          return (
            <div key={t.id}>
              <WithBody load={t === strength[0] ? load : {}}>
                <CardHead kind="strength" title={t.name} />
                <PlanMeta slots={t.slots} />
                {muscles.length > 0 && <p className="card-meta card-muscles"><span><BodyIcon /><span>{muscles.join(', ')}</span></span></p>}
              </WithBody>
              <button className="btn btn-primary btn-big" disabled={busy} onClick={() => start(t)}>Training starten</button>
            </div>
          );
        })}
      </section>
    );
  }

  const next = nextTraining(templates, Date.now());
  return (
    <section className="card card-rest">
      <div className="rest-text">
        <CardHead kind="rest" title="Ruhetag" />
        <p className="muted">{next ? `${next.label}: ${next.names.join(' / ')}` : 'Heute ist kein Training geplant.'}</p>
      </div>
      <span className="rest-moon"><MoonIcon /></span>
    </section>
  );
}

export function Home({ goTraining, goSettings, goHabit, goSteps, goFood, openWorkout, goWeight }: {
  goTraining: () => void;
  goSettings: () => void;
  goHabit: (kind: HabitKind) => void;
  goSteps: () => void;
  goFood: () => void;
  openWorkout: (id: string) => void;
  goWeight: () => void;
}) {
  const templates = useLiveQuery(() => db.templates.orderBy('order').toArray(), []);
  const sessions = useLiveQuery(() => db.sessions.toArray(), []);
  const exercises = useLiveQuery(() => db.exercises.toArray(), []);
  const weights = useLiveQuery(() => db.weights.toArray(), []);
  const profile = useLiveQuery(async () => parseProfile(await getMeta<unknown>('profile', undefined), Date.now()), []);

  if (!templates || !sessions || !exercises || !weights || !profile) return <div className="screen" />;

  const finished = sessions.filter((s) => s.finishedAt);
  // Cardio zählt extra: Flammen, 7-Tage-Zeile und Wochenziel nur mit Krafttagen.
  const strength = strengthOnly(finished);
  const strengthTemplates = strengthOnly(templates).length;
  const flames = streak(strength, strengthTemplates, Date.now());
  const score = momentum({ templates, sessions, exercises, weights, goal: profile?.goal }, Date.now());

  return (
    <div className="screen screen-calm">
      <section className="home-head">
        <PageHead title={greeting(Date.now(), profile?.name)} flames={flames}>
          <button className="gear" onClick={goSettings} aria-label="Einstellungen">
            <svg className="tab-icon" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="3" />
              <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" />
              <circle cx="12" cy="12" r="6.5" />
            </svg>
          </button>
        </PageHead>
        <button className="home-hit" onClick={goTraining} aria-label="Zum Training" />
      </section>

      <ParticleOrb content={orbContent(templates, sessions, Date.now())} momentum={score?.value ?? null} openWorkout={openWorkout} goTraining={goTraining} />

      <h2 className="section-head">Heute</h2>
      <TodayCard templates={templates} sessions={sessions} exercises={exercises} openWorkout={openWorkout} />

      <WeighPrompt accent={!sessions.some((s) => s.finishedAt == null)} />

      <Habits templateCount={strengthTemplates} goHabit={goHabit} goWeight={goWeight} goSteps={goSteps} goFood={goFood} goSettings={goSettings} />
    </div>
  );
}
