# Checks DonorMan's hearing with Apple's real recognizer, on an iPhone simulator with iOS 26
# or later. The Mac's voices read the test cases aloud, the app's own listening code writes
# down what it hears, and DonorMan has to understand the same as when it reads the words.
# Codemagic: tag voice-check-1. A rented Mac gets no speech model itself; its simulator does.
set -e
cd "$(dirname "$0")"
voice=../../ios/App/App/Voice

node --no-warnings --experimental-strip-types check.mjs prepare cases.json
xcrun --sdk iphonesimulator swiftc -swift-version 5 -target arm64-apple-ios26.0-simulator \
  -Xlinker -sectcreate -Xlinker __TEXT -Xlinker __info_plist -Xlinker Info.plist \
  "$voice/SpeechTurn.swift" "$voice/Ear.swift" main.swift -o voice-check

phone=$(xcrun simctl list devices available | grep iPhone | grep -oE '[0-9A-F-]{36}' | tail -n 1)
xcrun simctl boot "$phone"
xcrun simctl bootstatus "$phone" >/dev/null

listen() {
  perl -e 'alarm 480; exec @ARGV' \
    xcrun simctl spawn "$phone" "$PWD/voice-check" "$PWD/cases.json" "$PWD/heard.json"
}
# The second time it starts with the model already there.
listen || { echo "=== Again" && listen; }
node --no-warnings --experimental-strip-types check.mjs compare heard.json
