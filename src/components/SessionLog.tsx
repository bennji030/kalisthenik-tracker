import type { EntryLog, Exercise } from '../db';
import { entryStatus, setLine, STATUS_TEXT } from '../sessionView';
import { warmupMinutes } from '../warmup';

export function StatusDot({ status }: { status: 'ok' | 'missed' | 'free' }) {
  if (status === 'free') return <span className="dot-slot" aria-hidden="true" />;
  return (
    <>
      <span className={`status-dot status-${status}`} aria-hidden="true" />
      <span className="sr-only">{STATUS_TEXT[status]}</span>
    </>
  );
}

export function SessionLog({ entries, exMap, warmupSec }: { entries: EntryLog[]; exMap: Map<string, Exercise>; warmupSec?: number }) {
  return (
    <ul className="log log-entries">
      {warmupSec != null && warmupSec > 0 && (
        <li>
          <span className="dot-slot" aria-hidden="true" />
          <span className="log-body">
            <span className="log-name">Warm-up</span>
            <span className="log-sets muted">{warmupMinutes(warmupSec)} min</span>
          </span>
        </li>
      )}
      {entries.filter((e) => e.sets.some((x) => x.done)).map((e) => {
        const ex = exMap.get(e.exerciseId);
        return (
          <li key={e.slotId}>
            <StatusDot status={entryStatus(e)} />
            <span className="log-body">
              <span className="log-name">{ex?.name ?? '?'}</span>
              <span className="log-sets muted">{setLine(e.sets.filter((x) => x.done), ex?.type ?? 'reps')}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
