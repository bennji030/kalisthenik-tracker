import { describe, expect, it } from 'vitest';
import { adjacentTab, TAB_ORDER } from './tabSwipe';

describe('TAB_ORDER', () => {
  it('is Home, Training, Essen, Statistik', () => {
    expect([...TAB_ORDER]).toEqual(['home', 'training', 'food', 'history']);
  });

  it('has no previous tab for Home and no next for Statistik', () => {
    expect(adjacentTab(TAB_ORDER, 'home', -1)).toBeNull();
    expect(adjacentTab(TAB_ORDER, 'history', 1)).toBeNull();
  });

  it('walks Training -> Essen -> Statistik and back', () => {
    expect(adjacentTab(TAB_ORDER, 'training', 1)).toBe('food');
    expect(adjacentTab(TAB_ORDER, 'food', 1)).toBe('history');
    expect(adjacentTab(TAB_ORDER, 'history', -1)).toBe('food');
    expect(adjacentTab(TAB_ORDER, 'food', -1)).toBe('training');
  });
});
