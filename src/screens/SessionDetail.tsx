import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Session } from '../db';
import { isCardioSession } from '../cardio';
import { entryStatus, setText, STATUS_TEXT } from '../sessionView';
import { fmtDate } from '../util';
import { fmtWarmupClock } from '../warmup';

/** Ohne eigenes .screen (der Aufrufer liefert es). Nur lesen: ein abgeschlossenes Training mit allen Übungen und Sätzen. */
export function SessionDetail({ sessionId, onBack, onDeleted }: { sessionId: string; onBack: () => void; onDeleted?: () => void }) {
  const session = useLiveQuery(async () => (await db.sessions.get(sessionId)) ?? null, [sessionId]);
  const exercises = useLiveQuery(() => db.exercises.toArray(), []);
  if (session === undefined || !exercises) return null;
  if (session === null) {
    return (
      <>
        <header className="wo-head"><h1>Training</h1><button className="btn btn-ghost" onClick={onBack}>Zurück</button></header>
        <p className="muted">Training nicht gefunden.</p>
      </>
    );
  }
  const exMap = new Map(exercises.map((e) => [e.id, e]));
  return (
    <>
      <header className="wo-head"><h1>{session.templateName}</h1><button className="btn btn-ghost" onClick={onBack}>Zurück</button></header>
      {isCardioSession(session) ? <CardioInfo s={session} /> : (
        <>
          <StrengthInfo s={session} />
          {session.entries.map((e) => {
            const ex = exMap.get(e.exerciseId);
            const type = ex?.type ?? 'reps';
            const status = entryStatus(e);
            return (
              <section key={e.slotId} className="card">
                <div className="detail-entry-head">
                  <h2 className="log-name">{ex?.name ?? '?'}</h2>
                </div>
                <p className="detail-status muted">
                  <span className={status === 'free' ? 'dot-slot' : `status-dot status-${status}`} aria-hidden="true" />
                  <span>{STATUS_TEXT[status]}</span>
                </p>
                <ul className="log">
                  {e.sets.map((x, i) => (
                    <li key={i} className="detail-set">
                      <span>Satz {i + 1}</span>
                      <span className={x.done ? '' : 'muted'}>{x.done ? setText(x, type) : 'nicht erledigt'}</span>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </>
      )}
      {onDeleted && <DeleteDetail id={session.id} onDeleted={onDeleted} />}
    </>
  );
}

function StrengthInfo({ s }: { s: Session }) {
  const mins = s.finishedAt ? Math.round((s.finishedAt - s.startedAt) / 60000) : 0;
  const time = new Date(s.startedAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  return (
    <section className="card detail-meta">
      <span>{fmtDate(s.startedAt, true)} · {time}</span>
      <span>Dauer {mins} min</span>
      {s.warmupSec != null && s.warmupSec > 0 && <span>Warm-up {fmtWarmupClock(s.warmupSec)}</span>}
      {s.pain === true && <span>Schmerzen</span>}
    </section>
  );
}

function CardioInfo({ s }: { s: Session }) {
  const min = typeof s.minutes === 'number' && Number.isFinite(s.minutes) ? Math.round(s.minutes) : 0;
  const note = typeof s.note === 'string' ? s.note.trim() : '';
  return (
    <section className="card detail-meta">
      <span>{fmtDate(s.startedAt, true)}</span>
      {min > 0 && <span>Dauer {min} min</span>}
      {note && <span>{note}</span>}
      {min <= 0 && !note && <span>Erledigt</span>}
    </section>
  );
}

function DeleteDetail({ id, onDeleted }: { id: string; onDeleted: () => void }) {
  const [asking, setAsking] = useState(false);
  const confirmRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (asking) confirmRef.current?.scrollIntoView({ block: 'nearest' });
  }, [asking]);
  return (
    <div data-no-swipe>
      {!asking ? (
        <button className="btn btn-small btn-ghost danger detail-delete" onClick={() => setAsking(true)}>Löschen</button>
      ) : (
        <div className="confirm detail-confirm" ref={confirmRef}>
          <p>Training wirklich löschen? Das geht nicht rückgängig.</p>
          <div className="row">
            <button className="btn btn-danger" onClick={() => { void db.sessions.delete(id).then(onDeleted); }}>Löschen</button>
            <button className="btn" onClick={() => setAsking(false)}>Abbrechen</button>
          </div>
        </div>
      )}
    </div>
  );
}
