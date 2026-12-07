import Capacitor
import Foundation
import HealthKit

// Achtung, ungetestet: ohne Mac geschrieben, nie kompiliert. Kompiliert und nachgebessert wird auf dem Mac
// (native/README.md, Abschnitt 17).
// Nur App-Target. Von src/native.ts als Plugin "HealthDays" aufgerufen.
// Liest nur (geschrieben wird in FitnessWorkoutPlugin.swift): Schritte, gegessene Kalorien, Protein, Kohlenhydrate, Fett, Aktiv- und
// Ruheenergie als Tagessummen. Aktiv- und Ruheenergie gehen getrennt zurück, addiert wird in src/healthKit.ts.
// readWorkouts liefert die Trainings eines Tages mit Strecke (Abschnitt 22 der README).
@objc(HealthDaysPlugin)
public class HealthDaysPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "HealthDaysPlugin"
    public let jsName = "HealthDays"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "requestAuthorization", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "readDays", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "readWorkouts", returnType: CAPPluginReturnPromise)
    ]

    private let store = HKHealthStore()

    @objc func requestAuthorization(_ call: CAPPluginCall) {
        guard HKHealthStore.isHealthDataAvailable() else {
            call.reject(unavailable)
            return
        }
        let store = self.store
        let reply = Reply(call: call)
        Task {
            do {
                var types = Set(Metric.allCases.map { $0.type as HKObjectType })
                types.insert(HKObjectType.workoutType())
                types.insert(HKQuantityType(.distanceWalkingRunning))
                types.insert(HKQuantityType(.distanceCycling))
                try await store.requestAuthorization(toShare: [], read: types)
                await reply.resolve([:])
            } catch {
                await reply.reject(error.localizedDescription)
            }
        }
    }

    // since: "YYYY-MM-DD" (lokaler Tag). Antwort: { days: [{ date, steps?, kcal?, proteinG?, carbsG?, fatG?, activeKcal?, basalKcal? }] }.
    @objc func readDays(_ call: CAPPluginCall) {
        guard HKHealthStore.isHealthDataAvailable() else {
            call.reject(unavailable)
            return
        }
        guard let text = call.getString("since"), text.count == 10, let since = dayFormatter().date(from: text) else {
            call.reject("since fehlt oder ist kein Datum (JJJJ-MM-TT)")
            return
        }
        let start = Calendar.current.startOfDay(for: since)
        let end = Date()
        guard start <= end else {
            call.resolve(["days": [[String: Any]]()])
            return
        }
        let store = self.store
        let reply = Reply(call: call)
        Task {
            do {
                var byDate: [String: [String: Any]] = [:]
                for metric in Metric.allCases {
                    let sums = try await dailySums(store: store, metric: metric, start: start, end: end)
                    for (date, value) in sums {
                        var day = byDate[date] ?? ["date": date]
                        day[metric.rawValue] = value
                        byDate[date] = day
                    }
                }
                let days: [[String: Any]] = byDate.keys.sorted().compactMap { byDate[$0] }
                await reply.resolve(["days": days])
            } catch {
                await reply.reject(error.localizedDescription)
            }
        }
    }

    // date: "YYYY-MM-DD" (lokaler Tag). Antwort: { workouts: [{ activity, meters?, own }] }, activity = running|walking|cycling|other,
    // own = true, wenn das Training von dieser App stammt.
    @objc func readWorkouts(_ call: CAPPluginCall) {
        guard HKHealthStore.isHealthDataAvailable() else {
            call.reject(unavailable)
            return
        }
        guard let text = call.getString("date"), text.count == 10, let day = dayFormatter().date(from: text) else {
            call.reject("date fehlt oder ist kein Datum (JJJJ-MM-TT)")
            return
        }
        let calendar = Calendar.current
        let start = calendar.startOfDay(for: day)
        guard let end = calendar.date(byAdding: .day, value: 1, to: start) else {
            call.reject("date ist kein gültiger Tag")
            return
        }
        let store = self.store
        let reply = Reply(call: call)
        Task {
            do {
                let workouts = try await dayWorkouts(store: store, start: start, end: end)
                await reply.resolve(["workouts": workouts])
            } catch {
                await reply.reject(error.localizedDescription)
            }
        }
    }
}

private let unavailable = "Apple Health ist auf diesem Gerät nicht verfügbar"

// Der rawValue ist der Schlüssel in der Antwort an die App.
private enum Metric: String, CaseIterable {
    case steps, kcal, proteinG, carbsG, fatG, activeKcal, basalKcal

    var type: HKQuantityType {
        switch self {
        case .steps: return HKQuantityType(.stepCount)
        case .kcal: return HKQuantityType(.dietaryEnergyConsumed)
        case .proteinG: return HKQuantityType(.dietaryProtein)
        case .carbsG: return HKQuantityType(.dietaryCarbohydrates)
        case .fatG: return HKQuantityType(.dietaryFatTotal)
        case .activeKcal: return HKQuantityType(.activeEnergyBurned)
        case .basalKcal: return HKQuantityType(.basalEnergyBurned)
        }
    }

    var unit: HKUnit {
        switch self {
        case .steps: return HKUnit.count()
        case .proteinG, .carbsG, .fatG: return HKUnit.gram()
        case .kcal, .activeKcal, .basalKcal: return HKUnit.kilocalorie()
        }
    }
}

// "yyyy-MM-dd" in der lokalen Zeitzone, unabhängig von Sprache und Kalender des iPhones.
private func dayFormatter() -> DateFormatter {
    let formatter = DateFormatter()
    formatter.locale = Locale(identifier: "en_US_POSIX")
    formatter.calendar = Calendar(identifier: .gregorian)
    formatter.timeZone = TimeZone.current
    formatter.dateFormat = "yyyy-MM-dd"
    formatter.isLenient = false
    return formatter
}

// Tagessummen eines Typs ab start (lokale Mitternacht), Schlüssel = lokaler Tag; Tage ohne Wert fehlen.
// Die Statistik von HealthKit zählt Schritte von iPhone und Uhr nicht doppelt.
private func dailySums(store: HKHealthStore, metric: Metric, start: Date, end: Date) async throws -> [String: Double] {
    try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<[String: Double], Error>) in
        let query = HKStatisticsCollectionQuery(
            quantityType: metric.type,
            quantitySamplePredicate: HKQuery.predicateForSamples(withStart: start, end: end, options: .strictStartDate),
            options: .cumulativeSum,
            anchorDate: start,
            intervalComponents: DateComponents(day: 1)
        )
        // Nur das erste Ergebnis, kein Update-Handler: der Handler läuft genau einmal.
        query.initialResultsHandler = { _, collection, error in
            if let error {
                // "Keine Daten" ist kein Fehler: dann gibt es für diesen Typ einfach keine Werte.
                if (error as? HKError)?.code == .errorNoData {
                    continuation.resume(returning: [:])
                } else {
                    continuation.resume(throwing: error)
                }
                return
            }
            guard let collection else {
                continuation.resume(returning: [:])
                return
            }
            let formatter = dayFormatter()
            let unit = metric.unit
            var sums: [String: Double] = [:]
            // Eine einfache Schleife statt enumerateStatistics: kein Block, der sums von außen verändert.
            for statistics in collection.statistics() {
                if let sum = statistics.sumQuantity() {
                    sums[formatter.string(from: statistics.startDate)] = sum.doubleValue(for: unit)
                }
            }
            continuation.resume(returning: sums)
        }
        store.execute(query)
    }
}

// Trainings, die in [start, end) beginnen. "Keine Daten" ergibt eine leere Liste.
private func dayWorkouts(store: HKHealthStore, start: Date, end: Date) async throws -> [[String: Any]] {
    try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<[[String: Any]], Error>) in
        let query = HKSampleQuery(
            sampleType: HKObjectType.workoutType(),
            predicate: HKQuery.predicateForSamples(withStart: start, end: end, options: .strictStartDate),
            limit: HKObjectQueryNoLimit,
            sortDescriptors: nil
        ) { _, samples, error in
            if let error {
                if (error as? HKError)?.code == .errorNoData {
                    continuation.resume(returning: [])
                } else {
                    continuation.resume(throwing: error)
                }
                return
            }
            let ownId = Bundle.main.bundleIdentifier
            var result: [[String: Any]] = []
            for case let workout as HKWorkout in samples ?? [] {
                var entry: [String: Any] = [:]
                var distanceType: HKQuantityType?
                switch workout.workoutActivityType {
                case .running:
                    entry["activity"] = "running"
                    distanceType = HKQuantityType(.distanceWalkingRunning)
                case .walking:
                    entry["activity"] = "walking"
                    distanceType = HKQuantityType(.distanceWalkingRunning)
                case .cycling:
                    entry["activity"] = "cycling"
                    distanceType = HKQuantityType(.distanceCycling)
                default:
                    entry["activity"] = "other"
                }
                if let type = distanceType {
                    let fromStatistics = workout.statistics(for: type)?.sumQuantity()?.doubleValue(for: .meter())
                    let fromTotal = workout.totalDistance?.doubleValue(for: .meter())
                    if let meters = fromStatistics ?? fromTotal, meters >= 0 {
                        entry["meters"] = meters
                    }
                }
                entry["own"] = workout.sourceRevision.source.bundleIdentifier == ownId
                result.append(entry)
            }
            continuation.resume(returning: result)
        }
        store.execute(query)
    }
}

// CAPPluginCall ist nicht Sendable. Die Hülle reicht den Aufruf in den Task und antwortet nur auf dem Main Actor
// (wie in RestActivityPlugin.swift).
private struct Reply: @unchecked Sendable {
    let call: CAPPluginCall

    @MainActor func resolve(_ data: [String: Any]) {
        call.resolve(data)
    }

    @MainActor func reject(_ message: String) {
        call.reject(message)
    }
}
