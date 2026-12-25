import AVFoundation

/// Speaks with one of the phone's own voices.
final class Mouth: NSObject, AVSpeechSynthesizerDelegate, @unchecked Sendable {
    private let synthesizer = AVSpeechSynthesizer()
    private let lock = NSLock()
    private var current: (words: AVSpeechUtterance, done: CheckedContinuation<Void, Never>)?

    override init() {
        super.init()
        synthesizer.delegate = self
    }

    var isSpeaking: Bool {
        lock.withLock { current != nil }
    }

    /// Returns when it has been said, or hushed.
    func say(_ text: String, voice: String) async {
        hush()
        let words = AVSpeechUtterance(string: text)
        words.voice = AVSpeechSynthesisVoice(identifier: voice)
        await withCheckedContinuation { (done: CheckedContinuation<Void, Never>) in
            lock.withLock { current = (words, done) }
            synthesizer.speak(words)
        }
    }

    func hush() {
        finish(nil)
        synthesizer.stopSpeaking(at: .immediate)
    }

    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        finish(utterance)
    }

    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance) {
        finish(utterance)
    }

    /// Word that something hushed has stopped can arrive after the next words have started,
    /// so it only counts for the words it is about, or when there is nothing left to say.
    private func finish(_ words: AVSpeechUtterance?) {
        let nothingLeft = words == nil || !synthesizer.isSpeaking
        let done: CheckedContinuation<Void, Never>? = lock.withLock {
            guard let current, nothingLeft || current.words === words else { return nil }
            self.current = nil
            return current.done
        }
        done?.resume()
    }
}
