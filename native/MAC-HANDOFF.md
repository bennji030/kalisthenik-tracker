# Übergabe an den Mac

Diese Datei ist für die Claude-Code-Instanz auf dem MacBook, die dort die native
iOS-App baut und testet. Auf dem Laptop, auf dem der Code entstand, gibt es kein
Xcode: alles in `native/ios-src/` ist ungetestet.

## 0. Nächste Mac-Sitzung: alles in einem Branch

Der Branch `factory/mac-bundle-2026-12` enthält drei Neuerungen zusammen, damit
ein einziger Build reicht:

- Pausenton auch bei gesperrtem iPhone (Issue #159, PR #172, README Abschnitt 20)
- Apple Watch (Issue #133, PR #174, README Abschnitt 21)
- Cardio-Strecke aus Apple Fitness (Issue #173, PR #175, README Abschnitt 22)

**Schon erledigt auf dem Mac, nicht wiederholen:** Background Mode „Audio,
AirPlay, and Picture in Picture“ im Target **App**; `WatchLink.swift` und
`WatchPlugin.swift` im Target **App**; das Uhren-Target **CalisthenicsWatch
Watch App** (watchOS 10.0, HealthKit, Background Mode „Workout processing“, zwei
Health-Erklärtexte, Name Calisthenics, die sechs Dateien aus `watch/`).

### Schritt 1: Neuen Stand holen (Terminal)

Im Ordner `kalisthenik-tracker` nacheinander eintippen, jeweils mit Enter:

```
git checkout -- native/ios-src
git fetch
git checkout factory/mac-bundle-2026-12
git pull
git branch --show-current
```

Die erste Zeile verwirft die kleinen Änderungen, die Xcode beim letzten Mal
selbst in die Swift-Dateien geschrieben hat („Fix“-Knöpfe). Dieselbe Korrektur
ist schon im Branch. Die letzte Zeile muss `factory/mac-bundle-2026-12` zeigen.

### Schritt 2: Bauen (Terminal)

```
cd native
npm run sync
```

Danach Xcode öffnen (falls es nicht offen ist: `npx cap open ios`).

### Schritt 3: In Xcode nichts Neues hinzufügen

Es gibt **keine neue Swift-Datei**. Die Cardio-Strecke steckt in
`HealthDaysPlugin.swift`, das schon im Projekt ist. Alle anderen Dateien sind
schon in ihren Targets. Nichts zu tun.

### Schritt 4: Health-Erklärtext ändern (Xcode, einmalig)

1. Links im Navigator **App** → **App** → **Info.plist** anklicken.
2. Die Zeile **Privacy - Health Share Usage Description**
   (`NSHealthShareUsageDescription`) suchen und ihren Wert durch diesen Text
   ersetzen:

```
Calisthenics liest Schritte, gegessene und verbrauchte Kalorien, Protein, Kohlenhydrate und Fett sowie Trainings und Strecken aus Apple Health und zeigt sie in der App an.
```

### Schritt 5: Auf das iPhone (Xcode)

1. Oben als Ziel das **iPhone** wählen (nicht die Uhr), Schema **App**.
2. Auf **▶** drücken. Zeigt Xcode Fehler: Fehlertext und Dateiname in den Chat
   kopieren.
3. In der App: Einstellungen (Zahnrad auf Home) → **Apple Health** → noch einmal
   **Zugriff auf Apple Health erlauben**. Im Blatt von iOS unter **Lesen**
   „Trainings“, „Gehen + Laufen (Strecke)“ und „Radfahren (Strecke)“
   einschalten → **Erlauben**.

### Schritt 6: Kurz testen (iPhone)

1. **Pausenton bei gesperrtem iPhone:** Training starten, Satz abhaken, iPhone
   sperren. Am Pausenende kommt der Ton vom iPhone, auf dem Sperrbildschirm steht
   „Pause vorbei“, und die Apple Watch vibriert.
2. **Strecke beim Cardio:** heute einen Lauf oder Spaziergang mit der Uhr (oder
   einer anderen App) aufzeichnen. Dann Cardio für heute abhaken: das Feld
   **„Strecke (km)“** ist da und mit der Strecke vorausgefüllt.

Ausführliche Testlisten: README 20.4 und 22.4.

### Schritt 7 (optional, zuletzt): App auf die Uhr

Nur versuchen, wenn Schritt 1 bis 6 geklappt haben. Wichtig zu wissen: Die Uhr
ist eine **Apple Watch SE (1. Generation) mit watchOS 10.6.2**, der letzten
Version, die es für sie gibt. Beim letzten Versuch klappte die Installation
nicht:

- über die Watch-App auf dem iPhone: „This app could not be installed at this
  time“,
- direkt aus Xcode auf die Uhr: „Download symbols for watchOS 10.6 failed with
  HTTP 400“.

Wenn es wieder so kommt: Fehlertext in den Chat kopieren und abbrechen. Die
iPhone-App funktioniert ohne Uhren-App ganz normal (README Abschnitt 21).

## 1. Prompt für Claude Code auf dem Mac

Terminal öffnen, in den Ordner `kalisthenik-tracker` wechseln (falls er noch
fehlt: `native/README.md`, Schritt 2 und 3), `claude` starten und diesen Text
einfügen:

```
Du übernimmst die native iOS-App dieses Repos (kalisthenik-tracker) auf diesem MacBook.
Lies zuerst vollständig: CLAUDE.md, native/MAC-HANDOFF.md und native/README.md.

Ziel: Die Calisthenics-App läuft als native App auf dem iPhone, in dieser Reihenfolge:
1. Teil 1: App-Hülle mit Mitteilung bei Pausenende und Vibration (README Schritte 1 bis 11)
2. Teil 2: Live Activity für die Pause (README Abschnitt 16)
3. Teil 3: Apple Health direkt über HealthKit (README Abschnitt 17)

Arbeite auf dem Branch factory/042-native-app-teil-3. Er enthält alle drei Teile.
Prüfe zuerst mit `git branch --show-current`, dass du darauf bist, mit
`git config user.name`, dass dort bennji030 steht, und mit `git config user.email`,
dass die no-reply-Adresse aus README Schritt 3 gesetzt ist.

Die Swift-Dateien in native/ios-src/ wurden ohne Mac geschrieben und nie kompiliert.
Deine Hauptaufgabe: sie mit dem Xcode-Build zum Laufen bringen. Wenn Xcode Fehler zeigt,
korrigiere die Dateien in native/ios-src/ (das Xcode-Projekt verweist direkt darauf),
baue erneut, und committe jede Korrektur einzeln auf dem Branch.

Führe mich Schritt für Schritt durch die README. Ich programmiere nicht selbst: erkläre
jeden Schritt kurz auf Deutsch, bevor du ihn ausführst, und sag mir genau, was ich in
Xcode oder auf dem iPhone anklicken soll. Alles, was im Terminal geht, machst du selbst.
Mach erst mit dem nächsten Teil weiter, wenn die Testliste des vorherigen geklappt hat
(README Schritt 11, 16.10, 17.7).

Regeln, die immer gelten:
- Push nur auf factory/042-native-app-teil-3. Niemals auf main pushen, nichts mergen,
  nichts von Hand deployen. Der Pull Request bleibt ein Entwurf.
- Vor jedem Push `git pull --rebase`: der andere Laptop kann auf denselben Branch pushen.
  Niemals `--force` (auch nicht `--force-with-lease`).
- Git-Identität nur repo-lokal: bennji030 mit der no-reply-Adresse aus README Schritt 3.
  Nie eine andere E-Mail-Adresse committen.
- Die Web-App bleibt, wie sie ist. App-Code spricht nur über src/native.ts mit der Hülle,
  kein Import von @capacitor/* unter src/.
- Trainingsdaten wandern nur per Backup-Export und -Import. Nichts löschen, die App auf
  dem iPhone nicht deinstallieren, ohne vorher ein Backup zu exportieren.
- Vor jedem Push: `bash factory/checks.sh` im Hauptordner muss durchlaufen.
- Bestehende Testdateien (src/*.test.ts) nicht ändern, keine neuen npm-Pakete ohne Rückfrage.

Wenn du nicht weiterkommst: schreib den genauen Fehlertext, die Schrittnummer der README
und was du versucht hast als Kommentar in den Pull Request des Branches
(`gh pr comment`) oder in Issue #88.

Fang an mit: Stand prüfen (Xcode installiert? node -v? Branch? Welche README-Schritte
sind schon erledigt?) und sag mir dann, womit wir weitermachen.
```

## 2. Worum es geht

- **Ziel:** die Calisthenics-Web-App zusätzlich als native iPhone-App, in drei
  Teilen:
  - Teil 1 (Issue #79): Capacitor-Hülle, Mitteilung bei Pausenende, Vibration.
  - Teil 2 (Issue #83): Live Activity für die Pause (Sperrbildschirm, Dynamic
    Island).
  - Teil 3 (Issue #88): Apple Health direkt über HealthKit (Schritte, gegessene
    und verbrauchte Kalorien, Protein).
- **Branch:** `factory/042-native-app-teil-3`. Er enthält Teil 1 + 2 + 3. Dazu
  gibt es einen Pull Request als Entwurf. Er wird **nicht gemergt**, bevor der
  Test auf dem Mac geklappt hat (Mergen nach `main` veröffentlicht die Web-App).
- **Reihenfolge:** Teil 1 (`native/README.md`, Schritte 1 bis 11) → Live Activity
  (Abschnitt 16) → Apple Health (Abschnitt 17). Jeder Teil hat eine Testliste;
  erst wenn sie klappt, kommt der nächste.
- **Ungetestet:** Die fünfzehn Swift-Dateien in `native/ios-src/` (neun für das
  iPhone, sechs in `watch/` für die Apple Watch) wurden auf einem
  Linux-Laptop ohne Xcode geschrieben. Sie werden hier zum ersten Mal kompiliert
  und mit dem Xcode-Build nachgebessert. Fehler beim ersten Build sind erwartbar.
  - `MainViewController.swift`: meldet die fünf Plugins an und aktiviert die
    Verbindung zur Uhr.
  - `RestActivityAttributes.swift`, `RestActivityPlugin.swift`,
    `RestActivityWidget.swift`: Live Activity.
  - `HealthDaysPlugin.swift`: HealthKit (nur lesen): Tagessummen, Trainings und Strecken.
  - `RestSoundPlugin.swift`: Pausenton über der Musik (README Abschnitt 18) und im
    Hintergrund bei gesperrtem iPhone (Abschnitt 20, braucht in Xcode den
    Background Mode Audio, AirPlay, and Picture in Picture). Sein
    `RestNoticePresenter` sorgt dafür, dass „Pause vorbei“ im Hintergrund trotzdem
    auf Sperrbildschirm und Watch erscheint.
  - `FitnessWorkoutPlugin.swift`: Trainings als Workout in Apple Health
    schreiben (README Abschnitt 19); entscheidet auch, ob die Uhr oder das
    iPhone das Workout führt (README Abschnitt 21).
  - `WatchLink.swift`, `WatchPlugin.swift`: Verbindung zur Apple Watch
    (WatchConnectivity) und Plugin `Watch` für die Anzeige, beide nur Target
    App (README Abschnitt 21).
  - `watch/CalisthenicsWatchApp.swift`, `watch/WatchAppDelegate.swift`,
    `watch/WorkoutManager.swift`, `watch/PhoneLink.swift`,
    `watch/RestHaptic.swift`, `watch/WorkoutView.swift`: die Uhren-App, nur im
    Uhren-Target, ohne Capacitor (README Abschnitt 21).
- **Web-Seite dazu** (getestet, läuft auch ohne die Plugins): `src/native.ts`
  (Brücke), `src/healthKit.ts` (prüft die Antwort des Health-Plugins, rechnet
  verbraucht = Aktiv- + Ruheenergie), `src/healthSync.ts` (Abgleich),
  `src/screens/HealthSection.tsx` (Knopf „Zugriff auf Apple Health erlauben“).
  Das Plugin `HealthDays` muss genau diese Antwort liefern:
  `{ days: [{ date: "YYYY-MM-DD", steps?, kcal?, proteinG?, carbsG?, fatG?, activeKcal?, basalKcal? }] }`,
  nur diese Schlüssel, Zahlen ≥ 0. Jeder andere Schlüssel macht die ganze
  Antwort ungültig („Ungültige Antwort von Apple Health“).
- **Kohlenhydrate und Fett (Issue #96):** Das Plugin liest zusätzlich
  Kohlenhydrate (`carbsG`) und Fett (`fatG`). Dafür muss die App auf dem Mac neu
  gebaut und in der App die Health-Freigabe für „Kohlenhydrate“ und „Fett
  gesamt“ erlaubt werden (README 17, Hinweis am Anfang, und 17.4 bis 17.6).
- **Trainings in Apple Fitness (Issue #132):** eigener Branch und eigener Pull
  Request, kommt nach Teil 3. Das Plugin `FitnessWorkout`
  (`FitnessWorkoutPlugin.swift`) speichert Krafttrainings und Cardio mit Dauer
  als Workout, ab iOS 26 mit laufender Workout-Session. Einbau und Testliste:
  README Abschnitt 19 (`NSHealthUpdateUsageDescription`, Schreibfreigabe für
  „Trainings“ und „Aktivenergie“, Testliste 19.7). Web-Seite dazu:
  `src/fitness.ts` (Schätzung der Kalorien), `src/fitnessWorkout.ts`
  (Start/Speichern/Verwerfen). Der Pull Request wird erst nach dieser Testliste
  gemergt.
- **Apple Watch (Issue #133):** eigener Branch und eigener Pull Request, kommt
  nach Abschnitt 19. Die Uhren-App (SwiftUI, eigenes Target, Quellen in
  `native/ios-src/watch/`) zeigt Übung, Satz, Ziel, Puls, Dauer und die Pause
  mit Haptik am Ende. Mit gekoppelter Uhr führt sie das Workout
  (`HKWorkoutSession` auf der Uhr, gestartet über `startWatchApp`), das iPhone
  dann keins; `FitnessWorkoutPlugin.swift` stimmt das über `WatchLink.swift` ab
  (Befehle `start`/`finish`/`discard` mit `trainingStart`, Rückmeldung
  `running`/`saved`/`discarded`), damit pro Training genau ein Workout entsteht.
  Einbau und Testliste: README Abschnitt 21 (Uhren-Target anlegen, HealthKit und
  „Workout processing“, zwei Erklärtexte, Testliste 21.10). Web-Seite dazu:
  `src/watch.ts` (`watchState()` baut die Anzeige), `native.sendWatch()` in
  `src/native.ts`, Aufrufe in `src/screens/Workout.tsx`. Der Pull Request wird
  erst nach dieser Testliste gemergt.
- **Cardio-Strecke aus Apple Fitness (Issue #173):** Das Plugin `HealthDays` hat
  die Methode `readWorkouts` mit `{ date: "YYYY-MM-DD" }`. Antwort genau:
  `{ workouts: [{ activity: "running"|"walking"|"cycling"|"other", meters?, own }] }`
  (`meters` ≥ 0, `own` = Quelle ist diese App), nur diese Schlüssel. Die App füllt
  damit „Strecke (km)“ beim Abhaken von Cardio für heute vor
  (`src/workoutDistance.ts`). Einbau und Testliste: README Abschnitt 22. Der Pull
  Request wird erst nach dieser Testliste gemergt.
- **Kostenlose Apple-ID:** Mit einer kostenlosen Apple-ID (Personal Team) ist
  HealthKit möglicherweise nicht verfügbar – dann entweder das bezahlte Apple
  Developer Program nutzen oder die Capability HealthKit wieder entfernen und
  die Werte von Hand eintragen. Die Schritte stehen in README 17.8, erste Zeile.

## 3. Regeln aus CLAUDE.md

- Gepusht werden nur `factory/*`-Branches, hier `factory/042-native-app-teil-3`.
  **Niemals `main`** pushen, nichts mergen, nichts von Hand deployen.
- Git-Identität nur für dieses Repo setzen (ohne `--global`): `bennji030` und
  die no-reply-Adresse aus `native/README.md`, Schritt 3. Nie eine andere
  E-Mail-Adresse committen. Vor dem ersten Commit prüfen:

  ```
  git config user.name
  ```

  ```
  git config user.email
  ```

- Die Web-App bleibt unverändert. App-Code spricht nur über `src/native.ts` mit
  der nativen Hülle; im Browser ist dort alles ein No-op. Kein `@capacitor/*`
  unter `src/`.
- Daten wandern nur per Backup: Web-App → „Backup exportieren“, native App →
  „Backup laden“ (README Schritt 10). Die Apple-Health-Einstellungen gehören zum
  Gerät und werden nicht mit übertragen.
- Vor jedem Push im Hauptordner:

  ```
  bash factory/checks.sh
  ```

  Das sind die Tests und der Build der Web-App. Läuft es nicht durch, nicht
  pushen.
- Bestehende Testdateien (`src/*.test.ts`), `factory/checks.sh`,
  `factory/config.json` und `.github/` nicht ändern. Keine neuen npm-Pakete ohne
  Rückfrage beim Besitzer.
- `native/ios/` (das Xcode-Projekt) und `native/www/` sind gitignored: sie
  entstehen auf dem Mac und werden nicht eingecheckt. Was in Xcode von Hand
  eingestellt wird (Targets, Capabilities, `Info.plist`), steht deshalb als
  Anleitung in der README. Ändert sich dort ein Schritt, die README mitkorrigieren.

## 4. Factory auf dem Mac

1. **Werkzeuge:**
   - Xcode aus dem App Store (README Schritt 2).
   - Node.js LTS (22 oder neuer) von https://nodejs.org.
   - `python3` und `git` kommen mit den Xcode Command Line Tools:

     ```
     xcode-select --install
     ```

   - GitHub-Kommandozeile `gh` (https://cli.github.com), danach anmelden:

     ```
     gh auth login
     ```

2. **Pakete:** im Hauptordner `kalisthenik-tracker`:

   ```
   npm install
   ```

   und im Ordner `native`:

   ```
   npm install
   ```

   Die dabei entstehende `native/package-lock.json` einchecken (README Schritt 4).
3. **Job-Zustand fehlt hier, und das ist richtig so.** `factory/jobs/` ist lokal
   und gitignored. Der Zustand der Jobs vom Laptop (Spec, Reviews, Runden) ist
   auf dem Mac nicht vorhanden. Deshalb läuft die native Arbeit hier **ohne**
   Factory: Korrekturen an `native/` werden direkt auf
   `factory/042-native-app-teil-3` committet (kurze Commit-Nachricht, eine Zeile,
   Englisch, Imperativ) und gepusht. Vor jedem Push erst die Commits vom
   anderen Laptop holen, denn die Factory dort kann auf denselben Branch pushen:

   ```
   git pull --rebase
   ```

   ```
   git push origin factory/042-native-app-teil-3
   ```

   **Niemals `--force`** (auch nicht `--force-with-lease`). Lehnt GitHub den Push
   ab, noch einmal `git pull --rebase` und dann erneut pushen.

4. **`/factory run`** ist nur für andere, neue Issues mit dem Label `factory`
   gedacht, nicht für diese Übergabe. Nicht starten, solange der Laptop
   gleichzeitig Jobs baut: beide würden dieselben Issues bearbeiten.

## 5. Fehler melden und beheben

1. Fehlertext holen wie in README Schritt 15: in Xcode den Issue-Navigator (⌘5)
   öffnen, Text kopieren; im Terminal die letzten Zeilen kopieren. Laufzeitfehler
   stehen unten in der Xcode-Konsole.
2. Immer dazuschreiben: **welcher Schritt** der README (Nummer, z. B. 16.9 oder
   17.6), welche Datei, welche Xcode- und iOS-Version.
3. Beheben: die Datei in `native/ios-src/` korrigieren (das Xcode-Projekt
   verweist direkt auf diesen Ordner, ein neuer Build nimmt die Änderung sofort),
   erneut ▶, Testliste wiederholen. Dann als eigener Commit auf
   `factory/042-native-app-teil-3`, `bash factory/checks.sh`, pushen.
4. Stimmt ein Schritt der README nicht mit dem überein, was Xcode zeigt: README
   im selben Commit korrigieren.
5. Kommst du nicht weiter oder braucht es eine Entscheidung des Besitzers (z. B.
   bezahltes Entwicklerkonto für HealthKit): als Kommentar in den Pull Request
   des Branches oder in Issue #88 schreiben, mit Fehlertext und Schrittnummer:

   ```
   gh pr comment factory/042-native-app-teil-3 --body "Schritt 17.3: …"
   ```

6. Am Ende kurz im Pull Request festhalten, was getestet ist: welche Testlisten
   (11, 16.10, 17.7) komplett geklappt haben und was offen ist. Gemergt wird erst
   danach, und nicht vom Mac aus.
