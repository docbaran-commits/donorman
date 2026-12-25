import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { SILENT, chosenVoice, voiceChoices, type PhoneVoice } from "./voices.ts"

const KINDS = ["", "compact", "enhanced", "premium"]

const voice = (name: string, language: string, quality = 1, kind = KINDS[quality]): PhoneVoice => ({
  id: `com.apple.voice.${kind}.${language}.${name.replace(/ .*/, "")}`,
  name,
  language,
  quality,
})

const PHONE = [
  voice("Karen", "en-AU"),
  voice("Daniel", "en-GB"),
  voice("Moira", "en-IE"),
  voice("Rishi", "en-IN"),
  voice("Samantha", "en-US"),
  voice("Ava (Premium)", "en-US", 3),
  voice("Samantha (Enhanced)", "en-US", 2),
  voice("Tessa", "en-ZA"),
  voice("Thomas", "fr-FR"),
]

describe("the choice of voices", () => {
  it("lists each English voice once, in its smoothest version, by accent", () => {
    assert.deepEqual(
      voiceChoices(PHONE).map(({ accent, name, grade }) => [accent, name, grade]),
      [
        ["American", "Ava", "Premium"],
        ["American", "Samantha", "Enhanced"],
        ["British", "Daniel", undefined],
        ["Australian", "Karen", undefined],
        ["Irish", "Moira", undefined],
        ["Indian", "Rishi", undefined],
        ["South African", "Tessa", undefined],
      ]
    )
    assert.equal(voiceChoices(PHONE)[1].id, "com.apple.voice.enhanced.en-US.Samantha")
  })

  it("takes the better of two standard versions, whichever comes first", () => {
    const small = voice("Karen", "en-AU", 1, "super-compact")
    const normal = voice("Karen", "en-AU")
    for (const both of [
      [small, normal],
      [normal, small],
    ]) {
      assert.deepEqual(
        voiceChoices(both).map(({ id }) => id),
        [normal.id]
      )
    }
    assert.equal(voiceChoices([small])[0].id, small.id)
  })

  it("starts with the phone's own accent, and American anywhere else", () => {
    assert.equal(chosenVoice(PHONE, null, "en-GB").name, "Daniel")
    assert.equal(chosenVoice(PHONE, null, "es-US").name, "Ava")
    assert.equal(chosenVoice([voice("Moira", "en-IE")], null, "en-US").name, "Moira")
  })

  it("stays with the same person when a smoother version is downloaded or deleted", () => {
    const choose = (saved: PhoneVoice) => {
      const { name, grade } = chosenVoice(PHONE, saved.id, "en-IE")
      return [name, grade]
    }
    assert.deepEqual(choose(voice("Karen", "en-AU")), ["Karen", undefined])
    assert.deepEqual(choose(voice("Samantha", "en-US")), ["Samantha", "Enhanced"])
    assert.deepEqual(choose(voice("Daniel (Premium)", "en-GB", 3)), ["Daniel", undefined])
  })

  it("stays with the accent when that person is gone", () => {
    assert.equal(chosenVoice(PHONE, voice("Lee (Premium)", "en-AU", 3).id, "en-US").name, "Karen")
    assert.equal(chosenVoice(PHONE, "something else", "en-GB").name, "Daniel")
  })

  it("can be silent, by choice or because there is no voice", () => {
    assert.equal(chosenVoice(PHONE, "silent", "en-US"), SILENT)
    assert.equal(chosenVoice([], null, "en-US"), SILENT)
  })
})
