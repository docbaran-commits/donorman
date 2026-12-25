import assert from "node:assert/strict"
import { describe, it } from "node:test"

import {
  FIELDS,
  boardReducer,
  createBoard,
  matchPeople,
  usedSlots,
  type Field,
  type Role,
} from "../board.ts"
import { matchDonorRecipient } from "../phm.ts"
import {
  dice,
  makeCase,
  makePerson,
  sayAge,
  sayHeight,
  saySex,
  sayValues,
  sayWeight,
  type Dice,
  type Truth,
} from "./spoken-cases.ts"
import { answer, askForAnother, choicesFor, openTalk, resume, type Talk } from "./talk.ts"
import { personAt } from "./understand.ts"

/** Runs a conversation: what the person says, then what DonorMan must reply. */
function converse(lines: [said: string, reply: string][], start = openTalk(createBoard()).talk): Talk {
  let talk = start
  for (const [said, expected] of lines) {
    const reply = answer(talk, said)
    assert.equal(reply.say, expected, `after “${said}”`)
    talk = reply.talk
  }
  return talk
}

/** The state after a few sentences, when the replies are tested elsewhere. */
const after = (...lines: string[]) =>
  lines.reduce((talk, said) => answer(talk, said).talk, openTalk(createBoard()).talk)

const PAIR = "Donor 40 female 5'7 70 kilos, recipient 52 male 5'10 90 kilos"
const MANY =
  "The Miami donor is 35, male, 6 feet, 180 pounds. The Georgia donor is a 40-year-old female, 5'4\", 130 pounds. The Tampa donor is 28, male, 6'3\", 240 pounds. Recipient John, 52, male, 5'10\", 200 pounds. Recipient Bill, 60, male, 5'8\", 165 pounds."

describe("a whole case by voice", () => {
  it("thanks them, reads it back, asks about the odd weight, checks, then gives the PHM", () => {
    converse([
      [
        "I've got a 52-year-old male, 5'10\", 200 kilos, and I've got 2 possible donors, a female donor 40 years old 5'7\" 70 kilos and a male donor 33 years old 6 feet 80 kilos",
        "Thank you. The recipient: 52-year-old man, 5 foot 10. The first donor: 40-year-old woman, 5 foot 7, 70 kilos. The second donor: 33-year-old man, 6 feet, 80 kilos. Is the recipient’s weight 200 kilos, or 200 pounds?",
      ],
      ["Pounds.", "Got it. 200 pounds. Is everything right?"],
      ["Yes.", "PHM ratios: the first donor, 0.72, severely undersized; the second donor, 0.97, acceptable size."],
    ])
  })

  it("asks for what is missing, one person at a time", () => {
    converse([
      ["I have this donor and 2 recipients", "Thank you. Tell me about the donor: sex, age, height and weight."],
      ["She's 40, 5 foot 7", "Got it. 40-year-old woman, 5 foot 7. How much does the donor weigh?"],
      ["70 kilos", "Thank you. 70 kilos. Now tell me about the first recipient."],
      [
        "John is 52, 5'10\", 90 kilos. Bill is a 60-year-old man, 5'8\", 80 kilos",
        "Got it. John: 52 years old, 5 foot 10, 90 kilos. Bill: 60-year-old man, 5 foot 8, 80 kilos. Is John a man or a woman?",
      ],
      ["a man", "Thank you. Man. Is everything right?"],
      ["yes that's right", "PHM ratios: John, 0.72, severely undersized; Bill, 0.79, undersized."],
      ["Bill", "The PHM ratio for Bill and the donor is 0.79, undersized."],
    ])
  })

  it("takes a number on its own as the age when it asked for the age first", () => {
    converse([
      ["the donor is a woman", "Thank you. The donor: woman. What are the donor’s age, height and weight?"],
      ["42", "Got it. 42 years old. What are the donor’s height and weight?"],
      ["170", "Thank you. Is 170 the donor’s height, or weight?"],
      ["height", "Got it. 170 centimeters. How much does the donor weigh?"],
      ["70 kilos", "Thank you. 70 kilos. Now tell me about the recipient."],
      ["50, 6 foot 1", "Got it. 50 years old, 6 foot 1. What are the recipient’s sex and weight?"],
    ])
  })

  it("says so when there is no room for a fifth, and changes nobody else", () => {
    const full = after("donor A is 20, donor B is 30, donor C is 40, donor D is 50")
    const reply = answer(full, "the fifth donor is 60. He weighs 80 kilos.")
    assert.equal(reply.say, `I can only hold 4 donors. ${full.question}`)
    assert.deepEqual(reply.talk.people.board, full.people.board)
    assert.match(answer(openTalk(createBoard()).talk, "I have 5 donors").say, /I can only hold 4 donors\./)
  })

  it("never gives a PHM before someone has checked the values", () => {
    const talk = after(PAIR)
    assert.equal(talk.stage, "check")
    const early = answer(talk, "what's the PHM")
    assert.equal(early.say, "Let me check first. Is everything right?")
    assert.equal(early.talk.stage, "check")
    assert.equal(answer(talk, "yes").say, "The PHM ratio is 0.72, severely undersized.")
  })

  it("checks again after every change", () => {
    converse(
      [
        ["no", "What should I change? For example, say: the donor is 41 years old."],
        ["the donor is 41", "Got it. The donor: 41 years old. Is everything right?"],
        ["yes, but the recipient is 5'11", "Thank you. The recipient: 5 foot 11. Is everything right?"],
        ["that's not right", "What should I change? For example, say: the donor is 41 years old."],
        ["correct", "The PHM ratio is 0.71, severely undersized."],
        ["the donor weighs 80 kilos", "Got it. The donor: 80 kilos. Is everything right?"],
      ],
      after(PAIR)
    )
  })
})

describe("asking for any pair", () => {
  const talk = after(MANY, "yes")

  it("points to the table when there are many pairs", () => {
    assert.equal(
      answer(after(MANY), "yes").say,
      "All 6 combinations are on the screen. Ask for any pair, like John and the Miami donor, or say: read them all."
    )
  })

  it("answers by name and turns the screen to that pair", () => {
    const reply = answer(talk, "Bill against the Tampa donor")
    assert.equal(reply.say, "The PHM ratio for Bill and the Tampa donor is 1.36, oversized.")
    const { board } = reply.talk.people
    assert.deepEqual([board.recipient.index, board.donor.index], [1, 2])
  })

  it("keeps the other person for a follow-up", () => {
    converse(
      [
        ["John with the Miami donor", "The PHM ratio for John and the Miami donor is 0.97, acceptable size."],
        ["and Georgia?", "The PHM ratio for John and the Georgia donor is 0.63, severely undersized."],
        ["and Bill?", "The PHM ratio for Bill and the Georgia donor is 0.72, severely undersized."],
      ],
      talk
    )
  })

  it("reads one person against everyone, or the whole table", () => {
    assert.equal(
      answer(talk, "what's the PHM for John?").say,
      "PHM ratios for John: the Miami donor, 0.97, acceptable size; the Georgia donor, 0.63, severely undersized; the Tampa donor, 1.19, acceptable size."
    )
    assert.match(answer(talk, "read them all").say, /^PHM ratios\. With the Miami donor: John, 0\.97.*Bill, 1\.36, oversized\.$/)
  })

  it("leaves the choice to them", () => {
    assert.equal(
      answer(talk, "which one is best?").say.startsWith("That choice is yours. "),
      true
    )
    assert.equal(
      answer(talk, "should we take the Miami heart?").say,
      "That choice is yours. PHM ratios with the Miami donor: John, 0.97, acceptable size; Bill, 1.11, acceptable size."
    )
  })

  it("repeats a value when asked", () => {
    assert.equal(answer(talk, "how much does John weigh?").say, "John: 200 pounds.")
    assert.equal(answer(talk, "how old is the Georgia donor").say, "The Georgia donor: 40 years old.")
  })

  it("offers the picture when they want to send it", () => {
    for (const said of ["send it", "Text this to Dr. Smith, please.", "can you email the results", "Share."]) {
      const reply = answer(talk, said)
      assert.equal(reply.share, true, said)
      assert.equal(reply.say, "Okay. Tap the picture you want to send.")
      assert.equal(reply.listen, false)
    }
    const early = answer(after(PAIR), "send it")
    assert.equal(early.share, undefined)
    assert.equal(early.say, "Let me check first. Is everything right?")
    assert.equal(
      answer(after("the donor is 40, female, 5'7"), "send it to the team").say,
      "I need a little more first. How much does the donor weigh?"
    )
  })

  it("warns about children", () => {
    const child = after("donor 12 year old boy 5 feet 90 pounds, recipient 10 year old girl 4'8 75 pounds")
    assert.equal(
      answer(child, "yes").say,
      "The PHM ratio is 1.34, oversized. Caution: PHM is not validated for pediatric recipients."
    )
  })
})

describe("adding someone to the results", () => {
  const pair = after(PAIR, "yes")
  const adding = askForAnother(pair, "donor").talk
  const shown = ({ people: { board } }: Talk) => [board.recipient.index, board.donor.index]

  it("just listens, then gives the PHM for whoever is new", () => {
    const { talk, say, listen } = askForAnother(pair, "donor")
    assert.deepEqual([talk.stage, say, listen], ["ask", "", true])
    assert.equal(talk.question, "Now tell me about the next donor.")
    const done = converse(
      [
        ["Miami", "Got it. The Miami donor. Tell me about the Miami donor: sex, age, height and weight."],
        ["35, male, 6 foot", "Thank you. 35-year-old man, 6 feet. How much does the Miami donor weigh?"],
        ["180 pounds", "Got it. 180 pounds. Is everything right?"],
        ["yes", "The PHM ratio for the recipient and the Miami donor is 0.98, acceptable size."],
        ["say that again", "The PHM ratio for the recipient and the Miami donor is 0.98, acceptable size."],
        [
          "read them all",
          "PHM ratios: the first donor, 0.72, severely undersized; the Miami donor, 0.98, acceptable size.",
        ],
      ],
      talk
    )
    assert.deepEqual(shown(done), [0, 1])
  })

  it("compares someone new with everyone on the other side", () => {
    const { talk } = askForAnother(after(MANY, "yes"), "recipient")
    const done = converse(
      [
        ["Sammy, 44, female, 5'5, 60 kilos", "Got it. Sammy: 44-year-old woman, 5 foot 5, 60 kilos. Is everything right?"],
        [
          "yes",
          "PHM ratios for Sammy: the Miami donor, 1.52, oversized; the Georgia donor, 0.99, acceptable size; the Tampa donor, 1.86, oversized.",
        ],
      ],
      talk
    )
    assert.deepEqual(shown(done), [2, 0])
  })

  it("goes back to the results when nobody comes after all", () => {
    assert.deepEqual(choicesFor(adding), ["Cancel"])
    for (const said of ["Cancel", "never mind", "no", "that's all", "go back", "I don't know"]) {
      const { talk, say, listen } = answer(adding, said)
      assert.deepEqual([talk.stage, say, listen], ["result", "Okay.", true], said)
      assert.equal(talk.people.board, pair.people.board)
      assert.equal(talk.people.expected.donor, 1)
    }
    // The same when it was said out loud.
    converse([["I have another donor", "Got it. Now tell me about the next donor."], ["never mind", "Okay."]], pair)
  })

  it("still checks what was said when the others are not coming", () => {
    const talk = after("I have 3 recipients. The donor is 40, female, 5'7, 70 kilos. John is 52, male, 5'10, 90 kilos")
    assert.equal(talk.question, "Now tell me about the next recipient.")
    assert.deepEqual(choicesFor(talk), ["That’s all"])
    assert.equal(answer(talk, "That’s all").say, "Okay. Is everything right?")
  })

  it("follows a tap back to a finished pair", () => {
    const typing = boardReducer(adding.people.board, { type: "add", role: "donor" })
    assert.equal(resume(adding, typing).talk.stage, "ask")
    const back = resume(resume(adding, typing).talk, boardReducer(typing, { type: "select", donor: 0 }))
    assert.deepEqual([back.talk.stage, back.say, back.talk.people.expected.donor], ["result", "", 1])
  })

  it("starts from results that were typed", () => {
    const { talk, say } = openTalk(pair.people.board, "recipient")
    assert.deepEqual([talk.question, say], ["Now tell me about the next recipient.", ""])
    // Asking twice changes nothing.
    assert.equal(askForAnother(talk, "recipient").talk, talk)
    assert.equal(askForAnother(talk, "donor").talk.question, "Now tell me about the next donor.")
  })

  it("has no room for a fifth", () => {
    const full = after("donor A is 20, donor B is 30, donor C is 40, donor D is 50")
    assert.equal(askForAnother(full, "donor").say, "I can only hold 4 donors.")
  })
})

describe("changing course", () => {
  it("undoes the last thing said", () => {
    converse(
      [
        ["the donor weighs 80 kilos", "Got it. The donor: 80 kilos. Is everything right?"],
        ["undo", "Okay, I took that back. Is everything right?"],
        ["yes", "The PHM ratio is 0.72, severely undersized."],
      ],
      after(PAIR)
    )
  })

  it("starts over, and can take that back", () => {
    const cleared = answer(after(PAIR), "start over")
    assert.equal(cleared.say, "Okay, a new case. Tell me about the donor and the recipient, in any order.")
    assert.deepEqual(usedSlots(cleared.talk.people.board, "donor"), [])
    const back = answer(cleared.talk, "undo").talk
    assert.deepEqual(usedSlots(back.people.board, "donor"), [0])
  })

  it("removes and swaps people, and reads swapped values again", () => {
    const removed = answer(after(MANY, "yes"), "remove the Georgia donor")
    assert.equal(removed.say, "Okay, I removed the Georgia donor. Is everything right?")
    assert.deepEqual(usedSlots(removed.talk.people.board, "donor"), [0, 2])
    assert.equal(
      answer(after(PAIR), "swap them").say,
      "Okay, swapped. The donor: 52-year-old man, 5 foot 10, 90 kilos. The recipient: 40-year-old woman, 5 foot 7, 70 kilos. Is everything right?"
    )
  })

  it("moves someone to the other side", () => {
    const reply = answer(after("John is a 52-year-old male, 5'10\", 90 kilos", "a donor"), "no, John is a recipient")
    assert.deepEqual(usedSlots(reply.talk.people.board, "donor"), [])
    assert.deepEqual(usedSlots(reply.talk.people.board, "recipient"), [0])
  })

  it("rests when a value is not known, and carries on later", () => {
    const talk = after("Donor 40 female 5'7 70 kilos, recipient 52 male 5'10")
    const rest = answer(talk, "I don't know")
    assert.equal(rest.listen, false)
    assert.equal(rest.say, "Okay. I can’t work out the PHM without that. Tell me when you have it.")
    assert.equal(answer(rest.talk, "90 kilos").say, "Got it. 90 kilos. Is everything right?")
  })

  it("leaves out someone whose value nobody knows", () => {
    const talk = after("Donor 40 female 5'7 70 kilos, recipient John 52 male 5'10 90 kilos, recipient Bill 60 male 5'8")
    const checking = answer(talk, "I don't know")
    assert.equal(checking.say, "Okay. Is everything right?")
    // And says so, for whoever is not looking at the screen.
    const results = answer(checking.talk, "yes")
    assert.match(results.say, /^The PHM ratio for John and the donor is 0\.\d\d, .*\. Still missing: Bill’s weight\.$/)
    assert.doesNotMatch(answer(results.talk, "John").say, /missing/)
  })

  it("stops waiting for people who are not coming", () => {
    const talk = after("I have 3 recipients. John is a 52-year-old male, 5'10\", 90 kilos")
    assert.equal(answer(talk, "that's all").say, "Okay. Now tell me about the donor.")
  })

  it("stops, waits, helps and repeats", () => {
    const talk = after(PAIR, "yes")
    assert.deepEqual([answer(talk, "stop").say, answer(talk, "stop").listen], ["", false])
    assert.equal(answer(talk, "thank you").listen, false)
    assert.equal(answer(talk, "say that again").say, "The PHM ratio is 0.72, severely undersized.")
    assert.equal(answer(after("the donor is 40"), "hold on").say, "Take your time.")
    assert.match(answer(after(), "help").say, /in any order\. You can give them names\./)
  })
})

describe("when it is not clear", () => {
  it("finds out what a number is, step by step", () => {
    converse(
      [
        ["no, 41", "Got it. Who do you mean: the donor, or the recipient?"],
        ["the donor", "Thank you. Is 41 the donor’s age, or weight?"],
        ["age", "Got it. 41 years old. Is everything right?"],
      ],
      after(PAIR)
    )
  })

  it("says so instead of guessing", () => {
    assert.equal(
      answer(after(), "bananas").say,
      "Sorry, I didn’t get that. Tell me about the donor and the recipient, in any order."
    )
  })

  it("does not thank them for something it cannot use", () => {
    assert.equal(answer(after(), "the donor is 3 years old").say, "Sorry. I can only use ages 5 to 80. How old is the donor?")
  })

  it("asks which side people are on", () => {
    converse([
      ["John is 52 and Bill is 60", "Thank you. John: 52 years old. Bill: 60 years old. Are John and Bill donors or recipients?"],
      ["they're both recipients", "Got it. What are John’s sex, height and weight?"],
    ])
  })
})

/* ── A made-up doctor who forgets things and answers the questions ─────── */

const SAY = { sex: saySex, age: sayAge, height: sayHeight, weight: sayWeight }

const metrics = (person: Truth) => ({
  sex: person.sex,
  ageYears: person.age,
  heightM: "cm" in person.height ? person.height.cm / 100 : (person.height.inches * 0.0254),
  weightKg: person.weight.unit === "kg" ? person.weight.amount : person.weight.amount / 2.2046226218,
})

/** What the doctor says next, judging only by what DonorMan just asked. */
function doctor(talk: Talk, people: Record<Role, Truth[]>, d: Dice): string {
  if (talk.stage === "check") return d.pick(["yes", "that's right", "correct", "yep, everything is right"])
  const { asked } = talk
  assert.ok(asked, `nothing to answer: ${talk.question}`)
  const { who, fields, doubt } = asked
  if (who.role === null) {
    const { sex, ageYears } = personAt(talk.people, who)
    const isDonor = people.donor.some((one) => one.sex === sex && one.age === ageYears)
    return isDonor ? d.pick(["a donor", "the donor", "donor"]) : d.pick(["recipient", "the recipient"])
  }
  const person = people[who.role][who.slot]
  assert.ok(person, `asked about a ${who.role} who does not exist: ${talk.question}`)
  if (doubt?.about === "unit") return person.weight.unit === "kg" ? "kilos" : "pounds"
  if (fields.length === FIELDS.length) return sayValues(person, d)
  const [first, ...rest] = d.shuffle(fields).map((field) => SAY[field](person, d))
  // Now and then one is forgotten again, or answered with a bare number.
  if (fields.length === 1 && fields[0] === "age" && d.next() < 0.5) return String(person.age)
  return d.next() < 0.2 ? first : [first, ...rest].join(", ")
}

describe("made-up conversations", () => {
  it("always end with the right PHM for every pair", () => {
    for (let seed = 1; seed <= 600; seed += 1) {
      const d = dice(seed)
      const everybody = d.next() < 0.5 ? makeCase(d) : [makePerson(d, "donor", null), makePerson(d, "recipient", null)]
      const people = {
        donor: everybody.filter(({ role }) => role === "donor"),
        recipient: everybody.filter(({ role }) => role === "recipient"),
      }
      const count = (role: Role) => `${people[role].length} ${role}${people[role].length > 1 ? "s" : ""}`
      const told: Partial<Record<Role, number>> = {}
      const opening = everybody.slice(0, d.int(0, everybody.length)).map((person) => {
        const nth = (told[person.role] = (told[person.role] ?? 0) + 1)
        const some = d.shuffle<Field>(FIELDS).slice(0, d.int(1, 4))
        const which = people[person.role].length > 1 ? `${person.role} number ${nth}` : `the ${person.role}`
        return `${which} is ${some.map((field) => SAY[field](person, d)).join(", ")}`
      })
      const lines = [`I have ${count("donor")} and ${count("recipient")}. ${opening.join(". ")}`]
      let talk = openTalk(createBoard()).talk
      while (talk.stage !== "result") {
        assert.ok(lines.length < 60, `never finished:\n${lines.join("\n")}`)
        const reply = answer(talk, lines[lines.length - 1])
        talk = reply.talk
        lines.push(reply.say)
        if (talk.stage !== "result") lines.push(doctor(talk, people, d))
      }
      people.donor.forEach((donor, i) => {
        people.recipient.forEach((recipient, j) => {
          const { board } = talk.people
          const match = matchPeople(board.recipient.slots[j], board.donor.slots[i])
          const truth = matchDonorRecipient(metrics(recipient), metrics(donor))
          assert.ok(
            match && Math.abs(match.phmRatio - truth.phmRatio) < 0.002,
            `case ${seed}, donor ${i + 1} and recipient ${j + 1}: ${match?.phmRatio}, not ${truth.phmRatio}\n${lines.join("\n")}`
          )
        })
      })
    }
  })
})

describe("starting from what was typed", () => {
  it("asks only for what is missing", () => {
    let board = boardReducer(createBoard(), { type: "begin", first: "donor" })
    board = boardReducer(board, { type: "sex", sex: "female" })
    assert.equal(openTalk(board).say, "What are the donor’s age, height and weight?")
  })

  it("reads back only what was said, and checks before giving the PHM", () => {
    let board = boardReducer(createBoard(), { type: "begin", first: "donor" })
    board = boardReducer(board, { type: "sex", sex: "female" })
    converse(
      [
        ["40, 5'7, 70 kilos", "Thank you. 40 years old, 5 foot 7, 70 kilos. Now tell me about the recipient."],
        ["52 male 5'10 90 kilos", "Got it. 52-year-old man, 5 foot 10, 90 kilos. Is everything right?"],
      ],
      openTalk(board).talk
    )
  })

  it("just listens when everything is already there", () => {
    const { board } = after(PAIR).people
    const reply = openTalk(board)
    assert.deepEqual([reply.say, reply.listen, reply.talk.stage], ["", true, "result"])
    assert.equal(answer(reply.talk, "what's the PHM?").say, "The PHM ratio is 0.72, severely undersized.")
  })
})

describe("typing in the middle of a conversation", () => {
  const typeWeight = (talk: Talk, digits: string) => {
    let board = boardReducer(talk.people.board, { type: "activate", cell: { role: "recipient", field: "weight" } })
    for (const digit of digits) board = boardReducer(board, { type: "digit", digit })
    return boardReducer(board, { type: "activate", cell: null })
  }

  it("still checks what was said before giving the PHM", () => {
    const talk = after("Donor 40 female 5'7 70 kilos, recipient 52 male 5'10")
    const reply = resume(talk, typeWeight(talk, "90"))
    assert.deepEqual([reply.say, reply.talk.stage], ["Is everything right?", "check"])
  })

  it("settles a question about a value that was typed", () => {
    const talk = after("Donor 40 female 5'7 70 kilos, recipient 52 male 5'10 200 kilos")
    assert.equal(talk.asked?.doubt?.about, "unit")
    const reply = resume(talk, typeWeight(talk, "91"))
    assert.deepEqual([reply.say, reply.talk.stage], ["Is everything right?", "check"])
  })

  it("does not check a case that was only typed, or was checked before", () => {
    const { board } = after(PAIR).people
    assert.equal(resume(openTalk(createBoard()).talk, board).talk.stage, "result")
    const checked = after(PAIR, "yes")
    const typed = resume(checked, typeWeight(checked, "80"))
    assert.deepEqual([typed.say, typed.talk.stage], ["", "result"])
    assert.equal(answer(typed.talk, "what's the PHM?").say, "The PHM ratio is 0.77, undersized.")
  })
})

describe("answers to tap", () => {
  const cases: [string, string[], string[]][] = [
    ["Donor 40 5'7 70 kilos", ["Woman", "Man"], ["female", "male"]],
    ["Donor 12 years old 5'2 40 kilos", ["Girl", "Boy"], ["female", "male"]],
  ]
  for (const [said, choices, sexes] of cases) {
    it(`offers ${choices.join(" or ")}`, () => {
      const talk = after(said)
      assert.deepEqual(choicesFor(talk), choices)
      choices.forEach((choice, i) => {
        assert.equal(answer(talk, choice).talk.people.board.donor.slots[0].sex, sexes[i])
      })
    })
  }

  it("offers the two units, and both ways to read a height", () => {
    const heavy = after("Donor 40 female 5'7 200 kilos")
    assert.deepEqual(choicesFor(heavy), ["200 pounds", "200 kilos"])
    const [pounds, kilos] = choicesFor(heavy).map((choice) => answer(heavy, choice).talk.people.board.donor.slots[0])
    assert.deepEqual([pounds.weightUnit, kilos.weightUnit, kilos.weightKg], ["lb", "kg", 200])
  })

  it("offers donor or recipient, and whoever could be meant", () => {
    const john = after("John is a 52-year-old male, 5'10\", 90 kilos")
    assert.deepEqual(choicesFor(john), ["Donor", "Recipient"])
    assert.deepEqual(usedSlots(answer(john, "Recipient").talk.people.board, "recipient"), [0])
    const both = after(PAIR, "no, 41")
    assert.deepEqual(choicesFor(both), ["The donor", "The recipient"])
    const number = answer(both, "The donor").talk
    assert.deepEqual(choicesFor(number), ["Age", "Weight"])
    assert.equal(answer(number, "Age").talk.people.board.donor.slots[0].ageYears, 41)
    // 41 pounds is impossible at this height, so it can only be kilos.
    assert.equal(answer(number, "Weight").talk.people.board.donor.slots[0].weightKg, 41)
  })

  it("offers yes at the check, and nothing for open questions", () => {
    assert.deepEqual(choicesFor(after(PAIR)), ["Yes"])
    assert.deepEqual(choicesFor(after(PAIR, "yes")), [])
    assert.deepEqual(choicesFor(after("the donor is a 40 year old woman")), [])
  })
})
