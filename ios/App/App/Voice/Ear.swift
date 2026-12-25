import AVFoundation
import Speech

/// Takes in the microphone's sound on the audio thread. While someone is being listened to
/// it passes the sound on to the speech analyzer; the rest of the time it lets it go.
@available(iOS 26.0, *)
final class Ear: @unchecked Sendable {
    private let onLevel: @Sendable (Float) -> Void
    private let lock = NSLock()
    private var output: AsyncStream<AnalyzerInput>.Continuation?
    private var format: AVAudioFormat?
    private var converter: AVAudioConverter?

    init(onLevel: @escaping @Sendable (Float) -> Void) {
        self.onLevel = onLevel
    }

    func attach(to microphone: AVAudioInputNode) {
        microphone.installTap(onBus: 0, bufferSize: 4096, format: nil) { [weak self] sound, _ in
            self?.hear(sound)
        }
    }

    /// Everything that is heard from now on, in the format the analyzer needs.
    func open(in format: AVAudioFormat) -> AsyncStream<AnalyzerInput> {
        let (sound, output) = AsyncStream.makeStream(of: AnalyzerInput.self)
        lock.withLock {
            self.output?.finish()
            self.output = output
            self.format = format
            self.converter = nil
        }
        return sound
    }

    func close() {
        lock.withLock {
            output?.finish()
            output = nil
        }
    }

    private func hear(_ sound: AVAudioPCMBuffer) {
        lock.withLock {
            guard let output, let format else { return }
            onLevel(Self.decibels(of: sound))
            if let input = convert(sound, to: format) {
                output.yield(AnalyzerInput(buffer: input))
            }
        }
    }

    private func convert(_ sound: AVAudioPCMBuffer, to format: AVAudioFormat) -> AVAudioPCMBuffer? {
        // Plugging in a headset can change the microphone's format halfway.
        if converter?.inputFormat != sound.format {
            converter = AVAudioConverter(from: sound.format, to: format)
            converter?.primeMethod = AVAudioConverterPrimeMethod.none
        }
        let size = Double(sound.frameLength) * format.sampleRate / sound.format.sampleRate
        guard
            let converter,
            let converted = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(size) + 16)
        else { return nil }

        var given = false
        var problem: NSError?
        converter.convert(to: converted, error: &problem) { _, status in
            status.pointee = given ? .noDataNow : .haveData
            defer { given = true }
            return given ? nil : sound
        }
        return problem == nil && converted.frameLength > 0 ? converted : nil
    }

    /// How loud it is, where 0 is the loudest the microphone can hear.
    private static func decibels(of sound: AVAudioPCMBuffer) -> Float {
        guard let samples = sound.floatChannelData?[0], sound.frameLength > 0 else { return -100 }
        var energy: Float = 0
        for frame in 0..<Int(sound.frameLength) {
            let sample = samples[frame * sound.stride]
            energy += sample * sample
        }
        let decibels = 10 * log10(energy / Float(sound.frameLength) + 1e-10)
        return decibels.isFinite ? decibels : -100
    }
}
