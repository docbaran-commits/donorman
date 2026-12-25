import assert from "node:assert/strict"
import { describe, it } from "node:test"

import {
  SLOT_LETTERS,
  allPairs,
  boardReducer,
  createBoard,
  echoValue,
  formatHeight,
  formatWeight,
  isEmptyBoard,
  isNewcomer,
  matchOf,
  personOf,
  stillNeeded,
  titleOf,
  usedSlots,
  type Action,
  type Board,
} from "./board.ts"
import { matchDonorRecipient, totalInchesToM } from "./phm.ts"
import { describeDifference, ratioText, scalePercent, verdictFor } from "./verdict.ts"

function run(board: Board, ...actions: Action[]) {
  return actions.reduce(boardReducer, board)
}

function type(digits: string): Action[] {
  return [...digits].map((digit) => ({ type: "digit", digit }))
}

const height = (feet: number, inches: number): Action[] => [
  { type: "feet", feet },
  { type: "inches", inches },
]

const recipientEntry: Action[] = [
  { type: "sex", sex: "male" },
  ...type("55"),
  ...height(5, 7),
  ...type("70"),
  { type: "next" },
]

const donorEntry: Action[] = [
  { type: "sex", sex: "female" },
  ...type("40"),
  ...height(5, 7),
  ...type("70"),
  { type: "next" },
]

const where = (board: Board) => {
  if (board.active) return `${board.active.role} ${board.active.field}`
  return matchOf(board) ? "results" : "start"
}

/** A blank board on which someone chose to type the recipient first. */
const start = run(createBoard(), { type: "begin", first: "recipient" })

describe("entry flow", () => {
  it("starts blank, asking for nothing until someone chooses", () => {
    const board = createBoard()
    assert.equal(where(board), "start")
    assert.equal(isEmptyBoard(board), true)
    assert.equal(matchOf(board), null)
    assert.equal(run(board, ...type("55")), board)
  })

  it("asks for the recipient's sex when the recipient goes first", () => {
    assert.equal(where(start), "recipient sex")
    assert.equal(stillNeeded(start), "Enter the recipient, then the donor.")
  })

  it("can take the donor first instead", () => {
    let board = run(createBoard(), { type: "begin", first: "donor" })
    assert.equal(where(board), "donor sex")
    assert.equal(stillNeeded(board), "Enter the donor, then the recipient.")
    board = run(board, ...donorEntry)
    assert.equal(where(board), "recipient sex")
    assert.equal(stillNeeded(board), "Now enter the recipient.")
    board = run(board, ...recipientEntry)
    assert.equal(where(board), "results")
    assert.equal(matchOf(board)?.phmRatio.toFixed(2), "0.85")
    // Whoever went first keeps the top spot for the next case.
    assert.equal(run(board, { type: "start-over" }).first, "donor")
  })

  it("walks through all eight values and matches the PHM formulas", () => {
    let board = run(start, ...recipientEntry)
    assert.equal(where(board), "donor sex")
    assert.equal(stillNeeded(board), "Now enter the donor.")
    board = run(board, ...donorEntry)
    assert.equal(where(board), "results")
    assert.equal(stillNeeded(board), null)
    const expected = matchDonorRecipient(
      { sex: "male", ageYears: 55, heightM: totalInchesToM(67), weightKg: 70 },
      { sex: "female", ageYears: 40, heightM: totalInchesToM(67), weightKg: 70 }
    )
    assert.equal(matchOf(board)?.phmRatio, expected.phmRatio)
    assert.equal(matchOf(board)?.phmRatio.toFixed(2), "0.85")
  })

  it("moves on by itself after age and height, but waits on weight", () => {
    let board = run(start, { type: "sex", sex: "male" }, ...type("5"))
    assert.equal(where(board), "recipient age")
    board = run(board, ...type("5"))
    assert.equal(where(board), "recipient height")
    board = run(board, ...height(6, 11))
    assert.equal(where(board), "recipient weight")
    board = run(board, ...type("102"))
    assert.equal(where(board), "recipient weight")
    board = run(board, ...type(".5"))
    assert.equal(where(board), "donor sex")
    assert.equal(personOf(board, "recipient").weightKg, 102.5)
  })

  it("lets a value be skipped and comes back to it", () => {
    let board = run(start, { type: "sex", sex: "male" }, { type: "next" })
    assert.equal(where(board), "recipient height")
    board = run(board, ...height(5, 7), ...type("70"), { type: "next" }, ...donorEntry)
    assert.equal(where(board), "recipient age")
    assert.equal(stillNeeded(board), "Still needed: recipient age.")
    assert.equal(matchOf(board), null)
  })

  it("returns to the results after correcting one value", () => {
    const done = run(start, ...recipientEntry, ...donorEntry)
    const fixed = run(
      done,
      { type: "activate", cell: { role: "donor", field: "age" } },
      ...type("33")
    )
    assert.equal(where(fixed), "results")
    assert.equal(personOf(fixed, "donor").ageYears, 33)
  })
})

describe("no stale or adjusted numbers", () => {
  const done = run(start, ...recipientEntry, ...donorEntry)
  const onDonorWeight = run(done, {
    type: "activate",
    cell: { role: "donor", field: "weight" },
  })

  it("keeps the value when a cell is opened and left alone", () => {
    const board = run(onDonorWeight, { type: "activate", cell: null })
    assert.equal(personOf(board, "donor").weightKg, 70)
  })

  it("answers as soon as the number is whole, never from a half-typed one", () => {
    assert.equal(matchOf(run(onDonorWeight, ...type("8"))), null)
    assert.equal(personOf(run(onDonorWeight, ...type("85")), "donor").weightKg, 85)
    // 10 kg could still become 102 kg, so it waits for the third digit or Done.
    const ten = run(onDonorWeight, ...type("10"))
    assert.equal(matchOf(ten), null)
    assert.equal(personOf(run(ten, ...type("2")), "donor").weightKg, 102)
    const small = run(ten, { type: "next" })
    assert.equal(where(small), "results")
    assert.equal(personOf(small, "donor").weightKg, 10)
    // Going past the limit takes the answer away again.
    assert.equal(matchOf(run(onDonorWeight, ...type("850"))), null)
  })

  it("does not mistake the first digit of an age for the age", () => {
    const five = run(start, { type: "sex", sex: "male" }, ...type("5"))
    assert.equal(personOf(five, "recipient").ageYears, null)
    assert.equal(personOf(run(five, { type: "next" }), "recipient").ageYears, 5)
  })

  it("refuses a height outside the range in feet and inches too", () => {
    const at = run(start, { type: "sex", sex: "male" }, ...type("55"))
    const tall = run(at, ...height(7, 11))
    assert.equal(where(tall), "recipient height")
    assert.match(tall.error ?? "", /3′0″ to 7′6½″/)
    assert.equal(personOf(tall, "recipient").heightM, null)
    assert.equal(where(run(tall, { type: "inches", inches: 0 })), "recipient weight")
    assert.equal(where(run(at, ...height(3, 0))), "recipient weight")
    const tallest = run(at, { type: "feet", feet: 7 }, { type: "half" }, { type: "inches", inches: 6 })
    assert.equal(where(tallest), "recipient weight")
  })

  it("refuses out-of-range values instead of clamping them", () => {
    let board = run(start, { type: "sex", sex: "male" }, ...type("85"))
    assert.equal(where(board), "recipient age")
    assert.match(board.error ?? "", /5 to 80/)
    assert.equal(personOf(board, "recipient").ageYears, null)
    board = run(board, ...type("58"))
    assert.equal(personOf(board, "recipient").ageYears, 58)
    assert.equal(where(board), "recipient height")
  })

  it("will not move past a value that is too low", () => {
    const board = run(onDonorWeight, ...type("7"), { type: "next" })
    assert.equal(where(board), "donor weight")
    assert.match(board.error ?? "", /9 to 273 kg/)
  })

  it("leaves a cell blank if it is abandoned with a bad number", () => {
    const board = run(onDonorWeight, ...type("7"), {
      type: "activate",
      cell: { role: "donor", field: "age" },
    })
    assert.equal(personOf(board, "donor").weightKg, null)
    assert.equal(matchOf(board), null)
  })

  it("clears an untouched value with one backspace", () => {
    const board = run(onDonorWeight, { type: "backspace" })
    assert.equal(personOf(board, "donor").weightKg, null)
    assert.equal(board.draft.text, "")
  })
})

describe("units", () => {
  const atWeight = run(
    start,
    { type: "sex", sex: "male" },
    ...type("55"),
    ...height(5, 7)
  )

  it("converts a stored weight when the unit is switched", () => {
    const board = run(
      atWeight,
      ...type("70"),
      { type: "next" },
      { type: "activate", cell: { role: "recipient", field: "weight" } },
      { type: "weight-unit", unit: "lb" }
    )
    assert.equal(personOf(board, "recipient").weightKg, 70)
    assert.equal(formatWeight(70, "lb"), "154.3 lb")
  })

  it("applies the unit to digits that were just typed", () => {
    const board = run(atWeight, ...type("160"), { type: "weight-unit", unit: "lb" })
    const person = personOf(board, "recipient")
    assert.equal(formatWeight(person.weightKg ?? 0, "lb"), "160 lb")
    assert.equal(echoValue(person, "weight"), "73 kg")
  })

  it("offers the chosen unit to the other person, unless already entered", () => {
    const lb = run(atWeight, { type: "weight-unit", unit: "lb" })
    assert.equal(personOf(lb, "donor").weightUnit, "lb")
    const both = run(start, ...recipientEntry, ...donorEntry)
    const one = run(
      both,
      { type: "activate", cell: { role: "donor", field: "weight" } },
      { type: "weight-unit", unit: "lb" }
    )
    assert.equal(personOf(one, "recipient").weightUnit, "kg")
  })

  it("accepts the full 20 to 600 lb range", () => {
    const board = run(atWeight, { type: "weight-unit", unit: "lb" })
    assert.equal(where(run(board, ...type("600"), { type: "next" })), "donor sex")
    assert.equal(where(run(board, ...type("20"), { type: "next" })), "donor sex")
    assert.match(run(board, ...type("601")).error ?? "", /20 to 600 lb/)
  })

  it("reads heights in every unit, including half inches", () => {
    const at = run(start, { type: "sex", sex: "male" }, ...type("55"))
    const half = run(at, { type: "feet", feet: 5 }, { type: "half" }, { type: "inches", inches: 7 })
    assert.equal(formatHeight(personOf(half, "recipient").heightM ?? 0, "ftin"), "5′7½″")
    const cm = run(at, { type: "height-unit", unit: "cm" }, ...type("170"))
    assert.equal(personOf(cm, "recipient").heightM, 1.7)
    assert.equal(echoValue(personOf(cm, "recipient"), "height"), "5′7″")
    const m = run(at, { type: "height-unit", unit: "m" }, ...type("170"))
    assert.equal(personOf(m, "recipient").heightM, 1.7)
    assert.equal(formatHeight(totalInchesToM(71.9), "ftin"), "6′0″")
  })

  it("accepts inches before feet", () => {
    const at = run(start, { type: "sex", sex: "male" }, ...type("55"))
    const pending = run(at, { type: "inches", inches: 11 })
    assert.equal(where(pending), "recipient height")
    assert.equal(where(run(pending, { type: "feet", feet: 5 })), "recipient weight")
  })
})

describe("several donors and recipients", () => {
  const done = run(start, ...recipientEntry, ...donorEntry)
  const name = (role: "recipient" | "donor", label: string): Action => ({
    type: "label",
    role,
    label,
  })

  it("adds a second donor without touching the first", () => {
    let board = run(done, { type: "add", role: "donor" })
    assert.equal(where(board), "donor sex")
    assert.equal(matchOf(board), null)
    board = run(board, { type: "select", donor: 0 })
    assert.equal(where(board), "results")
    assert.equal(matchOf(board)?.phmRatio.toFixed(2), "0.85")
  })

  it("goes back to whoever was shown when nobody is added after all", () => {
    const two = run(done, { type: "add", role: "donor" }, ...donorEntry)
    for (const shown of [0, 1]) {
      const adding = run(two, { type: "select", donor: shown }, { type: "add", role: "donor" })
      assert.equal(isNewcomer(adding, "donor"), true)
      // Looking at another empty place in between changes nothing.
      const board = run(adding, { type: "select", donor: 3 }, { type: "cancel-add", role: "donor" })
      assert.equal(where(board), "results")
      assert.equal(board.donor.index, shown)
    }
    assert.equal(isNewcomer(done, "donor"), false)
    assert.equal(isNewcomer(start, "recipient"), false)
  })

  it("asks for whoever is missing before it shows a result", () => {
    const board = run(
      start,
      ...recipientEntry,
      { type: "add", role: "recipient" },
      { type: "sex", sex: "male" },
      { type: "select", recipient: 0 }
    )
    assert.equal(where(board), "donor sex")
  })

  it("has room for four on each side and ignores a fifth", () => {
    assert.equal(SLOT_LETTERS.length, 4)
    let board = done
    for (let i = 1; i < 4; i += 1) board = run(board, { type: "add", role: "donor" }, ...donorEntry)
    assert.deepEqual(usedSlots(board, "donor"), [0, 1, 2, 3])
    assert.equal(run(board, { type: "add", role: "donor" }), board)
    assert.equal(run(board, { type: "select", donor: 4 }), board)
  })

  it("lists every combination, skipping anyone unfinished", () => {
    const board = run(
      done,
      { type: "add", role: "donor" },
      ...donorEntry,
      { type: "add", role: "recipient" },
      ...recipientEntry
    )
    assert.deepEqual(
      allPairs(board).map((p) => [p.recipient, p.donor]),
      [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
      ]
    )
    const unfinished = run(board, { type: "add", role: "donor" }, { type: "sex", sex: "male" })
    assert.equal(allPairs(unfinished).length, 4)
    assert.deepEqual(usedSlots(unfinished, "donor"), [0, 1, 2])
  })

  it("jumps straight to any pair", () => {
    const board = run(done, { type: "add", role: "donor" }, ...donorEntry, {
      type: "add",
      role: "recipient",
    }, ...recipientEntry)
    const pair = run(board, { type: "select", recipient: 0, donor: 1 })
    assert.equal(where(pair), "results")
    assert.deepEqual([pair.recipient.index, pair.donor.index], [0, 1])
  })

  it("calls people by name, or by letter once there are several", () => {
    assert.equal(titleOf(done, "donor"), "Donor")
    const two = run(done, { type: "add", role: "donor" })
    assert.equal(titleOf(two, "donor"), "Donor B")
    const named = run(two, name("donor", "Miami"))
    assert.equal(titleOf(named, "donor"), "Miami")
    assert.equal(titleOf(named, "donor", 0), "Donor A")
    assert.equal(titleOf(named, "recipient"), "Recipient")
  })

  it("clears one person and leaves everyone else alone", () => {
    const board = run(done, { type: "clear", role: "donor" })
    assert.equal(where(board), "donor sex")
    assert.equal(personOf(board, "recipient").weightKg, 70)
    assert.equal(personOf(board, "donor").weightKg, null)
    assert.deepEqual(usedSlots(board, "donor"), [])
  })

  it("starts over but keeps the chosen units", () => {
    const lb = run(
      done,
      { type: "activate", cell: { role: "donor", field: "weight" } },
      { type: "weight-unit", unit: "lb" }
    )
    const board = run(lb, { type: "start-over" })
    assert.equal(where(board), "start")
    assert.equal(isEmptyBoard(board), true)
    assert.equal(personOf(board, "donor").weightUnit, "lb")
    assert.deepEqual(run(board, { type: "restore", board: lb }), lb)
  })
})
describe("verdict", () => {
  it("uses the same cutoffs as the PHM bands", () => {
    assert.equal(verdictFor(0.749).title, "Severely undersized")
    assert.equal(verdictFor(0.75).title, "Undersized")
    assert.equal(verdictFor(0.859).title, "Undersized")
    assert.equal(verdictFor(0.86).title, "Acceptable size")
    assert.equal(verdictFor(1.2).title, "Acceptable size")
    assert.equal(verdictFor(1.21).title, "Oversized")
  })

  it("never shows a ratio that contradicts its verdict", () => {
    assert.equal(ratioText(0.8545), "0.85")
    assert.equal(ratioText(0.857), "0.857")
    assert.equal(ratioText(0.8599), "0.8599")
    assert.equal(ratioText(0.86), "0.86")
    assert.equal(ratioText(1.204), "1.204")
    assert.equal(ratioText(0.7481), "0.748")
    for (let ratio = 0.3; ratio < 2; ratio += 0.00037) {
      assert.equal(verdictFor(Number(ratioText(ratio))).title, verdictFor(ratio).title)
    }
  })

  it("puts an equal match in the middle of the scale", () => {
    assert.equal(scalePercent(1), 50)
    assert.equal(scalePercent(0.1), 0)
    assert.equal(scalePercent(3), 100)
  })

  it("says which way the difference goes", () => {
    assert.equal(describeDifference(-14.93), "Donor heart is 14.9% smaller")
    assert.equal(describeDifference(8), "Donor heart is 8.0% larger")
    assert.equal(describeDifference(-0.01), "Same predicted heart size")
  })
})
