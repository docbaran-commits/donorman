// Reads every line aloud with the Mac's own voices, and lets the app's listening code
// write down what it hears. See run.sh.
import AVFoundation
import Foundation
import Speech

struct Line: Decodable {
    let text: String
    let words: [String]
    /// At the speed of real talking, to see the words come in.
    let live: Bool
}

struct Heard: Encodable {
    let voice: String
    let texts: [String]
}

func speak(_ text: String, voice: String) throws -> URL {
    let file = FileManager.default.temporaryDirectory.appending(path: "\(UUID().uuidString).wav")
    let say = Process()
    say.executableURL = URL(filePath: "/usr/bin/say")
    say.arguments = ["-v", voice, "-o", file.path(), "--file-format=WAVE", "--data-format=LEF32@48000", text]
    try say.run()
    say.waitUntilExit()
    return file
}

/// The microphone's part: a tenth of a second at a time, and a second of silence at the end.
func play(_ url: URL, into ear: Ear, live: Bool) async throws {
    let file = try AVAudioFile(forReading: url)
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

func listen(to url: URL, line: Line, model: SpeechModel) async throws -> String {
    let ear = Ear { _ in }
    let sound = ear.open(in: model.format)
    let began = Date()
    let turn = SpeechTurn(number: 0, model: model) { text in
        if line.live { print(String(format: "  %5.1f s  %@", Date().timeIntervalSince(began), text)) }
    }
    try await turn.start(sound, words: line.words)
    try await play(url, into: ear, live: line.live)
    ear.close()
    let ended = Date()
    let text = try await turn.finish()
    if line.live { print(String(format: "  finished %.2f s after the sound", Date().timeIntervalSince(ended))) }
    return text
}

setvbuf(stdout, nil, _IOLBF, 0)
let arguments = CommandLine.arguments
let lines = try JSONDecoder().decode([Line].self, from: Data(contentsOf: URL(filePath: arguments[1])))

/// What this Mac has, and why it can't get the rest.
func report(_ name: String, _ module: any SpeechModule) async {
    print("\(name): \(await AssetInventory.status(forModules: [module]))")
    do {
        guard let request = try await AssetInventory.assetInstallationRequest(supporting: [module]) else {
            print("  nothing to install")
            return
        }
        try await request.downloadAndInstall()
        print("  now: \(await AssetInventory.status(forModules: [module]))")
    } catch {
        let details = error as NSError
        print("  failed: \(details.domain) \(details.code) \(details.userInfo) \(error)")
    }
}

print("English: \(await SpeechModel.english()?.identifier ?? "none")")
print("Dictation on this Mac: \(await DictationTranscriber.installedLocales.map(\.identifier))")
print("Transcription on this Mac: \(await SpeechTranscriber.installedLocales.map(\.identifier)), available: \(SpeechTranscriber.isAvailable)")
print("Reserved: \(await AssetInventory.reservedLocales.map(\.identifier)) of \(AssetInventory.maximumReservedLocales)")
for id in ["en_US", "en_GB"] {
    await report("Dictation \(id)", DictationTranscriber(locale: Locale(identifier: id), preset: .progressiveLongDictation))
    await report("Transcription \(id)", SpeechTranscriber(locale: Locale(identifier: id), preset: .progressiveTranscription))
}
let model = try await SpeechModel.load { done in print("downloading \(Int(done * 100))%") }
print("Sound: \(model.format)")
let warming = Date()
await model.warmUp()
print(String(format: "Warmed up in %.2f s", Date().timeIntervalSince(warming)))

var results: [Heard] = []
for voice in ["Samantha", "Daniel", "Karen"] {
    var texts: [String] = []
    for line in lines {
        let url = try speak(line.text, voice: voice)
        texts.append(try await listen(to: url, line: line, model: model))
        try? FileManager.default.removeItem(at: url)
    }
    results.append(Heard(voice: voice, texts: texts))
    print("\(voice) is done")
}
try JSONEncoder().encode(results).write(to: URL(filePath: arguments[2]))
