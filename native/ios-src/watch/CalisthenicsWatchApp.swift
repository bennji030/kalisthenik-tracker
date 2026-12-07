import SwiftUI

// Achtung, ungetestet: ohne Mac geschrieben, nie kompiliert. Kompiliert und nachgebessert wird auf dem Mac
// (native/README.md, Abschnitt 21).
// Nur Uhren-Target (CalisthenicsWatch), nicht App und nicht RestWidget.
// Einstieg der Uhren-App: zeigt das laufende Training des iPhones (WorkoutView.swift).
@main
struct CalisthenicsWatchApp: App {
    @WKApplicationDelegateAdaptor(WatchAppDelegate.self) private var delegate
    @StateObject private var phone = PhoneLink.shared
    @StateObject private var workout = WorkoutManager.shared

    var body: some Scene {
        WindowGroup {
            WorkoutView()
                .environmentObject(phone)
                .environmentObject(workout)
        }
    }
}
