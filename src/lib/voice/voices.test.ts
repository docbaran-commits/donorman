import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { SILENT, chosenVoice, voiceChoices, type PhoneVoice } from "./voices.ts"

const voice = (name: string, language: string, quality = 1): PhoneVoice => ({
  id: `${language}.${name}`,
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
  it("lists each English voice once, in its best quality, by accent", () => {
    assert.deepEqual(
      voiceChoices(PHONE).map(({ accent, name, id }) => [accent, name, id]),
      [
        ["American", "Ava", "en-US.Ava (Premium)"],
        ["American", "Samantha", "en-US.Samantha (Enhanced)"],
        ["British", "Daniel", "en-GB.Daniel"],
        ["Australian", "Karen", "en-AU.Karen"],
        ["Irish", "Moira", "en-IE.Moira"],
        ["Indian", "Rishi", "en-IN.Rishi"],
        ["South African", "Tessa", "en-ZA.Tessa"],
      ]
    )
  })

  it("starts with the phone's own accent, and American anywhere else", () => {
    assert.equal(chosenVoice(PHONE, null, "en-GB").name, "Daniel")
    assert.equal(chosenVoice(PHONE, null, "es-US").name, "Ava")
    assert.equal(chosenVoice([voice("Moira", "en-IE")], null, "en-US").name, "Moira")
  })

  it("remembers the choice, even if the voice was improved or removed", () => {
    assert.equal(chosenVoice(PHONE, "en-AU.Karen", "en-US").name, "Karen")
    assert.equal(chosenVoice(PHONE, "en-US.Samantha", "en-GB").accent, "American")
    assert.equal(chosenVoice(PHONE, "en-US.Gone", "en-GB").name, "Daniel")
  })

  it("can be silent, by choice or because there is no voice", () => {
    assert.equal(chosenVoice(PHONE, "silent", "en-US"), SILENT)
    assert.equal(chosenVoice([], null, "en-US"), SILENT)
  })
})
