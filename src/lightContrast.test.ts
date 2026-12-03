import { describe, expect, it } from 'vitest';
import css from './styles.css?raw';

const block = (open: string) => {
  const start = css.indexOf(open);
  return css.slice(start + open.length, css.indexOf('}', start));
};
const parse = (body: string) => {
  const out: Record<string, string> = {};
  for (const m of body.matchAll(/(--[\w-]+):\s*([^;]+);/g)) out[m[1]] = m[2].trim();
  return out;
};
const dark = parse(block(':root {'));
const light = parse(block(':root[data-theme="light"] {'));

const rgb = (hex: string): number[] => {
  let h = hex.slice(1);
  if (h.length === 3) h = [...h].map((c) => c + c).join('');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
};
const lum = (hex: string) => {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(light[a]), lum(light[b])].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

const TEXT = ['--text', '--muted', '--accent', '--ok', '--warn', '--danger', '--cardio', '--protein', '--carbs', '--fat',
  '--stat-training', '--stat-nutrition', '--stat-cardio', '--on-accent-soft', '--on-cardio-soft'];
const SURFACES = ['--bg', '--card', '--card-2'];
const LABELS: [string, string][] = [['--on-accent', '--accent'], ['--on-accent', '--danger'], ['--on-ok', '--ok'],
  ['--on-warn', '--warn'], ['--on-cardio', '--cardio'], ['--bg', '--text']];
const GRAPHICS = ['--body-mid', '--accent', '--ok', '--warn', '--danger', '--cardio', '--protein', '--carbs', '--fat',
  '--stat-training', '--stat-nutrition', '--stat-cardio'];

describe('light theme contrast', () => {
  for (const t of TEXT) for (const s of SURFACES) {
    it(`${t} on ${s} is at least 4.5:1`, () => expect(ratio(t, s)).toBeGreaterThanOrEqual(4.5));
  }
  for (const [fg, bg] of LABELS) {
    it(`${fg} on ${bg} is at least 4.5:1`, () => expect(ratio(fg, bg)).toBeGreaterThanOrEqual(4.5));
  }
  for (const g of GRAPHICS) {
    it(`${g} on --card is at least 3:1`, () => expect(ratio(g, '--card')).toBeGreaterThanOrEqual(3));
  }
  for (const t of ['--orb-dot', '--orb-dot-dim', '--orb-word']) {
    it(`${t} on --bg is at least 4.5:1`, () => expect(ratio(t, '--bg')).toBeGreaterThanOrEqual(4.5));
  }
  it('light orb alpha floor is at least 0.45', () => {
    expect(Number(light['--orb-alpha-floor'])).toBeGreaterThanOrEqual(0.45);
  });
});

describe('token sets', () => {
  it('every light token exists in dark and the colour tokens of dark exist in light', () => {
    for (const k of Object.keys(light)) expect(dark).toHaveProperty(k);
    for (const k of Object.keys(dark)) {
      if (/^--(radius|fs-|safe-)/.test(k)) continue;
      expect(light).toHaveProperty(k);
    }
  });
  it('dark orb tokens keep the old look', () => {
    expect(dark['--orb-dot']).toBe('#f2f3f5');
    expect(dark['--orb-dot-dim']).toBe('#9aa0ab');
    expect(dark['--orb-word']).toBe('#f2f3f5');
    expect(dark['--orb-alpha-floor']).toBe('0.2');
  });
});
