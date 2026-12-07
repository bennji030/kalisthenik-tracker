import Combine
import Foundation
import WatchConnectivity

// Achtung, ungetestet: ohne Mac geschrieben, nie kompiliert. Kompiliert und nachgebessert wird auf dem Mac
// (native/README.md, Abschnitt 21).
// Nur Uhren-Target (CalisthenicsWatch), nicht App und nicht RestWidget.
// Verbindung zum iPhone (WatchConnectivity). Empfängt die Anzeige (WatchPlugin.swift) und die Befehle start, finish,
// discard (FitnessWorkoutPlugin.swift) und meldet zurück, zu welchem Training die Uhr ein Workout führt.
// Nachrichten kommen auf drei Wegen an (sofort, in der Warteschlange, als letzter Stand) und werden gleich behandelt.

// Was die Uhr anzeigt; nil = kein Training aktiv.
struct WatchDisplay: Equatable, Sendable {
    let templateName: String
    let exercise: String? // nil = alle Sätze erledigt
    let set: String
    let target: String
    let startedAt: Date
    let restEndsAt: Date?
}

private enum PhoneMessage: Sendable {
    case state(WatchDisplay?, trainingStart: Double?, sentAt: Double)
    case start(trainingStart: Double)
    case finish(trainingStart: Double, end: Date, kcal: Double, phoneSaved: Bool)
    case discard(trainingStart: Double?)

    // Zeiten kommen als Millisekunden seit 1970.
    static func parse(_ message: [String: Any]) -> PhoneMessage? {
        let ms = { (key: String) -> Double? in (message[key] as? NSNumber)?.doubleValue }
        let date = { (key: String) -> Date? in ms(key).map { Date(timeIntervalSince1970: $0 / 1000) } }
        if let command = message["command"] as? String {
            switch command {
            case "start":
                guard let trainingStart = ms("trainingStart") else { return nil }
                return .start(trainingStart: trainingStart)
            case "finish":
                guard let trainingStart = ms("trainingStart"), let end = date("end") else { return nil }
                return .finish(
                    trainingStart: trainingStart, end: end, kcal: ms("kcal") ?? 0,
                    phoneSaved: message["phoneSaved"] as? Bool ?? false
                )
            case "discard":
                return .discard(trainingStart: ms("trainingStart"))
            default:
                return nil
            }
        }
        guard let active = message["active"] as? Bool else { return nil }
        let sentAt = ms("sentAt") ?? 0
        guard active, let startedAt = date("startedAt") else {
            return .state(nil, trainingStart: nil, sentAt: sentAt)
        }
        let display = WatchDisplay(
            templateName: message["templateName"] as? String ?? "",
            exercise: message["exercise"] as? String,
            set: message["set"] as? String ?? "",
            target: message["target"] as? String ?? "",
            startedAt: startedAt,
            restEndsAt: date("restEndsAt")
        )
        return .state(display, trainingStart: ms("startedAt"), sentAt: sentAt)
    }
}

final class PhoneLink: NSObject, ObservableObject, WCSessionDelegate, @unchecked Sendable {
    static let shared = PhoneLink()

    @MainActor @Published private(set) var display: WatchDisplay?
    @MainActor private var lastSentAt: Double = 0
    @MainActor private var pendingStatus: [String: Any]?
    @MainActor private let haptic = RestHaptic()

    func activate() {
        guard WCSession.isSupported(), WCSession.default.delegate == nil else { return }
        WCSession.default.delegate = self
        WCSession.default.activate()
    }

    // Meldet dem iPhone den Stand des Workouts: workout = "running" | "saved" | "discarded".
    // Der Application Context bleibt auf dem iPhone liegen, auch wenn die App dort gerade nicht läuft.
    @MainActor func report(trainingStart: Double, workout: String) {
        let status: [String: Any] = ["trainingStart": trainingStart, "workout": workout]
        guard WCSession.default.activationState == .activated else {
            pendingStatus = status
            return
        }
        try? WCSession.default.updateApplicationContext(status)
    }

    @MainActor private func handle(_ message: PhoneMessage) {
        switch message {
        case let .state(display, trainingStart, sentAt):
            // Der Application Context kann nach einer neueren Nachricht ankommen.
            guard sentAt >= lastSentAt else { return }
            lastSentAt = sentAt
            self.display = display
            let rest = display?.restEndsAt
            haptic.schedule(rest.map { $0 > Date() } == true ? rest : nil)
            if let trainingStart {
                WorkoutManager.shared.adopt(trainingStart)
            }
        case let .start(trainingStart):
            WorkoutManager.shared.begin(trainingStart)
        case let .finish(trainingStart, end, kcal, phoneSaved):
            Task {
                await WorkoutManager.shared.finish(trainingStart: trainingStart, end: end, kcal: kcal, phoneSaved: phoneSaved)
            }
        case let .discard(trainingStart):
            WorkoutManager.shared.discard(trainingStart: trainingStart)
        }
    }

    private func receive(_ message: [String: Any]) {
        guard let parsed = PhoneMessage.parse(message) else { return }
        Task { @MainActor in
            self.handle(parsed)
        }
    }

    func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {
        guard activationState == .activated else { return }
        // Letzter Stand vom iPhone, falls die App gerade erst gestartet wurde.
        receive(session.receivedApplicationContext)
        Task { @MainActor in
            guard let status = self.pendingStatus else { return }
            self.pendingStatus = nil
            try? WCSession.default.updateApplicationContext(status)
        }
    }

    func session(_ session: WCSession, didReceiveMessage message: [String: Any]) {
        receive(message)
    }

    func session(_ session: WCSession, didReceiveUserInfo userInfo: [String: Any] = [:]) {
        receive(userInfo)
    }

    func session(_ session: WCSession, didReceiveApplicationContext applicationContext: [String: Any]) {
        receive(applicationContext)
    }
}
