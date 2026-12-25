/**
 * Turns a line of speech-to-text into tokens, with spoken numbers worked out.
 *
 * The phone may write the same words many ways: "one eighty" or "180", "five foot
 * ten" or 5'10". Everything after this file sees one form.
 */
import type { Role } from "../board.ts"

export type Token = {
  kind: "number" | "word" | "mark"
  /** The word in lower case, the punctuation mark, or the digits as written. */
  text: string
  /** The word exactly as written, which is how names are recognized. */
  raw: string
  /** The number, or NaN. */
  value: number
}

const UNITS = new Map([
  ["zero", 0],
  ["oh", 0],
  ["one", 1],
  ["two", 2],
  ["three", 3],
  ["four", 4],
  ["five", 5],
  ["six", 6],
  ["seven", 7],
  ["eight", 8],
  ["nine", 9],
])

const TEENS = new Map([
  ["ten", 10],
  ["eleven", 11],
  ["twelve", 12],
  ["thirteen", 13],
  ["fourteen", 14],
  ["fifteen", 15],
  ["sixteen", 16],
  ["seventeen", 17],
  ["eighteen", 18],
  ["nineteen", 19],
])

const TENS = new Map([
  ["twenty", 20],
  ["thirty", 30],
  ["forty", 40],
  ["fourty", 40],
  ["fifty", 50],
  ["sixty", 60],
  ["seventy", 70],
  ["eighty", 80],
  ["ninety", 90],
])

const words = (list: string) => list.trim().split(/\s+/)

export const KG_WORDS = new Set(
  words("kg kgs kilo kilos kilogram kilograms kilogramme kilogrammes")
)
export const LB_WORDS = new Set(words("lb lbs pound pounds"))
export const CM_WORDS = new Set(
  words("cm cms centimeter centimeters centimetre centimetres")
)
export const METER_WORDS = new Set(words("m meter meters metre metres"))
export const FOOT_WORDS = new Set(words("foot feet ft '"))
export const INCH_WORDS = new Set(words('inch inches "'))
export const YEAR_WORDS = new Set(words("year years yr yrs yo"))

/** Includes how speech-to-text sometimes spells "donor" and "recipient". */
const DONOR_WORDS = words("donor donors doner doners donner donners")
const RECIPIENT_WORDS = words(
  "recipient recipients receiver receivers recipe recipes patient patients candidate candidates"
)
export const ROLE_WORDS = new Map<string, Role>()
for (const text of DONOR_WORDS) ROLE_WORDS.set(text, "donor")
for (const text of RECIPIENT_WORDS) ROLE_WORDS.set(text, "recipient")

function number(value: number, raw = String(value)): Token {
  return { kind: "number", text: raw, raw, value }
}

function word(raw: string): Token {
  return { kind: "word", text: raw.toLowerCase(), raw, value: NaN }
}

export function tokenize(line: string): Token[] {
  const clean = line
    .replace(/[\u2018\u2019\u201a\u201b\u2032\u00b4`]/g, "'")
    .replace(/[\u201c\u201d\u201e\u201f\u2033]/g, '"')
    .replace(/''/g, '"')
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/\u00bd/g, " 1/2 ")
    // "St. Louis" and "Mr. Lee" are not the ends of sentences, and neither is "donor No. 2".
    .replace(/\b(St|Ft|Mt|Dr|Mr|Mrs|Ms)\.(?=\s+[A-Z])/g, "$1")
    .replace(/\b(donor|recipient|patient|candidate) No\.(?=\s*\d)/gi, "$1 number ")
  const tokens: Token[] = []
  for (const [, ordinal, digits, letters, mark] of clean.matchAll(
    /(\d+(?:st|nd|rd|th)\b)|(\d+(?:\.\d+)?)|(\p{L}+(?:'\p{L}+)*)|(\S)/gu
  )) {
    // "The 2nd donor" and "the 25th" are not about the numbers 2 and 25.
    if (ordinal) tokens.push(word(ordinal))
    else if (digits) tokens.push(number(Number(digits), digits))
    else if (letters) tokens.push(...splitContraction(letters))
    else tokens.push({ kind: "mark", text: mark, raw: mark, value: NaN })
  }
  return joinNumbers(tokens)
}

/** "John's" becomes "John" and "'s", so a name is still a name. */
function splitContraction(raw: string): Token[] {
  const at = raw.search(/'(?:s|re|ve|m|ll|d)$/i)
  if (at < 1) return [word(raw)]
  return [word(raw.slice(0, at)), word(raw.slice(at))]
}

/* ── Spoken numbers ────────────────────────────────────────────────────── */

type Part = { value: number; next: number; size: "unit" | "teen" | "tens" | "whole" }

/** One spoken number under a thousand that starts at `i`, such as "fifty two". */
function readPart(tokens: Token[], i: number): Part | null {
  const token = tokens[i]
  if (!token) return null

  const digit = token.kind === "number" ? token.value : UNITS.get(token.text)
  const isArticle = token.text === "a" || token.text === "an"
  const isDigit = digit !== undefined && digit >= 1 && digit <= 9
  if (tokens[i + 1]?.text === "hundred" && (isArticle || isDigit)) {
    const base = (isArticle || digit === undefined ? 1 : digit) * 100
    const and = tokens[i + 2]?.text === "and" ? 1 : 0
    const rest = readPart(tokens, i + 2 + and)
    if (rest && rest.size !== "whole" && rest.value > 0) {
      return { value: base + rest.value, next: rest.next, size: "whole" }
    }
    return { value: base, next: i + 2, size: "whole" }
  }
  if (token.kind !== "word") return null

  const tens = TENS.get(token.text)
  if (tens !== undefined) {
    const dash = tokens[i + 1]?.text === "-" ? 1 : 0
    const unit = UNITS.get(tokens[i + 1 + dash]?.text ?? "")
    // "Age twenty, five eight" and "age twenty, five foot eight": the five starts a height.
    const startsHeight =
      !dash &&
      unit !== undefined &&
      ((unit >= 4 && unit <= 6 && isInches(tokens, i + 2)) ||
        FOOT_WORDS.has(tokens[i + 2]?.text ?? ""))
    return unit && !startsHeight
      ? { value: tens + unit, next: i + 2 + dash, size: "tens" }
      : { value: tens, next: i + 1, size: "tens" }
  }
  const teen = TEENS.get(token.text)
  if (teen !== undefined) return { value: teen, next: i + 1, size: "teen" }
  const unit = UNITS.get(token.text)
  // "Oh" starts plenty of sentences. It is only a zero inside a number.
  if (unit !== undefined && token.text !== "oh") return { value: unit, next: i + 1, size: "unit" }
  return null
}

/** Whether the word at `i` can only be the inches of a height. */
function isInches(tokens: Token[], i: number) {
  const { text = "" } = tokens[i] ?? {}
  const value = UNITS.get(text) ?? TEENS.get(text) ?? 99
  const after = tokens[i + 1]?.text ?? ""
  const goesOn = [FOOT_WORDS, UNITS, TENS].some((words) => words.has(after)) || after === "hundred"
  return text !== "oh" && value <= 11 && !goesOn
}

function readZeroOrPart(tokens: Token[], i: number): Part | null {
  const text = tokens[i]?.text
  return text === "oh" || text === "o" ? { value: 0, next: i + 1, size: "unit" } : readPart(tokens, i)
}

function takesDigits(token: Token | undefined) {
  if (!token) return false
  return [KG_WORDS, LB_WORDS, CM_WORDS, YEAR_WORDS].some((set) => set.has(token.text))
}

/**
 * Joins what belongs together: "one eighty" is 180 and "one oh five" is 105, but
 * "five ten" stays 5 and 10, because that is a height.
 */
function joinParts(tokens: Token[], i: number): { numbers: Token[]; next: number } | null {
  const first = readPart(tokens, i)
  if (!first) return null
  const alone = { numbers: [number(first.value)], next: first.next }
  if (first.size !== "unit" || first.value === 0) return alone

  const dash = tokens[first.next]?.text === "-" ? 1 : 0
  const second = readZeroOrPart(tokens, first.next + dash)
  if (!second || second.size === "whole") return alone
  const third = second.size === "unit" ? readZeroOrPart(tokens, second.next) : null
  const digits = first.value <= 2 && third?.size === "unit" ? third : null
  const end = digits?.next ?? second.next
  const after = tokens[end + (tokens[end]?.text === "-" ? 1 : 0)]?.text ?? ""
  // Nobody here weighs 11 or 20 kilos, so "one eleven kilos" is 111.
  const heavy = LB_WORDS.has(after) || (KG_WORDS.has(after) && second.value < 30)

  // "Donor one, forty years old": the one says which donor.
  const before = tokens[i - 1]?.text ?? ""
  if (before === "number" || (ROLE_WORDS.has(before) && !heavy)) return alone
  // "Five foot one, forty-eight years old" and "five foot four, fifty-three kilos"
  if (second.size !== "unit" && YEAR_WORDS.has(after)) return alone
  if (FOOT_WORDS.has(before) && (first.value >= 4 || (KG_WORDS.has(after) && !heavy))) return alone

  if (second.size === "unit") {
    if (digits) {
      const value = first.value * 100 + second.value * 10 + digits.value
      return { numbers: [number(value)], next: digits.next }
    }
    if (takesDigits(tokens[second.next])) {
      return { numbers: [number(first.value * 10 + second.value)], next: second.next }
    }
    return first.value >= 3 && first.value <= 7
      ? { numbers: [number(first.value), number(second.value)], next: second.next }
      : alone
  }
  const weighs = KG_WORDS.has(after) || LB_WORDS.has(after)
  if (first.value >= 3 && second.value <= 11 && !weighs) {
    return { numbers: [number(first.value), number(second.value)], next: second.next }
  }
  return first.value <= 6
    ? { numbers: [number(first.value * 100 + second.value)], next: second.next }
    : alone
}

function joinNumbers(tokens: Token[]): Token[] {
  const spelled: Token[] = []
  for (let i = 0; i < tokens.length; ) {
    const joined = joinParts(tokens, i)
    spelled.push(...(joined?.numbers ?? [tokens[i]]))
    i = joined?.next ?? i + 1
  }

  const out: Token[] = []
  for (let i = 0; i < spelled.length; ) {
    const token = spelled[i]
    if (token.kind !== "number") {
      out.push(token)
      i += 1
      continue
    }
    const decimal = readDecimal(spelled, i)
    const whole = decimal?.token ?? token
    const next = decimal?.next ?? i + 1
    const half = halfAfter(spelled, next)
    out.push(half ? number(whole.value + 0.5) : whole)
    i = next + half
  }
  return out
}

/** "One point seven five". Keeps the digits, because 5.10 may mean 5 foot 10. */
function readDecimal(tokens: Token[], i: number) {
  if (tokens[i + 1]?.text !== "point") return null
  let digits = ""
  let next = i + 2
  while (
    digits.length < 2 &&
    tokens[next]?.kind === "number" &&
    Number.isInteger(tokens[next].value)
  ) {
    digits += tokens[next].text
    next += 1
  }
  if (digits === "") return null
  const raw = `${tokens[i].text}.${digits}`
  return { token: number(Number(raw), raw), next }
}

const HALVES = ["and a half", "and 1 half", "and half", "a half", "and 1 / 2", "- 1 / 2", "1 / 2"]

/** How many tokens after a number say "and a half" or "1/2". */
function halfAfter(tokens: Token[], i: number) {
  const rest = tokens.slice(i, i + 4).map((token) => token.text)
  const said = HALVES.map((half) => half.split(" ")).find((half) =>
    half.every((text, k) => rest[k] === text)
  )
  return said?.length ?? 0
}
