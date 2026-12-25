import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { FIELDS, SLOT_LETTERS, createBoard, valueText, type Role } from "../board.ts"
import { samePerson } from "./people.ts"
import { dice, makeCase, roughen, sayCase, type Truth } from "./spoken-cases.ts"
import { everyone, hear, peopleFrom, personAt, type Asked, type People, type Who } from "./understand.ts"
import { tokenize } from "./words.ts"

const letterOf = ({ role, slot }: Who) =>
  role ? `${role === "donor" ? "D" : "R"}${SLOT_LETTERS[slot]}` : `?${slot + 1}`

/** "DA Miami: Male 35 6′0″ 180 lb", with a dash for whatever is missing. */
function show(people: People) {
  return everyone(people).map((who) => {
    const person = personAt(people, who)
    const values = FIELDS.map((field) => valueText(person, field) ?? "-").join(" ")
    return `${letterOf(who)}${person.label ? ` ${person.label}` : ""}: ${values}`
  })
}

const blank = () => peopleFrom(createBoard())
const said = (text: string, base = blank(), asked: Asked = null) => hear(base, asked, text)
const after = (...lines: string[]) => lines.reduce((people, text) => hear(people, null, text).people, blank())

describe("reading spoken numbers", () => {
  const cases: [string, string][] = [
    ["fifty two year old", "52 year old"],
    ["one eighty pounds", "180 pounds"],
    ["one oh five kilos", "105 kilos"],
    ["a hundred and seventy two pounds", "172 pounds"],
    ["two ten pounds", "210 pounds"],
    ["three ten pounds", "310 pounds"],
    ["one eleven kilos", "111 kilos"],
    ["seven zero kilos", "70 kilos"],
    ["one seven zero centimeters", "170 centimeters"],
    ["one point seven five meters", "1.75 meters"],
    ["five eleven one sixty pounds", "5 11 160 pounds"],
    ["five foot ten and a half", "5 foot 10.5"],
    ["five foot four fifty three kilos", "5 foot 4 53 kilos"],
    ["five foot one forty eight years old", "5 foot 1 48 years old"],
    ["donor one forty years old", "donor 1 40 years old"],
    ["age twenty five eight", "age 20 5 8"],
    ["age twenty five foot eight", "age 20 5 foot 8"],
  ]
  for (const [text, expected] of cases) {
    it(text, () => {
      const read = tokenize(text).map((token) => token.text)
      assert.equal(read.join(" "), expected)
    })
  }
})

describe("one person, however it is said", () => {
  const same = "DA: Female 40 5′7″ 150 lb"
  const ways = [
    "The donor is a 40-year-old female, 5'7\", 150 pounds.",
    "150 pounds, 5 foot 7, female, 40 years old donor",
    "donor weight 150 pounds height 5 7 age 40 woman",
    "Donor: 67 inches, 150 lbs, 40F",
    "the donor's a woman, she's 40, five seven, one fifty pounds",
    "a donor, 5’7”, £150, 40-year-old lady",
    "donor is forty, female, 507, 150 pounds",
    "Donor, 5.7 feet"
  ]
  for (const text of ways.slice(0, -1)) {
    it(text, () => assert.deepEqual(show(said(text).people), [same]))
  }

  it("mixes inches with kilos, and centimeters with pounds", () => {
    assert.deepEqual(show(said("recipient 52 male 5'10 90 kilos").people), ["RA: Male 52 5′10″ 90 kg"])
    assert.deepEqual(show(said("recipient 52 male 178 centimeters 198 pounds").people), [
      "RA: Male 52 178 cm 198 lb",
    ])
    assert.deepEqual(show(said("recipient 1 meter 75, 12 stone 4").people), ["RA: - - 1.75 m 172 lb"])
  })

  it("leaves out other numbers", () => {
    const text =
      "Donor 24-year-old male, blood type O, EF 60 percent, on 2 pressors, 300 miles away, 6 foot 1, waiting 3 hours, 88 kilos, creatinine 1.1"
    assert.deepEqual(show(said(text).people), ["DA: Male 24 6′1″ 88 kg"])
  })

  it("follows a correction in the same breath", () => {
    assert.deepEqual(show(said("the recipient is 52, no, 53 years old").people), ["RA: - 53 - -"])
    assert.deepEqual(show(said("the donor is 5'10\", I mean 5'11\"").people), ["DA: - - 5′11″ -"])
    assert.deepEqual(show(said("donor 70 kilos, sorry, 80 kilos").people), ["DA: - - - 80 kg"])
    assert.deepEqual(show(said("the recipient is 53, not 52").people), ["RA: - 53 - -"])
  })
})

describe("several people", () => {
  it("understands the first example they gave", () => {
    const { people } = said(
      "I've got a 52-year-old male, 5'10\", 200 pounds, and I've got 2 possible donors, a female donor 40 years old 5'7\" 70 kilos and a male donor 33 years old 6 feet 80 kilos"
    )
    assert.deepEqual(show(people), [
      "RA: Male 52 5′10″ 200 lb",
      "DA: Female 40 5′7″ 70 kg",
      "DB: Male 33 6′0″ 80 kg",
    ])
  })

  it("takes names of places and people", () => {
    const people = after(
      "Okay, I got a donor in Miami, 35-year-old male, 6 feet, 180 pounds. I got a donor in Fort Lauderdale, 28 male 6'3 240 pounds.",
      "And then I have 2 recipients. John is here, he's 52, 5'10\", 200 pounds, and Sammy is here, she's 33, 5'5, 137 pounds."
    )
    assert.deepEqual(show(people), [
      "DA Miami: Male 35 6′0″ 180 lb",
      "DB Fort Lauderdale: Male 28 6′3″ 240 lb",
      "RA John: Male 52 5′10″ 200 lb",
      "RB Sammy: Female 33 5′5″ 137 lb",
    ])
  })

  it("knows who is meant later, by name or by number", () => {
    const people = after("The Miami donor is 35. The Georgia donor is 40.")
    assert.deepEqual(show(said("Georgia weighs 60 kilos", people).people), [
      "DA Miami: - 35 - -",
      "DB Georgia: - 40 - 60 kg",
    ])
    assert.deepEqual(show(said("the second donor is a woman", people).people)[1], "DB Georgia: Female 40 - -")
    assert.deepEqual(said("Miami", people).named.map(letterOf), ["DA"])
  })

  it("fits a list of names to what follows", () => {
    const people = after(
      "I have 3 recipients, John, Bill, and Sammy.",
      "Bill is 60, 5'8\", 80 kilos. John is a 52-year-old male"
    )
    assert.deepEqual(show(people), ["RA John: Male 52 - -", "RB Bill: - 60 5′8″ 80 kg", "RC Sammy: - - - -"])
  })

  it("holds no more than four a side, and never mixes up a fifth with the others", () => {
    const four = after("donor A is 20, donor B is 30, donor C is 40, donor D is 50")
    for (const text of [
      "another donor, 60 years old, male",
      "another donor, 60 years old. He weighs 80 kilos.",
      "donor E is 60",
      "the fifth donor is a woman, 5 foot 4",
      "the 5th donor is 60. She weighs 60 kilos. She is 5 foot 4.",
      "I have a donor in Tampa, 60, male, 80 kilos. He is 6 feet tall.",
      "donor number 5 is 60 years old",
      "donor 5 is 60 years old",
    ]) {
      const heard = said(text, four)
      assert.equal(heard.full, "donor", text)
      assert.deepEqual(show(heard.people), show(four), text)
    }
  })

  it("knows who is meant, however the phone writes the number", () => {
    const two = show(after("The first donor is 40. The second donor is 30."))
    assert.equal(two.length, 2)
    for (const text of [
      "My 1st donor is 40. My 2nd donor is 30.",
      "Donor 1 is 40. Donor 2 is 30.",
      "Donor one is 40. Donor to is 30.",
      "Donor won is 40. Donor too is 30.",
      "Donor No. 1 is 40. Donor No. 2 is 30.",
      "Donor number 1 is 40. Donor number 2 is 30.",
      "Donor #1 is 40. Donor #2 is 30.",
      "Donor A is 40. Donor B is 30.",
    ]) {
      assert.deepEqual(show(after(text)), two, text)
    }
    const four = "Donor one is 20. Donor two is 30. Donor three is 40."
    assert.deepEqual(
      show(after(`${four} Donor for is 50.`)),
      show(after(`${four} Donor four is 50.`))
    )
  })

  it("does not take a date for a value", () => {
    const heard = said("The donor, admitted on the 25th, is a 40 year old man")
    assert.deepEqual(show(heard.people), show(after("The donor is a 40 year old man")))
    assert.deepEqual(heard.stray, [])
  })

  it("does not take a height for the number of a donor", () => {
    assert.equal(show(after("donor 5 foot 4, 60 kilos")).length, 1)
    assert.equal(show(after("donor 5 11, 180 pounds")).length, 1)
    assert.equal(show(after("donor 4 is 5 foot 4")).length, 1)
  })
})

describe("never guessing", () => {
  it("asks who someone is when nobody said", () => {
    const { people } = said("52 year old man 5 foot 10 90 kilos and a 40 year old woman 5 foot 7 70 kilos")
    assert.deepEqual(show(people), ["?1: Male 52 5′10″ 90 kg", "?2: Female 40 5′7″ 70 kg"])
    const answered = said("the recipient", people, { who: { role: null, slot: 0 }, fields: [] })
    assert.equal(show(answered.people)[0], "RA: Male 52 5′10″ 90 kg")
  })

  it("asks about a weight without a unit, and leaves it empty until then", () => {
    const { people } = said("the donor is 5'7\" and weighs 150")
    assert.deepEqual(show(people), ["DA: - - 5′7″ -"])
    const [doubt] = people.doubts
    assert.deepEqual({ ...doubt, who: null }, { who: null, about: "unit", amount: 150, said: null })
    const answered = said("pounds", people, { who: doubt.who, fields: ["weight"], doubt })
    assert.deepEqual(show(answered.people), ["DA: - - 5′7″ 150 lb"])
    assert.deepEqual(answered.people.doubts, [])
  })

  it("asks when kilos and pounds were probably mixed up", () => {
    const { people } = said("the recipient is 5'10\" and 200 kilos")
    const [doubt] = people.doubts
    assert.deepEqual({ ...doubt, who: null }, { who: null, about: "unit", amount: 200, said: "kg" })
    const asked: Asked = { who: doubt.who, fields: ["weight"], doubt }
    assert.deepEqual(show(said("200 kilos", people, asked).people), ["RA: - - 5′10″ 200 kg"])
    assert.deepEqual(said("200 kilos", people, asked).people.doubts, [])
    assert.deepEqual(show(said("pounds, not kilos", people, asked).people), ["RA: - - 5′10″ 200 lb"])
  })

  it("asks whether 58 is feet and inches", () => {
    const { people } = said("the donor's height is 58")
    const [doubt] = people.doubts
    assert.equal(doubt.about, "feet")
    const asked: Asked = { who: doubt.who, fields: ["height"], doubt }
    assert.deepEqual(show(said("5 foot 8", people, asked).people), ["DA: - - 5′8″ -"])
    assert.deepEqual(show(said("inches", people, asked).people), ["DA: - - 4′10″ -"])
  })

  it("refuses values DonorMan does not cover", () => {
    for (const text of ["the donor is 3 years old", "donor 90 years old", "donor 700 pounds", "donor 18 months old"]) {
      const { people } = said(text)
      assert.equal(people.doubts[0]?.about, "range", text)
      assert.deepEqual(show(people), ["DA: - - - -"], text)
    }
  })

  it("drops the old value when its replacement is refused", () => {
    const people = after("the donor is 40", "the donor is 90 years old")
    assert.deepEqual(show(people), ["DA: - - - -"])
  })

  it("asks which donor when it could be either", () => {
    const people = after("donor A is 40, donor B is 33", "the donor weighs 80 kilos")
    assert.deepEqual(people.waiting?.among.map(letterOf), ["DA", "DB"])
    assert.deepEqual(show(said("the second one", people).people), ["DA: - 40 - -", "DB: - 33 - 80 kg"])
  })
})

describe("short answers", () => {
  const people = after("The donor is a female, 5'7, 70 kilos")
  const donor: Who = { role: "donor", slot: 0 }

  it("uses the question to know what a number is", () => {
    const heard = said("40", people, { who: donor, fields: ["age"] })
    assert.deepEqual(show(heard.people), ["DA: Female 40 5′7″ 70 kg"])
    const [doubt] = said("no, 41", heard.people).people.doubts
    assert.deepEqual({ ...doubt, who: null }, { who: null, about: "number", number: 41, fields: ["age", "weight"] })
    assert.deepEqual(show(said("she's 41", heard.people).people), ["DA: Female 41 5′7″ 70 kg"])
  })

  it("takes a name on its own when someone new was asked about", () => {
    const next: Asked = { who: { role: "recipient", slot: 1 }, fields: [...FIELDS] }
    const base = after("The donor is 40, recipient John is 52, male, 5'10, 90 kilos")
    const name = (text: string, asked: Asked = next) => {
      const { people, labeled } = said(text, base, asked)
      return labeled.length > 0 ? personAt(people, { role: "recipient", slot: 1 }).label : null
    }
    assert.equal(name("Bill."), "Bill")
    assert.equal(name("Um, Mary Jo Smith."), "Mary Jo Smith")
    assert.equal(name("Okay, so it's Mr. Lee."), "Mr Lee")
    assert.equal(name("The next one is Maria."), "Maria")
    assert.equal(name("His name is Will."), "Will")
    for (const other of ["Hmm.", "Okay.", "One second.", "Let me look.", "John.", "Sounds good.", "Cancel."]) {
      assert.equal(name(other), null, other)
    }
    // Anywhere else it could be about anything.
    assert.equal(name("Bill.", null), null)
    assert.equal(name("Bill.", { ...next, fields: ["height", "weight"] }), null)
  })

  it("takes “the donor” for whoever is asked about, not for someone who is already there", () => {
    const base = after("Donor 40 female 5'7 70 kilos, recipient 52 male 5'10 90 kilos")
    const next: Asked = { who: { role: "donor", slot: 1 }, fields: [...FIELDS] }
    const donors = (text: string, asked: Asked = next) =>
      show(hear(base, asked, text).people).filter((line) => line.startsWith("D"))
    const first = "DA: Female 40 5′7″ 70 kg"
    assert.deepEqual(donors("the donor is 35"), [first, "DB: - 35 - -"])
    assert.deepEqual(donors("the Miami donor"), [first, "DB Miami: - - - -"])
    assert.deepEqual(donors("The Miami donor is 40."), [first, "DB Miami: - 40 - -"])
    assert.deepEqual(donors("the donor is a 40 year old woman"), [first, "DB: Female 40 - -"])
    assert.deepEqual(donors("I have another donor. The donor is 35.", null), [first, "DB: - 35 - -"])
    // The first one can still be corrected.
    assert.deepEqual(donors("no, the donor is 41"), ["DA: Female 41 5′7″ 70 kg"])
    assert.deepEqual(donors("donor A is 41"), ["DA: Female 41 5′7″ 70 kg"])
    assert.deepEqual(donors("Donor A is 41. The donor weighs 80 kilos."), ["DA: Female 41 5′7″ 80 kg"])
    assert.deepEqual(donors("the donor is 41", null), ["DA: Female 41 5′7″ 70 kg"])
  })

  it("places several numbers when only one way makes sense", () => {
    const female = after("the donor is female")
    const asked: Asked = { who: donor, fields: ["age", "height", "weight"] }
    assert.deepEqual(show(said("40, 5'7\", 70 kilos", female, asked).people), ["DA: Female 40 5′7″ 70 kg"])
    assert.deepEqual(show(said("70 kilos and 40", female, asked).people), ["DA: Female 40 - 70 kg"])
  })
})

/* ── Thousands of made-up cases ────────────────────────────────────────── */

function mistakes(truth: Truth[], people: People): string[] {
  return (["donor", "recipient"] as Role[]).flatMap((role) => {
    const side = truth.filter((person) => person.role === role)
    const extra = everyone(people).filter((who) => who.role === role).length > side.length
    const wrong = side.flatMap((person, slot) => {
      const { sex, ageYears, heightM, weightKg, label } = people.board[role].slots[slot]
      const height = "cm" in person.height ? person.height.cm / 100 : person.height.inches * 0.0254
      const weight = person.weight.amount / (person.weight.unit === "kg" ? 1 : 2.2046226218)
      return [
        ...(label && person.name && !samePerson(label, person.name) ? ["name"] : []),
        ...(sex !== null && sex !== person.sex ? ["sex"] : []),
        ...(ageYears !== null && ageYears !== person.age ? ["age"] : []),
        ...(heightM !== null && Math.abs(heightM - height) > 0.002 ? ["height"] : []),
        ...(weightKg !== null && Math.abs(weightKg - weight) > 0.05 ? ["weight"] : []),
      ].map((field) => `${role} ${slot + 1} ${field}`)
    })
    return extra ? [...wrong, `too many ${role}s`] : wrong
  })
}

const isWhole = (truth: Truth[], people: People) =>
  everyone(people).length === truth.length &&
  everyone(people).every((who) => FIELDS.every((field) => valueText(personAt(people, who), field) !== null))

describe("made-up cases in random order, units and wording", () => {
  it("gets every value right in 3000 cases", () => {
    let whole = 0
    for (let seed = 1; seed <= 3000; seed += 1) {
      const d = dice(seed)
      const truth = makeCase(d)
      const text = sayCase(truth, d)
      const { people } = said(text)
      assert.deepEqual(mistakes(truth, people), [], `case ${seed}: ${text}`)
      if (isWhole(truth, people)) whole += 1
    }
    assert.ok(whole >= 2990, `${whole} of 3000 needed no question`)
  })

  it("is hardly ever wrong with ums, side details and no punctuation", () => {
    let wrong = 0
    let whole = 0
    for (let seed = 1; seed <= 3000; seed += 1) {
      const d = dice(seed)
      const truth = makeCase(d)
      const { people } = said(roughen(sayCase(truth, d), d))
      if (mistakes(truth, people).length > 0) wrong += 1
      else if (isWhole(truth, people)) whole += 1
    }
    assert.ok(wrong <= 6, `${wrong} of 3000 had a wrong value`)
    assert.ok(whole >= 2850, `${whole} of 3000 needed no question`)
  })
})
