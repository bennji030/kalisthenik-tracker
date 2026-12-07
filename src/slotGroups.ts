import { restAfterSet } from './restAfter';

/** Eine Gruppe (Supersatz/Zirkel) als Indexbereich `start`–`end` (beide einschließlich). */
export interface Group { id: string; start: number; end: number }

interface Grouped { groupId?: string; groupRestSec?: number }
interface GroupedSlot extends Grouped { restSec: number }
interface OrderEntry { groupId?: string; sets: { done: boolean }[] }
interface TickEntry extends OrderEntry { restSec: number; restAfterSec?: number; groupRestSec?: number }

const validId = (v: unknown): v is string => typeof v === 'string' && v !== '';
const validRest = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const idOf = (item: unknown): unknown => (item && typeof item === 'object' ? (item as Grouped).groupId : undefined);

/** Gültige Gruppen: nebeneinander stehende Einträge mit derselben `groupId`, mindestens zwei; je id zählt nur die längste Folge (bei Gleichstand die erste). */
export function slotGroups(items: { groupId?: string }[]): Group[] {
  const best = new Map<string, Group>();
  let start = 0;
  while (start < items.length) {
    const id = idOf(items[start]);
    let end = start;
    while (end + 1 < items.length && idOf(items[end + 1]) === id) end++;
    if (validId(id) && end > start) {
      const cur = best.get(id);
      if (!cur || end - start > cur.end - cur.start) best.set(id, { id, start, end });
    }
    start = end + 1;
  }
  return [...best.values()].sort((a, b) => a.start - b.start);
}

/** Die Gruppe, in der Index `i` liegt. */
export function groupAt(groups: Group[], i: number): Group | undefined {
  return groups.find((g) => i >= g.start && i <= g.end);
}

function ungroup<T>(item: T): T {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
  const { groupId: _id, groupRestSec: _rest, ...rest } = item as T & Grouped;
  return rest as T;
}

/** Nur Mitglieder gültiger Gruppen behalten `groupId`; jede Gruppe bekommt eine gemeinsame Pause (die des ersten Mitglieds, sonst dessen Satzpause). */
export function cleanGroups<T extends GroupedSlot>(slots: T[]): T[] {
  const groups = slotGroups(slots);
  return slots.map((s, i) => {
    const g = groupAt(groups, i);
    if (!g) return ungroup(s);
    const first = slots[g.start];
    const rest = validRest(first.groupRestSec) ? first.groupRestSec : validRest(first.restSec) ? first.restSec : 0;
    return { ...s, groupId: g.id, groupRestSec: Math.round(rest) };
  });
}

/** Verbindet Übung `i` mit der nächsten: neue Gruppe, Beitritt zur vorhandenen oder Zusammenlegen (die Gruppe von `i` gewinnt). */
export function linkNext<T extends GroupedSlot>(slots: T[], i: number, newId: string): T[] {
  if (!Number.isInteger(i) || i < 0 || i >= slots.length - 1) return [...slots];
  const clean = cleanGroups(slots);
  const groups = slotGroups(clean);
  const a = groupAt(groups, i);
  const b = groupAt(groups, i + 1);
  const id = a?.id ?? b?.id ?? newId;
  const rest = clean[i].groupRestSec ?? clean[i + 1].groupRestSec ?? clean[i].restSec;
  const joins = (j: number) => j === i || j === i + 1 || (!!b && j >= b.start && j <= b.end);
  return cleanGroups(clean.map((s, j) => {
    if (a && j >= a.start && j <= a.end) return s;
    return joins(j) ? { ...s, groupId: id, groupRestSec: rest } : s;
  }));
}

/** Löst die Verbindung zwischen Übung `i` und der nächsten: die Mitglieder dahinter bekommen `newId`. */
export function unlinkNext<T extends GroupedSlot>(slots: T[], i: number, newId: string): T[] {
  const g = groupAt(slotGroups(slots), i);
  if (!g || i >= g.end) return [...slots];
  return cleanGroups(slots.map((s, j) => (j > i && j <= g.end ? { ...s, groupId: newId } : s)));
}

/** Pause nach der Runde für alle Übungen der Gruppe; ohne gültige Zahl bleibt alles, wie es ist. */
export function setGroupRest<T extends Grouped>(slots: T[], groupId: string, sec: number): T[] {
  if (!Number.isFinite(sec)) return [...slots];
  const rest = Math.max(0, Math.round(sec));
  return slots.map((s) => (validId(groupId) && s.groupId === groupId ? { ...s, groupRestSec: rest } : s));
}

const groupName = (memberCount: number) => (memberCount >= 3 ? 'Zirkel' : 'Supersatz');
const roundsText = (rounds: number) => (rounds === 1 ? '1 Runde' : `${rounds} Runden`);
const restText = (restSec: number) => (restSec > 0 ? `${restSec} s Pause` : 'keine Pause');

/** Kopfzeile einer Gruppe im Plan, z. B. "Zirkel · 4 Runden · 90 s Pause". */
export function groupLabel(memberCount: number, rounds: number, restSec: number): string {
  return `${groupName(memberCount)} · ${roundsText(rounds)} · ${restText(restSec)}`;
}

/** Kopfzeile einer Gruppe im Training, z. B. "Supersatz · Runde 2 von 4 · 90 s Pause"; alles erledigt: "… · 4 Runden · …". */
export function roundLabel(members: { sets: { done: boolean }[] }[], restSec: number): string {
  const rounds = Math.max(0, ...members.map((m) => m.sets.length));
  let round = 0;
  while (round < rounds && members.every((m) => m.sets[round]?.done !== false)) round++;
  const middle = round < rounds ? `Runde ${round + 1} von ${rounds}` : roundsText(rounds);
  return `${groupName(members.length)} · ${middle} · ${restText(restSec)}`;
}

const hasOpen = (e: OrderEntry | undefined) => !!e && e.sets.some((s) => !s.done);

/**
 * Nächster Satz nach einem Haken bei Übung `ei`. In einer Gruppe geht es rundenweise: die niedrigste Runde mit
 * offenem Satz, darin das erste Mitglied mit offenem Satz. Sonst: Übung `ei`, wenn sie noch offene Sätze hat,
 * sonst die erste Übung mit offenem Satz (steht die in einer Gruppe, gilt auch dort die Rundenfolge).
 */
export function nextInOrder(entries: OrderEntry[], ei: number): { ei: number; si: number } | null {
  const groups = slotGroups(entries);
  const openIn = (g: Group | undefined) => !!g && entries.slice(g.start, g.end + 1).some(hasOpen);
  const own = groupAt(groups, ei);
  const target = hasOpen(entries[ei]) || openIn(own) ? ei : entries.findIndex(hasOpen);
  if (target < 0) return null;
  const g = groupAt(groups, target);
  if (!g) return { ei: target, si: entries[target].sets.findIndex((s) => !s.done) };
  const rounds = Math.max(...entries.slice(g.start, g.end + 1).map((e) => e.sets.length));
  for (let si = 0; si < rounds; si++) {
    for (let m = g.start; m <= g.end; m++) {
      if (entries[m].sets[si]?.done === false) return { ei: m, si };
    }
  }
  return null;
}

/**
 * Pause in Sekunden nach dem abgehakten Satz `si` von Übung `ei` (`done` enthält den Satz schon).
 * In einer Gruppe: keine Pause innerhalb der Runde, die Gruppenpause nach dem letzten Satz der Runde;
 * Satzpause und "Pause danach" der Mitglieder zählen dort nicht. Ohne Gruppe wie restAfterSet().
 */
export function restAfterTick(entries: TickEntry[], ei: number, si: number): number {
  const g = groupAt(slotGroups(entries), ei);
  if (!g) return restAfterSet(entries, ei);
  if (entries.every((e) => e.sets.every((s) => s.done))) return 0;
  const members = entries.slice(g.start, g.end + 1);
  if (!members.every((m) => m.sets.length <= si || m.sets[si].done)) return 0;
  const rest = members[0].groupRestSec;
  return typeof rest === 'number' && Number.isFinite(rest) && rest > 0 ? rest : 0;
}

/**
 * Backup-Import: Gruppenfelder einer Slot- oder Eintragsliste prüfen. Eine `groupId`, die kein nicht-leerer Text
 * ist, und eine `groupRestSec`, die keine Zahl ≥ 0 ist, fallen weg; danach cleanGroups(). Kein Eintrag und kein
 * anderes Feld geht verloren.
 */
export function importGroups(items: unknown[]): unknown[] {
  const checked = items.map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
    const { groupId, groupRestSec, ...rest } = item as Record<string, unknown>;
    return { ...rest, ...(validId(groupId) ? { groupId } : {}), ...(validRest(groupRestSec) ? { groupRestSec } : {}) };
  });
  return cleanGroups(checked as GroupedSlot[]);
}

/** Wendet importGroups() auf die Liste `key` jeder Zeile an (Templates: `slots`, Sessions: `entries`), wenn sie eine Liste ist. */
export function importRowGroups(rows: unknown[], key: 'slots' | 'entries'): unknown[] {
  return rows.map((row) => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) return row;
    const list = (row as Record<string, unknown>)[key];
    return Array.isArray(list) ? { ...row, [key]: importGroups(list) } : row;
  });
}
