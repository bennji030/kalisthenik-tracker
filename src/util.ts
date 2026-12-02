import type { ExType, SetLog } from './db';

export function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export function fmtKg(n: number | null | undefined): string {
  if (n == null) return '–';
  return (Math.round(n * 100) / 100).toLocaleString('de-DE');
}

/** Ganze Zahl mit Tausenderpunkt, z. B. "8.432" */
export function fmtInt(n: number): string {
  return Math.round(n).toLocaleString('de-DE');
}

export function parseNum(s: string): number | null {
  const t = s.trim().replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export const WEEKDAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
export const WEEKDAYS_LONG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

export const MONTHS_SHORT = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];

/** Zweizeiliges Diagramm-Datum: Monat über Tag, z. B. "Feb" / "16" */
export function monthDayLabel(ts: number): { label: string; sub: string } {
  const d = new Date(ts);
  return { label: MONTHS_SHORT[d.getMonth()], sub: String(d.getDate()) };
}

/** Zweizeiliges Diagramm-Datum: Wochentag über Tag, z. B. "Do" / "26" */
export function weekdayDayLabel(ts: number): { label: string; sub: string } {
  const d = new Date(ts);
  return { label: WEEKDAYS[d.getDay()], sub: String(d.getDate()) };
}

export function fmtDate(ts: number, withWeekday = false): string {
  const d = new Date(ts);
  const s = d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: '2-digit' });
  return withWeekday ? `${WEEKDAYS[d.getDay()]} ${s}` : s;
}

export function fmtShortDate(ts: number): string {
  return new Date(ts).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' });
}

/** Zusatzgewicht: "+25 kg", "+1,25 kg"; leer bei 0/null */
export function fmtAddedKg(kg: number | null | undefined): string {
  return kg ? `${fmtSignedKg(kg)} kg` : '';
}

/** Zusatzgewicht ohne Einheit: "+25", "+1,25", "-5"; leer bei 0/null */
export function fmtSignedKg(kg: number | null | undefined): string {
  if (!kg) return '';
  return `${kg > 0 ? '+' : ''}${fmtKg(kg)}`;
}

/** z. B. "4×4 +25 kg", "5, 4, 4, 4 +25 kg", "5 +25, 4 +27,5 kg", "3×10", "20, 18 s" */
export function summarizeSets(sets: Pick<SetLog, 'reps' | 'weight' | 'sec'>[], type: ExType): string {
  if (!sets.length) return '–';
  if (type === 'hold') {
    const secs = sets.map((s) => s.sec ?? 0);
    const reps = sets.map((s) => s.reps ?? 0);
    const base = allSame(secs) ? `${secs.length}×${secs[0]} s` : `${secs.join(', ')} s`;
    return reps.some((r) => r > 0) ? `${base} (${reps.join(', ')} Wdh.)` : base;
  }
  const reps = sets.map((s) => s.reps ?? 0);
  const repStr = allSame(reps) ? `${reps.length}×${reps[0]}` : reps.join(', ');
  if (type === 'reps') return repStr;
  const weights = sets.map((s) => s.weight ?? 0);
  if (allSame(weights)) return weights[0] ? `${repStr} ${fmtAddedKg(weights[0])}` : repStr;
  const parts = sets.map((s) => (s.weight ? `${s.reps ?? 0} ${fmtSignedKg(s.weight)}` : `${s.reps ?? 0}`));
  return parts.join(', ') + ' kg';
}

function allSame<T>(a: T[]): boolean {
  return a.every((x) => x === a[0]);
}

/** z. B. "23. Nov. 2026" */
export function fmtLongDate(ts: number): string {
  return new Date(ts).toLocaleDateString('de-DE', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** z. B. "November 2026" */
export function fmtMonth(year: number, month: number): string {
  return new Date(year, month, 1).toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
}
