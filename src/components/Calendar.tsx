import { useRef, useState } from 'react';
import { weekKeys, type CellStatus } from '../calendar';
import { shiftWeek } from '../calendarGesture';
import { useCalendarGesture } from '../useCalendarGesture';
import { fmtLongDate, fmtMonth } from '../util';
import { dayTs } from '../weight';
import { DayCell, DayHeader, MonthGrid } from './MonthGrid';

/** Wochenkalender, der zum Monat aufklappt, mit Wischgesten. Geteilt von Training und Essen. */
export function Calendar({ selected, todayKey, statusOf, onSelect }: {
  selected: string;
  todayKey: string;
  statusOf: (key: string) => CellStatus;
  onSelect: (key: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [view, setView] = useState({ y: 0, m: 0 });
  const [peek, setPeek] = useState(false);
  const calRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  const showMonthOf = (k: string) => {
    const d = new Date(dayTs(k));
    setView({ y: d.getFullYear(), m: d.getMonth() });
  };
  const toggle = () => {
    if (!expanded) showMonthOf(selected);
    setExpanded(!expanded);
  };
  const shift = (n: number) => {
    const d = new Date(view.y, view.m + n, 1);
    setView({ y: d.getFullYear(), m: d.getMonth() });
  };

  useCalendarGesture(calRef, bodyRef, {
    expanded,
    peek: (on) => { if (on) showMonthOf(selected); setPeek(on); },
    open: () => { setExpanded(true); setPeek(false); },
    close: () => setExpanded(false),
    step: (n) => (expanded ? shift(n) : onSelect(shiftWeek(selected, n))),
  }, true);

  return (
    <div className="cal" ref={calRef}>
      <div className="cal-bar">
        {expanded && <button className="cal-btn" aria-label="Vorheriger Monat" onClick={() => shift(-1)}>‹</button>}
        <p className="cal-date">{expanded ? fmtMonth(view.y, view.m) : fmtLongDate(dayTs(selected))}</p>
        {expanded && <button className="cal-btn" aria-label="Nächster Monat" onClick={() => shift(1)}>›</button>}
        <button
          className={`cal-btn cal-toggle${expanded ? ' open' : ''}`}
          aria-expanded={expanded}
          aria-label={expanded ? 'Monat ausblenden' : 'Monat anzeigen'}
          onClick={toggle}
        >
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </button>
      </div>
      <div className="cal-body" ref={bodyRef}>
        {expanded || peek ? (
          <MonthGrid year={view.y} month={view.m} todayKey={todayKey} selectedKey={selected} statusOf={statusOf} onSelect={onSelect} />
        ) : (
          <div className="cal-week">
            <DayHeader />
            <div className="cal-row">
              {weekKeys(selected).map((k) => (
                <DayCell key={k} dayKey={k} status={statusOf(k)} today={k === todayKey} selected={k === selected} onSelect={onSelect} />
              ))}
            </div>
          </div>
        )}
      </div>
      <div className="cal-handle" aria-hidden="true" />
    </div>
  );
}
