// Plays the recorded test cases to the app's listening code, and writes down what it
// hears. See run.sh.
import AVFoundation
import Foundation
import Speech

struct Case: Decodable {
    let sound: String
    let words: [String]
    /// At the speed of real talking, to see the words come in.
    let live: Bool
}

/// The microphone's part: a tenth of a second at a time, and a second of silence at the end.
func play(_ path: String, into ear: Ear, live: Bool) async throws {
    let file = try AVAudioFile(forReading: URL(filePath: path))
    let size = AVAudioFrameCount(file.processingFormat.sampleRate / 10)
    var silence = 10
    while silence > 0 {
        guard let sound = AVAudioPCMBuffer(pcmFormat: file.processingFormat, frameCapacity: size) else { return }
        if file.framePosition < file.length {
            try file.read(into: sound, frameCount: size)
        } else {
            sound.frameLength = size
            silence -= 1
        }
        ear.hear(sound)
        if live { try await Task.sleep(for: .milliseconds(100)) }
    }
}

func listen(to one: Case, model: SpeechModel) async throws -> String {
    let ear = Ear { _ in }
    let sound = ear.open(in: model.format)
    let began = Date()
    let turn = SpeechTurn(number: 0, model: model) { text in
        if one.live { print(String(format: "  %5.1f s  %@", Date().timeIntervalSince(began), text)) }
    }
    try await turn.start(sound, words: one.words)
    try await play(one.sound, into: ear, live: one.live)
    ear.close()
    let ended = Date()
    let text = try await turn.finish()
    if one.live { print(String(format: "  finished %.2f s after the sound", Date().timeIntervalSince(ended))) }
    return text
}

/// A new device has no speech model yet, and doesn't always get it the first time.
func load() async throws -> SpeechModel? {
    let transcriber = DictationTranscriber(locale: Locale(identifier: "en_US"), preset: .progressiveLongDictation)
    for attempt in 1...6 {
        let status = await AssetInventory.status(forModules: [transcriber])
        let installed = await DictationTranscriber.installedLocales.map(\.identifier)
        print("Try \(attempt): the model is \(status), installed: \(installed)")
        do {
            return try await SpeechModel.load { _ in }
        } catch {
            print("  \(error)")
        }
        try await Task.sleep(for: .seconds(15))
    }
    return nil
}

setvbuf(stdout, nil, _IOLBF, 0)
let arguments = CommandLine.arguments
let cases = try JSONDecoder().decode([Case].self, from: Data(contentsOf: URL(filePath: arguments[1])))

print("English: \(await SpeechModel.english()?.identifier ?? "none")")
print("The other transcriber: \(SpeechTranscriber.isAvailable ? "available" : "not on this device")")
guard let model = try await load() else { exit(3) }

print("Sound: \(model.format)")
let warming = Date()
await model.warmUp()
print(String(format: "Warmed up in %.2f s", Date().timeIntervalSince(warming)))

var heard: [String] = []
for one in cases { heard.append(try await listen(to: one, model: model)) }
try JSONEncoder().encode(heard).write(to: URL(filePath: arguments[2]))
