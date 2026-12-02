import { fmtKg } from '../util';

interface Point {
  x: number;
  y: number;
  label: string;
  sub?: string;
}

// Geschätzte Breite einer Ziffer in viewBox-Einheiten, damit Beschriftungen am Rand nicht abgeschnitten werden.
const VALUE_CHAR = 7, DATE_CHAR = 6.5;

/** Ohne `line` ist `points` Linie und Punkte; mit `line` sind `points` nur Punkte und `line` die Linie.
 * `pointLabels`: Wert über und Datum unter jedem Punkt statt nur erstem und letztem Datum (ohne y-Beschriftung);
 * ein `sub` am Punkt ist eine zweite Datumszeile. `tone` färbt Linie, Punkte und Werte in der Reiter-Farbe, `ring` zeichnet hohle Punkte. */
export function LineChart({ points, unit, line, legend, emptyText, pointLabels, tone, ring }: {
  points: Point[]; unit: string; line?: Point[]; legend?: { points: string; line: string }; emptyText?: string; pointLabels?: boolean;
  tone?: 'training' | 'nutrition' | 'cardio'; ring?: boolean;
}) {
  if (points.length < 2) return <p className="muted small">{emptyText ?? 'Ab zwei Trainings gibt es hier eine Kurve.'}</p>;
  const path = line ?? points;
  const all = line ? [...points, ...line] : points;
  const twoLine = !!pointLabels && points.some((p) => p.sub);
  const W = 340, H = twoLine ? 176 : 160, P = { l: pointLabels ? 14 : 36, r: pointLabels ? 20 : 10, t: pointLabels ? 22 : 12, b: twoLine ? 38 : 22 };
  const xs = all.map((p) => p.x), ys = all.map((p) => p.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  let y0 = Math.min(...ys), y1 = Math.max(...ys);
  if (y0 === y1) { y0 -= 1; y1 += 1; }
  const pad = (y1 - y0) * 0.1; y0 -= pad; y1 += pad;
  const sx = (x: number) => P.l + ((x - x0) / (x1 - x0 || 1)) * (W - P.l - P.r);
  const sy = (y: number) => H - P.b - ((y - y0) / (y1 - y0)) * (H - P.t - P.b);
  const d = path.map((p, i) => `${i ? 'L' : 'M'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ');
  const ticks = [y0 + pad, (y0 + y1) / 2, y1 - pad];
  const fmt = (v: number) => (Math.round(v * 10) / 10).toLocaleString('de-DE');
  // Mitte der Beschriftung so weit nach innen schieben, dass der Text im Bild bleibt.
  const fit = (x: number, text: string, char: number) => {
    const half = Math.min((text.length * char) / 2, W / 2);
    return Math.min(Math.max(x, half), W - half);
  };
  return (
    <>
    <svg viewBox={`0 0 ${W} ${H}`} className={tone ? `chart chart-toned chart-tone-${tone}` : 'chart'} role="img" aria-label={`Verlauf in ${unit}`}>
      {ticks.map((t, i) => (
        <g key={i}>
          <line x1={P.l} x2={W - P.r} y1={sy(t)} y2={sy(t)} className="chart-grid" />
          {!pointLabels && <text x={P.l - 6} y={sy(t) + 4} textAnchor="end" className="chart-tick">{fmt(t)}</text>}
        </g>
      ))}
      <path d={d} className="chart-line" />
      {points.map((p, i) => <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={ring ? 4 : 3.5} className={`chart-dot${line ? ' chart-dot-muted' : ''}${ring ? ' chart-ring' : ''}`} />)}
      {pointLabels ? points.map((p, i) => (
        <g key={i}>
          <text x={fit(sx(p.x), fmtKg(p.y), VALUE_CHAR)} y={sy(p.y) - (ring ? 10 : 8)} textAnchor="middle" className="chart-value">{fmtKg(p.y)}</text>
          {twoLine ? (
            <>
              <text x={fit(sx(p.x), p.label, DATE_CHAR)} y={H - 18} textAnchor="middle" className="chart-tick chart-date">{p.label}</text>
              <text x={fit(sx(p.x), p.sub ?? '', DATE_CHAR)} y={H - 4} textAnchor="middle" className="chart-tick chart-date">{p.sub}</text>
            </>
          ) : <text x={sx(p.x)} y={H - 4} textAnchor="middle" className="chart-tick">{p.label}</text>}
        </g>
      )) : (
        <>
          <text x={P.l} y={H - 4} className="chart-tick">{points[0].label}</text>
          <text x={W - P.r} y={H - 4} textAnchor="end" className="chart-tick">{points[points.length - 1].label}</text>
        </>
      )}
    </svg>
    {line && legend && (
      <div className="chart-legend">
        <span><i className="legend-dot" />{legend.points}</span>
        <span><i className="legend-line" />{legend.line}</span>
      </div>
    )}
    </>
  );
}
