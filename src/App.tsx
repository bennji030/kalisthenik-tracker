import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { getMeta } from './db';
import { parseHaptics } from './lockScreen';
import { native } from './native';
import { applyTheme, parseThemePref, resolveTheme } from './theme';
import { seedIfEmpty } from './seed';
import { ensureCardioDayInDb } from './cardio';
import { ensureMuscleDefaultsInDb } from './muscles';
import { activeSession } from './sessions';
import { adjacentTab, TAB_ORDER, type TabId } from './tabSwipe';
import { useTabSwipe } from './useTabSwipe';
import { useHealthSync } from './useHealthSync';
import { Home } from './screens/Home';
import { Training } from './screens/Training';
import { Workout } from './screens/Workout';
import { History, type HistoryTab } from './screens/History';
import { Food } from './screens/Food';
import { PlanScreen } from './screens/PlanEditor';
import { HabitMonths, type HabitKind } from './screens/HabitMonths';
import { Settings } from './screens/Settings';
import { Steps } from './screens/Steps';
import { IntervalHost } from './components/IntervalTimer';
import { Supplements } from './screens/Supplements';

type Tab = TabId;

const LABELS: Record<Tab, string> = { home: 'Home', training: 'Training', food: 'Essen', history: 'Statistik' };

const ICONS: Record<Tab, ReactNode> = {
  home: <path d="M12 3.2 2.8 11.1a.9.9 0 0 0 .6 1.6H5V20a1 1 0 0 0 1 1h4.2v-5.5h3.6V21H18a1 1 0 0 0 1-1v-7.3h1.6a.9.9 0 0 0 .6-1.6z" />,
  training: <path d="M2 9.5a1 1 0 0 1 2 0V8a2 2 0 0 1 2-2h.5a2 2 0 0 1 2 2v3h7V8a2 2 0 0 1 2-2h.5a2 2 0 0 1 2 2v1.5a1 1 0 0 1 2 0v5a1 1 0 0 1-2 0V16a2 2 0 0 1-2 2h-.5a2 2 0 0 1-2-2v-3h-7v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-1.5a1 1 0 0 1-2 0z" />,
  food: <path d="M7 2a1 1 0 0 1 1 1v6h1V3a1 1 0 0 1 2 0v6h1V3a1 1 0 0 1 2 0v7a3.5 3.5 0 0 1-3 3.46V21a1 1 0 0 1-2 0v-7.54A3.5 3.5 0 0 1 6 10V3a1 1 0 0 1 1-1zm10.5 0C19.4 2 21 4.5 21 8c0 2.4-.9 4-2.5 4.6V21a1 1 0 0 1-2 0V3a1 1 0 0 1 1-1z" />,
  history: <path d="M4 20a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1zm6.5 0a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1zm6.5 0a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1z" />,
};

export function App() {
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<Tab>('home');
  const [historyTab, setHistoryTab] = useState<HistoryTab>('training');
  const [settings, setSettings] = useState(false);
  const [workoutId, setWorkoutId] = useState<string | null>(null);
  const [habitView, setHabitView] = useState<HabitKind | null>(null);
  const [stepsOpen, setStepsOpen] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const [supplementsOpen, setSupplementsOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    void (async () => {
      await seedIfEmpty();
      await ensureCardioDayInDb();
      // Die Grafik ist ein Extra: scheitert die Ergänzung, startet die App trotzdem.
      try { await ensureMuscleDefaultsInDb(); } catch (e) { console.error(e); }
      // Dauerhaften Speicher anfragen (iOS: vor allem relevant als Home-Bildschirm-App).
      try { await navigator.storage?.persist?.(); } catch { /* egal */ }
      const a = await activeSession();
      if (a) setWorkoutId(a.id);
      setReady(true);
    })();
  }, []);

  useHealthSync(ready);

  const storedTraining = useLiveQuery(async () => ({ value: await getMeta<unknown>('training', undefined) }), []);
  useEffect(() => {
    if (storedTraining) native.setEdgeHaptics(parseHaptics(storedTraining.value));
  }, [storedTraining]);

  const storedTheme = useLiveQuery(async () => ({ value: await getMeta<unknown>('theme', undefined) }), []);
  useEffect(() => {
    if (!storedTheme) return;
    const pref = parseThemePref(storedTheme.value);
    try { localStorage.setItem('theme', pref); } catch { /* egal */ }
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    applyTheme(resolveTheme(pref, mq.matches));
    if (pref !== 'system') return;
    const onChange = () => applyTheme(resolveTheme(pref, mq.matches));
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [storedTheme]);

  const toast = (m: string) => {
    setToastMsg(m);
    setTimeout(() => setToastMsg(null), 2600);
  };

  const swipeActive = ready && !workoutId && !settings && !habitView && !stepsOpen && !planOpen && !supplementsOpen;
  useTabSwipe(mainRef, swipeActive, (dir) => adjacentTab(TAB_ORDER, tab, dir) !== null, (dir) => {
    const next = adjacentTab(TAB_ORDER, tab, dir);
    if (next) go(next);
  });

  if (!ready) return null;

  const go = (t: Tab) => { setWorkoutId(null); setSettings(false); setHabitView(null); setStepsOpen(false); setPlanOpen(false); setSupplementsOpen(false); setHistoryTab('training'); setTab(t); window.scrollTo(0, 0); };

  const openSettings = () => { setSettings(true); window.scrollTo(0, 0); };
  const goHistory = (t: HistoryTab) => { go('history'); setHistoryTab(t); };

  return (
    <>
      <IntervalHost />
      <main ref={mainRef}>
        {workoutId ? (
          <Workout sessionId={workoutId} onDone={() => go('home')} onClose={(m) => { setWorkoutId(null); if (m) toast(m); window.scrollTo(0, 0); }} />
        ) : settings ? (
          <Settings toast={toast} onBack={() => go('home')} goHistory={goHistory} />
        ) : tab === 'home' && habitView ? (
          <HabitMonths kind={habitView} onBack={() => { setHabitView(null); window.scrollTo(0, 0); }} goHistory={goHistory} />
        ) : tab === 'home' && stepsOpen ? (
          <Steps onBack={() => { setStepsOpen(false); window.scrollTo(0, 0); }} />
        ) : tab === 'home' ? (
          <Home goTraining={() => go('training')} goSettings={openSettings} goHabit={(k) => { setHabitView(k); window.scrollTo(0, 0); }}
            goSteps={() => { setStepsOpen(true); window.scrollTo(0, 0); }} goFood={() => go('food')}
            openWorkout={(id) => { setWorkoutId(id); window.scrollTo(0, 0); }} goWeight={() => goHistory('weight')} />
        ) : tab === 'training' && planOpen ? (
          <PlanScreen onBack={() => { setPlanOpen(false); window.scrollTo(0, 0); }} />
        ) : tab === 'training' ? (
          <Training onOpen={(id) => { setWorkoutId(id); window.scrollTo(0, 0); }} onPlan={() => { setPlanOpen(true); window.scrollTo(0, 0); }} />
        ) : tab === 'food' && supplementsOpen ? (
          <Supplements onBack={() => { setSupplementsOpen(false); window.scrollTo(0, 0); }} />
        ) : tab === 'food' ? (
          <Food goSettings={openSettings} onSupplements={() => { setSupplementsOpen(true); window.scrollTo(0, 0); }} />
        ) : tab === 'history' ? (
          <History initialTab={historyTab} goFood={() => go('food')} />
        ) : null}
      </main>
      {!workoutId && (
        <nav className="tabbar">
          {TAB_ORDER.map((t) => (
            <button key={t} aria-label={LABELS[t]} aria-current={tab === t ? 'page' : undefined}
              className={tab === t ? ((t === 'home' && (settings || habitView || stepsOpen)) || (t === 'training' && planOpen) || (t === 'food' && supplementsOpen) ? 'sub' : 'on') : ''} onClick={() => go(t)}>
              <svg className="tab-icon" viewBox="0 0 24 24" aria-hidden="true">{ICONS[t]}</svg>
              <span>{LABELS[t]}</span>
            </button>
          ))}
        </nav>
      )}
      {toastMsg && <div className="toast">{toastMsg}</div>}
    </>
  );
}
