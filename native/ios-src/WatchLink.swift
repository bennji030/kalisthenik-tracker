import Foundation
import WatchConnectivity

// Achtung, ungetestet: ohne Mac geschrieben, nie kompiliert. Kompiliert und nachgebessert wird auf dem Mac
// (native/README.md, Abschnitt 20).
// Nur App-Target. Die eine Verbindung zur Apple Watch (WatchConnectivity), genutzt von WatchPlugin.swift (Anzeige)
// und FitnessWorkoutPlugin.swift (wer das Workout führt). Ohne gekoppelte Uhr mit installierter Uhren-App passiert
// hier nichts.
final class WatchLink: NSObject, WCSessionDelegate, @unchecked Sendable {
    static let shared = WatchLink()

    // Letzter Stand der Uhr: zu welchem Training (Startzeit in ms) sie ein Workout führt oder geführt hat.
    struct Status {
        let trainingStart: Double
        let workout: String // "running" | "saved" | "discarded"
    }

    private let lock = NSLock()
    // Anzeige, die vor dem Ende der Aktivierung kam; geht danach raus.
    private var pending: [String: Any]?

    private var session: WCSession? {
        WCSession.isSupported() ? WCSession.default : nil
    }

    // Einmal beim Anmelden der Plugins (MainViewController.swift).
    func activate() {
        guard let session, session.delegate == nil else { return }
        session.delegate = self
        session.activate()
    }

    var usable: Bool {
        guard let session, session.activationState == .activated else { return false }
        return session.isPaired && session.isWatchAppInstalled
    }

    // Anzeige: der Application Context hält immer den letzten Stand (auch wenn die Uhr gerade nicht erreichbar ist),
    // die Nachricht bringt ihn sofort auf die Uhr.
    func sendState(_ state: [String: Any]) {
        guard let session else { return }
        guard session.activationState == .activated else {
            lock.lock()
            pending = state
            lock.unlock()
            return
        }
        guard usable else { return }
        try? session.updateApplicationContext(state)
        if session.isReachable {
            session.sendMessage(state, replyHandler: nil, errorHandler: nil)
        }
    }

    // Befehl (start, finish, discard): sofort, wenn die Uhr erreichbar ist, sonst in der Warteschlange von iOS.
    func sendCommand(_ command: [String: Any]) {
        guard usable, let session else { return }
        if session.isReachable {
            session.sendMessage(command, replyHandler: nil) { _ in
                session.transferUserInfo(command)
            }
        } else {
            session.transferUserInfo(command)
        }
    }

    // iOS merkt sich den letzten Application Context der Uhr auch über einen Neustart der App.
    var status: Status? {
        guard usable, let context = session?.receivedApplicationContext,
              let trainingStart = context["trainingStart"] as? Double,
              let workout = context["workout"] as? String else { return nil }
        return Status(trainingStart: trainingStart, workout: workout)
    }

    func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {
        guard activationState == .activated else { return }
        lock.lock()
        let state = pending
        pending = nil
        lock.unlock()
        if let state {
            sendState(state)
        }
    }

    func sessionDidBecomeInactive(_ session: WCSession) {}

    // Nach dem Wechsel auf eine andere Uhr neu aktivieren.
    func sessionDidDeactivate(_ session: WCSession) {
        session.activate()
    }
}
