import AVFoundation
import Capacitor
import UIKit

/// Connects the screens to the phone's own ears and voice. The screens decide what to say
/// and what the answers mean; `src/lib/voice/iphone.ts` is the other end of this.
@objc(DonorVoicePlugin)
public class DonorVoicePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "DonorVoicePlugin"
    public let jsName = "DonorVoice"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getStatus", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "prepare", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "listen", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "finish", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cancel", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "speak", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "hush", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "rest", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openSettings", returnType: CAPPluginReturnPromise),
    ]

    /// Before iOS 26 the sound would have to go to Apple's servers, so there it stays nil.
    private var voice: VoiceService?

    public override func load() {
        guard #available(iOS 26.0, *) else { return }
        voice = VoiceConversation { [weak self] event, data in
            self?.notifyListeners(event, data: data)
        }
        let center = NotificationCenter.default
        center.addObserver(
            self, selector: #selector(leftTheApp),
            name: UIApplication.didEnterBackgroundNotification, object: nil
        )
        center.addObserver(
            self, selector: #selector(soundInterrupted(_:)),
            name: AVAudioSession.interruptionNotification, object: nil
        )
        center.addObserver(
            self, selector: #selector(soundChanged),
            name: NSNotification.Name.AVAudioEngineConfigurationChange, object: nil
        )
        center.addObserver(
            self, selector: #selector(voicesChanged),
            name: AVSpeechSynthesizer.availableVoicesDidChangeNotification, object: nil
        )
    }

    @objc private func leftTheApp() {
        Task { await voice?.interrupted() }
    }

    @objc private func soundInterrupted(_ notification: Notification) {
        let type = notification.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt
        guard type == AVAudioSession.InterruptionType.began.rawValue else { return }
        Task { await voice?.interrupted() }
    }

    @objc private func soundChanged() {
        Task { await voice?.soundChanged() }
    }

    /// Someone downloaded or deleted a voice in Settings.
    @objc private func voicesChanged() {
        notifyListeners("voices", data: [:])
    }

    @objc func getStatus(_ call: CAPPluginCall) {
        var status: [String: Any] = [
            "voices": Self.voices(),
            "language": AVSpeechSynthesisVoice.currentLanguageCode(),
        ]
        guard #available(iOS 26.0, *) else {
            status["support"] = "update"
            call.resolve(status)
            return
        }
        let known = status
        Task {
            var status = known
            status["support"] = await VoiceConversation.isSupported() ? "yes" : "no"
            call.resolve(status)
        }
    }

    /// Apple's natural voices, without the robots, the novelties and the personal ones.
    private static func voices() -> [[String: Any]] {
        AVSpeechSynthesisVoice.speechVoices()
            .filter { voice in
                let isNatural = voice.identifier.hasPrefix("com.apple.voice.")
                    || voice.identifier.hasPrefix("com.apple.ttsbundle.")
                return isNatural && voice.language.hasPrefix("en")
            }
            .map { voice -> [String: Any] in
                [
                    "id": voice.identifier,
                    "name": voice.name,
                    "language": voice.language,
                    "quality": voice.quality.rawValue,
                ]
            }
    }

    @objc func prepare(_ call: CAPPluginCall) {
        run(call) { voice in
            try await voice.prepare()
            return [:]
        }
    }

    @objc func listen(_ call: CAPPluginCall) {
        let turn = call.getInt("turn") ?? 0
        let words = call.getArray("words", String.self) ?? []
        run(call) { voice in
            try await voice.listen(turn: turn, for: words)
            return [:]
        }
    }

    @objc func finish(_ call: CAPPluginCall) {
        run(call) { voice in
            let text = try await voice.finish()
            return ["text": text]
        }
    }

    @objc func cancel(_ call: CAPPluginCall) {
        run(call) { voice in
            await voice.cancel()
            return [:]
        }
    }

    @objc func speak(_ call: CAPPluginCall) {
        let text = call.getString("text") ?? ""
        let id = call.getString("voice") ?? ""
        run(call) { voice in
            try await voice.speak(text, voice: id)
            return [:]
        }
    }

    @objc func hush(_ call: CAPPluginCall) {
        run(call) { voice in
            await voice.hush()
            return [:]
        }
    }

    @objc func rest(_ call: CAPPluginCall) {
        run(call) { voice in
            await voice.rest()
            return [:]
        }
    }

    @objc func openSettings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let url = URL(string: UIApplication.openSettingsURLString) {
                UIApplication.shared.open(url)
            }
            call.resolve()
        }
    }

    private func run(
        _ call: CAPPluginCall,
        _ work: @escaping @Sendable (VoiceService) async throws -> [String: Any]
    ) {
        guard let voice else {
            call.unavailable()
            return
        }
        Task {
            do {
                let result = try await work(voice)
                call.resolve(result)
            } catch {
                call.reject(error.localizedDescription, (error as? VoiceTrouble)?.rawValue)
            }
        }
    }
}
