import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { native } from '../native';
import { dayStatus, fmtAmount, nextOrder, takenLabel } from '../supplements';
import { checkSupplement, uncheckSupplement } from '../supplementsDb';
import { CheckIcon, PillIcon } from './Icons';
import { SupplementSheet } from './SupplementSheet';

/** Essen: Abschnitt „Supplements“ mit einer Karte je aktivem Supplement zum Abhaken für den Tag `day`. */
export function SupplementCards({ day, todayKey, onOpen }: { day: string; todayKey: string; onOpen: () => void }) {
  const supplements = useLiveQuery(() => db.supplements.toArray(), []);
  const logs = useLiveQuery(() => db.supplementLogs.where('date').equals(day).toArray(), [day]);
  const [adding, setAdding] = useState(false);
  if (!supplements || !logs) return null;
  const rows = dayStatus(supplements, logs, day);
  const future = day > todayKey;

  const toggle = (id: string, taken: boolean) => {
    if (taken) void uncheckSupplement(id, day);
    else {
      void native.tap();
      void checkSupplement(id, day);
    }
  };

  return (
    <>
      <h2 className="section-head"><button className="section-link" onClick={onOpen}>Supplements ›</button></h2>
      <div className="cards">
        {rows.map(({ supplement: s, log }) => (
          <section key={s.id} className="card supp-card">
            <span className="card-icon supp-icon"><PillIcon /></span>
            <div className="supp-text">
              <span className="supp-name">{s.name}</span>
              <span className="muted small">{log ? takenLabel(log.takenAt) : fmtAmount(s)}</span>
            </div>
            <button
              className={log ? 'supp-check checked' : 'supp-check'} disabled={future}
              aria-pressed={log != null} aria-label={`${s.name} genommen`} onClick={() => toggle(s.id, log != null)}
            >
              {log && <CheckIcon />}
            </button>
          </section>
        ))}
        {rows.length === 0 && (
          <section className="card">
            <p className="muted">{supplements.length === 0 ? 'Noch keine Supplements.' : 'Alle Supplements pausiert.'}</p>
            <button className="btn" onClick={() => setAdding(true)}>Supplement hinzufügen</button>
          </section>
        )}
      </div>
      {adding && <SupplementSheet initial={null} order={nextOrder(supplements)} onClose={() => setAdding(false)} />}
    </>
  );
}
