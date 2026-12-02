import { weighPromptDue } from './weight';

export type WeighReminder = { mode: 'weekly' | 'daily' | 'off'; weekday: number }; // weekday wie Date.getDay()

export const DEFAULT_WEIGH_REMINDER: WeighReminder = { mode: 'weekly', weekday: 1 };

const MODES = ['weekly', 'daily', 'off'];

export function parseWeighReminder(value: unknown): WeighReminder {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return DEFAULT_WEIGH_REMINDER;
  const { mode, weekday } = value as Record<string, unknown>;
  if (typeof mode !== 'string' || !MODES.includes(mode)) return DEFAULT_WEIGH_REMINDER;
  const ok = typeof weekday === 'number' && Number.isInteger(weekday) && weekday >= 0 && weekday <= 6;
  return { mode: mode as WeighReminder['mode'], weekday: ok ? weekday : 1 };
}

export function weighReminderDue(pref: WeighReminder, weights: Parameters<typeof weighPromptDue>[0], skipDay: string | null, now: number): boolean {
  if (pref.mode === 'off') return false;
  if (pref.mode === 'weekly' && new Date(now).getDay() !== pref.weekday) return false;
  return weighPromptDue(weights, skipDay, now);
}
