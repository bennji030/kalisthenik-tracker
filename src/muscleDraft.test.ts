import { describe, expect, it } from 'vitest';
import { draftMuscles, toggleMuscleIn } from './muscles';

describe('toggleMuscleIn', () => {
  it('adds in MUSCLES order', () => {
    expect(toggleMuscleIn(['triceps', 'chest'], 'abs')).toEqual(['chest', 'triceps', 'abs']);
    expect(toggleMuscleIn(['abs'], 'chest')).toEqual(['chest', 'abs']);
  });
  it('removes', () => {
    expect(toggleMuscleIn(['chest', 'abs'], 'chest')).toEqual(['abs']);
  });
  it('has no duplicates', () => {
    expect(toggleMuscleIn(['chest', 'chest'], 'abs')).toEqual(['chest', 'abs']);
  });
});

describe('draftMuscles', () => {
  it('uses defaults of the name until picked', () => {
    expect(draftMuscles('Dips', null)).toEqual(['chest', 'triceps', 'frontDelts']);
    expect(draftMuscles('Xyz', null)).toEqual([]);
  });
  it('returns a picked list unchanged', () => {
    expect(draftMuscles('Dips', [])).toEqual([]);
    expect(draftMuscles('Xyz', ['abs'])).toEqual(['abs']);
  });
});
