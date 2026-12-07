# Native iOS-App (Capacitor): Checkliste für den Mac

Diese Anleitung führt Schritt für Schritt vom leeren Mac bis zur Calisthenics-App
auf dem iPhone. Jeder Befehl steht in einem eigenen grauen Kasten: kopieren, im
Terminal einfügen, Enter drücken. Wenn etwas schiefgeht, merk dir die
Schrittnummer und schau in Schritt 14 und 15.

Das Terminal findest du unter Programme → Dienstprogramme → Terminal (oder
⌘ Leertaste, „Terminal“ tippen, Enter).

## 1. Was das ist

- Die native App ist ein **Test-Build**: dieselbe App, aber als echte iPhone-App
  mit Mitteilung bei Pausenende (auch bei gesperrtem iPhone) und kurzer Vibration
  beim Abhaken.
- Die Web-App (https://bennji030.github.io/kalisthenik-tracker/) bleibt genau so,
  wie sie ist.
- Der Pull Request wird **nicht gemergt**, bevor der Test auf dem Mac geklappt hat.
- Die Live Activity (Pause auf dem Sperrbildschirm und in der Dynamic Island) ist
  ein eigener, **noch ungetesteter** Zusatz: siehe Abschnitt 16. Erst die
  Schritte 1 bis 11 erledigen.
- Apple Health (Schritte, gegessene und verbrauchte Kalorien, Protein) liest die
  native App direkt aus HealthKit, ohne Server und ohne Kurzbefehl. Auch das ist
  **noch ungetestet**: siehe Abschnitt 17, nach Abschnitt 16.
- Trainings speichert die native App als Workout in Apple Health, damit sie in
  der Fitness-App stehen und für die Ringe zählen. Auch das ist **noch
  ungetestet**: siehe Abschnitt 19, nach Abschnitt 17.
- Die Apple Watch zeigt während des Trainings Übung, Satz, Ziel, Puls, Dauer
  und die Pause und führt das Workout. Auch das ist **noch ungetestet**: siehe
  Abschnitt 21, nach Abschnitt 19.
- Wer mit Claude Code auf dem Mac weitermacht: `native/MAC-HANDOFF.md` lesen.

## 2. Voraussetzungen

1. **Xcode** aus dem App Store installieren. Das ist ein sehr großer Download
   (viele GB), also früh starten. Danach Xcode einmal öffnen, die Lizenz
   akzeptieren und die iOS-Plattform installieren, wenn Xcode danach fragt.
2. **Node.js LTS** (Version 22 oder neuer, z. B. 24) von https://nodejs.org
   herunterladen und installieren. Danach im Terminal prüfen:

   ```
   node -v
   ```

   Es muss `v22…` oder höher erscheinen.
3. **git** prüfen:

   ```
   git --version
   ```

   Falls macOS anbietet, die Entwicklerwerkzeuge („Command Line Developer Tools“)
   zu installieren: annehmen, warten, danach den Befehl noch einmal ausführen.

## 3. Code holen

```
git clone https://github.com/bennji030/kalisthenik-tracker.git
```

```
cd kalisthenik-tracker
```

```
git checkout factory/042-native-app-teil-3
```

Dieser Branch enthält alle drei Teile: die App-Hülle (Schritte 1 bis 11), die
Live Activity (Abschnitt 16) und Apple Health (Abschnitt 17).

Dann die Git-Identität nur für diesen Ordner setzen (ohne `--global`). So
landet bei einem späteren Commit nicht deine private E-Mail-Adresse im
öffentlichen Repo, sondern die anonyme GitHub-Adresse:

```
git config user.name bennji030
```

```
git config user.email 205840391+bennji030@users.noreply.github.com
```

## 4. Pakete installieren

Zuerst im Hauptordner (`kalisthenik-tracker`):

```
npm ci
```

Dann in den Ordner `native` wechseln und dort installieren:

```
cd native
```

```
npm install
```

Fragt die Capacitor-Kommandozeile nach Telemetrie („telemetry“), mit `n`
antworten und Enter drücken.

**Sicherheit: Lockfile sichern.** `npm install` legt die Datei
`native/package-lock.json` an. Sie hält die genauen Versionen aller
mitinstallierten Pakete fest, damit spätere Installationen genau denselben Code
bekommen. Diese Datei bitte einchecken (im Ordner `native`):

```
git add package-lock.json
```

```
git commit -m "Add native lockfile"
```

```
git push
```

Klappt `git push` nicht (Anmeldung bei GitHub fehlt), ist das kein Problem für
den Test: einfach weitermachen und im Chat Bescheid geben.

## 5. Bauen und iOS-Projekt anlegen

Alle Befehle im Ordner `native`:

```
npm run build
```

```
npx cap add ios --packagemanager SPM
```

```
npx cap sync ios
```

```
npx cap open ios
```

Der letzte Befehl öffnet Xcode mit dem Projekt.

### App-Symbol setzen

1. In Xcode links im Projekt-Navigator `App` → `App` → `Assets` anklicken.
2. `AppIcon` auswählen.
3. Rechts im Inspector unter „iOS“ die Größe auf **Single Size** stellen (meist
   schon so), sodass nur ein Feld für 1024 × 1024 da ist.
4. Die Datei `native/resources/AppIcon-1024.png` aus dem Finder in dieses Feld
   ziehen.

Die Quelle des Symbols ist `native/resources/icon.svg` (Wort „cali.“). Alle sechs
PNGs neu erzeugen, im Repo-Hauptordner:

```
rsvg-convert -w 64 -h 64 native/resources/icon.svg -o public/favicon-v3.png
rsvg-convert -w 180 -h 180 native/resources/icon.svg -o public/apple-touch-icon-v3.png
rsvg-convert -w 192 -h 192 native/resources/icon.svg -o public/icon-v3-192.png
rsvg-convert -w 512 -h 512 native/resources/icon.svg -o public/icon-v3-512.png
rsvg-convert -w 512 -h 512 native/resources/icon.svg -o public/icon-v3-maskable-512.png
rsvg-convert -w 1024 -h 1024 native/resources/icon.svg -o native/resources/AppIcon-1024.png
python3 -c "from PIL import Image; import glob; [Image.open(p).convert('RGB').save(p) for p in glob.glob('public/*-v3*.png') + ['native/resources/AppIcon-1024.png']]"
```

Neue Web-Symbol-Dateien bekommen einen neuen Versions-Zusatz (`-v4` …), damit iOS
kein altes Symbol aus dem Cache nimmt; dazu die Namen in `vite.config.ts` und
`index.html` anpassen. Nach dem Ersetzen von `AppIcon-1024.png` die Datei wie oben
noch einmal in Xcode ziehen; das neue Symbol erscheint nach dem nächsten Build. Die
installierte Web-App zeigt das neue Symbol erst, wenn sie erneut zum Home-Bildschirm
hinzugefügt wird.

## 6. Signieren in Xcode

1. Links im Navigator ganz oben das Projekt **App** anklicken → in der Mitte unter
   „Targets“ **App** wählen → Reiter **Signing & Capabilities**.
2. Haken bei **Automatically manage signing** setzen.
3. Bei **Team** auf die Auswahl klicken → **Add an Account…** → mit deiner
   eigenen Apple-ID anmelden. (Die Anmeldung in Xcode ist getrennt von der
   Apple-ID des Macs. In älteren Xcode-Versionen geht es auch über Xcode →
   Settings → Accounts → `+`; ab Xcode 27 gibt es dort keinen Reiter Accounts.)
4. Bei **Team** „<Dein Name> (Personal Team)“ wählen. Zwei gelbe Hinweise
   („Your team has no devices…“, „No profiles … were found“) sind normal,
   solange noch kein iPhone verbunden ist: sie verschwinden nach Schritt 7, sobald
   das iPhone oben in Xcode als Ziel ausgewählt ist.
5. **Bundle Identifier** ist `de.bennji030.calisthenics`. Meldet Xcode, dass er
   schon vergeben ist, hinten etwas anhängen, z. B.
   `de.bennji030.calisthenics.benni`.

## 7. iPhone verbinden

1. iPhone mit dem Kabel an den Mac anschließen und entsperren.
2. Auf dem iPhone bei „Diesem Computer vertrauen?“ auf **Vertrauen** tippen und
   den Code eingeben.
3. **Entwicklermodus** einschalten: iPhone → Einstellungen → Datenschutz &
   Sicherheit → Entwicklermodus → an → iPhone neu starten → nach dem Neustart
   bestätigen.

   Der Schalter „Entwicklermodus“ erscheint erst, nachdem Xcode das iPhone einmal
   gesehen hat (iPhone angeschlossen und Xcode offen). Falls er fehlt: kurz warten,
   Kabel neu stecken, Einstellungen neu öffnen.

## 8. Starten

1. Oben in der Mitte von Xcode das eigene iPhone als Ziel auswählen.
2. Auf ▶ klicken (oder ⌘R).

Der erste Build dauert ein paar Minuten.

## 9. App vertrauen

Beim ersten Start meldet das iPhone „Nicht vertrauenswürdiger Entwickler“.

Lösung: iPhone → Einstellungen → Allgemein → **VPN & Geräteverwaltung** → deine
Apple-ID antippen → **Vertrauen**. Danach die App noch einmal öffnen.

## 10. Daten umziehen

1. In der installierten **Web-App**: Einstellungen → Daten & Backup →
   „Backup exportieren“ → „In Dateien sichern“.
2. In der **nativen App**: Einstellungen → Daten & Backup → „Backup laden“ → die
   Datei auswählen → „Ersetzen“.

Hinweis: Die Apple-Health-Einstellungen (Server-Adresse, Schlüssel) gehören zum
Gerät und werden nicht mit übertragen.

## 11. Testliste

Ein Training starten und Punkt für Punkt prüfen:

1. **Satz abhaken** → kurze, leichte Vibration.
2. **Erstes Training öffnen** → gleich beim Öffnen des Trainings (noch vor dem
   ersten Satz) fragt das iPhone, ob Calisthenics Mitteilungen senden darf. Auf
   **Erlauben** tippen. Ohne das kommen keine Pausen-Mitteilungen (siehe
   Schritt 14, falls versehentlich abgelehnt).
3. **iPhone während einer Pause sperren** → bei Pausenende kommt eine Mitteilung
   „Pause vorbei“ / „Weiter mit …“ (Name der nächsten Übung). Den Ton dazu spielt
   mit Abschnitt 20 die App selbst (ohne ihn die Mitteilung mit Ton).
4. **App bleibt offen** während der Pause → nur ein Piep, keine zweite
   Mitteilung mit Ton, kein doppelter Ton.
5. **−15 / +15** → die Mitteilung kommt entsprechend früher oder später.
   **✕**, „Training beenden“ und „Training verwerfen“ → es kommt keine Mitteilung
   mehr. Nach „Training beenden“ (Speichern) und „Training verwerfen“ verschwindet
   auch eine schon angezeigte „Pause vorbei“-Mitteilung aus der Mitteilungszentrale
   und vom Sperrbildschirm. Eine neue Pause entfernt die vorherige angezeigte
   Mitteilung (es steht immer nur eine da). Dafür einmal neu `npm run sync`
   (keine Swift-Änderung).
6. **Erfolgsbildschirm** nach „Training beenden“ → Erfolgs-Vibration.
7. **Pausenton über der Musik**: siehe Abschnitt 18, im Hintergrund und bei
   gesperrtem iPhone Abschnitt 20 (ungetestet, von Hand eingebaut).

## 12. Später aktualisieren

Im Ordner `kalisthenik-tracker`:

```
git pull
```

```
cd native
```

```
npm run sync
```

Dann in Xcode auf ▶ klicken.

## 13. Bekannte Grenzen

- Mit einer kostenlosen Apple-ID läuft die App nach **7 Tagen** ab. Verlängern:
  iPhone per Kabel anschließen und in Xcode wieder ▶ drücken. Die Daten bleiben
  erhalten, solange die App nicht gelöscht wird.
- Apple Health kommt in der nativen App direkt aus HealthKit und wird in Xcode
  von Hand eingebaut: siehe Abschnitt 17 (**ungetestet**). Den Server und den
  Kurzbefehl der Web-App nutzt die native App nicht. Ohne Abschnitt 17 trägt man
  Schritte und Kalorien in der nativen App von Hand ein.
- Die Live Activity (Pause auf dem Sperrbildschirm) ist **ungetestet** und wird
  in Xcode von Hand eingebaut: siehe Abschnitt 16.
- Der Pausenton, der die Musik kurz leiser macht, ist **ungetestet** und wird
  ebenfalls von Hand eingebaut: siehe Abschnitt 18. Ohne ihn spielt die App den
  alten Web-Audio-Ton (Musik läuft weiter, Stummschalter schaltet ihn aus). Im
  Hintergrund und bei gesperrtem iPhone kommt der Ton nur mit Abschnitt 20
  (Background Mode Audio); ohne ihn nur die Mitteilung mit Ton.

## 14. Typische Fehler

| Symptom | Was tun |
| --- | --- |
| Node zu alt (`node -v` zeigt weniger als 22) | Node.js LTS neu von https://nodejs.org installieren (Schritt 2). |
| `npx cap` nicht gefunden / „could not determine executable“ | Du bist im falschen Ordner. In den Ordner `native` wechseln: `cd native` |
| Weißer Bildschirm in der App | `npm run build` und `npx cap sync ios` vergessen. Beides im Ordner `native` ausführen, dann wieder ▶. |
| „No account for team“ oder „Signing requires a development team“ | Signieren einrichten, siehe Schritt 6. |
| „Failed to register bundle identifier“ | Bundle Identifier ändern, z. B. `.benni` anhängen (Schritt 6, Punkt 5). |
| „Developer Mode disabled“ | Entwicklermodus einschalten, siehe Schritt 7. |
| „Untrusted Developer“ / „Nicht vertrauenswürdiger Entwickler“ | App vertrauen, siehe Schritt 9. |
| iOS-Plattform oder iOS-Version nicht installiert | Xcode → Settings → Components → iOS installieren. |
| Gerät gesperrt oder beschäftigt („preparing“, „busy“) | iPhone entsperren und warten, bis Xcode fertig vorbereitet hat. Dann wieder ▶. |
| Keine Mitteilung bei Pausenende / Abfrage versehentlich abgelehnt | iPhone → Einstellungen → Mitteilungen → Calisthenics → „Mitteilungen erlauben“ an, „Töne“ an. Steht Calisthenics dort nicht, die App einmal starten und ein Training öffnen, dann noch einmal nachsehen. |
| Mitteilung kommt ohne Ton | Stummschalter am iPhone und Fokus-Modus (z. B. „Nicht stören“) prüfen. In der App muss „Ton bei Pausenende“ an sein. |

## 15. Fehler zurückmelden

So kommt der Fehlertext in den Chat:

1. **In Xcode**: den Issue-Navigator öffnen (⌘5) oder auf den roten Fehler
   klicken. Den Fehlertext markieren und mit ⌘C kopieren (oder Rechtsklick →
   Copy).
2. **Im Terminal**: die letzten Zeilen der Ausgabe mit der Maus markieren und mit
   ⌘C kopieren.
3. Alles in den Chat einfügen (⌘V) und dazuschreiben, **bei welchem Schritt**
   (Nummer) es passiert ist.

## 16. Live Activity (Pause auf dem Sperrbildschirm)

> **Achtung, ungetestet.** Die Swift-Dateien in `native/ios-src/` wurden
> ohne Mac geschrieben. Sie konnten weder kompiliert noch ausprobiert werden.
> Kompiliert und nachgebessert wird erst hier auf dem Mac. Es ist also normal,
> wenn Xcode beim ersten Versuch Fehler zeigt: den Fehlertext wie in Schritt 15
> in den Chat kopieren, dann wird die Datei korrigiert.

Die Live Activity zeigt die laufende Pause mit Countdown auf dem Sperrbildschirm
und in der Dynamic Island, dazu die nächste Übung und den nächsten Satz.

**Voraussetzung:** Die Schritte 1 bis 11 haben geklappt, die App läuft auf dem
iPhone. Das iPhone braucht iOS 17 oder neuer.

### 16.1 Code holen

Im Ordner `kalisthenik-tracker`:

```
git fetch
```

```
git checkout factory/042-native-app-teil-3
```

```
cd native
```

```
npm run sync
```

```
npx cap open ios
```

### 16.2 Widget-Target anlegen

1. In Xcode oben im Menü **File → New → Target…** wählen.
2. Oben **iOS** auswählen, im Suchfeld „Widget“ tippen, **Widget Extension**
   anklicken → **Next**.
3. **Product Name**: `RestWidget`
4. **Team**: dasselbe wie in Schritt 6.
5. Die Haken bei **Include Live Activity**, **Include Control** und **Include
   Configuration App Intent** entfernen (je nach Xcode-Version gibt es nicht
   alle drei).
6. **Embed in Application**: `App`
7. Auf **Finish** klicken.
8. Xcode fragt „Activate “RestWidget” scheme?“ → auf **Cancel** klicken. So bleibt
   oben das Schema **App** ausgewählt.

### 16.3 Erzeugte Dateien löschen

Xcode hat links im Navigator eine neue Gruppe **RestWidget** angelegt.

1. Die Gruppe **RestWidget** aufklappen.
2. Alle Dateien darin, die auf `.swift` enden (z. B. `RestWidget.swift`,
   `RestWidgetBundle.swift`), markieren → Rechtsklick → **Delete** → **Move to
   Trash**.
3. `Info.plist` und `Assets` in der Gruppe **nicht** löschen.

### 16.4 Unsere Dateien hinzufügen

1. Links im Navigator Rechtsklick auf die Gruppe **App** (die mit
   `AppDelegate.swift` darin) → **Add Files to “App”…**
2. Im Dateifenster zum Ordner `kalisthenik-tracker/native/ios-src` gehen und alle
   sieben Dateien markieren (⌘A).
3. Unten im Fenster: **Copy items if needed** muss **aus** sein (je nach
   Xcode-Version heißt die Auswahl „Action“: dann **Reference files in place**
   wählen). So holt ein späteres `git pull` Korrekturen automatisch.
4. Auf **Add** klicken.
5. Jetzt für jede der sieben Dateien die Zugehörigkeit einstellen: Datei links
   anklicken, rechts den File inspector öffnen (⌥⌘1), dort im Abschnitt **Target
   Membership** die Haken genau so setzen:

   | Datei | App | RestWidget |
   | --- | --- | --- |
   | `RestActivityAttributes.swift` | an | an |
   | `RestActivityPlugin.swift` | an | aus |
   | `MainViewController.swift` | an | aus |
   | `RestActivityWidget.swift` | aus | an |
   | `HealthDaysPlugin.swift` | an | aus |
   | `RestSoundPlugin.swift` | an | aus |
   | `FitnessWorkoutPlugin.swift` | an | aus |

   Fehlt ein Target in der Liste, dort auf `+` klicken und es hinzufügen.

   `HealthDaysPlugin.swift` gehört zu Apple Health (Abschnitt 17). Die Datei muss
   schon jetzt dabei sein, weil `MainViewController.swift` sie anmeldet. Die
   übrigen Einstellungen für Health folgen in Abschnitt 17; bis dahin läuft die
   App ohne Health.

   `RestSoundPlugin.swift` gehört zu Abschnitt 18 (Pausenton). Die Datei muss
   ebenfalls schon jetzt im Target App sein, weil `MainViewController.swift` sie
   anmeldet.

   `FitnessWorkoutPlugin.swift` gehört zu Abschnitt 19 (Trainings in Apple
   Fitness). Auch sie muss schon jetzt im Target App sein, weil
   `MainViewController.swift` sie anmeldet.

### 16.5 Plugin anmelden

Capacitor 8 startet die App in `SceneDelegate.swift`, nicht über das Storyboard.
Dort muss `MainViewController` stehen, sonst sind Live Activity und Apple Health
nicht angemeldet (die App läuft dann, zeigt sie aber nie).

1. Links im Navigator `App` → `App` → `SceneDelegate.swift` anklicken.
2. Die Zeile

   ```
   window?.rootViewController = CAPBridgeViewController()
   ```

   ändern in

   ```
   window?.rootViewController = MainViewController()
   ```

3. Speichern (⌘S).

Oder im Terminal, im Ordner `native`:

```
sed -i '' 's/rootViewController = CAPBridgeViewController()/rootViewController = MainViewController()/' ios/App/App/SceneDelegate.swift
```

Gibt es keine `SceneDelegate.swift` (ältere Capacitor-Version), stattdessen im
`Main.storyboard` beim **Bridge View Controller** im Identity inspector (⌥⌘4)
unter **Custom Class** `MainViewController` mit **Module** `App` eintragen.

### 16.6 Live Activities erlauben

1. Links im Navigator `App` → `App` → `Info.plist` anklicken.
2. Mit der Maus über eine Zeile fahren und auf das `+` klicken.
3. Als Schlüssel `NSSupportsLiveActivities` eintippen (Xcode zeigt danach
   „Supports Live Activities“), Typ **Boolean**, Wert **YES**.

### 16.7 iOS-Version einstellen

1. Links ganz oben das Projekt **App** anklicken → unter „Targets“ **App** →
   Reiter **General** → **Minimum Deployments** → iOS auf `17.0` stellen.
2. Unter „Targets“ **RestWidget** anklicken → **General** → **Minimum
   Deployments** → ebenfalls `17.0`.

### 16.8 Widget signieren

1. Unter „Targets“ **RestWidget** → Reiter **Signing & Capabilities**.
2. Haken bei **Automatically manage signing**, bei **Team** dasselbe Team wie in
   Schritt 6.
3. Der **Bundle Identifier** muss mit dem der App anfangen:
   `de.bennji030.calisthenics.RestWidget`. Hast du in Schritt 6 `.benni`
   angehängt, dann `de.bennji030.calisthenics.benni.RestWidget`.

Eine **App Group** ist nicht nötig: alle Daten (Ende der Pause, Übung, Satz)
reisen mit der Live Activity mit.

### 16.9 Starten

1. Oben in der Mitte von Xcode das Schema **App** (nicht RestWidget) und das
   eigene iPhone auswählen.
2. Auf ▶ klicken (oder ⌘R).
3. Auf dem iPhone: Einstellungen → Apps → **Calisthenics** (unter iOS 17 direkt
   Einstellungen → **Calisthenics**) → **Live-Aktivitäten** einschalten (meist
   schon an).

### 16.10 Testliste

Ein Training starten, einen Satz abhaken und Punkt für Punkt prüfen:

1. **iPhone sperren** → auf dem Sperrbildschirm steht der Countdown mit der
   nächsten Übung und „Satz x/y“ des nächsten Satzes.
2. **App nach oben wegwischen (Home)** → in der Dynamic Island läuft der
   Countdown; lange drücken zeigt Übung und Satz.
3. **Zählt ohne die App** → der Countdown läuft weiter, auch wenn das iPhone
   gesperrt ist.
4. **−15 / +15** in der App → der Countdown springt entsprechend.
5. **✕**, „Training beenden“ und „Training verwerfen“ → die Live Activity
   verschwindet.
6. **Pause läuft ab, App ist offen** → etwa 4 Sekunden nach 0:00 verschwindet die
   Live Activity.
7. **Pause läuft ab, iPhone ist gesperrt** → statt des Countdowns steht „Pause
   vorbei“ (das kann ein paar Sekunden dauern). Sie verschwindet, sobald in der
   App die nächste Pause startet oder das Training endet.

### 16.11 Typische Fehler bei der Live Activity

| Symptom | Was tun |
| --- | --- |
| „'main' attribute can only apply to one type in a module“ oder „Invalid redeclaration“ | Die von Xcode erzeugten Swift-Dateien in der Gruppe RestWidget sind noch da. Löschen, siehe 16.3. |
| „Cannot find 'RestActivityAttributes' in scope“ | `RestActivityAttributes.swift` gehört nicht zu beiden Targets. Haken setzen, siehe 16.4, Punkt 5. |
| „Cannot find 'RestActivityPlugin' in scope“ oder „No such module 'Capacitor'“ | Falsche Zugehörigkeit: `RestActivityPlugin.swift` und `MainViewController.swift` nur bei App, nicht bei RestWidget (16.4, Punkt 5). |
| „'Activity' is only available in iOS 16.1 or newer“ (oder ähnlich mit 16.2 / 17.0) | Minimum Deployments für App **und** RestWidget auf 17.0 stellen, siehe 16.7. |
| „Embedded binary's bundle identifier is not prefixed with the parent app's bundle identifier“ | Bundle Identifier von RestWidget anpassen, siehe 16.8, Punkt 3. |
| Die Live Activity erscheint nicht | Der Reihe nach prüfen: iPhone → Einstellungen → Apps → Calisthenics → „Live-Aktivitäten“ an; `NSSupportsLiveActivities` = YES in der `Info.plist` der App (16.6); `MainViewController()` in `SceneDelegate.swift` (16.5); `npm run sync` ausgeführt (16.1). |
| App startet, aber keine Live Activity und kein Fehler | In `SceneDelegate.swift` steht noch `CAPBridgeViewController()`. Durch `MainViewController()` ersetzen, siehe 16.5. Außerdem prüfen, dass `MainViewController.swift` zum Target App gehört. |
| iOS fragt bei jeder Pause erneut, ob Live-Aktivitäten erlaubt sind | Auf dem Sperrbildschirm **Immer erlauben** wählen, nicht nur „Erlauben“. |
| App startet, aber das Widget wird nicht installiert / Xcode meldet, die iOS-Version des iPhones sei zu alt | Das iPhone hat ein älteres iOS als bei Minimum Deployments eingestellt. iPhone aktualisieren (mindestens iOS 17). |
| „Cannot find 'HealthDaysPlugin' in scope“ | `HealthDaysPlugin.swift` fehlt im Projekt oder gehört nicht zum Target App. Hinzufügen und Haken setzen, siehe 16.4. |
| Ein anderer Swift-Fehler in einer der fünf Dateien | Erwartbar, die Dateien sind ungetestet. Fehlertext und Dateiname wie in Schritt 15 in den Chat kopieren. |

## 17. Apple Health (HealthKit)

> **Achtung, ungetestet.** `HealthDaysPlugin.swift` in `native/ios-src/` wurde
> ohne Mac geschrieben. Die Datei konnte weder kompiliert noch ausprobiert werden.
> Kompiliert und nachgebessert wird erst hier auf dem Mac. Es ist also normal,
> wenn Xcode beim ersten Versuch Fehler zeigt: den Fehlertext wie in Schritt 15
> in den Chat kopieren, dann wird die Datei korrigiert.

Die native App liest Schritte, gegessene Kalorien, Protein, Kohlenhydrate, Fett
und verbrauchte Kalorien (Aktivenergie + Ruheenergie) direkt aus Apple Health.
Dieser Teil liest nur. Geschrieben wird allein in Abschnitt 19 (Trainings als
Workout). Server und Kurzbefehl der Web-App braucht sie nicht.

**Neu: Kohlenhydrate und Fett (`carbsG`, `fatG`).** Lief die App schon mit Apple
Health, muss sie nach dieser Änderung auf dem Mac neu gebaut werden (17.1, dann
▶). Danach in der App noch einmal **Zugriff auf Apple Health erlauben** antippen
und im Blatt von iOS „Kohlenhydrate“ und „Fett gesamt“ einschalten (17.6).
Angezeigt werden die beiden Werte in der App noch nicht, sie werden nur
gespeichert.

**Voraussetzung:** Abschnitt 16 ist erledigt, die App läuft mit Live Activity auf
dem iPhone. Die Reihenfolge ist: Teil 1 (Schritte 1 bis 11) → Live Activity
(Abschnitt 16) → Apple Health (dieser Abschnitt).

### 17.1 Code holen

Im Ordner `kalisthenik-tracker`:

```
git pull --rebase
```

Dasselbe gilt später vor jedem `git push`: erst `git pull --rebase`, dann
pushen. Niemals `--force` verwenden.

```
cd native
```

```
npm run sync
```

```
npx cap open ios
```

### 17.2 Datei hinzufügen (nur falls sie fehlt)

Steht `HealthDaysPlugin.swift` in Xcode schon links in der Gruppe **App**, weiter
mit 17.3. Sie fehlt, wenn Abschnitt 16.4 noch mit vier Dateien gemacht wurde.

1. Links im Navigator Rechtsklick auf die Gruppe **App** (die mit
   `AppDelegate.swift` darin) → **Add Files to “App”…**
2. Im Ordner `kalisthenik-tracker/native/ios-src` die Datei
   `HealthDaysPlugin.swift` auswählen.
3. **Copy items if needed** muss **aus** sein (oder bei „Action“ **Reference
   files in place** wählen).
4. Auf **Add** klicken.
5. Datei links anklicken, rechts im File inspector (⌥⌘1) unter **Target
   Membership**: **App** an, **RestWidget** aus.

### 17.3 HealthKit einschalten

1. Links ganz oben das Projekt **App** anklicken → unter „Targets“ **App** →
   Reiter **Signing & Capabilities**.
2. Oben links auf **+ Capability** klicken.
3. „HealthKit“ tippen und **HealthKit** doppelt anklicken.
4. Im neuen Abschnitt **HealthKit** bleiben beide Haken **aus**: kein „Clinical
   Health Records“, kein „Background Delivery“.

Das Target **RestWidget** bekommt **kein** HealthKit.

### 17.4 Erklärtext für die Abfrage eintragen

1. Links im Navigator `App` → `App` → `Info.plist` anklicken.
2. Mit der Maus über eine Zeile fahren und auf das `+` klicken.
3. Als Schlüssel `NSHealthShareUsageDescription` eintippen (Xcode zeigt danach
   „Privacy - Health Share Usage Description“), Typ **String**.
4. Als Wert diesen Text eintragen:

   ```
   Calisthenics liest Schritte, gegessene und verbrauchte Kalorien, Protein, Kohlenhydrate und Fett sowie Trainings und Strecken aus Apple Health und zeigt sie in der App an.
   ```

Ohne diesen Eintrag stürzt die App ab, sobald man den Zugriff erlauben will.

### 17.5 MyFitnessPal schreibt an Health

In der App **MyFitnessPal**: Mehr → Einstellungen → „Apps & Geräte“ → „Health“.
Dort „Nahrungsenergie“, „Protein“, „Kohlenhydrate“ und „Fett“ einschalten, damit
MyFitnessPal sie an Health schreibt.

### 17.6 Starten und Zugriff erlauben

1. In Xcode das Schema **App** und das eigene iPhone auswählen, dann ▶ (⌘R).
2. In der App: Einstellungen (Zahnrad auf Home) → **Apple Health** → **Zugriff
   auf Apple Health erlauben**.
3. iOS zeigt ein Blatt mit den Kategorien. **Alle aktivieren** antippen (Schritte,
   Nahrungsenergie, Protein, Kohlenhydrate, Fett gesamt, Aktivenergie,
   Ruheenergie), dann **Erlauben**.
4. Unter dem Knopf steht danach „Apple Health verbunden“, darüber „Letzte
   Aktualisierung: …“.

Danach holt die App die Werte von selbst: beim Start und bei jeder Rückkehr in
die App, höchstens einmal pro Minute.

### 17.7 Testliste

1. **Schritte**: Home → „Schritte heute“ zeigt dieselbe Zahl wie die Health-App
   (Entdecken → Aktivität → Schritte, Tagessumme von heute).
2. **Gegessene Kalorien und Protein**: Home → „Kalorien heute“ zeigt die Werte
   aus MyFitnessPal (in der Health-App: Entdecken → Ernährung → Nahrungsenergie
   und Protein).
3. **Verbraucht**: die Zeile „verbraucht … kcal“ auf der Karte „Kalorien heute“
   ist Aktivenergie + Ruheenergie von heute (Health-App: Entdecken → Aktivität).
4. **Bilanz**: daneben steht „Bilanz“ = gegessen minus verbraucht, z. B.
   2.200 − 2.650 = „Bilanz −450“.
5. **Statistik**: Statistik → Ernährung → Karte „Kalorien“ zeigt zusätzlich eine
   graue Linie mit Punkten (verbraucht), im Untertitel steht „Linie: verbraucht“.
6. **Von Hand eingetragen bleibt**: unter „Schritte & Kalorien“ für heute einen
   anderen Kalorienwert eintragen. Die App verlassen, länger als 60 Sekunden
   warten, zurückkehren → der eingetragene Wert steht noch da.
7. **Flugmodus**: Flugmodus einschalten, App neu öffnen → alles funktioniert wie
   vorher.
8. **Kohlenhydrate und Fett**: werden noch nirgends angezeigt. Prüfen lässt sich
   nur, dass der Abgleich weiter klappt: unter Einstellungen → Apple Health steht
   eine frische „Letzte Aktualisierung“ und kein Fehler.

### 17.8 Typische Fehler bei Apple Health

| Symptom | Was tun |
| --- | --- |
| „Personal development teams … do not support the HealthKit capability“ oder HealthKit lässt sich nicht hinzufügen | Mit einer kostenlosen Apple-ID (Personal Team) ist HealthKit möglicherweise nicht verfügbar – dann gibt es zwei Wege: das bezahlte **Apple Developer Program** (99 $ im Jahr) abschließen und dessen Team in Schritt 6 wählen. Oder die Capability HealthKit wieder entfernen (im Reiter Signing & Capabilities auf das `x` am Abschnitt HealthKit klicken): die App läuft dann ganz normal weiter, Schritte und Kalorien trägt man von Hand ein. Die Fehlermeldung dazu steht nur unter Einstellungen → Apple Health. |
| „Zugriff auf Apple Health nicht möglich“ in der App, in der Xcode-Konsole „Missing com.apple.developer.healthkit entitlement“ | Die Capability HealthKit fehlt beim Target App. Hinzufügen, siehe 17.3, dann wieder ▶. |
| App stürzt ab, sobald man „Zugriff auf Apple Health erlauben“ antippt | `NSHealthShareUsageDescription` fehlt in der `Info.plist` der App. Eintragen, siehe 17.4. |
| „Apple Health ist in dieser App-Version nicht eingebaut.“ in der App | Das Plugin ist nicht angemeldet: `HealthDaysPlugin.swift` gehört zum Target App (17.2), `MainViewController()` in `SceneDelegate.swift` (16.5), `npm run sync` ausgeführt (17.1). |
| Alle Werte bleiben leer, obwohl „Apple Health verbunden“ dasteht | Die Freigabe fehlt. iPhone → Health-App → Profilbild oben rechts → **Apps** → **Calisthenics** → alle Kategorien einschalten. Für Kalorien und Protein außerdem die MyFitnessPal-Einstellung prüfen (17.5). iOS verrät der App nicht, ob das Lesen abgelehnt wurde: sie sieht dann einfach keine Werte. |
| Nur „verbraucht“ fehlt | Die Zeile erscheint erst, wenn Health für den Tag Aktivenergie **und** Ruheenergie hat. Beides in der Health-App freigeben (siehe Zeile darüber). |
| „Cannot find 'HealthDaysPlugin' in scope“ | `HealthDaysPlugin.swift` fehlt im Projekt oder gehört nicht zum Target App. Siehe 17.2. |
| „No such module 'Capacitor'“ in `HealthDaysPlugin.swift` | Die Datei gehört fälschlich zum Target RestWidget. Haken dort entfernen, siehe 17.2, Punkt 5. |
| Ein anderer Swift-Fehler in `HealthDaysPlugin.swift` | Erwartbar, die Datei ist ungetestet. Fehlertext und Dateiname wie in Schritt 15 in den Chat kopieren. |

## 18. Pausenton über der Musik

> **Achtung, ungetestet.** `RestSoundPlugin.swift` in `native/ios-src/` wurde
> ohne Mac geschrieben. Die Datei konnte weder kompiliert noch ausprobiert werden.
> Kompiliert und nachgebessert wird erst hier auf dem Mac. Es ist also normal,
> wenn Xcode beim ersten Versuch Fehler zeigt: den Fehlertext wie in Schritt 15
> in den Chat kopieren, dann wird die Datei korrigiert.

Läuft in einer anderen App Musik, wird sie kurz leiser, solange der Pausenton
(und beim Beenden des Trainings der Erfolgston) spielt, danach ist sie wieder
normal laut. Die Musik wird nie gestoppt oder pausiert. Der Ton klingt auch bei
eingeschaltetem **Stummschalter**. Er kommt nur, wenn unter Einstellungen →
Training „Ton bei Pausenende“ an ist. Im Hintergrund und bei gesperrtem iPhone
spielt ihn die App mit Abschnitt 20. Fehlt das
Plugin, spielt die App den alten Web-Audio-Ton.

### 18.1 Code holen

Im Ordner `kalisthenik-tracker`:

```
git pull --rebase
```

```
cd native
```

```
npm run sync
```

```
npx cap open ios
```

### 18.2 Datei hinzufügen (nur falls sie fehlt)

Steht `RestSoundPlugin.swift` in Xcode schon links in der Gruppe **App**, weiter
mit 18.3. Sonst wie in 17.2: Rechtsklick auf die Gruppe **App** → **Add Files
to “App”…**, im Ordner `kalisthenik-tracker/native/ios-src` die Datei
`RestSoundPlugin.swift` auswählen, **Copy items if needed** aus, **Add**. Dann
im File inspector (⌥⌘1) unter **Target Membership**: **App** an, **RestWidget**
aus.

### 18.3 Starten

Oben auf ▶ drücken, wie in Abschnitt 8.

### 18.4 Testliste

Auf dem iPhone:

1. In einer anderen App (z. B. Musik) Musik abspielen, dann Calisthenics öffnen,
   ein Training starten und einen Satz abhaken. Die Pause bei geöffneter App
   ablaufen lassen → die Musik wird leiser, der Piep ist deutlich zu hören, danach
   ist die Musik wieder normal laut.
2. Dasselbe mit eingeschaltetem Stummschalter → der Piep ist trotzdem zu hören.
3. Training beenden → der Erfolgston macht die Musik genauso kurz leiser.
4. Einstellungen → Training → „Ton bei Pausenende“ aus → kein Ton, die Musik
   bleibt unverändert.

### 18.5 Typische Fehler beim Pausenton

| Symptom | Was tun |
| --- | --- |
| „Cannot find 'RestSoundPlugin' in scope“ | `RestSoundPlugin.swift` fehlt im Projekt oder gehört nicht zum Target App. Siehe 18.2. |
| „No such module 'Capacitor'“ in `RestSoundPlugin.swift` | Die Datei gehört fälschlich zum Target RestWidget. Haken dort entfernen, siehe 18.2. |
| Die Musik bleibt nach dem Ton leiser | Die Audio-Sitzung wurde nicht beendet. Genau beschreiben, wann es passiert, und in den Chat kopieren. |
| Ein anderer Swift-Fehler in `RestSoundPlugin.swift` | Erwartbar, die Datei ist ungetestet. Fehlertext und Dateiname wie in Schritt 15 in den Chat kopieren. |

## 19. Trainings in Apple Fitness

> **Achtung, ungetestet.** `FitnessWorkoutPlugin.swift` in `native/ios-src/`
> wurde ohne Mac geschrieben. Die Datei konnte weder kompiliert noch ausprobiert
> werden. Kompiliert und nachgebessert wird erst hier auf dem Mac. Es ist also
> normal, wenn Xcode beim ersten Versuch Fehler zeigt: den Fehlertext wie in
> Schritt 15 in den Chat kopieren, dann wird die Datei korrigiert. **Der Pull
> Request dazu wird nicht gemergt, bevor die Testliste in 19.7 geklappt hat.**

Die native App speichert jedes Krafttraining als Workout „Traditionelles
Krafttraining“ in Apple Health. Es erscheint in der Fitness-App und zählt für
die Ringe (Trainieren und Bewegen). Cardio mit eingetragenen Minuten wird als
„Hochintensives Intervalltraining“ gespeichert.

- **Start** eines Trainings startet das Workout, **Speichern** beendet und
  speichert es, **Training verwerfen** verwirft es.
- Ab iOS 26 läuft während des Trainings eine echte Workout-Session. Auf älteren
  iOS-Versionen wird das Workout erst beim Speichern angelegt.
- Die verbrauchten Kalorien schätzt die App aus Dauer und Körpergewicht (letzter
  Gewichtseintrag, ohne Eintrag 75 kg). Die Schätzung wird nur eingetragen, wenn
  iOS für das Workout keine eigene Aktivenergie gemessen hat.
- Nichts gespeichert wird für Trainings, die für einen anderen Tag eingetragen
  werden, und für Cardio ohne Minuten oder für einen anderen Tag.
- Ein Cardio-Workout ist höchstens 300 Minuten lang. Wer sich vertippt (z. B.
  6000 Minuten), bekommt in der Fitness-App 300 Minuten; in der App selbst
  bleibt der eingetragene Wert stehen.
- Ein Fehler hält das Training nie auf. Er steht nur unter Einstellungen → Apple
  Health.

**Voraussetzung:** Abschnitt 17 ist erledigt, Apple Health läuft in der App.

### 19.1 Code holen

Im Ordner `kalisthenik-tracker`:

```
git pull --rebase
```

Dasselbe gilt später vor jedem `git push`: erst `git pull --rebase`, dann
pushen. Niemals `--force` verwenden.

```
cd native
```

```
npm run sync
```

```
npx cap open ios
```

### 19.2 Datei hinzufügen (nur falls sie fehlt)

Steht `FitnessWorkoutPlugin.swift` in Xcode schon links in der Gruppe **App**,
weiter mit 19.3. Sonst:

1. Links im Navigator Rechtsklick auf die Gruppe **App** (die mit
   `AppDelegate.swift` darin) → **Add Files to “App”…**
2. Im Ordner `kalisthenik-tracker/native/ios-src` die Datei
   `FitnessWorkoutPlugin.swift` auswählen.
3. **Copy items if needed** muss **aus** sein (oder bei „Action“ **Reference
   files in place** wählen).
4. Auf **Add** klicken.
5. Datei links anklicken, rechts im File inspector (⌥⌘1) unter **Target
   Membership**: **App** an, **RestWidget** aus.

### 19.3 Anmeldung prüfen

`MainViewController.swift` links anklicken. Dort müssen jetzt vier Zeilen stehen:

```swift
bridge?.registerPluginInstance(RestActivityPlugin())
bridge?.registerPluginInstance(RestSoundPlugin())
bridge?.registerPluginInstance(HealthDaysPlugin())
bridge?.registerPluginInstance(FitnessWorkoutPlugin())
```

Fehlt die vierte, ist der Code nicht aktuell: 19.1 wiederholen.

Stehen dort schon zwei weitere Zeilen mit `WatchPlugin` und `WatchLink`, ist
der Code für die Apple Watch dabei: dann zuerst 21.2 erledigen, sonst baut die
App nicht.

### 19.4 HealthKit

Die Capability **HealthKit** ist seit 17.3 beim Target **App** eingeschaltet.
Hier ist nichts zu tun, die beiden Haken bleiben aus.

### 19.5 Erklärtext für das Speichern eintragen

1. Links im Navigator `App` → `App` → `Info.plist` anklicken.
2. Mit der Maus über eine Zeile fahren und auf das `+` klicken.
3. Als Schlüssel `NSHealthUpdateUsageDescription` eintippen (Xcode zeigt danach
   „Privacy - Health Update Usage Description“), Typ **String**.
4. Als Wert diesen Text eintragen:

   ```
   Calisthenics speichert deine Trainings als Workout in Apple Health, damit sie in der Fitness-App und für die Ringe zählen.
   ```

Ohne diesen Eintrag stürzt die App ab, sobald man den Zugriff erlauben will.
`NSHealthShareUsageDescription` aus 17.4 bleibt daneben stehen.

### 19.6 Starten und Zugriff erlauben

1. In Xcode das Schema **App** und das eigene iPhone auswählen, dann ▶ (⌘R).
2. In der App: Einstellungen (Zahnrad auf Home) → **Apple Health** → noch einmal
   **Zugriff auf Apple Health erlauben** antippen.
3. iOS zeigt ein Blatt, diesmal mit dem Bereich zum **Schreiben**. Dort
   „Trainings“ und „Aktivenergie“ einschalten, dann **Erlauben**.
4. Unter dem Knopf steht jetzt der Schalter **Trainings in Apple Fitness
   speichern**. Er ist an.

### 19.7 Testliste

1. **Krafttraining**: auf Home ein Training starten, ein paar Sätze abhaken,
   mindestens zwei Minuten warten, „Training beenden“ → „Speichern“. Die
   Erfolgskarte erscheint sofort wie bisher. In der Fitness-App steht ein neues
   Workout „Traditionelles Krafttraining“ mit der richtigen Dauer und Kalorien.
   Der Trainieren-Ring und der Bewegen-Ring sind gewachsen.
2. **Verwerfen**: Training starten, „Training verwerfen“ → „Löschen“. In der
   Fitness-App steht kein neues Workout, es läuft auch keins mehr.
3. **Für einen anderen Tag eintragen**: Training → einen vergangenen Tag wählen →
   „Training eintragen“, einen Satz abhaken, speichern. Kein Workout in der
   Fitness-App.
4. **Cardio mit Minuten**: Cardio-Tag mit z. B. 20 Minuten abhaken. In der
   Fitness-App steht „Hochintensives Intervalltraining“, 20 Minuten, endet jetzt.
5. **Cardio ohne Minuten**: Cardio ohne Minuten abhaken. Kein Workout.
6. **Schalter aus**: Einstellungen → Apple Health → „Trainings in Apple Fitness
   speichern“ ausschalten, ein Training starten und speichern. Kein Workout.
   Schalter danach wieder einschalten.
7. **Zugriff entzogen**: iPhone → Health-App → Profilbild oben rechts → **Apps** →
   **Calisthenics** → „Trainings“ unter Schreiben ausschalten. Ein Training
   starten und speichern: es wird in der App ganz normal gespeichert, nirgends
   im Training steht ein Fehler. Unter Einstellungen → Apple Health steht „Kein
   Zugriff zum Speichern in Apple Fitness“. Freigabe wieder einschalten, nächstes
   Training speichern: der Fehler ist weg.
8. **iOS unter 26** (nur falls so ein iPhone da ist): während des Trainings läuft
   kein Workout, nach „Speichern“ steht es mit Dauer und Kalorien in der
   Fitness-App.
9. **Flugmodus**: alles oben funktioniert auch ohne Netz.

### 19.8 Typische Fehler bei Apple Fitness

| Symptom | Was tun |
| --- | --- |
| App stürzt ab, sobald man „Zugriff auf Apple Health erlauben“ antippt | `NSHealthUpdateUsageDescription` fehlt in der `Info.plist` der App. Eintragen, siehe 19.5. |
| „Cannot find 'FitnessWorkoutPlugin' in scope“ | `FitnessWorkoutPlugin.swift` fehlt im Projekt oder gehört nicht zum Target App. Siehe 19.2. |
| „No such module 'Capacitor'“ in `FitnessWorkoutPlugin.swift` | Die Datei gehört fälschlich zum Target RestWidget. Haken dort entfernen, siehe 19.2, Punkt 5. |
| Der Schalter „Trainings in Apple Fitness speichern“ fehlt | Das Plugin ist nicht angemeldet (19.2, 19.3, `npm run sync` aus 19.1) oder „Zugriff auf Apple Health erlauben“ wurde noch nie angetippt (19.6). |
| „Kein Zugriff zum Speichern in Apple Fitness“ unter Einstellungen → Apple Health | Die Schreibfreigabe fehlt. iPhone → Health-App → Profilbild oben rechts → **Apps** → **Calisthenics** → „Trainings“ und „Aktivenergie“ unter Schreiben einschalten. |
| „Training konnte nicht in Apple Fitness gespeichert werden“ auf iOS 26, in der Xcode-Konsole ein Fehler zur Workout-Session | Möglicherweise braucht die Session den Background Mode: Target **App** → **Signing & Capabilities** → **+ Capability** → **Background Modes** → Haken bei **Workout processing**. Dann wieder ▶. Hilft das nicht: Fehlertext aus der Konsole wie in Schritt 15 kopieren. |
| Das Workout hat keine Kalorien oder zählt nicht für den Bewegen-Ring | Freigabe „Aktivenergie“ unter Schreiben fehlt (siehe zwei Zeilen darüber). |
| Auf iOS 26 läuft nach dem Speichern oder Verwerfen noch ein Workout weiter | Fehler im Plugin (Session wurde nicht beendet). Konsole kopieren und wie in Schritt 15 melden. |
| Ein anderer Swift-Fehler in `FitnessWorkoutPlugin.swift` | Erwartbar, die Datei ist ungetestet. Fehlertext und Dateiname wie in Schritt 15 in den Chat kopieren. |

## 20. Pausenton im Hintergrund und bei gesperrtem iPhone

> **Achtung, ungetestet.** Die neuen Methoden `schedule` und `cancel` in
> `RestSoundPlugin.swift` wurden ohne Mac geschrieben. Die Datei konnte weder
> kompiliert noch ausprobiert werden. Kompiliert und nachgebessert wird erst hier
> auf dem Mac. Xcode darf beim ersten Versuch Fehler zeigen: den Fehlertext wie
> in Schritt 15 in den Chat kopieren, dann wird die Datei korrigiert.

Bisher kam der Pausenton nur bei geöffneter App. Mit Apple Watch am Handgelenk und
gesperrtem iPhone landet die Mitteilung nur auf der Watch (sie vibriert), das
iPhone bleibt still. Deshalb hält die App während einer Pause mit „Ton bei
Pausenende“ an eine lautlose Audio-Sitzung offen (Lautstärke 0, die Musik wird
dabei nicht verändert) und spielt am Pausenende den Ton selbst, wobei die Musik
kurz leiser wird. Die Mitteilung bleibt (die Watch vibriert weiter), hat aber
dann keinen Ton, damit er nicht doppelt kommt. Ein Ton, der mehr als 2 Sekunden
nach dem Pausenende käme, wird nicht mehr gespielt.

Weil die App während der Pause im Hintergrund wach bleibt, fragt iOS sie am
Pausenende, ob die Mitteilung gezeigt werden soll. Ohne Zusatz hätte die App
„nein“ gesagt (die Mitteilung ist für die offene App stumm geschaltet), und es kam
gar keine Mitteilung, auch nicht auf der Watch. `RestSoundPlugin.swift` sagt jetzt
„zeigen“, sobald die App nicht im Vordergrund ist; bei offener App bleibt sie wie
bisher weg.

### 20.1 Code holen

Im Ordner `kalisthenik-tracker`:

```
git pull --rebase
```

```
cd native
```

```
npm run sync
```

```
npx cap open ios
```

### 20.2 Background Mode Audio einschalten

In Xcode links oben auf das Projekt **App** klicken, bei **Targets** das Target
**App** wählen (nicht RestWidget) → **Signing & Capabilities** → **+ Capability**
→ **Background Modes** → Haken bei **Audio, AirPlay, and Picture in Picture**.
`RestSoundPlugin.swift` ist schon im Projekt (Abschnitt 18).

### 20.3 Starten

Oben auf ▶ drücken, wie in Abschnitt 8.

### 20.4 Testliste

Auf dem iPhone, jeweils Training starten, Satz abhaken, Pause ablaufen lassen:

1. **App offen, Musik läuft** → die Musik wird erst am Pausenende leiser, ein Ton,
   kein zweiter Ton von der Mitteilung, danach ist die Musik wieder normal laut.
2. **App im Hintergrund** (Home-Taste), Musik läuft → Ton und leiser werdende
   Musik am Pausenende, vorher war die Musik die ganze Pause nicht leiser.
3. **iPhone gesperrt**, mit und ohne Musik → Ton am Pausenende.
4. **Mit Apple Watch am Handgelenk**, iPhone gesperrt → die Watch vibriert, das
   iPhone spielt den Ton, und auf dem Sperrbildschirm steht „Pause vorbei“ (ohne
   eigenen Ton).
5. „Ton bei Pausenende“ aus → kein Ton, die Mitteilung ohne Ton, die Musik
   unverändert, die Watch vibriert trotzdem.
6. **−15 / +15** und **✕** im Hintergrund (vorher über die Live Activity oder
   vorher in der App ändern) → der Ton kommt entsprechend früher oder später, nach
   ✕ kommt keiner.
7. **Pause ist länger als ~2 Sekunden vorbei**, dann die App öffnen → „Los
   geht’s!“, aber kein Ton.
8. Nach dem Ton ist die Musik wieder normal laut und war während der ganzen Pause
   nicht leiser.

### 20.5 Typische Fehler

| Symptom | Was tun |
| --- | --- |
| Im Hintergrund oder gesperrt kommt kein Ton | Background Mode **Audio, AirPlay, and Picture in Picture** fehlt, siehe 20.2. |
| Die Musik ist schon während der Pause leiser | Die Sitzung läuft mit Ducking. Genau beschreiben und in den Chat kopieren. |
| Im Hintergrund oder gesperrt kommt keine Mitteilung „Pause vorbei“ | `npm run sync` vergessen oder alte `RestSoundPlugin.swift` im Projekt. Neu holen (20.1) und neu bauen. |
| Bei offener App erscheint oben ein Banner „Pause vorbei“ | Sollte nicht sein. Genau beschreiben und in den Chat kopieren. |
| Der Ton kommt doppelt | Die Mitteilung hat noch einen Ton. Neu `npm run sync` und neu bauen. |
| Ein anderer Swift-Fehler in `RestSoundPlugin.swift` | Erwartbar, die Datei ist ungetestet. Fehlertext und Dateiname wie in Schritt 15 in den Chat kopieren. |

## 21. Apple Watch

> **Achtung, ungetestet.** `WatchLink.swift` und `WatchPlugin.swift` in
> `native/ios-src/`, die sechs Dateien in `native/ios-src/watch/` und die
> Änderungen an `FitnessWorkoutPlugin.swift` wurden ohne Mac geschrieben. Nichts
> davon konnte kompiliert oder ausprobiert werden. Kompiliert und nachgebessert
> wird erst hier auf dem Mac. Es ist also normal, wenn Xcode beim ersten Versuch
> Fehler zeigt: den Fehlertext wie in Schritt 15 in den Chat kopieren, dann
> werden die Dateien korrigiert. **Der Pull Request wird nicht gemergt, bevor
> die Testliste in 21.10 geklappt hat.**

Die Apple Watch zeigt während des Trainings, was gerade dran ist:

- Trainingstag, **Übung**, **Satz x/y** und das **Ziel** (z. B. „6 × +10 kg“),
  dazu **Puls** und **Trainingsdauer**.
- In der **Pause** groß den Countdown, darunter den nächsten Satz. Am Ende der
  Pause tippt die Uhr einmal ans Handgelenk, auch wenn es gesenkt ist.
- Die Uhr führt das **Workout** (Puls, Ringe), das iPhone dann keins.
  „Speichern“ am iPhone speichert das Workout der Uhr, „Training verwerfen“
  verwirft es. Pro Training steht immer **genau ein** Workout in der Fitness-App.
- **Ohne Uhr** (aus, außer Reichweite, Uhren-App nicht installiert) bleibt alles
  wie in Abschnitt 19.
- Die Uhr läuft nur mit, wenn „Trainings in Apple Fitness speichern“ an ist
  (19.6). Für Cardio und für Trainings, die für einen anderen Tag eingetragen
  werden, passiert an der Uhr nichts.
- Die Uhr hat **keinen „Beenden“-Knopf**: beendet wird nur am iPhone. Die Uhr
  zeigt Puls, Satz, Dauer und Pause.
- An der Uhr wird nichts abgehakt, bedient wird weiter am iPhone.

**Voraussetzung:** Abschnitt 19 ist erledigt, Trainings landen in der
Fitness-App. Die Uhr ist mit dem iPhone gekoppelt und hat watchOS 10 oder neuer.

### 21.1 Code holen

Im Ordner `kalisthenik-tracker`:

```
git pull --rebase
```

Dasselbe gilt später vor jedem `git push`: erst `git pull --rebase`, dann
pushen. Niemals `--force` verwenden.

```
cd native
```

```
npm run sync
```

```
npx cap open ios
```

### 21.2 Zwei Dateien zum Target App hinzufügen

Ohne diesen Schritt baut die App nicht mehr („Cannot find 'WatchPlugin' in
scope“), weil `MainViewController.swift` das neue Plugin anmeldet.

1. Links im Navigator Rechtsklick auf die Gruppe **App** (die mit
   `AppDelegate.swift` darin) → **Add Files to “App”…**
2. Im Ordner `kalisthenik-tracker/native/ios-src` die Dateien
   `WatchLink.swift` und `WatchPlugin.swift` auswählen (⌘-Klick für beide).
   Den Ordner `watch` hier **nicht** auswählen.
3. **Copy items if needed** muss **aus** sein (oder bei „Action“ **Reference
   files in place** wählen).
4. Auf **Add** klicken.
5. Beide Dateien nacheinander links anklicken, rechts im File inspector (⌥⌘1)
   unter **Target Membership**: **App** an, **RestWidget** aus.

### 21.3 Anmeldung prüfen

`MainViewController.swift` links anklicken. Dort müssen jetzt diese Zeilen
stehen:

```swift
bridge?.registerPluginInstance(RestActivityPlugin())
bridge?.registerPluginInstance(RestSoundPlugin())
bridge?.registerPluginInstance(HealthDaysPlugin())
bridge?.registerPluginInstance(FitnessWorkoutPlugin())
bridge?.registerPluginInstance(WatchPlugin())
WatchLink.shared.activate()
```

Fehlen die letzten beiden, ist der Code nicht aktuell: 21.1 wiederholen.

### 21.4 Uhren-Target anlegen

1. In Xcode oben im Menü: **File → New → Target…**
2. Oben den Reiter **watchOS** wählen, dann **App** → **Next**.
3. Ausfüllen:
   - Product Name: `CalisthenicsWatch`
   - Team: dasselbe wie beim Target App
   - Interface: **SwiftUI**, Language: **Swift**
   - **Watch App for Existing iOS App** auswählen, als App **App**
   - Haken bei „Include Tests“ und „Include Notification Scene“ **aus**
4. **Finish**. Fragt Xcode „Activate scheme?“: **Activate**.
5. Links ist eine neue Gruppe **CalisthenicsWatch Watch App** entstanden. Darin
   die erzeugten Swift-Dateien löschen (`CalisthenicsWatchApp.swift` und
   `ContentView.swift`): Rechtsklick → **Delete** → **Move to Trash**. Der
   Ordner `Assets` bleibt.
6. Rechtsklick auf die Gruppe **CalisthenicsWatch Watch App** → **Add Files to
   “App”…** → im Ordner `kalisthenik-tracker/native/ios-src/watch` alle sechs
   Dateien auswählen:
   `CalisthenicsWatchApp.swift`, `WatchAppDelegate.swift`,
   `WorkoutManager.swift`, `PhoneLink.swift`, `RestHaptic.swift`,
   `WorkoutView.swift`.
7. **Copy items if needed** aus. Unter **Targets** nur **CalisthenicsWatch Watch
   App** anhaken, **App** und **RestWidget** aus. **Add**.
8. Zur Kontrolle jede der sechs Dateien anklicken: rechts unter **Target
   Membership** ist nur das Uhren-Target an.
9. Links ganz oben das blaue Projekt **App** anklicken → Target
   **CalisthenicsWatch Watch App** → Reiter **General** → **Minimum
   Deployments**: watchOS **10.0** (oder neuer).
10. Im selben Reiter unter **Identity** den **Display Name** auf `Calisthenics`
    setzen.

### 21.5 Capabilities der Uhren-App

Target **CalisthenicsWatch Watch App** → Reiter **Signing & Capabilities**:

1. **+ Capability** → **HealthKit**. Die beiden Haken darunter bleiben aus.
2. **+ Capability** → **Background Modes** → Haken bei **Workout processing**.

Ohne „Workout processing“ schläft die Uhren-App ein, sobald das Handgelenk
gesenkt wird: kein Puls, keine Haptik am Pausenende.

### 21.6 Erklärtexte für die Uhr eintragen

Target **CalisthenicsWatch Watch App** → Reiter **Info**. Mit der Maus über eine
Zeile fahren, auf das `+` klicken und zwei Einträge vom Typ **String** anlegen:

1. Schlüssel `NSHealthShareUsageDescription` („Privacy - Health Share Usage
   Description“), Wert:

   ```
   Calisthenics zeigt deinen Puls während des Trainings auf der Apple Watch.
   ```

2. Schlüssel `NSHealthUpdateUsageDescription` („Privacy - Health Update Usage
   Description“), Wert:

   ```
   Calisthenics speichert dein Training als Workout in Apple Health, damit es in der Fitness-App und für die Ringe zählt.
   ```

Ohne diese Einträge stürzt die Uhren-App ab, sobald ein Training startet.

### 21.7 Uhren-Target signieren

Target **CalisthenicsWatch Watch App** → **Signing & Capabilities**:

1. **Automatically manage signing** an.
2. **Team**: dasselbe wie beim Target App.
3. Der **Bundle Identifier** beginnt mit dem der App und endet auf
   `.watchkitapp` (Xcode trägt das selbst ein). Nicht ändern.

### 21.8 Starten

1. Die Uhr muss entsperrt am Handgelenk und in der Nähe des iPhones sein. Beim
   ersten Mal an der Uhr den **Entwicklermodus** einschalten: Uhr →
   Einstellungen → Datenschutz & Sicherheit → Entwicklermodus (die Uhr startet
   neu). Erscheint der Punkt nicht: Uhr und iPhone am Mac lassen und in Xcode
   **Window → Devices and Simulators** öffnen, bis die Uhr dort auftaucht.
2. In Xcode das Schema **App** und das eigene iPhone wählen, dann ▶ (⌘R). Die
   Uhren-App wird mit auf die Uhr installiert. Das dauert beim ersten Mal ein
   paar Minuten.
3. Steht „Calisthenics“ danach nicht auf der Uhr: iPhone → Watch-App → nach
   unten zu „Verfügbare Apps“ → **Installieren**. Oder in Xcode das Schema
   **CalisthenicsWatch Watch App** und die Uhr wählen und ▶.
4. Am iPhone ein Training starten. Die Uhr öffnet die App von selbst und fragt
   einmal nach dem Zugriff auf Health: **Alle aktivieren** → **Erlauben**
   (Herzfrequenz und Aktivenergie lesen, Trainings und Aktivenergie schreiben).

### 21.9 Was wo passiert

- **Start am iPhone:** Das iPhone startet die Uhren-App und überlässt ihr das
  Workout. Klappt das nicht (Uhr aus oder außer Reichweite), läuft das Workout
  wie in Abschnitt 19 auf dem iPhone.
- **Speichern am iPhone:** Die Uhr beendet und speichert ihr Workout. Hat die
  Uhr ihr Workout nie bestätigt, speichert das iPhone und die Uhr verwirft.
- **Verwerfen am iPhone:** Die Uhr verwirft ihr Workout.
- Ist die Uhr beim Speichern gerade nicht erreichbar, holt sie das nach, sobald
  sie wieder Verbindung hat. Das Workout endet trotzdem zur richtigen Zeit.

### 21.10 Testliste

1. **Anzeige**: am iPhone ein Krafttraining starten. Die Uhr zeigt den
   Trainingstag, die erste Übung, „Satz 1/…“ und das Ziel (z. B. „6 × +10 kg“,
   „8 Wdh.“ oder „30 s“). Am iPhone mit −/+ einen Wert ändern: das Ziel auf der
   Uhr ändert sich mit.
2. **Puls**: nach wenigen Sekunden steht statt „–“ der Puls da und ändert sich.
3. **Dauer**: die Trainingsdauer läuft mit und passt zur Anzeige im iPhone.
4. **Pause**: einen Satz abhaken. Die Uhr zeigt groß den Countdown, darunter
   den nächsten Satz. Am Ende wechselt sie zurück zur Übung.
5. **Haptik bei gesenktem Handgelenk**: Satz abhaken, Arm hängen lassen (Display
   aus oder gedimmt). Am Ende der Pause tippt die Uhr genau einmal.
6. **−15 / +15**: während der Pause am iPhone −15 und +15 tippen. Der Countdown
   auf der Uhr springt mit, die Haptik kommt zur neuen Zeit und nur einmal.
   Pause am iPhone überspringen: keine Haptik.
7. **Supersatz** (falls im Plan): die Uhr zeigt die Übungen in derselben
   Reihenfolge wie das iPhone (Runde für Runde).
8. **Alle Sätze erledigt**: nach dem letzten Haken steht „Alle Sätze erledigt“.
9. **Speichern**: „Training beenden“ → „Speichern“. Die Uhr zeigt „Kein
   Training aktiv“. In der Fitness-App steht **genau ein** Workout
   „Traditionelles Krafttraining“ mit der richtigen Dauer, mit
   **Herzfrequenz** und Kalorien. Kein zweites vom iPhone.
10. **Verwerfen**: Training starten, einen Satz abhaken, „Training verwerfen“ →
    „Löschen“. In der Fitness-App steht **kein** neues Workout, auf der Uhr
    läuft keins mehr (kein grünes Symbol oben).
11. **Ohne Uhr**: Uhr ausschalten (oder Flugmodus an der Uhr), Training am
    iPhone starten und speichern. Alles wie in 19.7: genau ein Workout, diesmal
    vom iPhone. Dasselbe mit gelöschter Uhren-App (danach neu installieren).
12. **Uhr unterwegs weg**: Training mit Uhr starten, an der Uhr den Flugmodus
    einschalten, am iPhone speichern. Flugmodus aus: nach kurzer Zeit steht
    genau ein Workout in der Fitness-App.
13. **Zurück und wieder öffnen**: im Training „Zurück“, dann das Training wieder
    öffnen. Die Uhr zeigt weiter das Training, das Workout läuft durch.
14. **Für einen anderen Tag eintragen**: Training → vergangenen Tag wählen →
    „Training eintragen“, einen Satz abhaken, speichern. Die Uhr bleibt bei
    „Kein Training aktiv“, kein Workout.
15. **Cardio**: Cardio mit Minuten abhaken. Die Uhr tut nichts, das Workout
    kommt wie in 19.7 vom iPhone.
16. **Schalter aus**: „Trainings in Apple Fitness speichern“ ausschalten,
    Training starten. Kein Workout, weder Uhr noch iPhone. Schalter wieder an.
17. **Flugmodus am iPhone**: alles oben funktioniert ohne Netz (Bluetooth
    bleibt an).

### 21.11 Bekannte Grenzen

- Stürzt die Uhren-App mitten im Training ab oder geht der Uhr der Akku aus,
  ist ihr Workout verloren; das Training in der App ist davon nicht betroffen.
- Stirbt die Uhr, nachdem sie „läuft“ gemeldet hat, und ist sie beim „Speichern“
  nicht erreichbar, entsteht für das Training kein Workout (nie zwei).
- Ohne „Trainings in Apple Fitness speichern“ zeigt die Uhr das Training nur,
  solange ihre App offen ist: kein Puls, keine Haptik bei gesenktem Handgelenk.

### 21.12 Typische Fehler bei der Apple Watch

| Symptom | Was tun |
| --- | --- |
| „Cannot find 'WatchPlugin' in scope“ oder „Cannot find 'WatchLink' in scope“ | `WatchLink.swift` oder `WatchPlugin.swift` fehlt im Projekt oder gehört nicht zum Target App. Siehe 21.2. |
| „No such module 'Capacitor'“ in `WatchPlugin.swift` | Die Datei gehört fälschlich zum Uhren-Target oder zu RestWidget. Nur **App** anhaken, siehe 21.2, Punkt 5. |
| „No such module 'Capacitor'“ in einer Datei aus `watch/` | Das darf nicht vorkommen, die Uhren-Dateien nutzen Capacitor nicht. Vermutlich wurde eine Datei aus `ios-src` (ohne `watch`) dem Uhren-Target zugeordnet: dort den Haken entfernen. |
| „Cannot find 'WorkoutManager' in scope“ (oder `PhoneLink`, `RestHaptic`, `WorkoutView`) | Eine der sechs Dateien aus `watch/` fehlt im Uhren-Target. Siehe 21.4, Punkt 6 bis 8. |
| „'main' attribute can only apply to one type“ | Die von Xcode erzeugte `CalisthenicsWatchApp.swift` wurde nicht gelöscht. Siehe 21.4, Punkt 5. |
| Fehler in einer Datei aus `watch/` beim Bauen des Targets App oder RestWidget | Die Datei gehört fälschlich zu diesem Target. Nur das Uhren-Target anhaken. |
| HealthKit lässt sich beim Uhren-Target nicht einschalten, oder Xcode meldet einen Fehler beim Signieren | Mit einer kostenlosen Apple-ID ist HealthKit möglicherweise nicht verfügbar (wie in 17.8, erste Zeile). Dann braucht es das bezahlte Apple Developer Program. Bis dahin das Uhren-Target aus dem Schema nehmen; die App läuft ohne Uhr wie in Abschnitt 19. |
| Die Uhren-App stürzt beim Start eines Trainings ab | Ein Erklärtext fehlt. Siehe 21.6. |
| Die Uhr zeigt „Kein Training aktiv“, obwohl eines läuft | Uhren-App nicht installiert (21.8, Punkt 3), Uhr außer Reichweite oder Bluetooth aus. Am iPhone das Training einmal mit „Zurück“ verlassen und wieder öffnen oder einen Wert ändern: dann schickt es den Stand neu. Hilft das nicht: Xcode-Konsole kopieren und wie in Schritt 15 melden. |
| Die Uhr zeigt das Training, aber keinen Puls („–“ bleibt) | Es läuft kein Workout auf der Uhr: „Trainings in Apple Fitness speichern“ ist aus (19.6), oder der Health-Zugriff an der Uhr wurde abgelehnt (iPhone → Health-App → Profilbild → Apps → Calisthenics → alles einschalten), oder die Uhr sitzt zu locker. |
| Keine Haptik am Pausenende bei gesenktem Handgelenk | „Workout processing“ fehlt (21.5) oder es läuft kein Workout (Zeile darüber). |
| Zwei Workouts für ein Training in der Fitness-App | Fehler in der Abstimmung zwischen Uhr und iPhone. Aufschreiben, was genau gemacht wurde (Uhr erreichbar?), Konsole kopieren und wie in Schritt 15 melden. |
| Nach dem Speichern oder Verwerfen läuft auf der Uhr noch ein Workout | Die Uhr hat keinen „Beenden“-Knopf. Am iPhone das Training speichern oder verwerfen; hilft das nicht, die Uhren-App schließen und wie in Schritt 15 melden. |
| Ein anderer Swift-Fehler in einer der neuen Dateien | Erwartbar, die Dateien sind ungetestet. Fehlertext und Dateiname wie in Schritt 15 in den Chat kopieren. |

## 22. Cardio-Strecke aus Apple Fitness

> **Achtung, ungetestet.** Die Methode `readWorkouts` in
> `native/ios-src/HealthDaysPlugin.swift` wurde ohne Mac geschrieben. Die Datei
> konnte weder kompiliert noch ausprobiert werden. Kompiliert und nachgebessert
> wird erst hier auf dem Mac. Es ist also normal, wenn Xcode beim ersten Versuch
> Fehler zeigt: den Fehlertext wie in Schritt 15 in den Chat kopieren. **Der Pull
> Request dazu wird nicht gemergt, bevor die Testliste in 22.4 geklappt hat.**

Wer den Cardio-Tag für heute abhakt, bekommt das Feld „Strecke (km)“ mit der
heutigen Strecke aus Apple Health vorausgefüllt: Summe aller Läufe, Spaziergänge
und Radfahrten von heute, die nicht von dieser App stammen (z. B. von der Uhr
oder Strava). Eine getippte Zahl wird nie überschrieben. Ohne Zugriff, ohne Daten
oder ohne Plugin bleibt das Feld leer, es erscheint keine Meldung. Es ist nur
Lesen.

**Voraussetzung:** Abschnitt 17 ist erledigt, Apple Health läuft in der App.

### 22.1 Code holen

Im Ordner `kalisthenik-tracker` den Stand holen und neu bauen wie in 17.1
(`git pull`, `cd native`, `npm run sync`), dann in Xcode ▶. Eine neue Datei ist
nicht nötig, `HealthDaysPlugin.swift` ist schon im Projekt.

### 22.2 Erklärtext anpassen

Wer die `Info.plist` schon aus 17.4 hat, muss den Wert von
`NSHealthShareUsageDescription` ersetzen (Neuinstallation nicht nötig):

```
Calisthenics liest Schritte, gegessene und verbrauchte Kalorien, Protein, Kohlenhydrate und Fett sowie Trainings und Strecken aus Apple Health und zeigt sie in der App an.
```

### 22.3 Zugriff neu erlauben

1. In der App: Einstellungen (Zahnrad auf Home) → **Apple Health** → noch einmal
   **Zugriff auf Apple Health erlauben** antippen.
2. Im Blatt von iOS unter **Lesen** „Trainings“, „Gehen + Laufen (Strecke)“ und
   „Radfahren (Strecke)“ einschalten, dann **Erlauben**.

### 22.4 Testliste

1. **Lauf von der Uhr**: heute einen Lauf oder Spaziergang mit der Apple Watch
   (oder einer anderen App, die in Health schreibt) aufzeichnen. Home →
   Cardio-Karte (am Cardio-Tag) öffnen: „Strecke (km)“ zeigt die Strecke, auf
   zwei Stellen gerundet.
2. **Mehrere Trainings**: zwei Trainings am selben Tag → die Summe steht im Feld.
3. **Getippt bleibt**: Wert ins Feld tippen oder löschen, Karte neu öffnen und
   sofort tippen: der getippte Wert bleibt, auch wenn die Strecke später kommt.
4. **Erledigt**: „Erledigt“ speichert die Strecke, auch bei Änderung.
5. **Eigenes Workout zählt nicht**: nur ein in der App gespeichertes Cardio
   (Hochintensives Intervalltraining) → Feld bleibt leer.
6. **Andere Tage**: Training → anderer Tag → Cardio abhaken: Feld bleibt leer.
7. **Zugriff entzogen**: Health-App → Profilbild → **Apps** → **Calisthenics** →
   „Trainings“ ausschalten: Feld bleibt leer, nirgends eine Fehlermeldung.
8. **Flugmodus**: funktioniert auch ohne Netz.

### 22.5 Typische Fehler bei der Cardio-Strecke

| Symptom | Was tun |
| --- | --- |
| Das Feld bleibt leer, obwohl ein Lauf in Health steht | Freigabe fehlt (22.3), oder die Strecke ist kleiner als 0,1 km oder größer als 200 km. Außerdem zählen nur Laufen, Gehen und Radfahren, keine Wanderungen oder Schwimmen. |
| App stürzt ab beim Erlauben | `NSHealthShareUsageDescription` fehlt in der `Info.plist`, siehe 17.4. |
| Ein Swift-Fehler in `HealthDaysPlugin.swift` | Erwartbar, die Datei ist ungetestet. Fehlertext und Dateiname wie in Schritt 15 in den Chat kopieren. |
