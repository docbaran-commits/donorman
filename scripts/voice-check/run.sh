# Checks DonorMan's hearing on a Mac with macOS 26 or later. The Mac's voices read the
# test cases aloud, the app's own listening code writes down what it hears, and DonorMan
# has to understand the same as when it reads the words. Codemagic: tag voice-check-1.
set -e
cd "$(dirname "$0")"
voice=../../ios/App/App/Voice

sw_vers
say -v '?' | grep ' en_' || true
node --no-warnings --experimental-strip-types check.mjs prepare cases.json
swiftc -swift-version 5 -target arm64-apple-macosx26.0 \
  -Xlinker -sectcreate -Xlinker __TEXT -Xlinker __info_plist -Xlinker Info.plist \
  "$voice/SpeechTurn.swift" "$voice/Ear.swift" main.swift -o voice-check
perl -e 'alarm 900; exec @ARGV' ./voice-check cases.json heard.json
node --no-warnings --experimental-strip-types check.mjs compare heard.json
