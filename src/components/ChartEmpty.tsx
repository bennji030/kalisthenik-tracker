import { BarChart } from './BarChart';

const SAMPLE = [3, 5, 2, 6, 4, 7, 3];

/** Leerer Zustand eines Diagramms: Hinweis mittig über blassen Beispiel-Säulen (nur Dekoration). */
export function ChartEmpty({ text, tone }: { text: string; tone: 'nutrition' | 'statCardio' }) {
  return (
    <span className="chart-empty">
      <span className="chart-empty-bars" aria-hidden="true">
        <BarChart tone={tone} label="" values={false} fmt={() => ''} bars={SAMPLE.map((value) => ({ label: '', value }))} />
      </span>
      <span className="chart-empty-text">{text}</span>
    </span>
  );
}
