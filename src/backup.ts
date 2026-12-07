import { db, setMeta, type Session, type Template } from './db';
import { BACKUP_APP, DEVICE_META_KEYS, exportMeta, importMeta, isBackup } from './backupFormat';
import { isSessionDistanceList } from './cardio';
import { isWeightList } from './weight';
import { isDayValuesList } from './dayValues';
import { isSupplementList, isSupplementLogList } from './supplements';
import { importRowGroups } from './slotGroups';

export async function exportBackup(): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const data = {
    app: BACKUP_APP,
    version: 1,
    exportedAt: new Date().toISOString(),
    exercises: await db.exercises.toArray(),
    templates: await db.templates.toArray(),
    sessions: await db.sessions.toArray(),
    meta: exportMeta(await db.meta.toArray()),
    weights: await db.weights.toArray(),
    days: await db.days.toArray(),
    supplements: await db.supplements.toArray(),
    supplementLogs: await db.supplementLogs.toArray(),
  };
  const json = JSON.stringify(data, null, 1);
  const name = `calisthenics-backup-${new Date().toISOString().slice(0, 10)}.json`;
  const file = new File([json], name, { type: 'application/json' });

  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
      await setMeta('lastBackup', Date.now());
      return 'shared';
    } catch (e) {
      if ((e as DOMException).name === 'AbortError') return 'cancelled';
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  await setMeta('lastBackup', Date.now());
  return 'downloaded';
}

export async function importBackup(file: File): Promise<number> {
  const data = JSON.parse(await file.text());
  if (!isBackup(data)) throw new Error('Das ist keine Calisthenics-Backup-Datei.');
  if (!isSessionDistanceList(data.sessions)) throw new Error('Die Cardio-Strecken im Backup sind ungültig.');
  // Alte Backups ohne "weights" lassen die vorhandenen Gewichte stehen.
  const hasWeights = 'weights' in data;
  if (hasWeights && !isWeightList(data.weights)) throw new Error('Die Gewichtsdaten im Backup sind ungültig.');
  const hasDays = 'days' in data;
  if (hasDays && !isDayValuesList(data.days)) throw new Error('Die Tageswerte im Backup sind ungültig.');
  // Alte Backups ohne "supplements" lassen die vorhandenen Supplements und ihre Haken stehen.
  const hasSupplements = 'supplements' in data;
  if (hasSupplements && !isSupplementList(data.supplements)) throw new Error('Die Supplements im Backup sind ungültig.');
  const hasSupplementLogs = 'supplementLogs' in data;
  const supplementIds = new Set<string>(hasSupplements ? data.supplements.map((s: { id: string }) => s.id) : []);
  if (hasSupplementLogs && !isSupplementLogList(data.supplementLogs, supplementIds)) throw new Error('Die abgehakten Supplements im Backup sind ungültig.');
  // Ungültige Gruppen (Supersatz/Zirkel) werden gelöst, kein Slot und kein Eintrag geht verloren.
  const templates = importRowGroups(data.templates, 'slots') as Template[];
  const sessions = importRowGroups(data.sessions, 'entries') as Session[];
  await db.transaction('rw', [db.exercises, db.templates, db.sessions, db.meta, db.weights, db.days, db.supplements, db.supplementLogs], async () => {
    // Apple-Health-Einstellungen gehören zum Gerät und bleiben beim Import stehen.
    const device = await db.meta.bulkGet(DEVICE_META_KEYS);
    await Promise.all([db.exercises.clear(), db.templates.clear(), db.sessions.clear(), db.meta.clear()]);
    await db.exercises.bulkAdd(data.exercises);
    await db.templates.bulkAdd(templates);
    await db.sessions.bulkAdd(sessions);
    await db.meta.bulkAdd(importMeta(data.meta ?? [], device));
    if (hasWeights) {
      await db.weights.clear();
      await db.weights.bulkAdd(data.weights);
    }
    if (hasDays) {
      await db.days.clear();
      await db.days.bulkAdd(data.days);
    }
    if (hasSupplements) {
      await db.supplements.clear();
      await db.supplements.bulkAdd(data.supplements);
    }
    // Mit neuen Supplements gehen auch die alten Haken: sie würden sonst auf gelöschte Supplements zeigen.
    if (hasSupplements || hasSupplementLogs) await db.supplementLogs.clear();
    if (hasSupplementLogs) await db.supplementLogs.bulkAdd(data.supplementLogs);
    await setMeta('seeded', true);
    // Ein gelöschter Cardio-Tag soll nach dem Import nicht wieder angelegt werden.
    await setMeta('cardioDay', true);
    await setMeta('lastBackup', Date.now());
  });
  return data.sessions.length;
}
