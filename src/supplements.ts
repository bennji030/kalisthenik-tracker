import type { Supplement, SupplementLog } from './db';
import { dotGrid } from './habits';

export type SupplementUnit = Supplement['unit'];
export const SUPPLEMENT_UNITS: SupplementUnit[] = ['g', 'Kapseln'];
export const AMOUNT_MIN = 1;
export const AMOUNT_MAX = 100;

export interface SupplementDraft {
  name: string;
  unit: SupplementUnit;
  amount: number;
}

export function isValidAmount(n: unknown): n is number {
  return typeof n === 'number' && Number.isInteger(n) && n >= AMOUNT_MIN && n <= AMOUNT_MAX;
}

/** Name ohne Leerzeichen am Rand; leer = ungültig. */
export function cleanName(s: string): string | null {
  const t = s.trim();
  return t === '' ? null : t;
}

/** Der Entwurf aus dem Sheet, bereinigt; null, solange er nicht gespeichert werden darf. */
export function cleanDraft(d: SupplementDraft): SupplementDraft | null {
  const name = cleanName(d.name);
  if (name == null || !SUPPLEMENT_UNITS.includes(d.unit) || !isValidAmount(d.amount)) return null;
  return { name, unit: d.unit, amount: d.amount };
}

export function isSupplementList(x: unknown): x is Supplement[] {
  if (!Array.isArray(x)) return false;
  const seen = new Set<string>();
  for (const e of x) {
    if (typeof e !== 'object' || e == null) return false;
    const { id, name, unit, amount, active, order } = e as Record<string, unknown>;
    if (typeof id !== 'string' || id === '' || seen.has(id)) return false;
    if (typeof name !== 'string' || cleanName(name) == null) return false;
    if (!SUPPLEMENT_UNITS.includes(unit as SupplementUnit) || !isValidAmount(amount)) return false;
    if (typeof active !== 'boolean') return false;
    if (typeof order !== 'number' || !Number.isFinite(order)) return false;
    seen.add(id);
  }
  return true;
}

/** Jeder Haken muss zu einem Supplement aus supplementIds gehören. */
export function isSupplementLogList(x: unknown, supplementIds: ReadonlySet<string>): x is SupplementLog[] {
  if (!Array.isArray(x)) return false;
  const seen = new Set<string>();
  for (const e of x) {
    if (typeof e !== 'object' || e == null) return false;
    const { supplementId, date, takenAt } = e as Record<string, unknown>;
    if (typeof supplementId !== 'string' || !supplementIds.has(supplementId)) return false;
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
    if (typeof takenAt !== 'number' || !Number.isFinite(takenAt)) return false;
    const key = `${supplementId} ${date}`;
    if (seen.has(key)) return false;
    seen.add(key);
  }
  return true;
}

/** z. B. "5 g", "3 Kapseln", "1 Kapsel" */
export function fmtAmount(s: Pick<Supplement, 'unit' | 'amount'>): string {
  return `${s.amount} ${s.unit === 'Kapseln' && s.amount === 1 ? 'Kapsel' : s.unit}`;
}

/** z. B. "Kreatin · 5 g" */
export function fmtSupplement(s: Pick<Supplement, 'name' | 'unit' | 'amount'>): string {
  return `${s.name} · ${fmtAmount(s)}`;
}

/** z. B. "Genommen 10:29" (Uhrzeit des Abhakens, 24 h) */
export function takenLabel(takenAt: number): string {
  return `Genommen ${new Date(takenAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}`;
}

export function byOrder(supplements: Supplement[]): Supplement[] {
  return [...supplements].sort((a, b) => a.order - b.order);
}

/** Die aktiven Supplements in ihrer Reihenfolge, je mit dem Haken des Tages oder null. */
export function dayStatus(supplements: Supplement[], logs: SupplementLog[], day: string): { supplement: Supplement; log: SupplementLog | null }[] {
  return byOrder(supplements.filter((s) => s.active)).map((supplement) => ({
    supplement,
    log: logs.find((l) => l.supplementId === supplement.id && l.date === day) ?? null,
  }));
}

/** 30 Punkte in der Reihenfolge von lastDayKeys und die Zahl der genommenen Tage darin. */
export function supplementDots(logs: SupplementLog[], supplementId: string, now: number): { dots: boolean[]; takenCount: number } {
  const dots = dotGrid(new Set(logs.filter((l) => l.supplementId === supplementId).map((l) => l.date)), now);
  return { dots, takenCount: dots.filter(Boolean).length };
}

export function nextOrder(supplements: Pick<Supplement, 'order'>[]): number {
  return supplements.length === 0 ? 0 : Math.max(...supplements.map((s) => s.order)) + 1;
}

/** Wert des Mengen-Rads aus der Scroll-Position: Zeile 0 = 1, begrenzt auf 1–100. */
export function wheelValue(scrollTop: number, itemHeight: number): number {
  return Math.min(AMOUNT_MAX, Math.max(AMOUNT_MIN, Math.round(scrollTop / itemHeight) + 1));
}
