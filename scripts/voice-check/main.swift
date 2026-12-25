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

/// What Apple says about the model here.
func report() async {
    let transcriber = DictationTranscriber(locale: Locale(identifier: "en_US"), preset: .progressiveLongDictation)
    let best = await SpeechAnalyzer.bestAvailableAudioFormat(compatibleWith: [transcriber])
    print("The model: \(await AssetInventory.status(forModules: [transcriber]))")
    print("  installed: \(await DictationTranscriber.installedLocales.map(\.identifier))")
    print("  formats: \(await transcriber.availableCompatibleAudioFormats), best: \(best?.description ?? "none")")
}

setvbuf(stdout, nil, _IOLBF, 0)
let arguments = CommandLine.arguments
let cases = try JSONDecoder().decode([Case].self, from: Data(contentsOf: URL(filePath: arguments[1])))

print("English: \(await SpeechModel.english()?.identifier ?? "none")")
await report()
let model: SpeechModel
do {
    model = try await SpeechModel.load { _ in }
} catch {
    print("No model: \(error)")
    exit(3)
}
await report()
print("Sound: \(model.format)")
let warming = Date()
await model.warmUp()
print(String(format: "Warmed up in %.2f s", Date().timeIntervalSince(warming)))

var heard: [String] = []
for one in cases {
    do {
        heard.append(try await listen(to: one, model: model))
    } catch {
        print("Could not listen: \(error as NSError)")
        exit(4)
    }
    if heard.count == 1, heard[0].isEmpty {
        print("Heard nothing at all")
        exit(4)
    }
}
try JSONEncoder().encode(heard).write(to: URL(filePath: arguments[2]))
