import AVFoundation
import CoreMedia
import Speech
import UIKit

/// What went wrong, in the words the screens know.
enum VoiceTrouble: String, Error {
    case microphone, unsupported, download, failed
}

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

/// One conversation. Apple's transcriber works on the phone itself, so neither the sound
/// nor the words leave it.
@available(iOS 26.0, *)
actor VoiceConversation: VoiceService {
    typealias Notify = @Sendable (_ event: String, _ data: [String: Any]) -> Void

    private struct Turn {
        let number: Int
        let analyzer: SpeechAnalyzer
        let text: Task<String, Error>
    }

    /// The kind of English, and the kind of sound, that the transcriber works with.
    private struct SpeechModel {
        let locale: Locale
        let format: AVAudioFormat
    }

    /// The model stays loaded between turns, so each one starts right away.
    private static let options = SpeechAnalyzer.Options(
        priority: .userInitiated,
        modelRetention: .lingering
    )

    private let notify: Notify
    private let ear: Ear
    private let mouth = Mouth()
    private var microphone: AVAudioEngine?
    private var model: SpeechModel?
    private var warmUp: Task<Void, Never>?
    private var turn: Turn?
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
        await english() != nil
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
            let analyzer = SpeechAnalyzer(modules: [Self.transcriber(for: model)], options: Self.options)
            try? await analyzer.prepareToAnalyze(in: model.format)
            await analyzer.cancelAndFinishNow()
        }
    }

    private func speechModel() async throws -> SpeechModel {
        if let model { return model }
        guard let locale = await Self.english() else { throw VoiceTrouble.unsupported }
        let transcriber = DictationTranscriber(locale: locale, preset: .progressiveLongDictation)
        let status = await AssetInventory.status(forModules: [transcriber])
        if status == .unsupported { throw VoiceTrouble.unsupported }
        do {
            if let request = try await AssetInventory.assetInstallationRequest(supporting: [transcriber]) {
                let watching = request.progress.observe(\.fractionCompleted) { [notify] progress, _ in
                    notify("progress", ["done": progress.fractionCompleted])
                }
                defer { watching.invalidate() }
                try await request.downloadAndInstall()
            }
        } catch {
            if status != .installed { throw VoiceTrouble.download }
        }
        guard let format = await SpeechAnalyzer.bestAvailableAudioFormat(compatibleWith: [transcriber]) else {
            throw VoiceTrouble.unsupported
        }
        let model = SpeechModel(locale: locale, format: format)
        self.model = model
        return model
    }

    /// The phone's own kind of English, or else American.
    private static func english() async -> Locale? {
        let own = Locale.current
        if own.language.languageCode == .english,
           let locale = await DictationTranscriber.supportedLocale(equivalentTo: own) {
            return locale
        }
        return await DictationTranscriber.supportedLocale(equivalentTo: Locale(identifier: "en_US"))
    }

    private static func transcriber(for model: SpeechModel) -> DictationTranscriber {
        DictationTranscriber(locale: model.locale, preset: .progressiveLongDictation)
    }

    // MARK: - Listening

    func listen(turn number: Int, for words: [String]) async throws {
        course += 1
        let mine = course
        await endTurn()
        guard mine == course, inConversation, let model else { return }

        try openMicrophone()
        // From here on nothing that is said gets lost, even while the analyzer is starting.
        let sound = ear.open(in: model.format)
        let transcriber = Self.transcriber(for: model)
        let analyzer = SpeechAnalyzer(modules: [transcriber], options: Self.options)
        let text = Task { try await self.read(transcriber, turn: number) }
        turn = Turn(number: number, analyzer: analyzer, text: text)

        let context = AnalysisContext()
        context.contextualStrings[.general] = words
        _ = await warmUp?.value
        try await analyzer.setContext(context)
        try await analyzer.start(inputSequence: sound)
    }

    func finish() async throws -> String {
        guard let turn else { return "" }
        // The microphone hands over its sound every tenth of a second. Wait for the last bit.
        try? await Task.sleep(for: .milliseconds(100))
        ear.close()
        try await turn.analyzer.finalizeAndFinishThroughEndOfInput()
        let text = try await turn.text.value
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
        turn.text.cancel()
        await turn.analyzer.cancelAndFinishNow()
    }

    /// Puts the phrases together. Each one gets better and better until it is final.
    private func read(_ transcriber: DictationTranscriber, turn number: Int) async throws -> String {
        var settled = ""
        var guesses: [(range: CMTimeRange, text: String)] = []
        for try await result in transcriber.results {
            let text = String(result.text.characters)
            let range = result.range
            guesses.removeAll { guess in
                range.isEmpty || guess.range.isEmpty || !guess.range.intersection(range).isEmpty
            }
            if result.isFinal {
                settled = Self.join(settled, text)
            } else {
                guesses.append((range, text))
            }
            let soFar = guesses.reduce(settled) { Self.join($0, $1.text) }
            notify("heard", ["turn": number, "text": soFar])
        }
        return guesses.reduce(settled) { Self.join($0, $1.text) }
    }

    private static func join(_ first: String, _ second: String) -> String {
        guard let end = first.last, let start = second.first else { return first + second }
        let fits = end.isWhitespace || start.isWhitespace || start.isPunctuation
        return fits ? first + second : first + " " + second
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
