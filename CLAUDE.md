# kalisthenik-tracker

A personal calisthenics tracker: an offline PWA for the owner's iPhone that
replaces a paid training app. The owner describes features in German; the factory
builds them. They want to roughly understand what happens, not write the code, so
in interactive sessions explain each step briefly before doing it.

## Hard rules

- **Merging to `main` deploys.** GitHub Actions builds and publishes to
  https://bennji030.github.io/kalisthenik-tracker/, and the installed app on the
  phone updates itself. Nothing reaches `main` that is not tested.
- **Never lose training data.** All data lives only in IndexedDB on the phone.
  Schema changes add a new Dexie `version(n)` with an upgrade; old versions are
  never edited. Backup export covers every table; import validates before it
  clears anything. The meta keys `health` and `healthStatus` (Apple Health server
  address, key and sync status) are device-local: not exported and kept on import.
  Backups hold the optional tables `weights`, `days`, `supplements` and
  `supplementLogs`; a backup without one leaves that table untouched.
  Destructive actions need an inline confirm step.
  "Alle Daten löschen" (Settings → Daten & Backup, two-step confirm) clears
  everything in one transaction, keeps `health`, `healthStatus` and `theme`, and
  recreates the fresh-install state (seed, Cardio day, muscle defaults).
- No `window.alert/confirm/prompt` (they misbehave in iOS standalone mode); use
  the inline confirm pattern from `Workout.tsx`.
- The visible app name is "Calisthenics", but the IndexedDB name `kalisthenik`, the
  backup identifier `kalisthenik-tracker` and the base path `/kalisthenik-tracker/`
  must not be renamed.
- No backend, accounts, analytics or tracking. A network request only when an
  issue asks for one (e.g. a food database lookup), and the app must keep working
  offline without it.
  Exception (approved by the owner): the self-hosted mini server in `server/` (Cloudflare Worker now, own server later) that only relays daily Apple Health totals (steps, kcal, protein, carbs, fat). The app must work fully without it.
- Native iOS shell (`native/`, Capacitor) is wanted by the owner. The web app
  stays unchanged. App code never imports `@capacitor/*` and talks to the shell
  only through `src/native.ts`, which is a no-op in the browser.
- The factory never deploys by hand, never pushes `main`, and pushes only
  `factory/*` branches.
- Git identity in this repo is `bennji030` with the GitHub no-reply address (set
  in the local git config). Never commit any other email address.

## Stack and layout

Vite + React 19 + TypeScript (strict), Dexie 4 (`dexie-react-hooks` for live
queries), `vite-plugin-pwa` (auto-update service worker), Vitest. No UI or CSS
framework, no router, no chart library.

```
src/db.ts            Dexie schema and types (Exercise, Template/Slot, Session (optional `pain: true`)/EntryLog/SetLog, Meta, WeightEntry, DayValues with optional `manual` field list, Supplement, SupplementLog), saveDay()
src/progression.ts   suggest(): double progression, rep by rep (see below); hold slots with `targetSec` get the kind `'target'`; entrySucceeded() judges reps/weight and hold targets; workingWeight() = weight of the most done sets (tie: the heavier)
src/progression.test.ts  tests for it (protected)
src/workingWeight.test.ts tests for workingWeight() and suggest() after a self-raised weight
src/holdTarget.test.ts tests for the hold target time (`targetSec`): suggest(), entrySucceeded(), sessionStats(), cleanSlot(), slotSummary(), previewText()
src/interval.ts      Cardio-Intervall-Timer, pure: IntervalConfig, parseIntervalConfig()/clampInterval(), IntervalClock (startClock/pauseClock/resumeClock/elapsedMs), intervalState() (3 s Countdown, Belastung/Pause je Runde, keine Pause nach der letzten), totalMs(), runMinutes(), intervalNote()
src/interval.test.ts tests for it
src/holdTimer.ts     Halte-Timer im Workout, pure: holdDuration() (Zielzeit, sonst Sekunden im Satz, sonst keine), holdState() (3 s Countdown, dann herunter oder hoch), heldSec() (ganze gehaltene Sekunden, höchstens die Dauer)
src/holdTimer.test.ts tests for it
src/stepper.ts       stepValue(), weightStep(): −/+ buttons of the active set in the workout
src/stepper.test.ts  tests for it
src/streak.ts       streak(): Trainings in Folge, Wochen Mo–So (flame counter on Home)
src/streak.test.ts  tests for it
src/habits.ts       30-day dot grids and week counts for the Home habit cards
src/habits.test.ts  tests for it
src/monthTiles.ts    month list, per-month counts and summary text for the Home habit subpage
src/monthTiles.test.ts tests for it
src/calendar.ts      week/month day keys, dayStatus() (done/open/missed/none/cardio/cardio-open), plannedWeekdays()
src/calendar.test.ts tests for it
src/calendarGesture.ts pure swipe decisions for the Training calendar (axis, edge, settle, shiftWeek; tunable touch thresholds `TOUCH_*`, `TOP_SLACK`; verticalEdge() = blocked vertical pull, edgeEntered() = "just reached the limit" for the edge pulse, blockScroll() = when the calendar claims the touch so the page does not scroll)
src/calendarGesture.test.ts tests for it
src/calendarGestureTouch.test.ts tests for the touch variants
src/calendarScroll.test.ts  tests for blockScroll()
src/useCalendarGesture.ts touch wiring (React hook) for those gestures; a non-passive `touchmove` sits on `.cal` from mount, so the moves can be cancelled
src/sheetSwipe.ts    pure swipe-to-close decisions for Sheet: sheetDismiss(), sheetOffset(), sheetDragStart(), `SHEET_*` thresholds
src/sheetSwipe.test.ts tests for it
src/tabSwipe.ts      pure decisions for swiping between tabs (TAB_ORDER = the tab order Home, Training, Essen, Statistik, adjacentTab, swipeStep, rubberBand, `RUBBER_EDGE`, rubberAtEdge())
src/tabSwipe.test.ts tests for it
src/tabOrder.test.ts tests for TAB_ORDER and adjacentTab over it
src/edgeHaptics.test.ts tests for the edge pulse: edgeEntered, verticalEdge, rubberAtEdge, dropEdge, parseHaptics, native.edge/setEdgeHaptics
src/useTabSwipe.ts   touch wiring (React hook) for tab swiping
src/warmup.ts        Warm-up stopwatch in the workout, pure: warmupElapsed(), warmupDisplay() (idle/running/stopped), newSessionWarmup() (running for today, no field for another day), startWarmup(), stopWarmup(), fmtWarmupClock(), warmupMinutes()
src/warmup.test.ts   tests for it
src/warmupAuto.test.ts tests for warmupDisplay() and newSessionWarmup()
src/sessionView.ts   finished-training display, pure: setLine() (compact set line `8 · 8 · 7 × 10 kg`), setText() (one set), entryStatus() (ok/missed/free)
src/sessionView.test.ts tests for it
src/restAfter.ts      restAfterSet(): rest in seconds after a ticked set (set rest, "Pause danach" when the set completes the exercise, none after the training's last open set)
src/restAfter.test.ts tests for it
src/slotGroups.ts    Supersatz/Zirkel, pure: slotGroups() (valid groups as index ranges), groupAt(), cleanGroups(), linkNext()/unlinkNext(), setGroupRest(), groupLabel() (plan head), roundLabel() (workout head), nextInOrder() (next set in round order), restAfterTick() (rest after a ticked set, group-aware), importGroups()/importRowGroups() (backup import)
src/slotGroups.test.ts tests for it
src/sessions.ts      history lookup per slot, planTemplate(), startSession()
src/addedExercise.ts exercises added during a workout: DEFAULT_SLOT, addedEntry(), isAdded(), planQuestions(), slotFromEntry(), appendSlot()
src/addedExercise.test.ts tests for it (plus suggest() after a free entry)
src/planEdit.ts      Trainingsplan (Training subpage), pure: moveSlot(), dropIndex() (drag target), dropEdge() (first/last target), slotSummary() (hold with target: "3 × 30 s"), previewText() ("Nächstes Mal"), cleanSlot() (keeps `targetSec` only when ≥ 1, rounded)
src/planEdit.test.ts tests for it
src/planEditPreview.test.ts tests for the preview without history
src/cardio.ts        cardio day: strength/cardio filters, cardioSummary(), logCardio(), distance helpers isValidDistance() (0,1–200 km), cleanDistance() (2 decimals), fmtDistance(), fmtPace() (`m:ss min/km`), isSessionDistanceList() (backup validation), one-time ensureCardioDay() (meta flag `cardioDay`)
src/cardio.test.ts   tests for it
src/cardioDistance.test.ts tests for the distance helpers, cardioSummary() and cardioSession() with a distance
src/finishSummary.ts  success screen after "Training beenden": trainingNumber(), flameGain(), sessionStats(), backdatedLabel()
src/finishSummary.test.ts tests for it
src/entryDay.ts      entering a training for another day: entryNoon(), defaultTemplate(), entryTimes()
src/entryDay.test.ts tests for it
src/muscles.ts       muscle groups (13, German labels), parseMuscles(), defaultMuscles() by name, one-time ensureMuscleDefaults() (meta flag `muscleDefaults`), muscleLoad() weighted by sets
src/muscles.test.ts  tests for it
src/muscleDraft.test.ts tests for toggleMuscleIn()/draftMuscles()
src/seed.ts          default exercises and the 4 training days (first start only)
src/backup.ts        JSON export (iOS share sheet) and import
src/backupFormat.ts   backup identifier and isBackup() validation, exportMeta()/importMeta() for device-local meta keys (no db import)
src/backupMeta.test.ts tests for the meta helpers
src/reset.ts         "Alle Daten löschen": resetAll() clears all eight tables in one transaction, keeps meta `health`, `healthStatus`, `theme` (keptMeta()), then runs seed(), ensureCardioDay(), ensureMuscleDefaults()
src/reset.test.ts    tests for it
src/statsCharts.ts  Statistik, Ernährung/Cardio: weightWeek(), weightWeekChange(), dayBars() (7 Tage kcal/Protein/burnedKcal), cardioWeeks() (8 Wochen), burnedWeek() (7 Tage verbraucht), stepsWeekChange() (Schritte gegen die 7 Tage davor)
src/statsCharts.test.ts tests for it
src/statsCardio.test.ts tests for burnedWeek() and stepsWeekChange()
src/statLabels.test.ts tests for the chart date labels in util.ts (MONTHS_SHORT, monthDayLabel(), weekdayDayLabel())
src/stats.ts        Statistik, Training: exerciseGroup() (Pull/Push/Skills/Sonstiges), sessionMetric(), exerciseWindow() (letzte 7), windowChange(), fmtChange()
src/stats.test.ts   tests for it
src/today.ts        Home cards: duration estimate, next training, 30-day weight trend; orbContent() = word, chip (now only part of the orb's aria-label) and tap target of the Home particle orb
src/today.test.ts   tests for it
src/todayOrb.test.ts tests for orbContent()
src/momentum.ts      Home momentum 0–100, pure: momentum() = last finished week Mo–So against the week before, from progression 50 %, plan fulfilled 30 % and body weight 20 %, at most 40 without an improved exercise (see Domain); MOMENTUM_SHARES, STALLED_MAX, WEIGHT_BANDS, WEIGHT_FALLOFF
src/momentum.test.ts tests for it
src/momentumPain.test.ts tests for the pain rule (sessions with `pain: true`)
src/momentumFormula.test.ts tests for the shares, extra sets, the cap without improvement and the plan factor
src/todayCard.test.ts tests for greeting() (Home title: the profile name, without one the greeting by time of day) and muscleNames() (muscle line of the today card), both in today.ts
src/particleOrb.ts   Home particle orb, pure: sphereAlpha() (opacity by depth from the `--orb-alpha-floor` token), spherePoints() (Fibonacci sphere, capped at MAX_PARTICLES), project(), scatterPhase(), scrollFade(), fitFont(), truncateText(), fitWord() (whole word if it fits, else without the trailing ` ✓`, only then cut with …)
src/particleOrb.test.ts tests for it
src/orbTheme.test.ts tests for sphereAlpha()
src/lightContrast.test.ts WCAG contrast of the light token set (parses styles.css via `?raw`)
src/orbTouch.ts      Home orb touch, pure: isDrag()/TAP_SLOP (tap vs drag), repel() (push away from the finger, PUSH_RADIUS/PUSH_STRENGTH), springStep() (damped spring, dt capped at MAX_DT_MS), jitterAngle()/jitterFactor()/jitter() (fixed per-particle turn and strength on top of the push, so the cloud smears instead of forming a ring), edgeFade()/EDGE_PAD (the canvas is 25 % larger than the orb on every side; particles fade out towards its edge)
src/orbTouch.test.ts tests for it
src/orbScatter.test.ts tests for the scatter reach and push on a 390 px phone (143 px orb), the jitter, edgeFade() and fitWord()
src/countUp.ts       Essen gauge count-up, pure: COUNT_UP_MS (750), easeOut(), countUpProgress(), countUpValue()
src/countUp.test.ts  tests for it
src/nutrition.ts     Essen tab, pure: macroGoals(), remaining(), weekAverages() (8 Wochen), weekAverage(), hasNutritionData(), foodDayKeys() (days with kcal/protein/carbs/fat, for the Essen calendar dots)
src/nutrition.test.ts tests for it (plus the carbs/fat goals in parseGoals)
src/nutritionGoals.ts computed nutrition goals, pure: ACTIVITY_FACTOR, bmr() (Katch-McArdle with body fat, else Mifflin-St Jeor), burnedAverage() (14 days before today, at least 7 with `burnedKcal`), nutritionGoals() (kcal/protein/carbs/fat from profile, weight and Ziel, or the missing fields), missingText(), effectiveGoals() (computed or default nutrition goals plus the stored steps goal)
src/nutritionGoals.test.ts tests for it (plus `goal` in parseProfile)
src/useNutritionGoals.ts hook: effective goals for Home, Essen and Statistik plus the nutritionGoals() result for Settings
src/foodCalendar.test.ts tests for foodDayKeys()
src/supplements.ts   supplements, pure: isValidAmount() (1–100), cleanName(), cleanDraft() (sheet), isSupplementList()/isSupplementLogList() (backup validation), fmtAmount()/fmtSupplement(), takenLabel(), byOrder(), dayStatus() (active supplements with the day's log), supplementDots() (30 days + count), nextOrder(), wheelValue()
src/supplements.test.ts tests for it
src/supplementsDb.ts db actions for supplements: save, set active, check/uncheck a day, deleteSupplement() (supplement + its logs in one transaction)
src/weight.ts        body weight: day keys, 7-entry rolling average, summary, backup validation
src/weight.test.ts   tests for it
src/weighReminder.ts  Wiege-Erinnerung: parseWeighReminder(), weighReminderDue() (meta key `weighReminder`)
src/weighReminder.test.ts tests for it
src/steps.ts        Schritte page and Home rings, pure: stepsDays(), stepsWeeks(), stepsStats(), macroSegments()
src/steps.test.ts   tests for it
src/dayValues.ts     steps/kcal/protein per day: validators, mergeDay(), stepsWeek(), goalProgress(), dayTrend(), isDayValuesList(), goals (parseGoals), manualFields()/nextManual()
src/dayValues.test.ts tests for it
src/health.ts        Apple Health sync, pure: config/status parsing, URL/token validation, shouldSync(), parseDaysResponse(), mergeHealth(), yesterdayKey(), runHealthSync() (fetch passed in)
src/health.test.ts   tests for it (plus manualFields/nextManual)
src/healthSync.ts    db + fetch wiring for the sync: syncHealth(force), in-memory throttle and running flag, force-next flag; in the native app it reads HealthKit through `native` instead of the server
src/macros.test.ts   tests for carbsG/fatG (validators, backup validation, both Health parsers, merge, manual protection)
src/healthKit.ts     Apple Health via HealthKit, pure: parseNativeDays() (answer of the `HealthDays` plugin, burnedKcal = active + basal), runNativeHealthSync() (read passed in), kcalBalance(), fmtBalance()
src/healthKit.test.ts tests for it (plus burnedKcal in mergeHealth/isDayValuesList, the `healthKit` flag, the Health calls of native.ts)
src/fitness.ts       Apple Fitness workouts (native app only), pure: workoutKcal() (active kcal = (MET − 1) × kg × hours, MET 3.5 strength / 8.0 HIIT), workoutWeight() (latest weight entry, else DEFAULT_WORKOUT_KG = 75), cardioWorkoutMinutes() (cardio minutes for the workout, at most MAX_CARDIO_MIN = 300), fitnessOn(), FITNESS_ERRORS, fitnessErrorText()
src/fitness.test.ts  tests for it (plus `fitness`/`fitnessError` in parseHealthConfig and the Fitness calls of native.ts)
src/fitnessCardio.test.ts tests for cardioWorkoutMinutes() and the cap in cardioFitness()
src/fitnessWorkout.ts db + native wiring for it: startFitness(), finishFitness(), discardFitness(), cardioFitness(), setFitnessError(); never throws, an error only lands in `health.fitnessError`
src/useHealthSync.ts hook: sync once when ready and on every return to the app; useSyncRunning()
src/lockScreen.ts     parseTrainingPrefs() (meta key `training`); beepWav()/successWav() = rest.wav / success.wav of the native build; the other lock-screen helpers in it are unused since #75
src/lockScreen.test.ts tests for it
src/native.ts        bridge to the native shell via window.Capacitor.nativePromise (rest notification: scheduleRest(), cancelRest() = pending one, clearRestNotices() = removes the delivered rest notification on save, discard and before a new rest; haptics incl. edge() = light pulse when a swipe/drag reaches its limit (tab rubber band, blocked calendar pull, plan drag to first/last, Home orb pull) and once per touch on the first scatter of the Home orb, gated by setEdgeHaptics(on) from meta `training.haptics`, Live Activity for the rest through the `RestActivity` plugin, only when `isPluginAvailable` says so; nextExercise()/nextSet() = the next set after the rest, in round order inside a group (`nextInOrder()`); playSound() = rest/success sound through the `RestSound` plugin, only when `isPluginAvailable` says so, else false; Apple Health through the `HealthDays` plugin: isNative(), healthAvailable(), requestHealth(), readHealthDays(), which pass errors on; Apple Fitness workouts through the `FitnessWorkout` plugin the same way: fitnessAvailable(), requestFitness(), startWorkout(), finishWorkout(), discardWorkout()); no-op in the browser
src/native.test.ts   tests for it
src/nativeActivity.test.ts tests for the Live Activity calls and nextSet()
src/restNotices.test.ts tests for clearRestNotices() (call, no-op, errors, queue order)
src/restSound.test.ts tests for playSound() and successWav()
src/theme.ts         theme preference (dark/light/system), applyTheme()
src/util.ts          formatting helpers (German number/date format)
src/profile.ts       Profile type (name, gender, height, birth date, body fat, `goal` = Ziel `lose`/`gain`/`recomp`), validation, ageOn(); stored in meta key `profile`
src/App.tsx          tab bar (Home, Training, Essen, Statistik; floating pill with icons only on the phone, top bar with icon + label on wide screens), toast; swipe left/right switches tabs (not from the left edge, the calendar or horizontal scrollers; off in workout, subpages, inputs and confirms, and via `data-no-swipe` in sheets, on drag handles and in the Home orb zone: the orb or the momentum number and the full width beside it); Settings opens from the gear on Home
src/screens/         Home (overview: header row, then a particle orb with today's training, replacing the date and 7-day lines; tapping it continues/starts the training or opens the Training tab; once two weeks of data exist the particles form the momentum number 0–100 instead of the orb, and tapping it does nothing; + weigh-in prompt, shown per the Wiege-Erinnerung; today card with the body graphic of today's muscles; habit cards Weigh-In, Trainings, Schritte heute (ring to the step goal, green at the goal; tap → Schritte page), Kalorien heute (ring in Protein/Kohlenhydrate/Fett colours up to eaten/goal; tap → Essen tab), Gewicht), Training (week calendar that expands to a month, plus the selected day's card; swipe gestures: pull down/up = month/week, swipe left/right = next/previous week or month, not from the left edge, vertical while the calendar top is visible; grab handle below the calendar; finished trainings and cardio entries in the selected day's card can be deleted with an inline confirm; below the day cards two tiles: "Training eintragen" (other days only) and "Trainingsplan", which opens the plan editor as a subpage), Food (Essen tab, read-only, no inputs: expandable week/month calendar like Training's (same gestures and grab handle, no tab swipe on it; round accent dot on days with kcal/protein/carbs/fat, aria-label „…, Essen eingetragen“); Übersicht with a semicircle gauge (übrig/drüber; the gauge number, the arc and „Ziel“ count up from 0 in about 750 ms ease-out on each opening of the tab, not on day changes, not with reduced motion) and macro bars Protein/Kohlenhydrate/Fett; "verbraucht … · Bilanz" line; Verlauf 7 Tage / 8 Wochen with Kalorien and Protein bar charts and "Durchschnitt dieser Woche"; between Übersicht and Verlauf the section "Supplements ›" (heading opens the Supplements subpage): one card per active supplement with a round check for the selected day, off for days after today, or an empty card with "Supplement hinzufügen"; empty state with "Apple Health einrichten" when no nutrition data exists, below it the Supplements section for today), Supplements (Essen subpage with Zurück: lists Aktiv/Pausiert, per supplement a switch (active/paused, saves at once), 30 dots and „x von 30 Tagen“; tap a row = edit sheet; "Neues Supplement hinzufügen"), Workout (Warm-up stopwatch below the header: while running a card with the large time and „Erste Übung starten“, when stopped one compact row with „Weiter“; not for entered days; the active set, first open or last focused, has a −/+ line: reps 1, kg = slot increment or 2,5, seconds 5, never below 0; the cards of a Supersatz/Zirkel sit in one wrapper with an accent line and the head „Supersatz · Runde 2 von 4 · 90 s Pause“, only the group's next set has the −/+ line, and they show no „Pause X min“; the active open set of a hold exercise also has „Start“ for the hold timer), SessionDetail (read-only detail of a finished training, opened from the Training day card and Statistik → Alle Trainings: every exercise with all sets, undone sets "nicht erledigt"; delete stays on the Training day card; from Statistik → Alle Trainings the cards have no delete, it sits at the bottom of the detail page with an inline confirm), HabitMonths (month tiles for Trainings/Weigh-In, opened from the Home cards), Steps (Schritte page, read-only, opened from the Home card: today big with "Ziel erreicht", 7 Tage / 30 Tage / 8 Wochen bar chart with goal line, Schnitt and Tage über dem Ziel, list of all days with steps; empty state "Noch keine Schritte aus Apple Health."), History (Statistik: colour gradient behind the header per tab (orange/green/purple, crossfades on tab change), uppercase title, text tabs Training/Ernährung/Cardio with an underline in the tab colour; Training with per-exercise cards grouped Pull/Push/Skills/Sonstiges, Alle Trainings, Ernährung with cards Körpergewicht (last 7 days), Kalorien and Protein (bars with goal line, Kalorien with a muted line for burned kcal when a day has `burnedKcal`, tap → Essen tab) and a weight subpage (curve + editable list), Cardio with "Cardio pro Woche" (8 weeks), two tiles (burned kcal of the last 7 days, steps vs. the 7 days before in %; each only with data) plus the list; empty charts show their hint over faded placeholder bars), PlanEditor (Training subpage "Trainingsplan" with Zurück: day cards; the drag handle reorders exercises and saves at once; tap an exercise = slot sheet with explanations and "Nächstes Mal" preview, plus „Mit nächster Übung verbinden“ / „Verbindung zur nächsten Übung lösen“ (acts at once) and, inside a group, „Pause nach der Runde (s)“ instead of the two pause fields; group members have an accent line on the left and the first one the head „Zirkel · 4 Runden · 90 s Pause“; tap the day header = day sheet; exercise list with muscle groups), Settings (profile with the Ziel select, the read-only computed Ernährungsziel and the Schrittziel input, Darstellung, Training (Ton bei Pausenende, Haptik), Wiegen, Apple Health + Daten & Backup), HealthSection (server address, key, shortcut name, Verbindung testen, status, setup guide; in the native app instead: „Zugriff auf Apple Health erlauben“ button + status, and once allowed the toggle „Trainings in Apple Fitness speichern“ with the last Fitness error below it), BackupSection (export, import, "Alle Daten löschen" with a two-step inline confirm)
src/components/      HoldPanel (Halte-Timer am Satz: Countdown bzw. Haltezeit groß, „Stopp“/„Nochmal“; Zeit nur aus der Uhr), IntervalTimer (Vollbild-Intervall-Timer der Cardio-Karte, Portal nach body, `data-no-swipe`; Zeit nur aus der Uhr), Ring (Home habit rings, props only), ParticleOrb (Home: Canvas 2D particle sphere with today's word as text particles, colours from the `--orb-*` CSS tokens, pauses when out of view or hidden, static with reduced motion, fades on scroll, pull-down spring; a finger drag scatters the nearby particles, which spring back (`orbTouch.ts`; tap vs drag by `TAP_SLOP`, a drag never starts the training; the whole orb zone (`.orb-wrap`, orb plus the full width beside it) has `touch-action: none` and a non-passive `touchmove`, so no page scroll and no tab switch from it (with reduced motion it scrolls vertically, still no tab switch); the pull-down spring only comes from touches outside the zone; no scatter with reduced motion); with the prop `momentum` set, all particles form that number instead (no sphere points, larger font, dots with gaps), with the same effects, as a `role="img"` element „Momentum N von 100“ without a tap action), NumInput, RestTimer (bottom-docked rest bar: full width on the phone, centred up to 528 px on wide screens, slides in), LineChart (hand-written SVG; optional per-point value/date labels, opt-in `tone` (Statistik tab colour), `ring` (hollow points) and a second date line via `sub` on a point), ChartEmpty (hint centred over faded placeholder bars), BarChart (`tone` also takes `nutrition` and `statCardio`; hand-written SVG bars with optional goal line and optional second series as a line), Habits (Home habit cards; „Kalorien heute“ shows „verbraucht … kcal · Bilanz …“ when today has `burnedKcal`), Weight (Home card, stats), MonthGrid (month calendar, props only, no db), Calendar (shared expandable week/month calendar with the swipe gestures, props only, no db; used by Training and Essen), SessionLog (exercise/sets log shared by Statistik and Training: per exercise the name in bold and the set line under it, a status dot (`--ok`/`--warn`, free entries none) instead of an emoji), CardioCheck (check off a cardio day: optional Dauer (min), Strecke (km) and Notiz; an invalid Strecke shows the hint „0,1–200 km“ and disables „Erledigt“; shared by Home and Training), Sheet (bottom sheet on the phone, centred panel on wide screens; grab handle; on the phone a downward swipe (handle/title always, content only when scrolled to the top; not from inputs, the Wheel or `data-no-swipe`) closes it like Abbrechen via the required `onClose`, else it springs back; on wide screens only through its buttons; locks the page scroll while open and restores the scroll position on close), SupplementCards (Essen section with the check cards, own live queries), SupplementSheet (create/edit a supplement: name, Gramm/Kapseln, amount wheel; edit mode has "Löschen" with an inline confirm), Wheel (amount wheel 1–100: scroll-snap list, `role="spinbutton"`, value read via wheelValue() when scrolling settles, `data-no-swipe`), MuscleChips (13 muscle chips with a "Muskeln" label, props only, used by the create forms), BodyMap (detailed front/back muscle map on the Home today card, props only)
src/bodyRegions.ts   mapping of our 13 muscle groups to body-map region ids, muscleOfRegion()
src/bodyRegions.test.ts tests for it
src/vendor/          third-party source copied in; bodyMuscles/ = SVG muscle paths from vulovix/body-muscles, Apache-2.0, keep LICENSE/NOTICE/header, see its README
src/styles.css       all styles, tokens on :root
factory/             the software factory (see below)
native/              Capacitor iOS shell (own package.json; `npm run build` builds `native/www` with base `/` and no service worker, plus rest.wav and success.wav; `npm run sync` = build + cap sync ios; `native/www` and `native/ios` are gitignored; setup checklist in native/README.md; `native/ios-src/` = Swift sources (Live Activity plugin, widget, `HealthDays` HealthKit plugin, `RestSound` plugin, `FitnessWorkout` plugin that writes trainings as workouts), untested, added to Xcode by hand, see README sections 16 to 19; `native/MAC-HANDOFF.md` = handoff for Claude Code on the Mac; `native/resources/icon.svg` = app icon source ("cali."), from which the `public/*-v3.png` icons and `AppIcon-1024.png` are rendered, see native/README.md)
server/              standalone Cloudflare Worker relaying daily Health totals (own package.json with wrangler; not part of the app build; tests in server/src/*.test.ts, e.g. macros.test.ts for carbsG/fatG, run with the root npm test; setup in server/README.md)
```

Base path is `/kalisthenik-tracker/` (GitHub Pages), set in `vite.config.ts`.

## Domain

- Calendar (Training tab): per day `done` = a finished session started that local day (an unplanned training counts too; running sessions never), `open` = planned weekday, not done, today or later, `missed` = planned weekday, not done, in the past, `none` = anything else. Strength days win over cardio: `cardio` = only cardio done that day, `cardio-open` = only cardio planned, today or later.
- Week: Mo Pull A (heavy), Di Push A (heavy), Do Pull B (light), Fr Push B
  (light). Wednesday is the cardio day: a template with `kind: 'cardio'` and no
  slots, checked off with one tap (optional minutes, distance and note). A cardio entry is a
  finished `Session` with `kind: 'cardio'` and no entries. It may carry an optional `distanceKm` (0,1–200, stored with
  2 decimals, not indexed), shown as "30 min · 5,2 km · 5:46 min/km" (pace only with minutes); the interval timer and
  Apple Fitness get no distance, and backup import rejects invalid distances before it clears anything. Cardio counts extra: it
  is not part of the weekly goal, the flames, the 7-day line or the month count,
  and has its own colour (`--cardio`). Templates and sessions without `kind` are
  strength. The Cardio day is added once (also on fresh installs) behind the meta
  flag `cardioDay`; importing a backup sets the flag, so a deleted Cardio day stays
  deleted. Intervall-Timer (Knopf unter „Erledigt“ in `CardioCheck`, nur für heute): Sheet mit
  Runden/Belastung/Pause, meta-Schlüssel `interval` `{ rounds, workSec, restSec }`; am Ende trägt er
  Cardio mit Minuten und Notiz „Intervall R × B/P s“ ein, bei „Beenden“ vorher mit Inline-Frage.
- Slots have an optional "Pause danach" (`restAfterSec`, per slot, copied into the entry): rest after the set that completes an exercise; empty = the set rest; no rest after the training's last open set (`restAfterSet()`).
- Supersatz/Zirkel (`slotGroups.ts`): slots of a day that stand next to each other with the same optional `groupId` form a group (2 = Supersatz, 3 or more = Zirkel);
  every member carries the same `groupRestSec` (Pause nach der Runde, whole seconds). Both fields live only inside `Template.slots` and are copied into
  the entries by `startSession()`, no Dexie version. Rounds = the largest number of sets; members with fewer sets skip the late rounds. Workout order
  (`nextInOrder()`): set 1 of every member, then set 2 …; no timer inside a round, the group rest after the round's last set (`restAfterTick()`), also
  after the last round as the rest before the next exercise; the members' set rest and "Pause danach" do not apply inside a group (they stay stored
  and apply again after unlinking). A group is made and split only in the slot sheet (link/unlink with the next exercise; new group rest = the first
  slot's set rest). Every plan write runs `cleanGroups()`: a `groupId` split over several runs keeps only its longest run, a single slot is no group,
  so dragging a slot out of its group or between members of another dissolves that connection. A group cannot be moved as a block. Exercises added
  during a workout stay ungrouped. Backup import cleans the fields (`importRowGroups()`): invalid group data is dropped, never a slot or an entry.
  Progression stays per slot.
- Exercise types: `weighted` (reps + added kg), `reps` (bodyweight), `hold`
  (seconds). A slot is an exercise inside a day with its own sets, rep range,
  increment, start weight, rest time and a `progression` flag. Skill work
  (Muscle-up, Handstand) runs with `progression: false` ("frei"): values from last
  time are prefilled, nothing is judged. The owner picks the skill exercises.
  A hold slot may have an optional `targetSec` (Zielzeit per set in whole seconds, set in the slot sheet; no Dexie
  version, the field lives inside `Template.slots`). With it `suggest()` returns the kind `'target'`: the workout shows
  the time in the "Ziel" column and prefills the seconds, a set counts when held ≥ target, and the entry counts in
  "Ziele x/y" (reached only when every set with a target is). The target is never increased. Without it the hold slot
  is free as before.
- Hold timer (`holdTimer.ts`, `HoldPanel`): „Start“ on the active open hold set ends a running rest, counts down 3 s and
  then the hold; the tap also stops a running warm-up; the duration is fixed at the tap (`targetSec`, else the set's `sec`, else it counts up with no end).
  At 0: sound (if `restSound`), success haptic, `sec` = duration, no tick and no rest; „Nochmal“ restarts. „Stopp“,
  ticking a set, starting another hold, „Training beenden“ and „Zurück“ end a running hold and store the whole seconds
  held (under 1 s: `sec` stays). Removing the set or exercise drops it. At most one, only in memory (lost if the app
  is closed), no sound in the background.
- Progression (`suggest`): last session hit every target → +1 rep on the first
  set with the fewest reps (4,4,4,4 → 5,4,4,4 → 5,5,4,4 …); all sets at the top
  of the range → +increment kg and back to the bottom; missed → same target; 3
  misses in a row at the same weight → about −10 % and rebuild. History is per
  slot within its training day. Weighted slots count on the base weight: the working weight (`workingWeight()`, the
  weight of the most done sets, on a tie the heavier), but never below the target weight. +1 rep keeps it, +increment
  adds to it. A weight the owner raised himself is kept after a miss too („Gewicht erhöht – weiter mit 20 kg“), with
  that day's reps per set as targets (inside the rep range, an undone set = `repMin`); sets lighter than the target
  repeat the target. Misses are counted and the −10 % is taken on the base weight, the only automatic decrease;
  raising again right after a −10 % starts a new count.
- Exercises can be added during a workout ("+ Übung": pick one or create a new one;
  a same-named exercise is reused). An added exercise is an entry whose `slotId` is
  not in the template: free, 3 empty sets, removable (inline confirm once a set is
  done). After saving, the app asks per added exercise with a done set that is not
  already in that training day whether to add it to the end of the day with the
  default slot values (`DEFAULT_SLOT`; weighted start weight from today's first done
  set). The new slot reuses the entry's slot id, so the workout counts as last time;
  `suggest()` treats a free last entry on a progression slot as "Erstes Mal".
- Momentum (`momentum`, Home): a whole number 0–100, computed on every render, nothing stored. Week A = the last
  finished week Mo–So (local), week B = the week before; the value changes on Monday 00:00. Only finished strength
  sessions count (by `startedAt`), weight entries by their day. No momentum until the first strength session or weight
  entry lies before week A. Three factors 0–1, weighted progression 50, volume 30, body weight 20
  (`MOMENTUM_SHARES`); a factor without a basis drops out and the others share the weight in the same ratio; all
  missing = no momentum. Volume (= plan fulfilled): per slot of the current strength days (by `slotId`, slots of deleted
  exercises left out) done sets in A against slot sets × weekdays, at most the slot's sets per session and 1 per week,
  mean over the slots; extra sets and exercises added during a workout give nothing. Progression: per slot with
  `progression: true` trained in both weeks (entries by `slotId` with a done set), best of A against best of B, each
  entry judged by its first `slot.sets` done sets only: better 1, equal 0,5, lower 0; weighted compares (average kg
  over the same number of first sets, so skipping lighter sets is no gain; then total reps), reps total reps, hold total seconds. Cap: when at least one slot is comparable and none is better, the
  value is at most 40 (`STALLED_MAX`); without a comparable slot there is no cap (no training in A counts as not better). No training in A: volume and progression are 0. Body weight: mean kg of A against B in %,
  full inside the goal's band (`lose` −1 to −0,25, `gain` +0,1 to +0,5, `recomp` or no goal −0,3 to +0,3), outside
  falling linearly to 0 over 0,5 percentage points; needs an entry in both weeks. Pain rule: a session with
  `pain === true` is neutral. Volume: in week A every slot of its training day (current template by
  `templateId`) counts as fully done, also when skipped; other entries count as usual. Progression: a slot with an entry in a pain session of week A or B drops out (no score, no basis).
- Pain: a strength session can carry `pain: true`, set with the checkbox „Etwas hat wehgetan“ in the confirm box of
  "Training beenden" (off by default, stored only on "Speichern", never `false`; also for entered days). The training
  counts normally everywhere (calendar, streak, flames, success screen, `suggest()`), only momentum treats it as
  neutral. Hint „Schmerzen“ in Alle Trainings, the Training day card and the detail view. Not editable afterwards.
- Streak (`streak`): weeks Mo–So; a past week counts when finished sessions ≥ number of
  training days (templates), the current week never breaks it; flames = sessions in those weeks.
- Habit cards (Home, bottom): Weigh-In and Trainings, 30 local days as 3×10 dots; Weigh-In shows only the dots (no x/7), Trainings adds week Mo–So and
  x/N finished trainings (sessions, not days; N = number of templates);
  tap opens Statistik → Ernährung / Alle Trainings.
- Trainings can be entered for any day (Training tab → "Training für diesen Tag
  eintragen"). They are stored at 12:00 of that day plus the real duration (meta
  `entryDay` holds the chosen day while the workout runs); the newest date counts
  as "last time" for progression, also when it lies in the future.
- Warm-up: a running training has a stopwatch in the session fields `warmupSec` (seconds) and `warmupStartedAt` (ms, only while running, so it survives closing the app). `startSession()` starts it for a training of today (`warmupStartedAt` = `startedAt`); a session that exists is never auto-started. It stops on a ticked set, on the start of a hold timer, on „Erste Übung starten“ (the running card) and on "Speichern"; after a stop only „Weiter“ starts it again. Without either field (a training from before) the row offers „Warm-up starten“. None for entered days. The total duration is unchanged (start to save). Shown on the success screen (m:ss) and as the first SessionLog line (rounded min, at least 1).
- Success screen: after "Speichern" (and the plan questions for added exercises) Workout shows a card "Training Nr. X erfolgreich absolviert" (for an entered day: "… für Mo 23.11. eingetragen"): X = finished strength sessions incl. this one (no cardio), duration, sets, reps, goals x/y, flames with +n gain, success sound; "Fertig" goes to Home.
- Schritte & Kalorien: table `days`, one row per local day (YYYY-MM-DD) with
  optional `steps`/`kcal`/`proteinG`, `source` `manual`|`health` and `updatedAt`, plus
  optional `burnedKcal` (active + basal energy; Health only, never entered by hand, kept
  on manual edits; Bilanz = kcal − burnedKcal) and optional `carbsG`/`fatG` (grams; from
  Health or a backup, displayed on the Essen tab). kcal, protein, carbs and fat are never entered by hand.
  Apple Health sync: the meta key `health` holds `{ url, token, shortcut }` plus the optional
  flag `healthKit: true` (set after „Zugriff auf Apple Health erlauben“ in the native app), `healthStatus`
  holds `{ lastSync, error }`. The app fetches the last 30 days from the server once
  after start and on every return to the app (at most once per 60 s, in memory;
  "Jetzt aktualisieren" on the steps card runs the iOS shortcut and forces the next
  fetch). Manual protection is per field: the optional `manual` list on a row names
  the hand-entered fields, which Health never overwrites (legacy manual rows without
  a list count as all-manual). After saving, the app deletes the server's days until
  yesterday. The native app never uses the server: with the `HealthDays` plugin and the
  `healthKit` flag it reads the last 30 days from HealthKit under the same throttle and
  manual rules (no delete step). Sync errors show only in Settings → Apple Health, never on Home. The steps goal lives in the meta key `goals` (default 8000, set under Einstellungen → Profil).
  The nutrition goals (kcal, protein, carbs, fat) are never entered: `nutritionGoals()` computes them from the profile,
  the 7-entry weight average and the Ziel in the profile (Abnehmen ×0,80, Zunehmen ×1,10, Rekomposition ×1,00 of the daily
  need; need = mean `burnedKcal` of the 14 days before today when at least 7 have one, else BMR × 1,55; protein 2,2 g/kg,
  Zunehmen 2,0; fat 25 % of kcal; carbs = rest). While weight, Ziel or (without burned data and body fat) gender, height or
  birth date is missing, the defaults apply (2200 kcal / 160 g protein, fat = 25 % of kcal / 9 and carbs = rest / 4 via
  `macroGoals()`) and Settings names what is missing. Old `kcal`/`proteinG`/`carbsG`/`fatG` keys in meta `goals` are ignored
  but kept; screens read the goals through `useNutritionGoals()`. Steps are no longer entered by hand
  either (existing rows stay); the read-only steps history is on the Schritte page,
  opened from the Home card "Schritte heute".
- Supplements: tables `supplements` (`name`, `unit` `g`|`Kapseln`, whole `amount` 1–100, `active`, `order` = creation
  order) and `supplementLogs` (one row per supplement and local day, primary key `[supplementId+date]`, `takenAt` = time of
  the tap, also when a past day is checked). Checked off on the Essen tab for the selected day (never for days after
  today; `native.tap()` on check, a second tap removes the log). Paused supplements (`active: false`) are hidden on Essen
  and listed under "Pausiert" on the subpage. Deleting a supplement removes its logs in the same transaction. Both tables
  are optional in a backup: logs must point to supplements of the same backup, and importing `supplements` replaces the
  logs too. Nothing is seeded.
- Apple Fitness (native app only, through the `FitnessWorkout` plugin): the meta value `health` also holds
  `fitness?: false` (stored only when „Trainings in Apple Fitness speichern“ is switched off; default on once
  `healthKit` is set and the plugin is built in) and `fitnessError` (last error text, shown only in Settings →
  Apple Health, cleared after the next saved workout). Both are device-local like the rest of `health`.
  `startSession()` starts a `traditionalStrengthTraining` workout (a live session on iOS 26+, a no-op below),
  „Speichern“ in Workout saves it from start to end with the active kcal estimated by `workoutKcal()`,
  „Training verwerfen“ discards it. A training entered for another day writes no workout. Cardio writes a finished
  `highIntensityIntervalTraining` workout (now − minutes … now) only when checked off for today with minutes;
  the workout is at most 300 minutes long (`MAX_CARDIO_MIN`), the cardio entry in the app keeps the entered value.
  None of these calls is awaited or shown in the workout: the training is stored the same whatever Fitness does.
- Muscles: new exercises (Übungsliste and Workout "+ Übung") pick their muscles while being created, prefilled by `defaultMuscles()` from the name until a chip is tapped; a reused same-named exercise keeps its muscles. Exercises have an optional `muscles` list (13 groups in `muscles.ts`,
  read only through `parseMuscles()`). Defaults by exercise name are written once
  behind the meta flag `muscleDefaults` (import does not set it). The Home "today"
  card shows a front/back body graphic with today's planned or finished strength
  muscles, stronger the more sets; no graphic on rest/cardio days or while a session
  runs. Muscles are edited per exercise under Training → Trainingsplan → Übungsliste → "Muskeln"; a tap saves at once.
- Meta key `training` `{ restSound, haptics }` (`haptics` read by `parseHaptics()`, default on, controls only the edge pulse; set-checked and save haptics stay always on): `restSound` (default on) controls the rest-end beep, the end sound of the hold timer, the success sound and the interval timer sounds, played only while the app is open: in the native app with the `RestSound` plugin natively, ducking other music (also with the mute switch on), otherwise via Web Audio with the audio session set to `ambient` so other music keeps playing; an old stored `lockScreen` field is ignored.
- Goal: fat loss while keeping strength. Body weight with a 7-day average
  exists (one entry per day; entry on Home only on reminder days (default weekly on Monday, `Täglich`/`Aus` selectable under Einstellungen → Wiegen), always via the weight subpage under Statistik → Ernährung).
  Calories, protein, steps and macros come from Apple Health (no manual entry).

## Design

Dark, calm, iOS-like: system font, cards on `--bg`, one accent `--accent` (orange), macro colours `--protein`, `--carbs`, `--fat`,
`--ok` green for done, `--warn` amber for missed. Big touch targets
(44px+), numeric keypads (`inputMode`), safe-area insets, tabular numbers.
Use the tokens on `:root` in `styles.css`; no hard-coded colours. The app is
used mid-workout on a phone: fewest taps wins.
Text is not selectable app-wide (`user-select: none` on `body`), except in `input` and `textarea`.
Home, Training and Essen share a calm card style, scoped by the class `screen-calm`
on their root `div.screen` (the other screens keep the plain 16px cards): uppercase
heavy page titles (`.page-title`), on Home and Training a pill with the flame and the
streak on the right, small uppercase section headings (`.section-head`), cards with
`--radius-card` and a faint `--card-edge` border, and round icons left of the card
titles. Training and Essen put the header and the week on a calendar surface
(`.cal-surface`) that reaches the top and side edges on the phone. The selected day is
a light square (`--text` with the number in `--bg`); under the days a pill marks
strength and a round dot cardio, filled = done, hollow = planned.

There is a light token set under `:root[data-theme="light"]`; every colour token
must be defined in both sets, and no colour literals live outside them. The theme
preference is the `meta` key `theme` (`dark`/`light`/`system`), cached in
localStorage for the pre-paint script in `index.html`. The orb has its own tokens `--orb-dot`, `--orb-dot-dim`, `--orb-word` and `--orb-alpha-floor` (opacity of the back-most particle) in both sets; the light set uses dark colours and a higher floor. In the light set text colours need 4.5:1 on `--bg`, `--card` and `--card-2`, graphics 3:1 on `--card`, checked by `src/lightContrast.test.ts`.
Text on a `*-soft`
background uses `--on-accent-soft` / `--on-cardio-soft`. The Statistik tabs have
their own colours `--stat-training` (orange), `--stat-nutrition` (green) and
`--stat-cardio` (purple, not the blue `--cardio`) plus one `--stat-*-glow` each for
the header gradient, gentler in the light set.

The layout is phone-first with one breakpoint at `min-width: 700px` (nav on top,
grids, max width 1200px); lists of cards are wrapped in `.cards` to become a grid
on wide screens. Hover styles only inside `(hover: hover) and (pointer: fine)`.

Tokens of the calm card style: `--radius-card`, the type scale `--fs-page`,
`--fs-card-title` and `--fs-section`, and the colours `--card-edge` and `--rest-glow`
(rest-day gradient). The shared header is `PageHead` in `src/components/PageHead.tsx`
(title plus the optional flame pill); `CardHead`/`PlanMeta` (`CardHead.tsx`) are the
round icon with the card title and the minutes/exercises line, the icons live in
`Icons.tsx`.

## Design skills

`.claude/skills/` holds four skills by Emil Kowalski (MIT) and `apple-design`
(Apple HIG, MIT, a subset; see its README). Agents that build or review UI read
the matching files directly:

- `emil-design-eng/SKILL.md`: any visible change or interaction.
- `review-animations/SKILL.md` and `STANDARDS.md`: a change adds or alters motion.
- `mobile-native/SKILL.md`: touch, viewport or phone behaviour (always relevant here).
- `break-ui/CATALOG.md`: a change renders data; try realistic worst cases (long
  exercise names, 0 sessions, 200 sessions, odd weights like 1,25).
- `apple-design/SKILL.md` (Lens 1–3 and the working rules) plus the matching
  page in its `references/`: tab bar, rings/gauges, charts, haptics, colours.
  Our own theme setting (dark/light/system) stays, whatever `dark-mode.md` says.

They are guidance, not rules of this repo. The hard rules and the design section
win: no animation or toast libraries. Ignore each skill's "Initial Response" and
output format; factory agents keep their own format and their own bar for
`CHANGES`, so a skill's advice alone goes under Notes.

## Commands

- Worktree setup (fresh factory worktree): `ln -s <repo>/node_modules node_modules`
  where `<repo>` is the main checkout. If a job adds a dependency, that needs
  `npm install` by a human; the approver escalates new dependencies anyway.
- Dev server on a port: `npx vite --port <port> --strictPort`, then open
  `http://localhost:<port>/kalisthenik-tracker/`. Data lives in the browser's
  IndexedDB per origin, so each port starts empty and seeds the default plan.
- Validation, the same script the gate runs: `bash factory/checks.sh`
  (`npm test` + `npm run build`, which includes `tsc`). New behaviour in logic
  files gets tests in a new `src/*.test.ts` file; existing test files are
  protected and must not be edited.

## Conventions

- Small components, plain names, comments only where the code is not obvious.
- UI text in German, code and identifiers in English.
- German number format in the UI (`1,25 kg`), via helpers in `util.ts`.
- Commit messages: short, one line, imperative.

## Software factory

`/factory run` builds every open GitHub issue labeled `factory` through
intake → spec → build → gate → review → approve, one PR per issue. State is in
`factory/jobs/` (gitignored); `factory/bin/job` is its only writer. Checks:
`factory/checks.sh`. Worktrees: `../kalisthenik-tracker-factory/<job-id>`.
Dashboard: `cd factory && python3 -m http.server 8000`, then open
http://localhost:8000/dashboard.html.
