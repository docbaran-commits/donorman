/**
 * Entry logic for the calculator: which value is being asked for, what has been
 * typed so far, and where to go next. No React and no DOM, so the whole entry
 * flow can be tested directly.
 *
 * Three rules matter for safety:
 * - Nothing is pre-filled. A result exists only when all eight values were entered.
 * - Out-of-range numbers are refused with a message, never silently adjusted.
 * - A number that is only half typed is never used for a result.
 */
import {
  MAX_AGE_YEARS,
  MAX_WEIGHT_KG,
  MAX_WEIGHT_LB,
  MIN_AGE_YEARS,
  MIN_WEIGHT_KG,
  MIN_WEIGHT_LB,
  combineFeetInches,
  isValidAdultMetrics,
  kgToLb,
  lbToKg,
  mToTotalInches,
  matchDonorRecipient,
  totalInchesToM,
  type HeightUnit,
  type MatchResult,
  type PersonMetrics,
  type Sex,
  type WeightUnit,
} from "./phm.ts"

export type Role = "recipient" | "donor"
export type Field = "sex" | "age" | "height" | "weight"

export const ROLES: readonly Role[] = ["recipient", "donor"]
export const FIELDS: readonly Field[] = ["sex", "age", "height", "weight"]
/** Room for four recipients and four donors. Unused ones simply stay blank. */
export const SLOT_LETTERS = ["A", "B", "C", "D"] as const
export const FEET_CHOICES = [3, 4, 5, 6, 7] as const
export const LABEL_MAX_LENGTH = 80

/** Same limits as isValidAdultMetrics in phm.ts. */
const MIN_HEIGHT_CM = 90
const MAX_HEIGHT_CM = 230

export type Person = {
  sex: Sex | null
  ageYears: number | null
  heightM: number | null
  weightKg: number | null
  heightUnit: HeightUnit
  weightUnit: WeightUnit
  /** Optional name, such as "Miami". Never sent anywhere by the app. */
  label: string
}

export type Side = {
  slots: Person[]
  /** Who is shown. */
  index: number
  /** Who was shown before someone new was started, to go back to. */
  back: number
}
export type Cell = { role: Role; field: Field }

export type Draft = {
  /** Digits typed so far. null = untouched, so the cell shows its stored value. */
  text: string | null
  /** Feet-and-inches choices, which are tapped rather than typed. */
  feet: number | null
  inches: number | null
  half: boolean
}

export type Board = {
  /** Who is entered first, and so sits on top. */
  first: Role
  recipient: Side
  donor: Side
  active: Cell | null
  draft: Draft
  error: string | null
}

export type Action =
  | { type: "begin"; first: Role }
  | { type: "activate"; cell: Cell | null }
  | { type: "sex"; sex: Sex }
  | { type: "digit"; digit: string }
  | { type: "backspace" }
  | { type: "feet"; feet: number }
  | { type: "inches"; inches: number }
  | { type: "half" }
  | { type: "height-unit"; unit: HeightUnit }
  | { type: "weight-unit"; unit: WeightUnit }
  | { type: "next" }
  | { type: "add"; role: Role }
  /** Nobody is added after all. */
  | { type: "cancel-add"; role: Role }
  /** Show another recipient, another donor, or a whole new pair. */
  | { type: "select"; recipient?: number; donor?: number }
  | { type: "label"; role: Role; label: string }
  | { type: "clear"; role: Role }
  | { type: "start-over" }
  | { type: "restore"; board: Board }

const EMPTY_DRAFT: Draft = { text: null, feet: null, inches: null, half: false }

export function blankPerson(like?: Pick<Person, "heightUnit" | "weightUnit">): Person {
  return {
    sex: null,
    ageYears: null,
    heightM: null,
    weightKg: null,
    heightUnit: like?.heightUnit ?? "ftin",
    weightUnit: like?.weightUnit ?? "kg",
    label: "",
  }
}

/** A blank board. Nothing is asked for until someone chooses how to start. */
export function createBoard(like?: Board): Board {
  const side = (role: Role): Side => ({
    slots: SLOT_LETTERS.map(() => blankPerson(like && personOf(like, role))),
    index: 0,
    back: 0,
  })
  return {
    first: like?.first ?? "recipient",
    recipient: side("recipient"),
    donor: side("donor"),
    active: null,
    draft: EMPTY_DRAFT,
    error: null,
  }
}

/* ── Reading the board ─────────────────────────────────────────────────── */

export function personOf(board: Board, role: Role): Person {
  return board[role].slots[board[role].index]
}

/** Recipient and donor, in the order they are entered and shown. */
export function rolesInOrder(board: Board): readonly [Role, Role] {
  return board.first === "donor" ? ["donor", "recipient"] : ["recipient", "donor"]
}

export function hasValue(person: Person, field: Field) {
  if (field === "sex") return person.sex !== null
  if (field === "age") return person.ageYears !== null
  if (field === "height") return person.heightM !== null
  return person.weightKg !== null
}

export function missingFields(person: Person): Field[] {
  return FIELDS.filter((field) => !hasValue(person, field))
}

export function isBlank(person: Person) {
  return missingFields(person).length === FIELDS.length && person.label.trim() === ""
}

/** The slots on one side that hold someone, finished or not. */
export function usedSlots(board: Board, role: Role): number[] {
  return board[role].slots.flatMap((slot, i) => (isBlank(slot) ? [] : [i]))
}

export function isEmptyBoard(board: Board) {
  return ROLES.every((role) => usedSlots(board, role).length === 0)
}

/** Whether someone was added next to others, with nothing entered about them yet. */
export function isNewcomer(board: Board, role: Role) {
  return isBlank(personOf(board, role)) && usedSlots(board, role).length > 0
}

/** What to call someone: their name, or "Donor", or "Donor B" when there are several. */
export function titleOf(board: Board, role: Role, index = board[role].index): string {
  const { slots } = board[role]
  const label = slots[index].label.trim()
  if (label !== "") return label
  const name = role === "recipient" ? "Recipient" : "Donor"
  const alone = index === 0 && usedSlots(board, role).every((i) => i === 0)
  return alone ? name : `${name} ${SLOT_LETTERS[index]}`
}

function metricsOf(person: Person): PersonMetrics | null {
  const { sex, ageYears, heightM, weightKg } = person
  if (sex === null || ageYears === null || heightM === null || weightKg === null) return null
  const metrics = { sex, ageYears, heightM, weightKg }
  return isValidAdultMetrics(metrics) ? metrics : null
}

export function matchPeople(recipient: Person, donor: Person): MatchResult | null {
  const r = metricsOf(recipient)
  const d = metricsOf(donor)
  return r && d ? matchDonorRecipient(r, d) : null
}

export function matchOf(board: Board): MatchResult | null {
  return matchPeople(personOf(board, "recipient"), personOf(board, "donor"))
}

export type Pair = { recipient: number; donor: number; match: MatchResult }

/** Every recipient with every donor, as far as their numbers are complete. */
export function allPairs(board: Board): Pair[] {
  return usedSlots(board, "donor").flatMap((donor) =>
    usedSlots(board, "recipient").flatMap((recipient) => {
      const match = matchPeople(board.recipient.slots[recipient], board.donor.slots[donor])
      return match ? [{ recipient, donor, match }] : []
    })
  )
}

/** What the result area says while numbers are still missing. */
export function stillNeeded(board: Board): string | null {
  const [first, second] = rolesInOrder(board)
  const [a, b] = [first, second].map((role) => missingFields(personOf(board, role)))
  if (a.length === 0 && b.length === 0) return null
  if (a.length === 0 && b.length === FIELDS.length) return `Now enter the ${second}.`
  if (b.length === 0 && a.length === FIELDS.length) return `Now enter the ${first}.`
  if (b.length === FIELDS.length) return `Enter the ${first}, then the ${second}.`
  // Someone has started on the second person, so name exactly what was left behind.
  const parts: string[] = []
  if (a.length > 0) parts.push(`${first} ${joinWords(a)}`)
  if (b.length > 0) parts.push(`${second} ${joinWords(b)}`)
  return `Still needed: ${parts.join("; ")}.`
}

export function joinWords(words: string[]) {
  if (words.length < 2) return words.join("")
  return `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`
}

/** The next empty value after `from`, looping round once. null = all entered. */
export function nextMissing(board: Board, from: Cell | null): Cell | null {
  const order: Cell[] = rolesInOrder(board).flatMap((role) =>
    FIELDS.map((field) => ({ role, field }))
  )
  const start = from
    ? order.findIndex((c) => c.role === from.role && c.field === from.field) + 1
    : 0
  for (let i = 0; i < order.length; i += 1) {
    const cell = order[(start + i) % order.length]
    if (!hasValue(personOf(board, cell.role), cell.field)) return cell
  }
  return null
}

/* ── Showing values ────────────────────────────────────────────────────── */

function trimNumber(n: number, digits: number) {
  return Number(n.toFixed(digits)).toString()
}

function splitHalfInches(heightM: number) {
  const halves = Math.round(mToTotalInches(heightM) * 2)
  return {
    feet: Math.floor(halves / 24),
    inches: Math.floor((halves % 24) / 2),
    half: halves % 2 === 1,
  }
}

export function formatHeight(heightM: number, unit: HeightUnit) {
  if (unit === "cm") return `${Math.round(heightM * 100)} cm`
  if (unit === "m") return `${heightM.toFixed(2)} m`
  const { feet, inches, half } = splitHalfInches(heightM)
  return `${feet}′${inches}${half ? "½" : ""}″`
}

export function formatWeight(weightKg: number, unit: WeightUnit) {
  return unit === "kg" ? `${trimNumber(weightKg, 1)} kg` : `${trimNumber(kgToLb(weightKg), 1)} lb`
}

/** A stored value as it reads on screen, or null when it has not been entered. */
export function valueText(person: Person, field: Field): string | null {
  if (field === "sex") {
    return person.sex === null ? null : person.sex === "female" ? "Female" : "Male"
  }
  if (field === "age") return person.ageYears === null ? null : String(person.ageYears)
  if (field === "height") {
    return person.heightM === null ? null : formatHeight(person.heightM, person.heightUnit)
  }
  return person.weightKg === null ? null : formatWeight(person.weightKg, person.weightUnit)
}

/** The same value in the other unit, so a kg/lb or cm/ft mix-up is obvious. */
export function echoValue(person: Person, field: Field): string | null {
  if (field === "height" && person.heightM !== null) {
    return formatHeight(person.heightM, person.heightUnit === "ftin" ? "cm" : "ftin")
  }
  if (field === "weight" && person.weightKg !== null) {
    const other = person.weightUnit === "kg" ? "lb" : "kg"
    const n = other === "lb" ? kgToLb(person.weightKg) : person.weightKg
    return `${Math.round(n)} ${other}`
  }
  return null
}

/** Typed digits as they should read, e.g. "17" in metres shows as "1.7". */
export function formatDraft(person: Person, field: Field, text: string) {
  if (field === "height" && person.heightUnit === "m" && text.length > 1) {
    return `${text[0]}.${text.slice(1)}`
  }
  return text
}

/* ── Typing ────────────────────────────────────────────────────────────── */

type Kind = "age" | "cm" | "m" | "kg" | "lb"

function kindOf(person: Person, field: Field): Kind | null {
  if (field === "age") return "age"
  if (field === "weight") return person.weightUnit
  if (field === "height" && person.heightUnit !== "ftin") return person.heightUnit
  return null
}

const RULES: Record<Kind, { min: number; max: number; message: string }> = {
  age: {
    min: MIN_AGE_YEARS,
    max: MAX_AGE_YEARS,
    message: `DonorMan covers ages ${MIN_AGE_YEARS} to ${MAX_AGE_YEARS}.`,
  },
  cm: {
    min: MIN_HEIGHT_CM,
    max: MAX_HEIGHT_CM,
    message: `Height must be ${MIN_HEIGHT_CM} to ${MAX_HEIGHT_CM} cm.`,
  },
  // Metres are typed as three digits: 1 7 0 is 1.70 m.
  m: {
    min: MIN_HEIGHT_CM,
    max: MAX_HEIGHT_CM,
    message: `Height must be ${(MIN_HEIGHT_CM / 100).toFixed(2)} to ${(MAX_HEIGHT_CM / 100).toFixed(2)} m.`,
  },
  kg: {
    min: MIN_WEIGHT_KG,
    max: MAX_WEIGHT_KG,
    message: `Weight must be ${MIN_WEIGHT_KG} to ${MAX_WEIGHT_KG} kg.`,
  },
  lb: {
    min: MIN_WEIGHT_LB,
    max: MAX_WEIGHT_LB,
    message: `Weight must be ${MIN_WEIGHT_LB} to ${MAX_WEIGHT_LB} lb.`,
  },
}

/** MAX_HEIGHT_CM as the tallest half inch that still fits. */
const FEET_MESSAGE = "Height must be 3′0″ to 7′6½″."

function appendKey(text: string, key: string, kind: Kind) {
  if (key === ".") {
    return (kind === "kg" || kind === "lb") && text !== "" && !text.includes(".")
      ? `${text}.`
      : text
  }
  if (!/^\d$/.test(key)) return text
  if (key === "0" && text === "" && kind !== "m") return text
  const next = text + key
  if (kind === "age") return next.length <= 2 ? next : text
  if (kind === "cm" || kind === "m") return next.length <= 3 ? next : text
  return /^\d{1,3}(\.\d?)?$/.test(next) ? next : text
}

/** True when nothing more can be typed, so a good value can move on by itself. */
function isFull(text: string, kind: Kind) {
  if (kind === "age") return text.length === 2
  if (kind === "cm" || kind === "m") return text.length === 3
  return /\.\d$/.test(text)
}

/** 10 kg may be the start of 102 kg. 70 kg cannot be the start of anything longer. */
function mayGrow(text: string, kind: Kind) {
  return !text.includes(".") && Number(text) * 10 <= RULES[kind].max
}

function check(text: string, kind: Kind): "ok" | "low" | "high" {
  const n = Number(text)
  if (text === "" || !Number.isFinite(n) || n < RULES[kind].min) return "low"
  return n > RULES[kind].max ? "high" : "ok"
}

function toStored(text: string, kind: Kind) {
  const n = Number(text)
  if (kind === "cm" || kind === "m") return n / 100
  if (kind === "lb") return lbToKg(n)
  return n
}

/* ── Changing the board ────────────────────────────────────────────────── */

/** Everything about one person at once, which is how spoken cases are filled in. */
export function putPerson(board: Board, role: Role, slot: number, person: Person): Board {
  const side = board[role]
  const label = person.label.slice(0, LABEL_MAX_LENGTH)
  const slots = side.slots.map((old, i) => (i === slot ? { ...person, label } : old))
  return { ...board, [role]: { ...side, slots } }
}

function patchPerson(board: Board, role: Role, patch: Partial<Person>): Board {
  return putPerson(board, role, board[role].index, { ...personOf(board, role), ...patch })
}

function storeNumber(board: Board, cell: Cell, value: number | null): Board {
  if (cell.field === "age") return patchPerson(board, cell.role, { ageYears: value })
  if (cell.field === "height") return patchPerson(board, cell.role, { heightM: value })
  if (cell.field === "weight") return patchPerson(board, cell.role, { weightKg: value })
  return board
}

/** Leaving a cell keeps whatever usable number was typed in it. */
function settle(board: Board): Board {
  const cell = board.active
  const text = board.draft.text
  if (!cell || text === null) return board
  const kind = kindOf(personOf(board, cell.role), cell.field)
  if (!kind || check(text, kind) !== "ok") return board
  return storeNumber(board, cell, toStored(text, kind))
}

function activate(board: Board, cell: Cell | null): Board {
  const settled = settle(board)
  let draft = EMPTY_DRAFT
  if (cell?.field === "height") {
    const person = personOf(settled, cell.role)
    if (person.heightUnit === "ftin" && person.heightM !== null) {
      draft = { text: null, ...splitHalfInches(person.heightM) }
    }
  }
  return { ...settled, active: cell, draft, error: null }
}

function advance(board: Board): Board {
  const settled = settle(board)
  return activate(settled, nextMissing(settled, settled.active))
}

/** Feet-and-inches tiles. Moves on once the height is complete. */
function pickHeight(board: Board, change: Partial<Draft>, tappedInches: boolean): Board {
  const cell = board.active
  if (cell?.field !== "height") return board
  if (personOf(board, cell.role).heightUnit !== "ftin") return board
  const wasComplete = hasValue(personOf(board, cell.role), "height")
  const draft = { ...board.draft, ...change }
  const next = { ...board, draft, error: null }
  if (draft.feet === null || draft.inches === null) return next
  const inches = draft.inches + (draft.half ? 0.5 : 0)
  const heightM = totalInchesToM(combineFeetInches(draft.feet, inches))
  if (heightM * 100 < MIN_HEIGHT_CM || heightM * 100 > MAX_HEIGHT_CM) {
    return { ...storeNumber(next, cell, null), error: FEET_MESSAGE }
  }
  const stored = storeNumber(next, cell, heightM)
  return tappedInches || !wasComplete ? advance(stored) : stored
}

/**
 * Put `text` in the active cell. The stored value follows the screen: set as
 * soon as the number is whole, and empty while it is half typed or refused.
 */
function enterText(board: Board, cell: Cell, kind: Kind, text: string): Board {
  const state = check(text, kind)
  const whole = state === "ok" && !mayGrow(text, kind)
  const refused = state === "high" || (state === "low" && isFull(text, kind))
  const next = {
    ...storeNumber(board, cell, whole ? toStored(text, kind) : null),
    draft: { ...board.draft, text },
    error: refused ? RULES[kind].message : null,
  }
  return state === "ok" && isFull(text, kind) ? advance(next) : next
}

function typeText(board: Board, change: (text: string, kind: Kind) => string): Board {
  const cell = board.active
  if (!cell) return board
  const person = personOf(board, cell.role)
  const kind = kindOf(person, cell.field)
  if (!kind) return board
  const before = board.draft.text
  const text = change(before ?? "", kind)
  if (text === before) return board
  if (before === null && text === "" && !hasValue(person, cell.field)) return board
  return enterText(board, cell, kind, text)
}

/** A unit chosen once is also offered wherever that value is still blank. */
function chooseUnit(
  board: Board,
  cell: Cell,
  unit: Partial<Pick<Person, "heightUnit" | "weightUnit">>
): Board {
  const apply = (role: Role): Side => ({
    ...board[role],
    slots: board[role].slots.map((slot, i) =>
      (role === cell.role && i === board[role].index) || !hasValue(slot, cell.field)
        ? { ...slot, ...unit }
        : slot
    ),
  })
  return { ...board, recipient: apply("recipient"), donor: apply("donor") }
}

export const selectPerson = (role: Role, slot: number): Action =>
  role === "donor" ? { type: "select", donor: slot } : { type: "select", recipient: slot }

export function boardReducer(board: Board, action: Action): Board {
  switch (action.type) {
    case "begin": {
      const ordered = { ...board, first: action.first }
      return activate(ordered, nextMissing(ordered, null))
    }

    case "activate":
      return activate(board, action.cell)

    case "sex": {
      const cell = board.active
      if (cell?.field !== "sex") return board
      return advance(patchPerson(board, cell.role, { sex: action.sex }))
    }

    case "digit":
      // After an out-of-range message the next digit starts a fresh number.
      return typeText(board, (text, kind) =>
        appendKey(board.error ? "" : text, action.digit, kind)
      )

    case "backspace":
      // On an untouched value this clears it, like deleting a selected number.
      return typeText(board, (text) => (board.error ? "" : text.slice(0, -1)))

    case "feet":
      return pickHeight(board, { feet: action.feet }, false)
    case "inches":
      return pickHeight(board, { inches: action.inches }, true)
    case "half":
      return pickHeight(board, { half: !board.draft.half }, false)

    case "height-unit": {
      const cell = board.active
      if (cell?.field !== "height") return board
      const switched = chooseUnit(settle(board), cell, { heightUnit: action.unit })
      return activate({ ...switched, draft: EMPTY_DRAFT }, cell)
    }

    case "weight-unit": {
      const cell = board.active
      if (cell?.field !== "weight") return board
      const typed = board.draft.text
      const switched = chooseUnit(board, cell, { weightUnit: action.unit })
      // Untouched value: show the same weight in the other unit.
      if (!typed) return { ...switched, error: null }
      // Just typed: the person is saying which unit those digits were in.
      return enterText(switched, cell, action.unit, typed)
    }

    case "next": {
      const cell = board.active
      if (!cell) return board
      const kind = kindOf(personOf(board, cell.role), cell.field)
      const text = board.draft.text
      if (kind && text && check(text, kind) !== "ok") {
        return { ...board, error: RULES[kind].message }
      }
      return advance(board)
    }

    case "add": {
      const free = settle(board)[action.role].slots.findIndex(isBlank)
      return free < 0 ? board : boardReducer(board, selectPerson(action.role, free))
    }

    case "cancel-add": {
      const { role } = action
      const used = usedSlots(board, role)
      if (used.length === 0) return board
      const { back } = board[role]
      return boardReducer(board, selectPerson(role, used.includes(back) ? back : used[0]))
    }

    case "select": {
      const settled = settle(board)
      const chosen = ROLES.filter((role) => settled[role].slots[action[role] ?? -1])
      if (chosen.length === 0) return board
      const switched = { ...settled, draft: EMPTY_DRAFT }
      for (const role of chosen) {
        const side = settled[role]
        const back = isBlank(side.slots[side.index]) ? side.back : side.index
        switched[role] = { ...side, index: action[role] ?? side.index, back }
      }
      // Ask for the chosen person's gaps first, then anyone's. No gaps: the result.
      const gaps = chosen.flatMap((role) =>
        missingFields(personOf(switched, role)).map((field) => ({ role, field }))
      )
      return activate(switched, gaps[0] ?? nextMissing(switched, null))
    }

    case "label":
      return patchPerson(board, action.role, {
        label: action.label.slice(0, LABEL_MAX_LENGTH),
      })

    case "clear": {
      const { role } = action
      const cleared = patchPerson(settle(board), role, blankPerson(personOf(board, role)))
      return activate({ ...cleared, draft: EMPTY_DRAFT }, { role, field: "sex" })
    }

    case "start-over":
      return createBoard(board)

    case "restore":
      return action.board
  }
}
