import type { EntryLog, Exercise } from '../db';
import { entrySucceeded } from '../progression';
import { summarizeSets } from '../util';
import { warmupMinutes } from '../warmup';

export function SessionLog({ entries, exMap, warmupSec }: { entries: EntryLog[]; exMap: Map<string, Exercise>; warmupSec?: number }) {
  return (
    <ul className="log">
      {warmupSec != null && warmupSec > 0 && (
        <li><span>Warm-up</span><span className="muted">{warmupMinutes(warmupSec)} min</span></li>
      )}
      {entries.filter((e) => e.sets.some((x) => x.done)).map((e) => {
        const ex = exMap.get(e.exerciseId);
        const judged = e.kind !== 'free';
        return (
          <li key={e.slotId}>
            <span>{judged ? (entrySucceeded(e) ? '✅' : '⚠️') : '·'} {ex?.name ?? '?'}</span>
            <span className="muted">{summarizeSets(e.sets.filter((x) => x.done), ex?.type ?? 'reps')}</span>
          </li>
        );
      })}
    </ul>
  );
}
