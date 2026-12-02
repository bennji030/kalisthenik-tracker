import { describe, expect, it } from 'vitest';
import { MONTHS_SHORT, monthDayLabel, weekdayDayLabel } from './util';

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m, d, h).getTime();

describe('MONTHS_SHORT', () => {
  it('has the 12 German abbreviations', () => {
    expect(MONTHS_SHORT).toEqual(['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez']);
  });
});

describe('monthDayLabel', () => {
  it('puts the month over the day number', () => {
    expect(monthDayLabel(at(2026, 1, 16))).toEqual({ label: 'Feb', sub: '16' });
  });
  it('gives "Mär" for March, day without leading zero', () => {
    expect(monthDayLabel(at(2026, 2, 9))).toEqual({ label: 'Mär', sub: '9' });
  });
  it('uses the local day at the edges of the day', () => {
    expect(monthDayLabel(new Date(2026, 11, 31, 23, 59).getTime())).toEqual({ label: 'Dez', sub: '31' });
    expect(monthDayLabel(new Date(2026, 0, 1, 0, 0).getTime())).toEqual({ label: 'Jan', sub: '1' });
  });
});

describe('weekdayDayLabel', () => {
  it('puts the weekday over the day number', () => {
    expect(weekdayDayLabel(at(2026, 1, 26))).toEqual({ label: 'Do', sub: '26' });
  });
  it('covers Sunday and Monday', () => {
    expect(weekdayDayLabel(at(2026, 2, 1))).toEqual({ label: 'So', sub: '1' });
    expect(weekdayDayLabel(at(2026, 2, 2))).toEqual({ label: 'Mo', sub: '2' });
  });
});
