import AVFoundation
import Capacitor
import Foundation

// Achtung, ungetestet: auf dem Mac noch nicht gebaut. Nur App-Target.
// Von src/native.ts als Plugin "RestSound" aufgerufen (native/README.md, Abschnitt 18).
// Spielt Pausen- und Erfolgston mit .playback: die Musik wird kurz leiser, nie gestoppt.
// .playback klingt auch bei eingeschaltetem Stummschalter (Wunsch des Besitzers).
@objc(RestSoundPlugin)
public class RestSoundPlugin: CAPPlugin, CAPBridgedPlugin, AVAudioPlayerDelegate {
    public let identifier = "RestSoundPlugin"
    public let jsName = "RestSound"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "play", returnType: CAPPluginReturnPromise)
    ]

    private var player: AVAudioPlayer?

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
