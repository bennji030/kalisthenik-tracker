import { useState } from 'react';
import type { Supplement } from '../db';
import { cleanDraft, fmtAmount, type SupplementDraft } from '../supplements';
import { deleteSupplement, saveSupplement } from '../supplementsDb';
import { uid } from '../util';
import { Sheet } from './Sheet';
import { Wheel } from './Wheel';

/** Supplement anlegen (initial = null, order = Platz am Ende) oder bearbeiten und löschen. */
export function SupplementSheet({ initial, order, onClose }: { initial: Supplement | null; order: number; onClose: () => void }) {
  const [draft, setDraft] = useState<SupplementDraft>(initial ?? { name: '', unit: 'g', amount: 1 });
  const [del, setDel] = useState(false);
  const clean = cleanDraft(draft);
  const save = async () => {
    if (!clean) return;
    await saveSupplement(initial ? { ...initial, ...clean } : { id: uid(), ...clean, active: true, order });
    onClose();
  };

  return (
    <Sheet title={initial ? initial.name : 'Neues Supplement'} onClose={onClose}>
      <label className="field">
        <span>Name</span>
        <input type="text" value={draft.name} maxLength={60} enterKeyHint="done" autoComplete="off" onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
      </label>
      <div className="seg seg-tall">
        <button className={draft.unit === 'g' ? 'on' : ''} aria-pressed={draft.unit === 'g'} onClick={() => setDraft({ ...draft, unit: 'g' })}>Gramm</button>
        <button className={draft.unit === 'Kapseln' ? 'on' : ''} aria-pressed={draft.unit === 'Kapseln'} onClick={() => setDraft({ ...draft, unit: 'Kapseln' })}>Kapseln</button>
      </div>
      <Wheel value={draft.amount} label="Menge" valueText={fmtAmount(draft)} onChange={(amount) => setDraft((d) => ({ ...d, amount }))} />
      {initial && (!del ? (
        <button className="btn btn-ghost danger" onClick={() => setDel(true)}>Löschen</button>
      ) : (
        <div className="confirm confirm-inset">
          <p>Supplement löschen? Die abgehakten Tage gehen verloren.</p>
          <div className="row">
            <button className="btn btn-danger" onClick={async () => { await deleteSupplement(initial.id); onClose(); }}>Löschen</button>
            <button className="btn" onClick={() => setDel(false)}>Abbrechen</button>
          </div>
        </div>
      ))}
      <div className="sheet-actions">
        <button className="btn btn-primary btn-big" disabled={!clean} onClick={save}>Speichern</button>
        <button className="btn btn-big" onClick={onClose}>Abbrechen</button>
      </div>
    </Sheet>
  );
}
