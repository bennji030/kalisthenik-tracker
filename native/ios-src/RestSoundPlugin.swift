import AVFoundation
import Capacitor
import Foundation
import UIKit
import UserNotifications

// Achtung, ungetestet: auf dem Mac noch nicht gebaut. Nur App-Target.
// Von src/native.ts als Plugin "RestSound" aufgerufen (native/README.md, Abschnitte 18 und 20).
// Spielt Pausen- und Erfolgston mit .playback: die Musik wird kurz leiser, nie gestoppt.
// .playback klingt auch bei eingeschaltetem Stummschalter (Wunsch des Besitzers).
// schedule/cancel (Abschnitt 20): Pausenton im Hintergrund. Bis zum Ende läuft ein lautloser
// rest.wav-Loop (Lautstärke 0, ohne Ducking), der die App wach hält; braucht den Background Mode Audio.
// Weil die App dabei im Hintergrund läuft, fragt iOS sie, ob die Mitteilung „Pause vorbei“ gezeigt wird;
// RestNoticePresenter (unten) sagt dann ja, sonst käme sie wegen silent: true gar nicht (Abschnitt 20).
@objc(RestSoundPlugin)
public class RestSoundPlugin: CAPPlugin, CAPBridgedPlugin, AVAudioPlayerDelegate {
    public let identifier = "RestSoundPlugin"
    public let jsName = "RestSound"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "play", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "schedule", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cancel", returnType: CAPPluginReturnPromise)
    ]

    private var player: AVAudioPlayer?
    private var timer: Timer?
    private var endsAt: Date?
    // Gleiche Regel wie REST_TONE_GRACE_MS in src/restTone.ts.
    private let graceSeconds: TimeInterval = 2
    private var presenter: RestNoticePresenter?

    override public func load() {
        let center = UNUserNotificationCenter.current()
        let p = RestNoticePresenter(router: center.delegate)
        presenter = p
        center.delegate = p
    }

    private func restURL() -> URL? {
        Bundle.main.url(forResource: "rest", withExtension: "wav", subdirectory: "public")
            ?? Bundle.main.url(forResource: "rest", withExtension: "wav")
    }

    @objc func schedule(_ call: CAPPluginCall) {
        guard let ms = call.getDouble("endsAt") else {
            call.reject("endsAt fehlt")
            return
        }
        guard let url = restURL() else {
            call.reject("rest.wav nicht gefunden")
            return
        }
        DispatchQueue.main.async {
            self.stopWaiting()
            do {
                let session = AVAudioSession.sharedInstance()
                try session.setCategory(.playback, options: [.mixWithOthers])
                try session.setActive(true)
                let silent = try AVAudioPlayer(contentsOf: url)
                silent.volume = 0
                silent.numberOfLoops = -1
                self.player?.delegate = nil
                self.player?.stop()
                self.player = silent
                guard silent.play() else {
                    self.finish()
                    call.reject("Wiedergabe konnte nicht starten")
                    return
                }
                let end = Date(timeIntervalSince1970: ms / 1000)
                self.endsAt = end
                let t = Timer(fire: end, interval: 0, repeats: false) { _ in self.fireTone() }
                RunLoop.main.add(t, forMode: .common)
                self.timer = t
                call.resolve()
            } catch {
                self.finish()
                call.reject(error.localizedDescription)
            }
        }
    }

    @objc func cancel(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if self.timer != nil || self.endsAt != nil {
                self.stopWaiting()
                self.finish()
            }
            call.resolve()
        }
    }

    private func stopWaiting() {
        timer?.invalidate()
        timer = nil
        endsAt = nil
        player?.delegate = nil
        player?.stop()
        player = nil
    }

    // Pausenende: lautlosen Loop beenden, dann Ton mit Ducking, aber nur wenn er höchstens 2 s zu spät kommt.
    private func fireTone() {
        let end = endsAt
        stopWaiting()
        guard let end = end, Date().timeIntervalSince(end) <= graceSeconds, let url = restURL() else {
            finish()
            return
        }
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setActive(false)
            try session.setCategory(.playback, options: [.mixWithOthers, .duckOthers])
            try session.setActive(true)
            let tone = try AVAudioPlayer(contentsOf: url)
            tone.delegate = self
            player = tone
            if !tone.play() { finish() }
        } catch {
            finish()
        }
    }

    @objc func play(_ call: CAPPluginCall) {
        guard let file = call.getString("file"), file == "rest" || file == "success" else {
            call.reject("Unbekannter Ton")
            return
        }
        guard let url = Bundle.main.url(forResource: file, withExtension: "wav", subdirectory: "public")
            ?? Bundle.main.url(forResource: file, withExtension: "wav") else {
            call.reject("\(file).wav nicht gefunden")
            return
        }
        DispatchQueue.main.async {
            do {
                let session = AVAudioSession.sharedInstance()
                try session.setCategory(.playback, options: [.mixWithOthers, .duckOthers])
                try session.setActive(true)
                let next = try AVAudioPlayer(contentsOf: url)
                next.delegate = self
                // Ein laufender Ton wird ersetzt, ohne dazwischen die Sitzung zu beenden.
                self.player?.delegate = nil
                self.player?.stop()
                self.player = next
                if next.play() {
                    call.resolve()
                } else {
                    self.finish()
                    call.reject("Wiedergabe konnte nicht starten")
                }
            } catch {
                self.finish()
                call.reject(error.localizedDescription)
            }
        }
    }

    public func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
        finish()
    }

    public func audioPlayerDecodeErrorDidOccur(_ player: AVAudioPlayer, error: Error?) {
        finish()
    }

    // Musik wieder auf volle Lautstärke, dann zurück zu .ambient für den Web-View.
    private func finish() {
        player = nil
        let session = AVAudioSession.sharedInstance()
        try? session.setActive(false, options: .notifyOthersOnDeactivation)
        try? session.setCategory(.ambient, options: [.mixWithOthers])
    }
}

// Sitzt vor dem Capacitor-Router als Delegate. LocalNotifications antwortet bei silent: true in willPresent mit
// „nicht zeigen“. Das soll nur gelten, solange die App offen ist; hält der lautlose Loop sie im Hintergrund wach,
// ruft iOS willPresent ebenfalls auf, und die Mitteilung fehlte auf dem Sperrbildschirm und der Watch.
final class RestNoticePresenter: NSObject, UNUserNotificationCenterDelegate {
    private weak var router: UNUserNotificationCenterDelegate?

    init(router: UNUserNotificationCenterDelegate?) {
        self.router = router
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter,
                                willPresent notification: UNNotification,
                                withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        if UIApplication.shared.applicationState != .active {
            completionHandler([.banner, .list, .sound])
            return
        }
        if router?.userNotificationCenter?(center, willPresent: notification, withCompletionHandler: completionHandler) == nil {
            completionHandler([])
        }
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter,
                                didReceive response: UNNotificationResponse,
                                withCompletionHandler completionHandler: @escaping () -> Void) {
        if router?.userNotificationCenter?(center, didReceive: response, withCompletionHandler: completionHandler) == nil {
            completionHandler()
        }
    }
}
