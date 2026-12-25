import AVFoundation
import CoreMedia
import Speech

/// What went wrong, in the words the screens know.
enum VoiceTrouble: String, Error {
    case microphone, unsupported, download, failed
}

/// Apple's speech model for the phone's own kind of English, and the kind of sound it needs.
/// It works on the phone itself, so neither the sound nor the words leave it.
@available(iOS 26.0, *)
struct SpeechModel {
    let locale: Locale
    let format: AVAudioFormat

    /// The model stays loaded between turns, so each one starts right away.
    fileprivate static let options = SpeechAnalyzer.Options(
        priority: .userInitiated,
        modelRetention: .lingering
    )

    /// The phone's own kind of English, or else American. Nil when it can't do either.
    static func english() async -> Locale? {
        let own = Locale.current
        if own.language.languageCode == .english,
           let locale = await DictationTranscriber.supportedLocale(equivalentTo: own) {
            return locale
        }
        return await DictationTranscriber.supportedLocale(equivalentTo: Locale(identifier: "en_US"))
    }

    /// Gets the model from Apple if this phone doesn't have it yet.
    static func load(onProgress: @escaping @Sendable (Double) -> Void) async throws -> SpeechModel {
        guard let locale = await english() else { throw VoiceTrouble.unsupported }
        // An app has to claim its language, even when the phone has the model already.
        _ = try? await AssetInventory.reserve(locale: locale)
        let transcriber = DictationTranscriber(locale: locale, preset: .progressiveLongDictation)
        let status = await AssetInventory.status(forModules: [transcriber])
        if status == .unsupported { throw VoiceTrouble.unsupported }
        do {
            // Nil when the model is on this phone already.
            if let request = try await AssetInventory.assetInstallationRequest(supporting: [transcriber]) {
                // Right away, so that the screens notice when nothing comes after it.
                onProgress(0)
                let watching = request.progress.observe(\.fractionCompleted) { progress, _ in
                    onProgress(progress.fractionCompleted)
                }
                defer { watching.invalidate() }
                try await request.downloadAndInstall()
            }
        } catch where status != .installed {
            NSLog("DonorMan could not get the speech model: %@", String(describing: error))
            throw VoiceTrouble.download
        } catch {
            // It is on this phone already, only not the newest one.
        }
        // Apple doesn't always know the format of a model that was just installed.
        let usual = AVAudioFormat(commonFormat: .pcmFormatInt16, sampleRate: 16_000, channels: 1, interleaved: true)
        let best = await SpeechAnalyzer.bestAvailableAudioFormat(compatibleWith: [transcriber])
        guard let format = best ?? usual else { throw VoiceTrouble.unsupported }
        return SpeechModel(locale: locale, format: format)
    }

    /// Whether listening failed because this phone has no model to listen with.
    static func isMissing(_ error: Error) -> Bool {
        guard let code = (error as? SFSpeechError)?.code else { return false }
        return code == .noModel || code == .assetLocaleNotAllocated
    }

    /// Loads the model into memory, so that the first turn starts right away too.
    func warmUp() async {
        let analyzer = SpeechAnalyzer(modules: [transcriber()], options: Self.options)
        try? await analyzer.prepareToAnalyze(in: format)
        await analyzer.cancelAndFinishNow()
    }

    fileprivate func transcriber() -> DictationTranscriber {
        DictationTranscriber(locale: locale, preset: .progressiveLongDictation)
    }
}

/// One turn of talking, from sound to words.
@available(iOS 26.0, *)
struct SpeechTurn {
    let number: Int
    private let analyzer: SpeechAnalyzer
    private let text: Task<String, Error>

    /// `onText` gets everything that was said so far, every time there is more of it, and
    /// `onLost` the reason when the recognizer gives up.
    init(
        number: Int,
        model: SpeechModel,
        onText: @escaping @Sendable (String) -> Void,
        onLost: @escaping @Sendable (Error) -> Void
    ) {
        let transcriber = model.transcriber()
        self.number = number
        analyzer = SpeechAnalyzer(modules: [transcriber], options: SpeechModel.options)
        text = Task<String, Error> {
            do {
                return try await Self.read(transcriber, onText: onText)
            } catch {
                onLost(error)
                throw error
            }
        }
    }

    /// `words` are names and terms that are likely to be said.
    func start(_ sound: AsyncStream<AnalyzerInput>, words: [String]) async throws {
        let context = AnalysisContext()
        context.contextualStrings[.general] = words
        try await analyzer.setContext(context)
        try await analyzer.start(inputSequence: sound)
    }

    /// Everything that was said. The sound has to end first.
    func finish() async throws -> String {
        try await analyzer.finalizeAndFinishThroughEndOfInput()
        return try await text.value
    }

    func cancel() async {
        text.cancel()
        await analyzer.cancelAndFinishNow()
    }

    /// Puts the phrases together. Each one gets better and better until it is final.
    private static func read(
        _ transcriber: DictationTranscriber,
        onText: @Sendable (String) -> Void
    ) async throws -> String {
        var settled = ""
        var guesses: [(range: CMTimeRange, text: String)] = []
        for try await result in transcriber.results {
            let text = String(result.text.characters)
            let range = result.range
            guesses.removeAll { guess in
                range.isEmpty || guess.range.isEmpty || !guess.range.intersection(range).isEmpty
            }
            if result.isFinal {
                settled = join(settled, text)
            } else {
                guesses.append((range, text))
            }
            onText(guesses.reduce(settled) { join($0, $1.text) })
        }
        return guesses.reduce(settled) { join($0, $1.text) }
    }

    private static func join(_ first: String, _ second: String) -> String {
        guard let end = first.last, let start = second.first else { return first + second }
        let fits = end.isWhitespace || start.isWhitespace || start.isPunctuation
        return fits ? first + second : first + " " + second
    }
}
