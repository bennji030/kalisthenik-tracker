import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Supplement, type SupplementLog } from '../db';
import { SupplementSheet } from '../components/SupplementSheet';
import { byOrder, fmtAmount, fmtSupplement, nextOrder, supplementDots } from '../supplements';
import { setSupplementActive } from '../supplementsDb';

function Row({ supplement: s, logs, now, onEdit }: { supplement: Supplement; logs: SupplementLog[]; now: number; onEdit: () => void }) {
  const { dots, takenCount } = supplementDots(logs, s.id, now);
  return (
    <section className="card supp-row">
      <div className="supp-row-top">
        <div className="supp-text">
          <span className="supp-name">{s.name}</span>
          <span className="muted small">{fmtAmount(s)}</span>
        </div>
        <label className="toggle supp-switch">
          <input type="checkbox" role="switch" checked={s.active} aria-label={`${s.name} aktiv`} onChange={(e) => void setSupplementActive(s.id, e.target.checked)} />
        </label>
      </div>
      <div className="supp-row-days">
        <div className="habit-dots supp-dots" aria-hidden="true">
          {dots.map((on, i) => <span key={i} className={on ? 'dot dot-on' : 'dot'} />)}
        </div>
        <span className="muted small">{takenCount} von 30 Tagen</span>
      </div>
      <button className="habit-hit" onClick={onEdit} aria-label={`${fmtSupplement(s)}, ${takenCount} von 30 Tagen, bearbeiten`} />
    </section>
  );
}

export function Supplements({ onBack }: { onBack: () => void }) {
  const supplements = useLiveQuery(() => db.supplements.toArray(), []);
  const logs = useLiveQuery(() => db.supplementLogs.toArray(), []);
  // null = zu, 'new' = anlegen, sonst die id des bearbeiteten Supplements
  const [edit, setEdit] = useState<string | null>(null);
  if (!supplements || !logs) return <div className="screen" />;
  const now = Date.now();
  const sorted = byOrder(supplements);
  const groups = [
    { title: 'Aktiv', list: sorted.filter((s) => s.active) },
    { title: 'Pausiert', list: sorted.filter((s) => !s.active) },
  ];
  const editing = supplements.find((s) => s.id === edit);

  return (
    <div className="screen">
      <header className="wo-head"><h1>Supplements</h1><button className="btn btn-ghost" onClick={onBack}>Zurück</button></header>
      <p className="muted small">Verwalte deine Supplements: pausiere sie über den Schalter.</p>
      {groups.map((g) => g.list.length > 0 && (
        <section key={g.title}>
          <h2 className="section-head">{g.title}</h2>
          <div className="cards">
            {g.list.map((s) => <Row key={s.id} supplement={s} logs={logs} now={now} onEdit={() => setEdit(s.id)} />)}
          </div>
        </section>
      ))}
      <button className="btn btn-primary btn-big" onClick={() => setEdit('new')}>Neues Supplement hinzufügen</button>
      {edit === 'new' && <SupplementSheet initial={null} order={nextOrder(supplements)} onClose={() => setEdit(null)} />}
      {editing && <SupplementSheet initial={editing} order={editing.order} onClose={() => setEdit(null)} />}
    </div>
  );
}
