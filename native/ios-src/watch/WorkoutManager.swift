import Foundation
import HealthKit

// Achtung, ungetestet: ohne Mac geschrieben, nie kompiliert. Kompiliert und nachgebessert wird auf dem Mac
// (native/README.md, Abschnitt 21).
// Nur Uhren-Target (CalisthenicsWatch), nicht App und nicht RestWidget.
// Das Workout der Uhr: HKWorkoutSession + HKLiveWorkoutBuilder für Puls und Ringe. Gestartet vom iPhone
// (WatchAppDelegate.swift), beendet durch die Befehle finish/discard des iPhones (PhoneLink.swift) oder durch
// „Beenden“ an der Uhr. Jeder Wechsel wird dem iPhone gemeldet, damit pro Training nie zwei Workouts entstehen.
@MainActor
final class WorkoutManager: NSObject, ObservableObject {
    static let shared = WorkoutManager()

    @Published private(set) var running = false
    // Schläge pro Minute, nil bis zum ersten Messwert.
    @Published private(set) var heartRate: Double?

    private let store = HKHealthStore()
    private var session: HKWorkoutSession?
    private var builder: HKLiveWorkoutBuilder?
    // Startzeit des Trainings auf dem iPhone in ms: der Schlüssel, über den beide Seiten dasselbe Training meinen.
    private var trainingStart: Double?
    // Die Startzeit stammt nur aus der Anzeige; der Befehl start darf sie noch ersetzen.
    private var adopted = false

    func start(_ configuration: HKWorkoutConfiguration) async {
        // Läuft schon ein Workout, bleibt es das eine.
        guard session == nil, HKHealthStore.isHealthDataAvailable() else { return }
        do {
            let share: Set<HKSampleType> = [HKObjectType.workoutType(), HKQuantityType(.activeEnergyBurned)]
            let read: Set<HKObjectType> = [HKQuantityType(.heartRate), HKQuantityType(.activeEnergyBurned)]
            try await store.requestAuthorization(toShare: share, read: read)
            guard session == nil else { return }
            let session = try HKWorkoutSession(healthStore: store, configuration: configuration)
            let builder = session.associatedWorkoutBuilder()
            builder.dataSource = HKLiveWorkoutDataSource(healthStore: store, workoutConfiguration: configuration)
            session.delegate = self
            builder.delegate = self
            self.session = session
            self.builder = builder
            let now = Date()
            session.startActivity(with: now)
            // Objective-C-Name: beginCollection(withStart:completion:).
            try await builder.beginCollection(at: now)
            guard self.session === session else { return }
            running = true
            report("running")
        } catch {
            clear()
            trainingStart = nil
        }
    }

    // Befehl start vom iPhone. Ein laufendes Workout eines anderen Trainings behält seine Startzeit.
    func begin(_ trainingStart: Double) {
        if self.trainingStart != nil, session != nil, !adopted { return }
        set(trainingStart, adopted: false)
    }

    // Die Anzeige nennt die Startzeit auch; sie zählt nur, wenn der Befehl start noch nicht da war.
    func adopt(_ trainingStart: Double) {
        guard self.trainingStart == nil, session != nil else { return }
        set(trainingStart, adopted: true)
    }

    private func set(_ trainingStart: Double, adopted: Bool) {
        self.trainingStart = trainingStart
        self.adopted = adopted
        if running {
            report("running")
        }
    }

    // Befehl finish vom iPhone. phoneSaved: das iPhone hat schon gespeichert, also hier verwerfen.
    func finish(trainingStart: Double, end: Date, kcal: Double, phoneSaved: Bool) async {
        guard same(trainingStart) else { return }
        guard session != nil else {
            // Kein Workout zu diesem Training (Start fehlgeschlagen): die Startzeit ist erledigt.
            self.trainingStart = nil
            return
        }
        if phoneSaved {
            discard(trainingStart: trainingStart)
        } else {
            await save(end: end, kcal: kcal)
        }
    }

    // „Beenden“ an der Uhr: speichert das Workout bis jetzt. Das Training in der App bleibt offen.
    func finishHere() async {
        guard session != nil else { return }
        await save(end: Date(), kcal: 0)
    }

    // Befehl discard vom iPhone (ohne Startzeit: das laufende Workout).
    func discard(trainingStart: Double?) {
        if let trainingStart, !same(trainingStart) { return }
        guard let session, let builder else {
            self.trainingStart = nil
            return
        }
        clear()
        session.end()
        builder.discardWorkout()
        report("discarded")
    }

    private func save(end: Date, kcal: Double) async {
        guard let session, let builder else { return }
        clear()
        let start = builder.startDate ?? end
        let end = end > start ? end : Date()
        do {
            session.stopActivity(with: end)
            try await addEnergy(to: builder, kcal: kcal, start: start, end: end)
            try await builder.endCollection(at: end)
            _ = try await builder.finishWorkout()
            session.end()
            report("saved")
        } catch {
            session.end()
            builder.discardWorkout()
            report("discarded")
        }
    }

    private func same(_ other: Double) -> Bool {
        guard let trainingStart else { return false }
        return abs(trainingStart - other) < 1
    }

    // Die Startzeit bleibt stehen, damit die Meldung danach noch zu diesem Training gehört.
    private func clear() {
        session = nil
        builder = nil
        running = false
        heartRate = nil
    }

    private func report(_ workout: String) {
        guard let trainingStart else { return }
        PhoneLink.shared.report(trainingStart: trainingStart, workout: workout)
        if workout != "running" {
            self.trainingStart = nil
        }
    }
}

extension WorkoutManager: HKWorkoutSessionDelegate {
    nonisolated func workoutSession(
        _ workoutSession: HKWorkoutSession, didChangeTo toState: HKWorkoutSessionState,
        from fromState: HKWorkoutSessionState, date: Date
    ) {}

    nonisolated func workoutSession(_ workoutSession: HKWorkoutSession, didFailWithError error: Error) {
        Task { @MainActor in
            guard self.session === workoutSession else { return }
            self.discard(trainingStart: nil)
        }
    }
}

extension WorkoutManager: HKLiveWorkoutBuilderDelegate {
    nonisolated func workoutBuilderDidCollectEvent(_ workoutBuilder: HKLiveWorkoutBuilder) {}

    nonisolated func workoutBuilder(_ workoutBuilder: HKLiveWorkoutBuilder, didCollectDataOf collectedTypes: Set<HKSampleType>) {
        let type = HKQuantityType(.heartRate)
        guard collectedTypes.contains(type) else { return }
        let unit = HKUnit.count().unitDivided(by: .minute())
        guard let bpm = workoutBuilder.statistics(for: type)?.mostRecentQuantity()?.doubleValue(for: unit) else { return }
        Task { @MainActor in
            guard self.builder === workoutBuilder else { return }
            self.heartRate = bpm
        }
    }
}

// Die Schätzung des iPhones kommt nur dazu, wenn die Uhr selbst keine Aktivenergie gemessen hat (nie doppelt zählen);
// dieselbe Regel wie addEnergy in FitnessWorkoutPlugin.swift.
private func addEnergy(to builder: HKWorkoutBuilder, kcal: Double, start: Date, end: Date) async throws {
    guard kcal > 0 else { return }
    let type = HKQuantityType(.activeEnergyBurned)
    let own = builder.statistics(for: type)?.sumQuantity()?.doubleValue(for: .kilocalorie()) ?? 0
    guard own <= 0 else { return }
    let quantity = HKQuantity(unit: .kilocalorie(), doubleValue: kcal)
    try await builder.addSamples([HKQuantitySample(type: type, quantity: quantity, start: start, end: end)])
}
