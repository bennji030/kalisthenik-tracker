import Capacitor
import Foundation

// Achtung, ungetestet: ohne Mac geschrieben, nie kompiliert. Kompiliert und nachgebessert wird auf dem Mac
// (native/README.md, Abschnitt 20).
// Nur App-Target. Von src/native.ts als Plugin "Watch" aufgerufen: schickt der Uhren-App, was sie anzeigen soll.
// Das Workout selbst steuert FitnessWorkoutPlugin.swift.
@objc(WatchPlugin)
public class WatchPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "WatchPlugin"
    public let jsName = "Watch"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "sendState", returnType: CAPPluginReturnPromise)
    ]

    // { active: false } oder { active: true, templateName, exercise, set, target, startedAt, restEndsAt }
    // (src/watch.ts, WatchState). Zeiten in Millisekunden seit 1970. null-Werte (exercise, restEndsAt) fallen weg,
    // weil WatchConnectivity nur Property-List-Werte überträgt. sentAt lässt die Uhr ältere Stände erkennen.
    @objc func sendState(_ call: CAPPluginCall) {
        var state: [String: Any] = [
            "active": call.getBool("active") ?? false,
            "sentAt": Date().timeIntervalSince1970 * 1000
        ]
        for key in ["templateName", "exercise", "set", "target"] {
            if let value = call.getString(key) {
                state[key] = value
            }
        }
        for key in ["startedAt", "restEndsAt"] {
            if let value = call.getDouble(key) {
                state[key] = value
            }
        }
        WatchLink.shared.sendState(state)
        call.resolve()
    }
}
