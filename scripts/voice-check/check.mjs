// The test cases, and whether DonorMan understood them. See run.sh.
import { readFileSync, writeFileSync } from "node:fs"

import { createBoard } from "../../src/lib/board.ts"
import { likelyWords } from "../../src/lib/voice/assistant.ts"
import { answer, openTalk } from "../../src/lib/voice/talk.ts"

const CONVERSATIONS = [
  [
    "I've got a 52 year old male, 5 foot 10, 200 kilos, and I've got 2 possible donors. A female donor, 40 years old, 5 foot 7, 70 kilos, and a male donor, 33 years old, 6 feet, 80 kilos.",
    "Pounds.",
    "Yes, that's right.",
    "What about the second donor?",
  ],
  [
    "I got a donor in Miami. He's 35, male, 6 feet tall, 180 pounds.",
    "I got a donor in Georgia, a 40 year old woman, 5 foot 4, 130 pounds.",
    "I got a donor in Fort Lauderdale, 28 years old, male, 6 foot 3, 240 pounds.",
    "And then I have 3 recipients. John is here. He is 52, 5 foot 10, 200 pounds.",
    "Bill is a 60 year old man, 172 centimeters, 75 kilograms.",
    "Sammy is 47, female, 5 foot 5 and a half, 110 pounds.",
    "Yes.",
    "Sammy against the Miami donor.",
    "And Bill with Georgia?",
    "Read them all.",
    "Send it.",
  ],
  [
    "The donor weighs 72.5 kilos, he's 1 meter 78, and he's 41.",
    "The recipient is 5 feet 11 inches, 198 pounds, male, 63 years old.",
    "No.",
    "The recipient is 64.",
    "Correct.",
  ],
  [
    "The donor is a woman.",
    "42.",
    "5 foot 6.",
    "145 pounds.",
    "Recipient, 58 year old male.",
    "6 foot 1.",
    "A hundred and ninety pounds.",
    "Yep.",
  ],
]

/** Each line with the conversation up to there, as if everything before it was understood. */
const lines = CONVERSATIONS.flatMap((conversation) => {
  let { talk } = openTalk(createBoard())
  return conversation.map((text) => {
    const before = talk
    const reply = answer(before, text)
    talk = reply.talk
    return { text, before, expected: reply.say }
  })
})

const [task, file] = process.argv.slice(2)

if (task === "prepare") {
  const cases = lines.map(({ text, before }, i) => ({ text, words: likelyWords(before), live: i < 5 }))
  writeFileSync(file, JSON.stringify(cases))
}

if (task === "compare") {
  let wrong = 0
  for (const { voice, texts } of JSON.parse(readFileSync(file, "utf8"))) {
    console.log(`\n${voice}`)
    lines.forEach(({ text, before, expected }, i) => {
      const { say } = answer(before, texts[i])
      const same = say === expected
      if (!same) wrong += 1
      console.log(`${same ? "ok   " : "WRONG"} said:  ${text}\n      heard: ${texts[i]}`)
      if (!same) console.log(`      reply: ${say}\n      right: ${expected}`)
    })
  }
  console.log(`\n${wrong} wrong`)
}
