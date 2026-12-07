import Capacitor
import Foundation
import HealthKit

// Achtung, ungetestet: ohne Mac geschrieben, nie kompiliert. Kompiliert und nachgebessert wird auf dem Mac
// (native/README.md, Abschnitt 19).
// Nur App-Target. Von src/native.ts als Plugin "FitnessWorkout" aufgerufen.
// Schreibt Trainings als Workout in Apple Health (Fitness-App, Ringe): das Workout selbst und eine Aktivenergie.
// Gelesen wird hier nichts. Ab iOS 26 läuft während des Trainings eine echte Workout-Session
// (HKWorkoutSession + HKLiveWorkoutBuilder), darunter wird das Workout erst beim Speichern angelegt (HKWorkoutBuilder).
// Apple Watch (ungetestet, Abschnitt 21): Ist eine Uhr mit der Uhren-App gekoppelt, führt sie das Krafttraining als
// Workout (Puls, Ringe) und das iPhone keins. Pro Training entsteht nie mehr als ein Workout: das iPhone speichert
// nur, wenn die Uhr ihr Workout für dieses Training (trainingStart = start in ms) nicht bestätigt hat, und sagt ihr
// das mit phoneSaved.
@objc(FitnessWorkoutPlugin)
public class FitnessWorkoutPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "FitnessWorkoutPlugin"
    public let jsName = "FitnessWorkout"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "requestAuthorization", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "finish", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "discard", returnType: CAPPluginReturnPromise)
    ]

    private let store = HKHealthStore()
    private let live = LiveHolder()
    private let watch = WatchHolder()

    @objc func requestAuthorization(_ call: CAPPluginCall) {
        guard HKHealthStore.isHealthDataAvailable() else {
            call.reject(unavailable)
            return
        }
        let store = self.store
        let reply = Reply(call: call)
        Task {
            do {
                let share: Set<HKSampleType> = [HKObjectType.workoutType(), HKQuantityType(.activeEnergyBurned)]
                try await store.requestAuthorization(toShare: share, read: [])
                await reply.resolve()
            } catch {
                await reply.reject(error.localizedDescription)
            }
        }
    }

    // { activity, start }: start in Millisekunden seit 1970. Unter iOS 26 passiert hier nichts, gespeichert wird in finish.
    @objc func start(_ call: CAPPluginCall) {
        guard let type = activityType(call), let start = date(call, "start"), allowed(call) else { return }
        let startMs = call.getDouble("start") ?? 0
        let store = self.store
        let live = self.live
        let watch = self.watch
        let reply = Reply(call: call)
        Task { @MainActor in
            discardLive(live)
            watch.value = nil
            // Krafttraining mit Uhr: die Uhren-App starten, sie führt das Workout. Klappt das nicht, weiter wie ohne Uhr.
            if type == .traditionalStrengthTraining, WatchLink.shared.usable {
                do {
                    // Objective-C-Name: startWatchApp(with:completion:).
                    try await store.startWatchApp(toHandle: workoutConfiguration(type))
                    WatchLink.shared.sendCommand(["command": "start", "trainingStart": startMs])
                    watch.value = startMs
                    reply.resolve()
                    return
                } catch {
                    // Uhr nicht erreichbar oder App nicht startbar.
                }
            }
            guard #available(iOS 26.0, *) else {
                reply.resolve()
                return
            }
            do {
                let configuration = workoutConfiguration(type)
                let session = try HKWorkoutSession(healthStore: store, configuration: configuration)
                let builder = session.associatedWorkoutBuilder()
                builder.dataSource = HKLiveWorkoutDataSource(healthStore: store, workoutConfiguration: configuration)
                session.startActivity(with: start)
                // Objective-C-Name: beginCollection(withStart:completion:).
                try await builder.beginCollection(at: start)
                live.value = LiveWorkout(type: type, session: session, builder: builder)
                reply.resolve()
            } catch {
                reply.reject(error.localizedDescription)
            }
        }
    }

    // { activity, start, end, kcal }: beendet das laufende Workout oder legt es im Nachhinein an.
    @objc func finish(_ call: CAPPluginCall) {
        guard let type = activityType(call), let start = date(call, "start"), let end = date(call, "end"), allowed(call) else { return }
        guard end > start else {
            call.reject("end muss nach start liegen")
            return
        }
        let kcal = call.getDouble("kcal") ?? 0
        let startMs = call.getDouble("start") ?? 0
        let endMs = call.getDouble("end") ?? 0
        let store = self.store
        let live = self.live
        let watch = self.watch
        let reply = Reply(call: call)
        Task { @MainActor in
            let route = type == .traditionalStrengthTraining ? watchRoute(startMs, launched: watch.value) : .none
            if route != .none {
                watch.value = nil
            }
            let command = { (phoneSaved: Bool) -> [String: Any] in
                ["command": "finish", "trainingStart": startMs, "end": endMs, "kcal": kcal, "phoneSaved": phoneSaved]
            }
            do {
                switch route {
                case .saved:
                    // Die Uhr hat schon gespeichert (die Uhr beendet nie selbst; nur zur Sicherheit).
                    discardLive(live)
                case .running:
                    discardLive(live)
                    WatchLink.shared.sendCommand(command(false))
                case .unconfirmed:
                    // Die Uhr wurde gestartet, hat ihr Workout aber nie bestätigt: das iPhone speichert, die Uhr verwirft.
                    do {
                        try await save(type, start: start, end: end, kcal: kcal, store: store, live: live)
                        WatchLink.shared.sendCommand(command(true))
                    } catch {
                        WatchLink.shared.sendCommand(command(false))
                        throw error
                    }
                case .none:
                    try await save(type, start: start, end: end, kcal: kcal, store: store, live: live)
                }
                reply.resolve()
            } catch {
                reply.reject(error.localizedDescription)
            }
        }
    }

    @objc func discard(_ call: CAPPluginCall) {
        let live = self.live
        let watch = self.watch
        let reply = Reply(call: call)
        Task { @MainActor in
            discardLive(live)
            // Führt die Uhr ein Workout, verwirft sie es.
            let status = WatchLink.shared.status
            if let trainingStart = watch.value ?? (status?.workout == "running" ? status?.trainingStart : nil) {
                WatchLink.shared.sendCommand(["command": "discard", "trainingStart": trainingStart])
            }
            watch.value = nil
            reply.resolve()
        }
    }

    // Ohne Schreibfreigabe für Workouts wird abgelehnt; den Text erkennt src/fitness.ts (FITNESS_ERRORS.permission).
    private func allowed(_ call: CAPPluginCall) -> Bool {
        guard HKHealthStore.isHealthDataAvailable() else {
            call.reject(unavailable)
            return false
        }
        guard store.authorizationStatus(for: HKObjectType.workoutType()) == .sharingAuthorized else {
            call.reject(noPermission)
            return false
        }
        return true
    }

    private func activityType(_ call: CAPPluginCall) -> HKWorkoutActivityType? {
        switch call.getString("activity") {
        case "traditionalStrengthTraining": return .traditionalStrengthTraining
        case "highIntensityIntervalTraining": return .highIntensityIntervalTraining
        default:
            call.reject("activity fehlt oder ist unbekannt")
            return nil
        }
    }

    // Zeitpunkte kommen als Millisekunden seit 1970; ohne den Wert wird der Aufruf abgelehnt.
    private func date(_ call: CAPPluginCall, _ key: String) -> Date? {
        guard let ms = call.getDouble(key) else {
            call.reject("\(key) fehlt")
            return nil
        }
        return Date(timeIntervalSince1970: ms / 1000)
    }
}

private let unavailable = "Apple Health ist auf diesem Gerät nicht verfügbar"
private let noPermission = "Kein Zugriff zum Speichern in Apple Fitness"

// Das laufende Workout. session und builder sind als Any abgelegt, weil HKWorkoutSession auf dem iPhone und
// HKLiveWorkoutBuilder erst ab iOS 26 nutzbar sind und gespeicherte Eigenschaften kein @available tragen können.
private struct LiveWorkout {
    let type: HKWorkoutActivityType
    let session: Any
    let builder: Any
}

// Wird nur auf dem Main Actor gelesen und geschrieben.
private final class LiveHolder: @unchecked Sendable {
    @MainActor var value: LiveWorkout?
}

// Startzeit (ms) des Trainings, für das in diesem App-Lauf die Uhren-App gestartet wurde. Nur auf dem Main Actor.
private final class WatchHolder: @unchecked Sendable {
    @MainActor var value: Double?
}

// Wer das Workout dieses Trainings führt. saved/running: die Uhr hat es für genau dieses Training gemeldet.
// unconfirmed: die Uhren-App wurde gestartet, eine Bestätigung kam nie an. none: keine Uhr beteiligt.
private enum WatchRoute {
    case none, running, saved, unconfirmed
}

private func sameTraining(_ a: Double, _ b: Double) -> Bool {
    abs(a - b) < 1
}

@MainActor private func watchRoute(_ trainingStart: Double, launched: Double?) -> WatchRoute {
    if let status = WatchLink.shared.status, sameTraining(status.trainingStart, trainingStart) {
        if status.workout == "saved" { return .saved }
        if status.workout == "running" { return .running }
    }
    if let launched, sameTraining(launched, trainingStart) { return .unconfirmed }
    return .none
}

// Speichert das Workout auf dem iPhone: beendet die laufende Session oder legt es im Nachhinein an.
@MainActor private func save(
    _ type: HKWorkoutActivityType, start: Date, end: Date, kcal: Double, store: HKHealthStore, live: LiveHolder
) async throws {
    if #available(iOS 26.0, *), let held = live.value, held.type == type,
       let session = held.session as? HKWorkoutSession, let builder = held.builder as? HKLiveWorkoutBuilder {
        live.value = nil
        session.stopActivity(with: end)
        try await addEnergy(to: builder, kcal: kcal, start: start, end: end)
        try await builder.endCollection(at: end)
        _ = try await builder.finishWorkout()
        session.end()
    } else {
        // Ein laufendes Workout einer anderen Art (Cardio während eines Krafttrainings) bleibt unberührt.
        let builder = HKWorkoutBuilder(healthStore: store, configuration: workoutConfiguration(type), device: .local())
        try await builder.beginCollection(at: start)
        try await addEnergy(to: builder, kcal: kcal, start: start, end: end)
        try await builder.endCollection(at: end)
        _ = try await builder.finishWorkout()
    }
}

private func workoutConfiguration(_ type: HKWorkoutActivityType) -> HKWorkoutConfiguration {
    let configuration = HKWorkoutConfiguration()
    configuration.activityType = type
    configuration.locationType = .indoor
    return configuration
}

// Beendet ein noch gehaltenes Workout, ohne es zu speichern.
@MainActor private func discardLive(_ live: LiveHolder) {
    guard let held = live.value else { return }
    live.value = nil
    if #available(iOS 26.0, *) {
        (held.session as? HKWorkoutSession)?.end()
        (held.builder as? HKLiveWorkoutBuilder)?.discardWorkout()
    }
}

// Die Schätzung der App kommt nur dazu, wenn der Builder selbst keine Aktivenergie gesammelt hat (nie doppelt zählen).
private func addEnergy(to builder: HKWorkoutBuilder, kcal: Double, start: Date, end: Date) async throws {
    guard kcal > 0 else { return }
    let type = HKQuantityType(.activeEnergyBurned)
    let own = builder.statistics(for: type)?.sumQuantity()?.doubleValue(for: .kilocalorie()) ?? 0
    guard own <= 0 else { return }
    let quantity = HKQuantity(unit: .kilocalorie(), doubleValue: kcal)
    try await builder.addSamples([HKQuantitySample(type: type, quantity: quantity, start: start, end: end)])
}

// CAPPluginCall ist nicht Sendable. Die Hülle reicht den Aufruf in den Task und antwortet nur auf dem Main Actor
// (wie in RestActivityPlugin.swift).
private struct Reply: @unchecked Sendable {
    let call: CAPPluginCall

    @MainActor func resolve() {
        call.resolve()
    }

    @MainActor func reject(_ message: String) {
        call.reject(message)
    }
}
