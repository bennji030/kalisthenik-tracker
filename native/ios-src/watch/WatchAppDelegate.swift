import HealthKit
import WatchKit

// Achtung, ungetestet: ohne Mac geschrieben, nie kompiliert. Kompiliert und nachgebessert wird auf dem Mac
// (native/README.md, Abschnitt 20).
// Nur Uhren-Target (CalisthenicsWatch), nicht App und nicht RestWidget.
// Das iPhone startet die Uhren-App mit HKHealthStore.startWatchApp (FitnessWorkoutPlugin.swift) und übergibt dabei
// die Art des Workouts. Hier beginnt das Workout der Uhr.
final class WatchAppDelegate: NSObject, WKApplicationDelegate {
    func applicationDidFinishLaunching() {
        PhoneLink.shared.activate()
    }

    func handle(_ workoutConfiguration: HKWorkoutConfiguration) {
        Task { @MainActor in
            await WorkoutManager.shared.start(workoutConfiguration)
        }
    }
}
