import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, getMeta, setMeta } from '../db';
import { NumInput } from '../components/NumInput';
import { fmtDate, fmtInt } from '../util';
import { dayKey, dayTs, fmtWeight, weightSummary } from '../weight';
import { ageOn, isValidBirthDate, isValidBodyFat, isValidHeight, parseProfile, type BodyGoal, type Gender, type Profile } from '../profile';
import type { HistoryTab } from './History';
import { parseThemePref, type ThemePref } from '../theme';
import { parseHaptics, parseTrainingPrefs } from '../lockScreen';
import { parseWeighReminder, type WeighReminder } from '../weighReminder';
import { BackupSection } from './BackupSection';
import { HealthSection } from './HealthSection';
import { isValidStepsGoal, parseGoals, type Goals } from '../dayValues';
import { macroGoals } from '../nutrition';
import { missingText } from '../nutritionGoals';
import { useNutritionGoals } from '../useNutritionGoals';

export function Settings({ toast, onBack, goHistory }: {
  toast: (m: string) => void;
  onBack: () => void;
  goHistory: (tab: HistoryTab) => void;
}) {
  const stored = useLiveQuery(async () => ({ value: await getMeta<unknown>('profile', undefined) }), []);
  return (
    <div className="screen">
      <header className="wo-head readable">
        <h1>Einstellungen</h1>
        <button className="btn btn-ghost" onClick={onBack}>Zurück</button>
      </header>
      {stored && <ProfileCard profile={parseProfile(stored.value, Date.now())} goHistory={goHistory} />}
      <ThemeCard />
      <TrainingCard />
      <WeighCard />
      <HealthSection toast={toast} />
      <BackupSection toast={toast} onReset={onBack} />
    </div>
  );
}

function ProfileCard({ profile, goHistory }: { profile: Profile; goHistory: (tab: HistoryTab) => void }) {
  const weights = useLiveQuery(() => db.weights.toArray(), []);
  const [name, setName] = useState(profile.name ?? '');
  const [birth, setBirth] = useState(profile.birthDate ?? '');
  const [bad, setBad] = useState<Partial<Record<'heightCm' | 'bodyFat' | 'birthDate', boolean>>>({});

  // Nach einem Backup-Import ändert sich das gespeicherte Profil von außen.
  useEffect(() => { setName((n) => (n.trim() === (profile.name ?? '') ? n : profile.name ?? '')); }, [profile.name]);
  useEffect(() => { setBirth(profile.birthDate ?? ''); }, [profile.birthDate]);

  // Liest das gespeicherte Profil frisch, damit schnelle Eingaben in mehreren Feldern sich nicht überschreiben.
  const save = (patch: Partial<Profile>) =>
    db.transaction('rw', db.meta, async () => {
      const next: Profile = { ...parseProfile(await getMeta<unknown>('profile', undefined), Date.now()), ...patch };
      for (const k of Object.keys(next) as (keyof Profile)[]) if (next[k] === undefined) delete next[k];
      await setMeta('profile', next);
    });
  const mark = (k: 'heightCm' | 'bodyFat' | 'birthDate', isBad: boolean) => setBad((b) => ({ ...b, [k]: isBad }));

  const now = Date.now();
  const yesterday = dayKey(now - 864e5);
  const sorted = (weights ?? []).slice().sort((a, b) => a.date.localeCompare(b.date));
  const latest = sorted[sorted.length - 1];
  const summary = weightSummary(sorted);

  return (
    <>
      <h1 className="mt">Profil</h1>
      <section className="card readable settings-form">
        <label className="field">Name
          <input
            type="text"
            maxLength={40}
            value={name}
            onChange={(e) => { setName(e.target.value); void save({ name: e.target.value.trim() || undefined }); }}
          />
        </label>
        <label className="field">Geschlecht
          <select value={profile.gender ?? ''} onChange={(e) => void save({ gender: (e.target.value || undefined) as Gender | undefined })}>
            <option value="">–</option>
            <option value="male">männlich</option>
            <option value="female">weiblich</option>
            <option value="diverse">divers</option>
          </select>
        </label>
        <label className="field">Ziel
          <select value={profile.goal ?? ''} onChange={(e) => void save({ goal: (e.target.value || undefined) as BodyGoal | undefined })}>
            <option value="">–</option>
            <option value="lose">Abnehmen</option>
            <option value="gain">Zunehmen</option>
            <option value="recomp">Rekomposition</option>
          </select>
        </label>
        <label className="field">Größe (cm)
          <NumInput
            value={profile.heightCm ?? null}
            onChange={(v) => {
              if (v == null) { mark('heightCm', false); void save({ heightCm: undefined }); }
              else if (Number.isInteger(v) && isValidHeight(v)) { mark('heightCm', false); void save({ heightCm: v }); }
              else mark('heightCm', true);
            }}
          />
          {bad.heightCm && <span className="hint-warn">100–250 cm</span>}
        </label>
        <label className="field">Geburtsdatum
          <input
            type="date"
            max={yesterday}
            value={birth}
            onChange={(e) => {
              const v = e.target.value;
              setBirth(v);
              if (!v) { mark('birthDate', false); void save({ birthDate: undefined }); }
              else if (isValidBirthDate(v, Date.now())) { mark('birthDate', false); void save({ birthDate: v }); }
              else mark('birthDate', true);
            }}
          />
          {bad.birthDate && <span className="hint-warn">Datum muss in der Vergangenheit liegen</span>}
          {profile.birthDate && !bad.birthDate && <span>{ageOn(profile.birthDate, now)} Jahre</span>}
        </label>
        <label className="field">Körperfett (%)
          <NumInput
            decimal
            value={profile.bodyFat ?? null}
            onChange={(v) => {
              if (v == null) { mark('bodyFat', false); void save({ bodyFat: undefined, bodyFatDate: undefined }); }
              else if (isValidBodyFat(v)) {
                mark('bodyFat', false);
                if (v !== profile.bodyFat) void save({ bodyFat: v, bodyFatDate: dayKey(Date.now()) });
              } else mark('bodyFat', true);
            }}
          />
          {bad.bodyFat && <span className="hint-warn">3–60 %</span>}
          {profile.bodyFat != null && profile.bodyFatDate && !bad.bodyFat && <span>geändert am {fmtDate(dayTs(profile.bodyFatDate))}</span>}
        </label>
        <NutritionGoalField />
        <GoalFields />
        <div className="field">Gewicht
          {latest && summary ? (
            <>
              <span className="settings-val">{fmtWeight(latest.kg)} kg am {fmtDate(dayTs(latest.date))}</span>
              <span>Ø {fmtWeight(summary.avg)} kg (7 Tage)</span>
            </>
          ) : (
            <span>Noch kein Gewicht eingetragen</span>
          )}
          <button className="btn btn-ghost" onClick={() => goHistory('weight')}>Statistik → Gewicht</button>
        </div>
      </section>
    </>
  );
}

const GOAL_FIELDS: { key: 'steps'; label: string; valid: (n: unknown) => boolean; range: string }[] = [
  { key: 'steps', label: 'Schrittziel', valid: isValidStepsGoal, range: '1000–50000 Schritte' },
];

/** Ernährungsziel, berechnet aus Profil und Ziel; ohne vollständige Angaben der Standard mit Hinweis, was fehlt. */
function NutritionGoalField() {
  const data = useNutritionGoals();
  if (!data) return null;
  const { computed } = data;
  const g = macroGoals(data.goals);
  return (
    <div className="field">Ernährungsziel
      <span className="settings-val">
        {computed.goals ? 'Dein Ziel' : 'Standard'}: {fmtInt(data.goals.kcal)} kcal · {fmtInt(g.proteinG)} g Protein · {fmtInt(g.carbsG)} g Kohlenhydrate · {fmtInt(g.fatG)} g Fett
      </span>
      <span className="muted small">
        {computed.goals
          ? computed.source === 'burned' ? 'Aus deinem Verbrauch der letzten 14 Tage' : 'Aus Grundumsatz × 1,55'
          : `Für ein berechnetes Ziel fehlt: ${missingText(computed.missing)}`}
      </span>
    </div>
  );
}

/** Ziele in meta `goals`; ein geleertes Feld entfernt das Ziel, dann gilt der Standard. */
function GoalFields() {
  const stored = useLiveQuery(async () => ({ value: await getMeta<unknown>('goals', undefined) }), []);
  const [bad, setBad] = useState<Partial<Record<keyof Goals, boolean>>>({});
  // Neu aufbauen, damit ein geleertes Feld nach dem Verlassen wieder das geltende Ziel zeigt.
  const [rev, setRev] = useState<Partial<Record<keyof Goals, number>>>({});
  if (!stored) return null;
  const goals = parseGoals(stored.value);

  const save = (key: keyof Goals, value: number | undefined) =>
    db.transaction('rw', db.meta, async () => {
      const raw = await getMeta<unknown>('goals', undefined);
      const next: Record<string, unknown> = raw && typeof raw === 'object' && !Array.isArray(raw) ? { ...raw } : {};
      if (value === undefined) delete next[key];
      else next[key] = value;
      await setMeta('goals', next);
    });

  return (
    <>
      {GOAL_FIELDS.map((f) => (
        <label
          className="field"
          key={f.key}
          onBlur={(e) => { const t = e.target as EventTarget; if (t instanceof HTMLInputElement && !t.value) setRev((r) => ({ ...r, [f.key]: (r[f.key] ?? 0) + 1 })); }}
        >{f.label}
          <NumInput
            key={rev[f.key] ?? 0}
            value={goals[f.key]}
            onChange={(v) => {
              if (v == null) { setBad((b) => ({ ...b, [f.key]: false })); void save(f.key, undefined); }
              else if (f.valid(v)) { setBad((b) => ({ ...b, [f.key]: false })); void save(f.key, v); }
              else setBad((b) => ({ ...b, [f.key]: true }));
            }}
          />
          {bad[f.key] && <span className="hint-warn">{f.range}</span>}
        </label>
      ))}
    </>
  );
}

const THEMES: [ThemePref, string][] = [['dark', 'Dunkel'], ['light', 'Hell'], ['system', 'System']];

function ThemeCard() {
  const stored = useLiveQuery(async () => ({ value: await getMeta<unknown>('theme', undefined) }), []);
  const current = parseThemePref(stored?.value);
  return (
    <>
      <h1 className="mt">Darstellung</h1>
      <section className="card readable">
        <div className="seg seg-tall">
          {THEMES.map(([pref, label]) => (
            <button key={pref} className={current === pref ? 'on' : ''} aria-pressed={current === pref} onClick={() => void setMeta('theme', pref)}>
              {label}
            </button>
          ))}
        </div>
      </section>
    </>
  );
}

const REMINDER_MODES: [WeighReminder['mode'], string][] = [['weekly', 'Wöchentlich'], ['daily', 'Täglich'], ['off', 'Aus']];
const WEEKDAYS: [number, string][] = [[1, 'Montag'], [2, 'Dienstag'], [3, 'Mittwoch'], [4, 'Donnerstag'], [5, 'Freitag'], [6, 'Samstag'], [0, 'Sonntag']];

function WeighCard() {
  const stored = useLiveQuery(async () => ({ value: await getMeta<unknown>('weighReminder', undefined) }), []);
  const current = parseWeighReminder(stored?.value);
  return (
    <>
      <h1 className="mt">Wiegen</h1>
      <section className="card readable settings-form">
        <div>Wiege-Erinnerung</div>
        <div className="seg seg-tall">
          {REMINDER_MODES.map(([mode, label]) => (
            <button key={mode} className={current.mode === mode ? 'on' : ''} aria-pressed={current.mode === mode} onClick={() => void setMeta('weighReminder', { ...current, mode })}>
              {label}
            </button>
          ))}
        </div>
        {current.mode === 'weekly' && (
          <label className="field">
            Wochentag
            <select value={current.weekday} onChange={(e) => void setMeta('weighReminder', { ...current, weekday: Number(e.target.value) })}>
              {WEEKDAYS.map(([day, label]) => <option key={day} value={day}>{label}</option>)}
            </select>
          </label>
        )}
        <p className="muted small">Gewicht eintragen geht jederzeit unter Statistik → Ernährung → Gewicht.</p>
      </section>
    </>
  );
}

function TrainingCard() {
  const stored = useLiveQuery(async () => ({ value: await getMeta<unknown>('training', undefined) }), []);
  const prefs = parseTrainingPrefs(stored?.value);
  const haptics = parseHaptics(stored?.value);
  return (
    <>
      <h1 className="mt">Training</h1>
      <section className="card readable settings-form">
        <label className="toggle">
          <input type="checkbox" checked={prefs.restSound} onChange={(e) => void setMeta('training', { ...prefs, haptics, restSound: e.target.checked })} />
          <span>Ton bei Pausenende</span>
        </label>
        <p className="muted small">Auch für den Erfolgs-Ton.</p>
        <label className="toggle">
          <input type="checkbox" checked={haptics} onChange={(e) => void setMeta('training', { ...prefs, haptics: e.target.checked, restSound: prefs.restSound })} />
          <span>Haptik</span>
        </label>
        <p className="muted small">Kurzer Stoß, wenn Wischen oder Ziehen am Rand ankommt. Nur in der iPhone-App.</p>
      </section>
    </>
  );
}
