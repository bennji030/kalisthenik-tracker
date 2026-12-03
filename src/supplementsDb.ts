import { db, type Supplement } from './db';

/** Legt ein Supplement an oder überschreibt es. */
export async function saveSupplement(s: Supplement): Promise<void> {
  await db.supplements.put(s);
}

export async function setSupplementActive(id: string, active: boolean): Promise<void> {
  await db.supplements.update(id, { active });
}

/** Hakt das Supplement für den Tag ab; takenAt ist der Zeitpunkt des Tipps. */
export async function checkSupplement(supplementId: string, date: string): Promise<void> {
  await db.supplementLogs.put({ supplementId, date, takenAt: Date.now() });
}

export async function uncheckSupplement(supplementId: string, date: string): Promise<void> {
  await db.supplementLogs.delete([supplementId, date]);
}

/** Löscht das Supplement samt allen abgehakten Tagen. */
export function deleteSupplement(id: string): Promise<void> {
  return db.transaction('rw', [db.supplements, db.supplementLogs], async () => {
    await db.supplementLogs.where('supplementId').equals(id).delete();
    await db.supplements.delete(id);
  });
}
