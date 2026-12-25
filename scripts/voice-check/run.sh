# Checks DonorMan's hearing on a Mac with macOS 26 or later. The Mac's voices read the
# test cases aloud, the app's own listening code writes down what it hears, and DonorMan
# has to understand the same as when it reads the words. Codemagic: tag voice-check-1.
set -e
cd "$(dirname "$0")"
voice=../../ios/App/App/Voice

build() {
  swiftc -swift-version 5 "$@" \
    -Xlinker -sectcreate -Xlinker __TEXT -Xlinker __info_plist -Xlinker Info.plist \
    "$voice/SpeechTurn.swift" "$voice/Ear.swift" main.swift
}

# The speech model belongs to Dictation, which is off on a new Mac.
turn_on_dictation() {
  defaults write com.apple.assistant.support "Dictation Enabled" -bool true
  defaults write com.apple.assistant.support "Assistant Enabled" -bool true
  defaults write com.apple.HIToolbox AppleDictationAutoEnable -int 1
  killall cfprefsd assistantd 2>/dev/null || true
  sleep 5
}

on_this_mac() {
  build -target arm64-apple-macosx26.0 -o check-mac &&
    turn_on_dictation &&
    perl -e 'alarm 420; exec @ARGV' ./check-mac cases.json heard.json
}

on_a_simulator() {
  sdk=$(xcrun --sdk iphonesimulator --show-sdk-path)
  phone=$(xcrun simctl list devices available | grep iPhone | grep -oE '[0-9A-F-]{36}' | tail -n 1)
  build -sdk "$sdk" -target arm64-apple-ios26.0-simulator -o check-iphone &&
    xcrun simctl boot "$phone" &&
    xcrun simctl bootstatus "$phone" >/dev/null &&
    perl -e 'alarm 420; exec @ARGV' \
      xcrun simctl spawn "$phone" "$PWD/check-iphone" "$PWD/cases.json" "$PWD/heard.json"
}

# What the system says about the model that didn't come.
reasons() {
  sudo log show --last 4m --info --style compact --predicate \
    'process == "check-mac" OR subsystem CONTAINS[c] "uaf" OR subsystem CONTAINS[c] "UnifiedAsset"' |
    grep -iE 'assistant|asr|speech|fail|error|unsupported|not ' | cut -c1-260 | tail -n 60
}

sw_vers
node --no-warnings --experimental-strip-types check.mjs prepare cases.json
echo "=== This Mac"
if ! on_this_mac; then
  reasons || true
  echo "=== An iPhone simulator"
  on_a_simulator
fi
node --no-warnings --experimental-strip-types check.mjs compare heard.json
