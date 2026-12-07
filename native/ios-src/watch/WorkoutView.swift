import SwiftUI

// Achtung, ungetestet: ohne Mac geschrieben, nie kompiliert. Kompiliert und nachgebessert wird auf dem Mac
// (native/README.md, Abschnitt 21).
// Nur Uhren-Target (CalisthenicsWatch), nicht App und nicht RestWidget.
// Die eine Ansicht der Uhr. Während des Trainings: Trainingstag, Übung, Satz, Ziel, Puls und Dauer; in der Pause
// groß der Countdown, darunter der nächste Satz. Die Zeiten zählt das System selbst (auch bei gesenktem Handgelenk).
struct WorkoutView: View {
    @EnvironmentObject private var phone: PhoneLink
    @EnvironmentObject private var workout: WorkoutManager
    @State private var confirming = false

    var body: some View {
        if let display = phone.display {
            // Jede Sekunde prüfen, ob die Pause vorbei ist.
            TimelineView(.periodic(from: .now, by: 1)) { context in
                ScrollView {
                    VStack(alignment: .leading, spacing: 6) {
                        Text(display.templateName)
                            .font(.caption)
                            .foregroundStyle(.secondary)
                        if let rest = display.restEndsAt, rest > context.date {
                            resting(display, from: context.date, until: rest)
                        } else {
                            current(display)
                        }
                        vitals(display)
                        if workout.running {
                            endButtons
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
            }
        } else {
            VStack(spacing: 8) {
                Text("Kein Training aktiv")
                    .font(.headline)
                Text("Starte das Training am iPhone.")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                if workout.running {
                    endButtons
                }
            }
            .multilineTextAlignment(.center)
        }
    }

    @ViewBuilder private func current(_ display: WatchDisplay) -> some View {
        if let exercise = display.exercise {
            Text(exercise)
                .font(.title3.weight(.semibold))
                .lineLimit(2)
                .minimumScaleFactor(0.7)
            Text(display.set)
                .font(.title3)
            if !display.target.isEmpty {
                Text(display.target)
                    .font(.title2.weight(.bold))
                    .monospacedDigit()
                    .foregroundStyle(.orange)
            }
        } else {
            Text("Alle Sätze erledigt")
                .font(.title3.weight(.semibold))
        }
    }

    @ViewBuilder private func resting(_ display: WatchDisplay, from now: Date, until end: Date) -> some View {
        Text("Pause")
            .font(.footnote)
            .foregroundStyle(.secondary)
        Text(timerInterval: now...end, countsDown: true)
            .font(.system(size: 46, weight: .bold, design: .rounded))
            .monospacedDigit()
            .foregroundStyle(.orange)
        if let exercise = display.exercise {
            Text(exercise)
                .font(.headline)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
            Text(display.target.isEmpty ? display.set : "\(display.set) · \(display.target)")
                .font(.footnote)
                .foregroundStyle(.secondary)
        } else {
            Text("Alle Sätze erledigt")
                .font(.headline)
        }
    }

    private func vitals(_ display: WatchDisplay) -> some View {
        HStack {
            Label(workout.heartRate.map { String(Int($0.rounded())) } ?? "–", systemImage: "heart.fill")
                .foregroundStyle(.red)
                .accessibilityLabel(workout.heartRate.map { "Puls \(Int($0.rounded()))" } ?? "Puls noch nicht gemessen")
            Spacer()
            // Zählt ab dem Trainingsbeginn: m:ss, ab einer Stunde h:mm:ss.
            Text(display.startedAt, style: .timer)
                .accessibilityLabel("Dauer")
        }
        .font(.title3)
        .monospacedDigit()
        .padding(.top, 4)
    }

    // Sicherheitsnetz, falls das iPhone das Workout nie beendet: speichert nur das Workout der Uhr.
    @ViewBuilder private var endButtons: some View {
        if confirming {
            Text("Workout beenden?")
                .font(.footnote)
            Button("Beenden", role: .destructive) {
                confirming = false
                Task { await workout.finishHere() }
            }
            Button("Abbrechen") {
                confirming = false
            }
        } else {
            Button("Beenden") {
                confirming = true
            }
            .padding(.top, 8)
        }
    }
}
