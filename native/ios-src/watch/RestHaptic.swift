import Foundation
import WatchKit

// Achtung, ungetestet: ohne Mac geschrieben, nie kompiliert. Kompiliert und nachgebessert wird auf dem Mac
// (native/README.md, Abschnitt 21).
// Nur Uhren-Target (CalisthenicsWatch), nicht App und nicht RestWidget.
// Die eine Haptik am Ende der Pause. Die Workout-Session hält die App auch bei gesenktem Handgelenk am Laufen,
// deshalb reicht ein wartender Task. Ohne laufendes Workout kommt die Haptik nur, solange die App offen ist.
@MainActor
final class RestHaptic {
    private var task: Task<Void, Never>?
    private var endsAt: Date?

    // Neues Pausenende (auch −15/+15) plant neu, nil (Pause vorbei, abgebrochen, kein Training) sagt ab.
    // Derselbe Zeitpunkt noch einmal ändert nichts, so bleibt es bei genau einer Haptik pro Pause.
    func schedule(_ end: Date?) {
        guard end != endsAt else { return }
        task?.cancel()
        task = nil
        endsAt = end
        guard let end else { return }
        let wait = end.timeIntervalSinceNow
        guard wait > 0 else { return }
        task = Task {
            try? await Task.sleep(nanoseconds: UInt64(wait * 1_000_000_000))
            guard !Task.isCancelled else { return }
            WKInterfaceDevice.current().play(.notification)
        }
    }
}
