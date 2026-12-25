import AVFoundation
import UIKit

/// What the screens can ask for.
protocol VoiceService: AnyObject, Sendable {
    /// Gets permission for the microphone, and Apple's speech model.
    func prepare() async throws
    func listen(turn: Int, for words: [String]) async throws
    /// Everything that was said during the turn.
    func finish() async throws -> String
    func cancel() async
    /// Returns when it has been said, or hushed.
    func speak(_ text: String, voice: String) async throws
    func hush() async
    /// Lets go of the microphone and the loudspeaker.
    func rest() async
    func interrupted() async
    func soundChanged() async
}

/// One conversation: takes turns speaking and listening, and looks after the sound.
@available(iOS 26.0, *)
actor VoiceConversation: VoiceService {
    typealias Notify = @Sendable (_ event: String, _ data: [String: Any]) -> Void

    private let notify: Notify
    private let ear: Ear
    private let mouth = Mouth()
    private var microphone: AVAudioEngine?
    private var model: SpeechModel?
    private var warmUp: Task<Void, Never>?
    private var turn: SpeechTurn?
    /// Goes up with every change of course, so that whatever was still starting gives up.
    private var course = 0
    private var hasSound = false
    private var inConversation = false {
        didSet {
            // The screen shouldn't lock while someone is talking.
            let awake = inConversation
            DispatchQueue.main.async { UIApplication.shared.isIdleTimerDisabled = awake }
        }
    }

    init(notify: @escaping Notify) {
        self.notify = notify
        ear = Ear { decibels in notify("level", ["decibels": decibels]) }
    }

    static func isSupported() async -> Bool {
        await SpeechModel.english() != nil
    }

    // MARK: - Getting ready

    func prepare() async throws {
        course += 1
        let mine = course
        guard await AVAudioApplication.requestRecordPermission() else { throw VoiceTrouble.microphone }
        let model = try await speechModel()
        guard mine == course else { return }
        inConversation = true

        // Loads the model while DonorMan asks the first question.
        let before = warmUp
        warmUp = Task {
            _ = await before?.value
            await model.warmUp()
        }
    }

    private func speechModel() async throws -> SpeechModel {
        if let model { return model }
        let loaded = try await SpeechModel.load { [notify] done in notify("progress", ["done": done]) }
        model = loaded
        return loaded
    }

    // MARK: - Listening

    func listen(turn number: Int, for words: [String]) async throws {
        course += 1
        let mine = course
        await endTurn()
        guard mine == course, inConversation else { return }
        let model = try await speechModel()
        guard mine == course, inConversation else { return }

        try openMicrophone()
        // From here on nothing that is said gets lost, even while the analyzer is starting.
        let sound = ear.open(in: model.format)
        let turn = SpeechTurn(number: number, model: model) { [notify] text in
            notify("heard", ["turn": number, "text": text])
        } onLost: { [weak self] error in
            Task { [weak self] in await self?.lost(turn: number, error) }
        }
        self.turn = turn
        _ = await warmUp?.value
        do {
            try await turn.start(sound, words: words)
        } catch {
            // Too late to matter when something else has started since.
            guard mine == course else { return }
            throw trouble(after: error)
        }
    }

    /// The recognizer gave up in the middle of a turn.
    private func lost(turn number: Int, _ error: Error) {
        guard turn?.number == number else { return }
        notify("lost", ["turn": number, "trouble": trouble(after: error).rawValue])
    }

    /// The next turn starts afresh, because iOS may have taken the model away.
    private func trouble(after error: Error) -> VoiceTrouble {
        NSLog("DonorMan stopped listening: %@", String(describing: error))
        model = nil
        return SpeechModel.isMissing(error) ? .download : .failed
    }

    func finish() async throws -> String {
        guard let turn else { return "" }
        // The microphone hands over its sound every tenth of a second. Wait for the last bit.
        try? await Task.sleep(for: .milliseconds(100))
        ear.close()
        let text = try await turn.finish()
        if self.turn?.number == turn.number { self.turn = nil }
        return text
    }

    func cancel() async {
        course += 1
        await endTurn()
    }

    private func endTurn() async {
        ear.close()
        guard let turn else { return }
        self.turn = nil
        await turn.cancel()
    }

    // MARK: - Speaking

    func speak(_ text: String, voice: String) async throws {
        // In a conversation the microphone stays open, so that listening starts right away.
        if inConversation { try openMicrophone() } else { try takeSound() }
        await mouth.say(text, voice: voice)
        // The loudspeaker is a little behind, and DonorMan shouldn't hear itself.
        let delay = AVAudioSession.sharedInstance().outputLatency + 0.1
        try? await Task.sleep(for: .seconds(delay))
        if !inConversation { await releaseSound() }
    }

    func hush() {
        mouth.hush()
    }

    // MARK: - The microphone and the loudspeaker

    func rest() async {
        course += 1
        inConversation = false
        mouth.hush()
        closeMicrophone()
        await endTurn()
        await releaseSound()
    }

    /// A phone call, Siri, or another app on the screen.
    func interrupted() async {
        guard inConversation || mouth.isSpeaking else { return }
        // First, so that nobody asks to listen again once the words have stopped.
        notify("interrupted", [:])
        await rest()
    }

    /// The microphone stops by itself when a headset is plugged in or taken out.
    func soundChanged() async {
        guard let microphone, !microphone.isRunning else { return }
        closeMicrophone()
        do {
            try openMicrophone()
        } catch {
            await interrupted()
        }
    }

    private func openMicrophone() throws {
        if let microphone, microphone.isRunning { return }
        closeMicrophone()
        try takeSound()
        let engine = AVAudioEngine()
        let format = engine.inputNode.outputFormat(forBus: 0)
        guard format.sampleRate > 0, format.channelCount > 0 else { throw VoiceTrouble.failed }
        ear.attach(to: engine.inputNode)
        engine.prepare()
        try engine.start()
        microphone = engine
    }

    private func closeMicrophone() {
        microphone?.inputNode.removeTap(onBus: 0)
        microphone?.stop()
        microphone = nil
    }

    private func takeSound() throws {
        guard !hasSound else { return }
        let session = AVAudioSession.sharedInstance()
        try session.setCategory(
            .playAndRecord,
            mode: .default,
            options: [.defaultToSpeaker, .allowBluetoothA2DP, .duckOthers]
        )
        try session.setActive(true)
        hasSound = true
    }

    /// Gives the sound back to other apps. It can take a moment for the last words to stop.
    private func releaseSound() async {
        for _ in 0..<10 {
            guard hasSound, !inConversation, !mouth.isSpeaking else { return }
            do {
                try AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
                hasSound = false
            } catch {
                try? await Task.sleep(for: .milliseconds(100))
            }
        }
    }
}
