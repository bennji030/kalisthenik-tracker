// Brücke zur nativen iOS-Hülle (Capacitor). Im Browser ist alles ein No-op.
// Bewusst ohne Capacitor-Pakete: die Hülle stellt window.Capacitor.nativePromise selbst bereit.
import type { NowPlayingEntry } from './lockScreen';
import { nextInOrder } from './slotGroups';
import type { WatchState } from './watch';

export interface Bridge {
  nativePromise(plugin: string, method: string, options?: unknown): Promise<unknown>;
  isPluginAvailable?(name: string): boolean;
}

export const REST_NOTICE_ID = 1;

export function bridgeOf(w: unknown): Bridge | null {
  const cap = w && typeof w === 'object' ? (w as { Capacitor?: unknown }).Capacitor : undefined;
  if (!cap || typeof cap !== 'object') return null;
  const c = cap as { nativePromise?: unknown; isNativePlatform?: () => boolean };
  if (typeof c.nativePromise !== 'function') return null;
  if (typeof c.isNativePlatform !== 'function' || !c.isNativePlatform()) return null;
  return cap as Bridge;
}

// Übungen ohne Namen (gelöschte Übung) zählen nicht als offen.
function nextOpen(entries: NowPlayingEntry[], ei: number) {
  const next = nextInOrder(entries.map((e) => (e.name ? e : { ...e, sets: [] })), ei);
  return next && { entry: entries[next.ei], si: next.si };
}

/** Name der Übung, mit der es nach der Pause weitergeht (der gerade abgehakte Satz zählt schon als erledigt); in einer Gruppe in Rundenfolge. */
export function nextExercise(entries: NowPlayingEntry[], ei: number): string | null {
  return nextOpen(entries, ei)?.entry.name ?? null;
}

/** Nächster Satz nach der Pause für die Live Activity, z. B. „Dips“ / „Satz 2/4“; gleiche Übungsregel wie nextExercise. */
export function nextSet(entries: NowPlayingEntry[], ei: number): { exercise: string; set: string } | null {
  const next = nextOpen(entries, ei);
  if (!next) return null;
  return { exercise: next.entry.name!, set: `Satz ${next.si + 1}/${next.entry.sets.length}` };
}

export function restNotice(exercise: string | null): { title: string; body: string } {
  return { title: 'Pause vorbei', body: exercise ? `Weiter mit ${exercise}` : 'Weiter geht’s' };
}

export type FitnessActivity = 'traditionalStrengthTraining' | 'highIntensityIntervalTraining';

export interface Native {
  requestPermission(): Promise<void>;
  scheduleRest(endAt: number, exercise: string | null, sound: boolean, now?: number): Promise<void>;
  cancelRest(): Promise<void>;
  /** Entfernt eine schon angezeigte „Pause vorbei“-Mitteilung (cancelRest nimmt nur die geplante). */
  clearRestNotices(): Promise<void>;
  tap(): Promise<void>;
  success(): Promise<void>;
  /** Kurzer Stoß, wenn Wischen oder Ziehen am Rand ankommt; aus über setEdgeHaptics(false). */
  edge(): Promise<void>;
  setEdgeHaptics(on: boolean): void;
  startRest(endAt: number, exercise: string, set: string, now?: number): Promise<void>;
  updateRest(endAt: number, now?: number): Promise<void>;
  endRest(): Promise<void>;
  isNative(): boolean;
  /** Pausen-/Erfolgston über das Plugin RestSound (senkt die Musik kurz ab); false = Plugin fehlt, dann Web Audio. */
  playSound(name: 'rest' | 'success'): boolean;
  /** Pausenton im Hintergrund über RestSound (Abschnitt 20); false = Plugin fehlt oder Ende schon vorbei. */
  scheduleTone(endAt: number, now?: number): boolean;
  cancelTone(): void;
  healthAvailable(): boolean;
  requestHealth(): Promise<void>;
  readHealthDays(since: string): Promise<unknown>;
  readWorkouts(date: string): Promise<unknown>;
  fitnessAvailable(): boolean;
  requestFitness(): Promise<void>;
  startWorkout(activity: FitnessActivity, start: number): Promise<void>;
  finishWorkout(w: { activity: FitnessActivity; start: number; end: number; kcal: number }): Promise<void>;
  discardWorkout(): Promise<void>;
  /** Anzeige der Apple-Watch-App über das Plugin Watch; null = kein Training aktiv. */
  sendWatch(state: WatchState | null): Promise<void>;
}

export function createNative(bridge: Bridge | null): Native {
  let queue: Promise<void> = Promise.resolve();
  let asked = false;
  let edgeOn = true;
  // Aufrufe strikt nacheinander, damit „planen, dann abbrechen“ nicht vertauscht wird; Fehler werden geschluckt.
  const call = (plugin: string, method: string, options?: unknown): Promise<void> => {
    if (!bridge) return Promise.resolve();
    queue = queue.then(() => bridge.nativePromise(plugin, method, options)).then(() => undefined, () => undefined);
    return queue;
  };
  const cancelRest = () => call('LocalNotifications', 'cancel', { notifications: [{ id: REST_NOTICE_ID }] });
  // Live Activity: das Plugin gibt es nur, wenn es in Xcode von Hand eingebaut wurde (native/README.md, Abschnitt 16).
  const activity = (method: string, options?: unknown): Promise<void> =>
    bridge?.isPluginAvailable?.('RestActivity') === true ? call('RestActivity', method, options) : Promise.resolve();
  const endRest = () => activity('endRest');
  // Apple Health: ohne die Warteschlange, damit Fehler und Antworten beim Aufrufer ankommen (native/README.md, Abschnitt 17).
  const healthAvailable = () => bridge?.isPluginAvailable?.('HealthDays') === true;
  const missing = () => Promise.reject(new Error('HealthDays fehlt'));
  // Ton: ohne die Warteschlange, damit er nicht hinter Benachrichtigungen wartet (native/README.md, Abschnitt 18).
  const playSound = (name: 'rest' | 'success'): boolean => {
    if (!bridge || bridge.isPluginAvailable?.('RestSound') !== true) return false;
    bridge.nativePromise('RestSound', 'play', { file: name }).catch(() => undefined);
    return true;
  };
  // Pausenton im Hintergrund: ebenfalls ohne Warteschlange (native/README.md, Abschnitt 20).
  const cancelTone = (): void => {
    if (!bridge || bridge.isPluginAvailable?.('RestSound') !== true) return;
    bridge.nativePromise('RestSound', 'cancel').catch(() => undefined);
  };
  const scheduleTone = (endAt: number, now = Date.now()): boolean => {
    if (!bridge || bridge.isPluginAvailable?.('RestSound') !== true) return false;
    if (endAt <= now) {
      cancelTone();
      return false;
    }
    bridge.nativePromise('RestSound', 'schedule', { endsAt: endAt }).catch(() => undefined);
    return true;
  };
  // Apple Fitness: wie Health ohne die Warteschlange (native/README.md, Abschnitt 19).
  const fitnessAvailable = () => bridge?.isPluginAvailable?.('FitnessWorkout') === true;
  const fitness = (method: string, options?: unknown): Promise<void> =>
    bridge && fitnessAvailable()
      ? bridge.nativePromise('FitnessWorkout', method, options).then(() => undefined)
      : Promise.reject(new Error('FitnessWorkout fehlt'));
  // Apple Watch: nur die Anzeige; welches Gerät das Workout führt, entscheidet Swift (native/README.md, Abschnitt 21).
  const watch = (options: unknown): Promise<void> =>
    bridge?.isPluginAvailable?.('Watch') === true ? call('Watch', 'sendState', options) : Promise.resolve();
  return {
    requestPermission() {
      if (!bridge || asked) return Promise.resolve();
      asked = true;
      return call('LocalNotifications', 'requestPermissions');
    },
    scheduleRest(endAt, exercise, sound, now = Date.now()) {
      if (endAt <= now) return cancelRest();
      const notification = {
        id: REST_NOTICE_ID,
        ...restNotice(exercise),
        schedule: { at: new Date(endAt) },
        silent: true,
        ...(sound ? { sound: 'rest.wav' } : {}),
      };
      return call('LocalNotifications', 'schedule', { notifications: [notification] });
    },
    cancelRest,
    clearRestNotices: () =>
      call('LocalNotifications', 'removeDeliveredNotifications', { notifications: [{ id: String(REST_NOTICE_ID) }] }),
    tap: () => call('Haptics', 'impact', { style: 'LIGHT' }),
    success: () => call('Haptics', 'notification', { type: 'SUCCESS' }),
    edge: () => (edgeOn ? call('Haptics', 'impact', { style: 'LIGHT' }) : Promise.resolve()),
    setEdgeHaptics(on) {
      edgeOn = on;
    },
    startRest(endAt, exercise, set, now = Date.now()) {
      if (endAt <= now) return endRest();
      return activity('startRest', { endsAt: endAt, exercise, set });
    },
    updateRest(endAt, now = Date.now()) {
      if (endAt <= now) return endRest();
      return activity('updateRest', { endsAt: endAt });
    },
    endRest,
    isNative: () => bridge !== null,
    playSound,
    scheduleTone,
    cancelTone,
    healthAvailable,
    requestHealth: () =>
      bridge && healthAvailable() ? bridge.nativePromise('HealthDays', 'requestAuthorization').then(() => undefined) : missing(),
    readHealthDays: (since) => (bridge && healthAvailable() ? bridge.nativePromise('HealthDays', 'readDays', { since }) : missing()),
    readWorkouts: (date) => (bridge && healthAvailable() ? bridge.nativePromise('HealthDays', 'readWorkouts', { date }) : missing()),
    fitnessAvailable,
    requestFitness: () => fitness('requestAuthorization'),
    startWorkout: (activity, start) => fitness('start', { activity, start }),
    finishWorkout: (w) => fitness('finish', { activity: w.activity, start: w.start, end: w.end, kcal: w.kcal }),
    discardWorkout: () => fitness('discard'),
    sendWatch: (state) => watch(state ? { active: true, ...state } : { active: false }),
  };
}

export const native = createNative(bridgeOf(globalThis.window));
