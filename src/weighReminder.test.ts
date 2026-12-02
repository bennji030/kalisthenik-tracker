import { describe, expect, it } from 'vitest';
import { DEFAULT_WEIGH_REMINDER, parseWeighReminder, weighReminderDue, type WeighReminder } from './weighReminder';

// 2026-03-09 is a Monday
const day = (d: number) => new Date(2026, 2, d, 12, 0).getTime();
const weekly: WeighReminder = { mode: 'weekly', weekday: 1 };

describe('parseWeighReminder', () => {
  it('falls back to the default', () => {
    for (const v of [undefined, null, [], 'weekly', 5, { mode: 'monthly', weekday: 2 }, {}]) {
      expect(parseWeighReminder(v)).toEqual(DEFAULT_WEIGH_REMINDER);
    }
  });
  it('repairs a bad weekday to Monday', () => {
    for (const w of [7, -1, 1.5, '1', undefined]) {
      expect(parseWeighReminder({ mode: 'daily', weekday: w })).toEqual({ mode: 'daily', weekday: 1 });
    }
  });
  it('keeps valid values', () => {
    for (const mode of ['weekly', 'daily', 'off'] as const) {
      expect(parseWeighReminder({ mode, weekday: 0 })).toEqual({ mode, weekday: 0 });
    }
  });
});

describe('weighReminderDue', () => {
  it('off is never due', () => {
    expect(weighReminderDue({ mode: 'off', weekday: 1 }, [], null, day(9))).toBe(false);
  });
  it('daily follows weighPromptDue', () => {
    const d: WeighReminder = { mode: 'daily', weekday: 3 };
    expect(weighReminderDue(d, [], null, day(10))).toBe(true);
    expect(weighReminderDue(d, [{ date: '2026-03-10', kg: 80 }], null, day(10))).toBe(false);
    expect(weighReminderDue(d, [], '2026-03-10', day(10))).toBe(false);
  });
  it('weekly is due only on its weekday', () => {
    expect(weighReminderDue(weekly, [], null, day(9))).toBe(true);
    for (let d = 10; d <= 15; d++) expect(weighReminderDue(weekly, [], null, day(d))).toBe(false);
  });
  it('weekly is not due when weighed or skipped', () => {
    expect(weighReminderDue(weekly, [{ date: '2026-03-09', kg: 80 }], null, day(9))).toBe(false);
    expect(weighReminderDue(weekly, [], '2026-03-09', day(9))).toBe(false);
  });
  it('weekly Sunday', () => {
    expect(weighReminderDue({ mode: 'weekly', weekday: 0 }, [], null, day(15))).toBe(true);
  });
});
