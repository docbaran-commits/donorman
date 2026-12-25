/**
 * Finds the pieces of a case in what was said: values, people, names and
 * corrections. It never guesses: a number nobody explained stays "bare", and
 * "58" for a height stays open until someone says 5 foot 8 or 58 inches.
 */
import { SLOT_LETTERS, type Role } from "../board.ts"
import {
  combineFeetInches,
  mToTotalInches,
  totalInchesToM,
  type HeightUnit,
  type Sex,
  type WeightUnit,
} from "../phm.ts"
import {
  AGE_CUES,
  BEFORE_A_NAME,
  DESCRIBING_WORDS,
  DETERMINERS,
  FEMALE_WORDS,
  FILLERS,
  FIX_PHRASES,
  FRESH_WORDS,
  HEIGHT_CUES,
  HE_WORDS,
  JOINING_WORDS,
  LETTERS,
  LINKING_WORDS,
  MALE_WORDS,
  NAMES_TOO,
  NOT_NAMES,
  NOT_OURS_AFTER,
  NOT_OURS_BEFORE,
  ORDINALS,
  SHE_WORDS,
  SOUNDS_LIKE,
  TITLES,
  WEIGHT_CUES,
} from "./vocabulary.ts"
import {
  CM_WORDS,
  FOOT_WORDS,
  INCH_WORDS,
  KG_WORDS,
  LB_WORDS,
  METER_WORDS,
  ROLE_WORDS,
  YEAR_WORDS,
  type Token,
} from "./words.ts"

/** "Donor 5" is understood too, so that it can be turned away. */
const HIGHEST = SLOT_LETTERS.length + 1

export type Value =
  /** `sure` is false when the only clue was "he" or "she". */
  | { field: "sex"; sex: Sex; sure: boolean }
  | { field: "age"; years: number }
  | { field: "height"; heightM: number; unit: HeightUnit }
  /** Two digits that could be feet and inches, or inches: 58. */
  | { field: "height"; heightM: null; digits: number }
  | { field: "weight"; amount: number; unit: WeightUnit | null }

export type Item = { from: number; to: number } & (
  | { is: "value"; value: Value }
  | { is: "bare"; number: number }
  | {
      is: "role"
      role: Role
      /** "a donor" is someone new, "the donor" is someone we know. */
      article: "a" | "the" | null
      slot: number | null
      fresh: boolean
      other: boolean
      /** "He is the donor" is about whoever was just described. */
      predicate: boolean
      /** "The donor is", so what follows is about the donor. */
      subject: boolean
    }
  /** "Two possible donors", or just "the donors". */
  | { is: "count"; role: Role; count: number | null; more: boolean }
  /** "Another one", "the second one". */
  | { is: "one"; slot: number | null; fresh: boolean; other: boolean }
  | { is: "name"; name: string; place: boolean }
  | { is: "fix" }
)

const NOTHING: Token = { kind: "mark", text: "", raw: "", value: NaN }

const inches = (total: number): Value => ({
  field: "height",
  heightM: totalInchesToM(total),
  unit: "ftin",
})

/** A two-digit height with no unit. From 70 up it can only be inches. */
export function readTwoDigitHeight(digits: number): Value {
  return digits >= 70 ? inches(digits) : { field: "height", heightM: null, digits }
}

/** A height with no unit at all, when we know it is a height. */
export function readPlainHeight(number: number, raw = String(number)): Value | null {
  const pair = readRunTogether(number, raw)
  if (pair) return pair
  if (number >= 36 && number <= 90 && Number.isInteger(number)) return readTwoDigitHeight(number)
  if (number > 90) return { field: "height", heightM: number / 100, unit: "cm" }
  if (number >= 1.2 && number < 3) return { field: "height", heightM: number, unit: "m" }
  return null
}

/** "510" and "5.10" for five ten. */
function readRunTogether(number: number, raw: string): Value | null {
  const parts = /^([4-7])(?:0?([1-9])|(1[01]))$/.exec(raw.length === 3 ? raw : "")
  const dotted = /^([4-7])\.(1[01])$/.exec(raw)
  const found = parts ?? dotted
  if (!found || !Number.isFinite(number)) return null
  return inches(combineFeetInches(Number(found[1]), Number(found[2] ?? found[3])))
}

/** With `nameIsAnswer`, "John" on its own is enough, because someone new was asked about. */
export function findItems(tokens: Token[], knownNames: string[] = [], nameIsAnswer = false): Item[] {
  const reader = new Reader(tokens, knownNames)
  const items = reader.read()
  return nameIsAnswer && items.every(({ is }) => is === "one") ? reader.readLoneName(items) : items
}

class Reader {
  private tokens: Token[]
  private known: string[][]
  private items: Item[] = []

  constructor(tokens: Token[], knownNames: string[]) {
    this.tokens = tokens
    this.known = knownNames
      .map((name) => name.toLowerCase().split(/[^\p{L}\d]+/u).filter(Boolean))
      .filter((words) => words.length > 0)
      .sort((a, b) => b.length - a.length)
  }

  read(): Item[] {
    for (let i = 0; i < this.tokens.length; ) {
      const found =
        this.readRole(i) ??
        this.readOne(i) ??
        this.readName(i) ??
        this.readSex(i) ??
        this.readNumber(i) ??
        this.readFix(i)
      if (found === null) i += 1
      else if (typeof found === "number") i = found
      else {
        this.items.push(found)
        i = found.to
      }
    }
    return dropNegated(this.items, this.tokens)
  }

  private at(i: number): Token {
    return this.tokens[i] ?? NOTHING
  }

  private text(i: number) {
    return this.at(i).text
  }

  private isNumber(i: number, min = -Infinity, max = Infinity) {
    const { value } = this.at(i)
    return value >= min && value <= max
  }

  private get lastItem(): Item | undefined {
    return this.items[this.items.length - 1]
  }

  /* ── People ──────────────────────────────────────────────────────────── */

  private roleAt(i: number): Role | null {
    const { text } = this.at(i)
    // "Donna" is a name, unless someone says "a Donna is 40".
    if (text === "donna" && DETERMINERS.has(this.text(i - 1))) return "donor"
    return ROLE_WORDS.get(text) ?? null
  }

  /** Whether a word can sit inside "a 40-year-old female Miami donor". */
  private insidePhrase(i: number) {
    const { kind, text } = this.at(i)
    if (kind === "number") return true
    if (kind === "mark") return text === "-" || text === "'" || text === '"'
    return (
      DESCRIBING_WORDS.has(text) ||
      FRESH_WORDS.has(text) ||
      ORDINALS.has(text) ||
      MALE_WORDS.has(text) ||
      FEMALE_WORDS.has(text) ||
      YEAR_WORDS.has(text) ||
      KG_WORDS.has(text) ||
      LB_WORDS.has(text) ||
      FOOT_WORDS.has(text) ||
      CM_WORDS.has(text) ||
      this.nameLength(i) > 0
    )
  }

  /** The donor or recipient a phrase starting at `i` is heading for, if any. */
  private leadsToRole(i: number) {
    let k = i
    while (k < this.tokens.length && k < i + 14) {
      if (this.roleAt(k)) return true
      if (!this.insidePhrase(k) && !(k === i && DETERMINERS.has(this.text(k)))) return false
      k += 1
    }
    return false
  }

  private readRole(i: number): Item | null {
    const role = this.roleAt(i)
    if (!role) return null
    const plural = this.text(i).endsWith("s")

    let article: "a" | "the" | null = null
    let slot: number | null = null
    let fresh = false
    let other = false
    let start = i
    let count: number | null = null
    let counted = false
    for (let k = i - 1; k >= 0 && k > i - 14; k -= 1) {
      const { text, value } = this.at(k)
      if (DETERMINERS.has(text)) {
        if (FRESH_WORDS.has(text)) fresh = true
        article = text === "a" || text === "an" || text === "another" ? "a" : "the"
        start = k
        break
      }
      if (text === "couple" || text === "of" || text === "few") {
        if (text === "couple") count = 2
        counted = true
        continue
      }
      if (!this.insidePhrase(k)) break
      if (text === "other") other = true
      if (FRESH_WORDS.has(text)) fresh = true
      slot ??= ORDINALS.get(text) ?? null
      // "Two possible donors": only describing words come between.
      if (Number.isInteger(value) && value >= 1 && value <= 9 && !this.isValueAt(k)) {
        if (this.tokens.slice(k + 1, i).every(({ text: t }) => DESCRIBING_WORDS.has(t) || t === "more")) {
          if (!NOT_OURS_BEFORE.has(this.text(k - 1))) {
            count = value
            counted = true
            start = k
            break
          }
        }
      }
      start = k
    }

    const describes = this.tokens
      .slice(start, i)
      .every(({ kind, text }) => kind === "word" && !MALE_WORDS.has(text) && !FEMALE_WORDS.has(text))
    const to = i + 1
    const alsoCounted = this.text(to) === "and" && this.isNumber(to + 1, 1, 9)
    if (plural || (counted && count !== null && count > 1) || (count === 1 && alsoCounted)) {
      return { is: "count", role, count, more: fresh || other, from: Math.min(start, i), to }
    }
    if (count === 1) article = "a"

    const after = this.readSlotAfter(to)
    const end = after?.to ?? to
    return {
      is: "role",
      role,
      article,
      slot: after?.slot ?? slot,
      fresh,
      other,
      predicate: describes && ["is", "'s", "was", "as"].includes(this.text(start - 1)),
      subject: LINKING_WORDS.has(this.text(end)) || this.text(end) === ":",
      from: i,
      to: end,
    }
  }

  /** The "B" or "2" in "donor B", "donor 2" and "donor number two". */
  private readSlotAfter(i: number): { slot: number; to: number } | null {
    const skip = this.text(i) === "number" || this.text(i) === "#" ? 1 : 0
    const k = i + skip
    const { value, raw, text } = this.at(k)
    if (Number.isInteger(value) && value >= 1 && value <= HIGHEST) {
      const isValue =
        this.isValueAt(k) ||
        METER_WORDS.has(this.text(k + 1)) ||
        (value > 3 && this.isNumber(k + 1, 0, 11))
      return isValue && !skip ? null : { slot: value - 1, to: k + 1 }
    }
    const alike = SOUNDS_LIKE.get(text)
    if (alike !== undefined) {
      return LINKING_WORDS.has(this.text(k + 1)) ? { slot: alike, to: k + 1 } : null
    }
    const letter = LETTERS.get(text)
    if (letter === undefined) return null
    const next = this.at(k + 1)
    const ends =
      next === NOTHING || next.kind !== "word" || LINKING_WORDS.has(next.text) || text === "b" || text === "c"
    // "Donor a 40-year-old female" is not donor A.
    const isArticle = text === "a" && raw === "a" && next.kind === "number"
    return (raw === text.toUpperCase() || ends) && !isArticle ? { slot: letter, to: k + 1 } : null
  }

  /** "Another one", "the second one", "one in Georgia". */
  private readOne(i: number): Item | null {
    if (this.leadsToRole(i)) return null
    const the = this.text(i) === "the" ? 1 : 0
    const k = i + the
    const { text, value } = this.at(k)
    const noun = ["one", "person", "guy"].includes(this.text(k + 1)) || this.at(k + 1).value === 1 ? 1 : 0
    const to = k + 1 + noun
    const one = (slot: number | null, fresh: boolean, other = false): Item => ({
      is: "one",
      slot,
      fresh,
      other,
      from: i,
      to,
    })
    if (text === "another" || text === "next") return one(null, true)
    if (text === "other" && (the || noun)) return one(null, false, true)
    if (text === "last" && noun) return one(null, true)
    const ordinal = ORDINALS.get(text)
    if (ordinal !== undefined) {
      if (the || noun || LINKING_WORDS.has(this.text(to))) return one(ordinal, false)
      // "Second, a 33-year-old" carries on a list. "First," only starts one.
      return this.text(to) === "," && ordinal > 0 ? one(null, true) : null
    }
    if (text === "number" && this.isNumber(k + 1, 1, HIGHEST) && LINKING_WORDS.has(this.text(k + 2))) {
      return { is: "one", slot: this.at(k + 1).value - 1, fresh: false, other: false, from: i, to: k + 2 }
    }
    const placed = ["in", "from", "at", "is", "'s", "has", "who"].includes(this.text(k + 1))
    if (value === 1 && !the && placed && !NOT_OURS_BEFORE.has(this.text(k - 1))) {
      return { is: "one", slot: null, fresh: true, other: false, from: i, to: k + 1 }
    }
    return null
  }

  /* ── Names ───────────────────────────────────────────────────────────── */

  private isCapitalized(i: number) {
    const { kind, raw } = this.at(i)
    return kind === "word" && /^\p{Lu}\p{Ll}/u.test(raw)
  }

  private canBeName(i: number, strong: boolean) {
    const { text } = this.at(i)
    if (!this.isCapitalized(i) || ROLE_WORDS.has(text)) return false
    if (NAMES_TOO.has(text)) return strong
    if (DESCRIBING_WORDS.has(text) || FRESH_WORDS.has(text) || ORDINALS.has(text)) return false
    return ![NOT_NAMES, NOT_OURS_BEFORE, MALE_WORDS, FEMALE_WORDS].some((words) => words.has(text))
  }

  /** How many words from `i` make up a name, up to four: "Mary Jo Smith". */
  private nameLength(i: number, strong = false) {
    let n = 0
    if (TITLES.has(this.text(i)) && this.isCapitalized(i)) n = 1
    while (n < 4 && this.canBeName(i + n, strong || n > 0)) n += 1
    // "University of Florida"
    if (n > 0 && this.text(i + n) === "of" && this.canBeName(i + n + 1, true)) {
      n += 1
      while (n < 5 && this.canBeName(i + n, true)) n += 1
    }
    return n === 1 && TITLES.has(this.text(i)) ? 0 : n
  }

  private knownLength(i: number) {
    const { text } = this.at(i)
    const everyday = NOT_NAMES.has(text) || NAMES_TOO.has(text)
    for (const name of this.known) {
      if (name.length === 1 && everyday && !this.isCapitalized(i)) continue
      if (name.every((part, n) => sameName(part, this.text(i + n)))) return name.length
    }
    // Part of a longer name: "Lauderdale" for "Fort Lauderdale".
    const partial = this.isCapitalized(i) && text.length > 3 && !NOT_NAMES.has(text)
    return partial && this.known.some((name) => name.some((part) => sameName(part, text))) ? 1 : 0
  }

  private nameItem(i: number, length: number, place: boolean): Item {
    const name = this.tokens
      .slice(i, i + length)
      .map(({ raw }) => raw)
      .join(" ")
    return { is: "name", name, place, from: i, to: i + length }
  }

  private readName(i: number): Item | null {
    if (this.at(i).kind !== "word") return null
    const before = this.text(i - 1)

    const known = this.knownLength(i)
    // "John's donor" is about the donor.
    if (this.text(i + (known || 1)) === "'s" && this.roleAt(i + (known || 1) + 1)) return null
    if (known > 0) return this.nameItem(i, known, false)

    // "Named Bill", "his name is Bill", "call him Bill"
    const introduced =
      ["named", "called"].includes(before) ||
      (["is", "'s", "of"].includes(before) && this.text(i - 2) === "name") ||
      (["him", "her", "it"].includes(before) && this.text(i - 2) === "call")
    if (introduced && !DETERMINERS.has(this.text(i)) && !HE_WORDS.has(this.text(i))) {
      return this.nameItem(i, Math.max(1, this.nameLength(i, true)), false)
    }

    const length = this.nameLength(i)
    const last = this.lastItem
    const { is } = last ?? {}

    // "In Miami", "from West Palm Beach", "at Jackson Memorial"
    const placed = ["in", "from", "at", "near", "of"].includes(before)
    if (placed) {
      const person = is !== "name" && is !== "bare"
      const outOf = before !== "of" || this.text(i - 2) === "out"
      return length > 0 && person && outOf ? this.nameItem(i, length, true) : null
    }

    // "Miami donor"
    if (length > 0 && this.roleAt(i + length)) return this.nameItem(i, length, true)

    const strong = this.nameLength(i, true)
    if (strong === 0) return null
    const next = this.text(i + strong)
    const nearRole = last?.is === "role" && this.tokens.slice(last.to, i).every(({ text }) => /^(,|:|-|is|'s)$/.test(text))
    // "Recipient John", "donor is Miami"
    if (nearRole && (length > 0 || i === last.to)) return this.nameItem(i, strong, false)

    // "John is 52", "Bill, 60 years old", and lists: "John, Bill and Sammy"
    const opens =
      i === 0 ||
      this.at(i - 1).kind === "mark" ||
      JOINING_WORDS.has(before) ||
      ["is", "'s", "one", "first", "so", "ok", "okay", "now", "have", "got", "um", "uh"].includes(before) ||
      ORDINALS.has(before) ||
      this.at(i - 1).value === 1 ||
      (is === "value" && last?.to === i)
    if (!opens) return null
    if (["is", "'s", "has", "weighs"].includes(next)) return this.nameItem(i, strong, false)
    if (length === 0) return null
    const skip = next === "," || next === ":" ? 1 : 0
    if (this.startsValue(i + length + skip)) return this.nameItem(i, length, false)
    const inList = is === "count" || (is === "name" && this.onlyJoins(last?.to ?? 0, i))
    return inList ? this.nameItem(i, length, false) : null
  }

  /** "John.", "Um, Mr. Smith" or "The next one is Miami", and nothing else. */
  readLoneName(items: Item[]): Item[] {
    const before = ({ kind, text, value }: Token) =>
      kind === "mark" || value === 1 || BEFORE_A_NAME.has(text)
    const from = this.tokens.findIndex((token) => !before(token))
    const length = from < 0 ? 0 : this.nameLength(from, true)
    const isAll = this.tokens.slice(from + length).every(({ kind }) => kind === "mark")
    return length > 0 && isAll ? [this.nameItem(from, length, false)] : items
  }

  private onlyJoins(from: number, to: number) {
    return this.tokens.slice(from, to).every(({ text }) => text === "," || JOINING_WORDS.has(text))
  }

  /** Whether a sex, age, height or weight starts here, perhaps after "a". */
  private startsValue(i: number) {
    const k = DETERMINERS.has(this.text(i)) ? i + 1 : i
    const { kind, text } = this.at(k)
    if (kind === "number") return true
    return (
      MALE_WORDS.has(text) ||
      FEMALE_WORDS.has(text) ||
      HEIGHT_CUES.has(text) ||
      WEIGHT_CUES.has(text) ||
      AGE_CUES.has(text)
    )
  }

  /* ── Sex ─────────────────────────────────────────────────────────────── */

  private readSex(i: number): Item | null {
    const { text } = this.at(i)
    const sex = (value: Sex, sure: boolean): Item => ({
      is: "value",
      value: { field: "sex", sex: value, sure },
      from: i,
      to: i + 1,
    })
    if (MALE_WORDS.has(text)) return sex("male", true)
    if (FEMALE_WORDS.has(text)) return sex("female", true)
    // "52-year-old M"
    const last = this.lastItem
    if ((text === "m" || text === "f") && last?.is === "value") {
      if (last.value.field === "age" && last.to === i) return sex(text === "m" ? "male" : "female", true)
    }
    if (HE_WORDS.has(text)) return sex("male", false)
    if (SHE_WORDS.has(text)) return sex("female", false)
    return null
  }

  /* ── Numbers ─────────────────────────────────────────────────────────── */

  /** What the words before a number say it is, with a unit if they gave one. */
  private cueBefore(i: number): { cue: "height" | "weight" | "age"; unit: string | null } | null {
    let unit: string | null = null
    for (let k = i - 1; k >= 0 && k > i - 7; k -= 1) {
      const { text } = this.at(k)
      if (HEIGHT_CUES.has(text)) return { cue: "height", unit }
      if (WEIGHT_CUES.has(text)) return { cue: "weight", unit }
      if (AGE_CUES.has(text)) return { cue: "age", unit }
      // "Weight in kilos is 80"
      if (this.text(k - 1) === "in" && this.unitOf(text)) {
        unit = this.unitOf(text)
        k -= 1
        continue
      }
      if (!FILLERS.has(text)) return null
    }
    return null
  }

  private unitOf(text: string) {
    if (KG_WORDS.has(text)) return "kg"
    if (LB_WORDS.has(text)) return "lb"
    if (CM_WORDS.has(text)) return "cm"
    if (INCH_WORDS.has(text)) return "in"
    return null
  }

  private skipDash(i: number) {
    return this.text(i) === "-" ? i + 1 : i
  }

  /** Whether the number at `i` already has a unit of its own. */
  private isValueAt(i: number) {
    const next = this.text(this.skipDash(i + 1))
    return this.unitOf(next) !== null || FOOT_WORDS.has(next) || YEAR_WORDS.has(next)
  }

  /** "2 donors", "1 more donor", "3 possible recipients". */
  private countsPeople(i: number) {
    let k = i + 1
    while (DESCRIBING_WORDS.has(this.text(k)) || FRESH_WORDS.has(this.text(k))) k += 1
    if (this.roleAt(k) === null) return false
    // "Five foot one. Donor…"
    const isInches = FOOT_WORDS.has(this.text(i - 1))
    return this.text(k).endsWith("s") || (this.at(i).value === 1 && !isInches)
  }

  private isInchWord(i: number) {
    const { text } = this.at(i)
    if (INCH_WORDS.has(text)) return true
    // "70 in" is inches, "a donor, 70, in Miami" is not.
    return text === "in" && !this.isCapitalized(i + 1) && this.text(i + 1) !== "the"
  }

  private readNumber(i: number): Item | number | null {
    const token = this.at(i)
    if (token.kind !== "number") return null
    const { value: n, raw } = token
    if (this.countsPeople(i)) return i + 1
    const next = this.skipDash(i + 1)
    const unit = this.text(next)
    const item = (value: Value, to: number): Item => ({ is: "value", value, from: i, to })

    let k = i - 1
    while (FILLERS.has(this.text(k))) k -= 1
    // "Mean 25" is a pressure, "I mean 25" is a correction.
    const isPhrase = this.text(k) === "mean" && this.text(k - 1) === "i"
    if (NOT_OURS_BEFORE.has(this.text(k)) && !isPhrase) return i + 1

    const feet = this.readFeet(i)
    if (feet) return feet

    if (this.isInchWord(next)) {
      if (n < 12 && this.addInches(n)) return next + 1
      return item(inches(n), next + 1)
    }
    if (CM_WORDS.has(unit)) {
      return item({ field: "height", heightM: n / 100, unit: "cm" }, next + 1)
    }
    if (METER_WORDS.has(unit) && n < 3) {
      // "1 metre 75"
      const more = this.isNumber(next + 1, 10, 99) && n === 1 && !this.isValueAt(next + 1)
      const heightM = more ? n + this.at(next + 1).value / 100 : n
      return item({ field: "height", heightM, unit: "m" }, next + (more ? 2 : 1))
    }

    if (this.text(i - 1) === "£" || unit === "£" || unit === "#") {
      return item({ field: "weight", amount: n, unit: "lb" }, unit === "£" || unit === "#" ? next + 1 : i + 1)
    }
    if (KG_WORDS.has(unit) || LB_WORDS.has(unit)) {
      return item({ field: "weight", amount: n, unit: KG_WORDS.has(unit) ? "kg" : "lb" }, next + 1)
    }
    if (unit === "k" && this.text(next + 1) === "g") {
      return item({ field: "weight", amount: n, unit: "kg" }, next + 2)
    }
    if (unit === "stone" || unit === "stones") {
      // "12 stone 4", as the British say it
      const more = this.isNumber(next + 1, 0, 13) && !FOOT_WORDS.has(this.text(next + 2))
      const to = more ? next + (LB_WORDS.has(this.text(next + 2)) ? 3 : 2) : next + 1
      const amount = n * 14 + (more ? this.at(next + 1).value : 0)
      return item({ field: "weight", amount, unit: "lb" }, to)
    }

    const age = this.readAge(i, next)
    if (age) return age
    if (NOT_OURS_AFTER.has(unit)) return i + 1

    const cued = this.cueBefore(i)
    if (cued?.cue === "age") return item({ field: "age", years: n }, i + 1)
    if (cued?.cue === "weight") {
      const said = cued.unit === "kg" || cued.unit === "lb" ? cued.unit : null
      return item({ field: "weight", amount: n, unit: said }, i + 1)
    }
    if (cued?.cue === "height" || HEIGHT_CUES.has(unit)) {
      const height = cued?.unit === "in" ? inches(n) : readPlainHeight(n, raw)
      return height ? item(height, HEIGHT_CUES.has(unit) ? next + 1 : i + 1) : i + 1
    }

    // Nothing else is ever 1.75, and hardly anything else is 510.
    const plain = readPlainHeight(n, raw)
    if (plain?.field === "height" && plain.heightM !== null && (raw.includes(".") || raw.length === 3)) {
      const isMeters = plain.unit === "m"
      if (isMeters || plain.unit === "ftin") return item(plain, i + 1)
    }

    return this.isExplained(i) ? { is: "bare", number: n, from: i, to: i + 1 } : i + 1
  }

  /** "5 feet, um, let's see, 7 inches": the inches belong to the feet. */
  private addInches(more: number) {
    const last = this.lastItem
    if (last?.is !== "value" || last.value.field !== "height" || last.value.heightM === null) return false
    const total = mToTotalInches(last.value.heightM)
    const feet = Math.round(total / 12)
    if (last.value.unit !== "ftin" || Math.abs(total - feet * 12) > 0.01) return false
    last.value = inches(combineFeetInches(feet, more))
    return true
  }

  /** 5'10", 5 foot 10, 5 feet, five and a half feet, 5 10, 5:10 and 5-10. */
  private readFeet(i: number): Item | null {
    const feet = this.at(i).value
    if (feet < 1 || feet >= 10) return null
    const item = (total: number, to: number): Item => ({
      is: "value",
      value: inches(total),
      from: i,
      to,
    })
    const takesInches = (k: number) =>
      this.isNumber(k, 0, 11.99) &&
      (this.isInchWord(k + 1) || !this.isValueAt(k)) &&
      !this.countsPeople(k)

    const next = this.skipDash(i + 1)
    if (FOOT_WORDS.has(this.text(next))) {
      let k = this.skipDash(next + 1)
      while (this.text(k) === "um" || this.text(k) === "uh") k += 1
      // "5 feet, 10 inches" and "5 feet and 10 inches", but not "6 foot, 9 stone".
      if ((this.text(k) === "," || this.text(k) === "and") && this.isInchWord(k + 2)) k += 1
      if (!takesInches(k)) return item(feet * 12, next + 1)
      const more = this.at(k).value
      return item(combineFeetInches(feet, more), this.isInchWord(k + 1) ? k + 2 : k + 1)
    }

    if (!Number.isInteger(feet) || feet < 3 || feet > 7) return null
    const joint = ["-", ":", "/"].includes(this.text(i + 1)) ? i + 2 : i + 1
    if (!takesInches(joint)) return null
    const more = this.at(joint).value
    return item(combineFeetInches(feet, more), this.isInchWord(joint + 1) ? joint + 2 : joint + 1)
  }

  private readAge(i: number, next: number): Item | null {
    const years = this.at(i).value
    const item = (value: number, to: number): Item => ({
      is: "value",
      value: { field: "age", years: value },
      from: i,
      to,
    })
    const unit = this.text(next)
    const old = this.skipDash(next + 1)
    if (["month", "months", "mo"].includes(unit) && this.text(old) === "old") {
      return item(years / 12, old + 1)
    }
    if (unit === "y" && ["o", "/"].includes(this.text(next + 1))) {
      return item(years, next + (this.text(next + 1) === "/" ? 3 : 2))
    }
    if (YEAR_WORDS.has(unit)) {
      if (["old", "olds"].includes(this.text(old))) return item(years, old + 1)
      if (this.text(next + 1) === "of" && this.text(next + 2) === "age") return item(years, next + 3)
      // "Waiting 2 years", "for 10 years", "5 years ago"
      const spell =
        years < 5 ||
        ["for", "last", "past", "over", "within", "after", "waiting", "waited"].includes(this.text(i - 1)) ||
        ["ago", "of", "on", "with", "waiting", "since", "history"].includes(this.text(next + 1))
      return spell ? null : item(years, next + 1)
    }
    // "52 male", "male, 52", "donor 40", "he's 52"
    if (!Number.isInteger(years) || years < 5 || years > 80) return null
    if (MALE_WORDS.has(unit) || FEMALE_WORDS.has(unit)) return item(years, i + 1)
    if ((unit === "m" || unit === "f") && !this.isNumber(next + 1)) return item(years, i + 1)
    const last = this.lastItem
    if (!last) return null
    const joined = this.tokens.slice(last.to, i).every(({ text }) => /^(,|is|'s|a|at|age)$/.test(text))
    if (!joined || (this.at(next).kind === "word" && !this.isExplained(i))) return null
    const person =
      last.is === "role" ||
      last.is === "one" ||
      last.is === "name" ||
      (last.is === "value" && last.value.field === "sex")
    return person ? item(years, i + 1) : null
  }

  /** Whether a number stands on its own, rather than belonging to a word we don't know. */
  private isExplained(i: number) {
    const known = ({ kind, text }: Token) =>
      kind !== "word" ||
      FILLERS.has(text) ||
      JOINING_WORDS.has(text) ||
      LINKING_WORDS.has(text) ||
      DETERMINERS.has(text) ||
      MALE_WORDS.has(text) ||
      FEMALE_WORDS.has(text) ||
      HE_WORDS.has(text) ||
      SHE_WORDS.has(text) ||
      HEIGHT_CUES.has(text) ||
      WEIGHT_CUES.has(text) ||
      AGE_CUES.has(text) ||
      ROLE_WORDS.has(text) ||
      FRESH_WORDS.has(text) ||
      FIX_PHRASES.some((phrase) => phrase.endsWith(text) || phrase.startsWith(text)) ||
      ["it", "please", "yes", "yeah", "she's", "not", "but"].includes(text)
    const last = this.lastItem
    return (last?.to === i || known(this.at(i - 1))) && known(this.at(i + 1))
  }

  private readFix(i: number): Item | null {
    for (const phrase of FIX_PHRASES) {
      const parts = phrase.split(" ")
      if (parts.every((part, n) => this.text(i + n) === part)) {
        return { is: "fix", from: i, to: i + parts.length }
      }
    }
    return null
  }
}

/** "53, not 52": what was said not to be true is left out. */
function dropNegated(items: Item[], tokens: Token[]) {
  return items.filter(({ is, from }) => {
    const before = DETERMINERS.has(tokens[from - 1]?.text ?? "") ? from - 2 : from - 1
    return is === "fix" || is === "count" || tokens[before]?.text !== "not"
  })
}

/** Forgives small spelling differences, such as Sammy and Sammie. */
export function sameName(a: string, b: string) {
  return a !== "" && b !== "" && soundOf(a) === soundOf(b)
}

function soundOf(name: string) {
  return name
    .toLowerCase()
    .replace(/[^\p{L}\d]/gu, "")
    .replace(/^fort$/, "ft")
    .replace(/^saint$/, "st")
    .replace(/ph/g, "f")
    .replace(/ck/g, "k")
    .replace(/(ie|ey|ee|y)$/, "i")
    .replace(/(.)\1+/g, "$1")
}
