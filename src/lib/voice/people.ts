/**
 * Works out who each value belongs to.
 *
 * People list values in any order and often without saying "next patient", so the
 * sentence is cut where it makes the most sense: nobody has two ages or two
 * roles, "another donor" always starts someone new, and a cut in the middle of
 * "a 40-year-old female donor" is unlikely.
 */
import type { Role } from "../board.ts"
import { kgToLb, lbToKg, mToTotalInches } from "../phm.ts"
import { sameName, type Item, type Value } from "./items.ts"
import { DESCRIBING_WORDS, DETERMINERS, JOINING_WORDS, SENTENCE_ENDS } from "./vocabulary.ts"
import type { Token } from "./words.ts"

/** Everything said about one person in one go. */
export type Mention = {
  role: Role | null
  /** Set by "donor B" or "the second one". */
  slot: number | null
  /** "Another donor". */
  fresh: boolean
  /** "The other donor". */
  other: boolean
  article: "a" | "the" | null
  /** "John is a donor", rather than "the donor is". */
  predicate: boolean
  name: string | null
  values: Value[]
  /** Numbers nobody explained, in the order they were said. */
  bare: number[]
  /** "No, 41": said to replace something. */
  fixed: boolean
}

export type Spoken =
  | { is: "person"; mention: Mention }
  | { is: "count"; role: Role; count: number | null; more: boolean }

export function findPeople(tokens: Token[], items: Item[]): Spoken[] {
  const out: Spoken[] = []
  let run: Part[] = []
  const finish = () => {
    for (const parts of cut(run, tokens)) out.push({ is: "person", mention: describe(parts) })
    run = []
  }
  let fixing = false
  let end = 0
  for (const item of items) {
    if (tokens.slice(end, item.from).some(({ text }) => SENTENCE_ENDS.has(text))) fixing = false
    end = item.to
    if (item.is === "count") {
      finish()
      out.push({ is: "count", role: item.role, count: item.count, more: item.more })
    } else if (item.is === "fix") {
      fixing = true
    } else {
      run.push({ item, fixed: fixing })
    }
  }
  finish()
  return out
}

/* ── Do two values disagree? ───────────────────────────────────────────── */

function possibleKilos({ amount, unit }: { amount: number; unit: "kg" | "lb" | null }) {
  return [...(unit !== "lb" ? [amount] : []), ...(unit !== "kg" ? [lbToKg(amount)] : [])]
}

function possibleInches(value: Extract<Value, { field: "height" }>) {
  if (value.heightM !== null) return [mToTotalInches(value.heightM)]
  const { digits } = value
  return [digits, Math.floor(digits / 10) * 12 + (digits % 10)]
}

/** False when both could be the same fact, such as 200 pounds and 91 kilos. */
export function disagree(a: Value, b: Value) {
  if (a.field === "sex" && b.field === "sex") return a.sex !== b.sex
  if (a.field === "age" && b.field === "age") return a.years !== b.years
  if (a.field === "height" && b.field === "height") {
    return !possibleInches(a).some((x) => possibleInches(b).some((y) => Math.abs(x - y) <= 0.51))
  }
  if (a.field === "weight" && b.field === "weight") {
    return !possibleKilos(a).some((x) =>
      possibleKilos(b).some((y) => Math.abs(kgToLb(x) - kgToLb(y)) <= 0.015 * kgToLb(x))
    )
  }
  return false
}

/* ── Cutting a sentence into people ────────────────────────────────────── */

type Part = { item: Exclude<Item, { is: "count" } | { is: "fix" }>; fixed: boolean }

/** The cheapest way to cut, found by trying every last cut before each point. */
function cut(parts: Part[], tokens: Token[]): Part[][] {
  const n = parts.length
  if (n === 0) return []
  const phrases = nounPhrases(parts, tokens)
  const best = [0, ...Array<number>(n).fill(Infinity)]
  const from = Array<number>(n + 1).fill(0)
  for (let start = 0; start < n; start += 1) {
    const before = best[start] + (start === 0 ? 0 : cutCost(parts, tokens, phrases, start))
    if (!Number.isFinite(before)) continue
    let inside = 0
    const fields = new Set<string>()
    let bare = 0
    for (let end = start + 1; end <= n; end += 1) {
      const { item } = parts[end - 1]
      if (item.is === "value") fields.add(item.value.field)
      if (item.is === "bare") bare += 1
      inside += joinCost(parts, tokens, phrases, start, end - 1)
      if (!Number.isFinite(inside)) break
      const unnamed = start > 0 && !parts.slice(start, end).some((part) => saysWho(part.item))
      // People usually give all four values for each person.
      const missing = Math.max(0, 4 - fields.size - bare)
      const total = before + inside + (unnamed ? 1.5 : 0) + missing
      if (total < best[end]) {
        best[end] = total
        from[end] = start
      }
    }
  }
  const people: Part[][] = []
  for (let end = n; end > 0; end = from[end]) people.unshift(parts.slice(from[end], end))
  return people
}

function saysWho(item: Part["item"]) {
  return item.is === "role" || item.is === "one" || item.is === "name"
}

function gapBefore(parts: Part[], tokens: Token[], i: number) {
  return i === 0 ? [] : tokens.slice(parts[i - 1].item.to, parts[i].item.from)
}

const NOUNS = new Set(["man", "woman", "gentleman", "lady", "guy", "girl", "boy", "gal"])

/** For each role word, where its phrase begins: "a 40-year-old female" + "donor". */
function nounPhrases(parts: Part[], tokens: Token[]) {
  const starts = new Map<number, number>()
  parts.forEach(({ item }, role) => {
    if (item.is !== "role") return
    let start = role
    let sure = role
    // "Male. Donor 2 is": nobody says "a male donor 2".
    if (item.to - item.from > 1) return void starts.set(role, role)
    while (start > 0) {
      const gap = gapBefore(parts, tokens, start)
      const joined = gap.every(
        ({ text }) => DESCRIBING_WORDS.has(text) || DETERMINERS.has(text) || text === "-"
      )
      if (gap.some(({ text }) => DETERMINERS.has(text))) {
        sure = start
        break
      }
      const { item: previous } = parts[start - 1]
      if (!joined || previous.is === "role" || previous.is === "one" || previous.is === "bare") break
      const said = tokens.slice(previous.from, previous.to).map(({ text }) => text)
      // "69-year-old" can lead in. "69 years old" and "age 69" end a sentence.
      const isAge = previous.is === "value" && previous.value.field === "age"
      if (isAge && (!said.includes("old") || said.includes("years"))) break
      // "A woman donor", but not "a woman Miami donor"
      if (start < role && said.some((text) => NOUNS.has(text))) break
      start -= 1
      // "200 kilos female donor": without "a", only sex, age and a name lead in.
      const leadsIn =
        previous.is === "name" || previous.value.field === "sex" || previous.value.field === "age"
      if (leadsIn && sure === start + 1) sure = start
    }
    // The phrase may open the sentence: "a 40-year-old female donor".
    if (start === 0 && DETERMINERS.has(tokens[parts[0].item.from - 1]?.text ?? "")) sure = 0
    starts.set(role, sure)
  })
  return starts
}

function isFresh(item: Part["item"]) {
  return (item.is === "role" || item.is === "one") && (item.fresh || item.other)
}

/** How odd it would be for someone new to start at `i`. */
function cutCost(parts: Part[], tokens: Token[], phrases: Map<number, number>, i: number) {
  const { item } = parts[i]
  const previous = parts[i - 1].item
  if (item.is === "one") return 0

  const gap = gapBefore(parts, tokens, i).map(({ text }) => text)
  let cost = 6
  if (gap.some((text) => SENTENCE_ENDS.has(text))) cost = 2
  else if (gap.some((text) => JOINING_WORDS.has(text))) cost = 3
  else if (gap.includes(",")) cost = 4.5

  const leads = [...phrases].find(([, start]) => start === i)
  if (leads) {
    cost -= 2
    if (isFresh(parts[leads[0]].item)) return 0
  } else if (item.is === "name") cost -= 2
  else if (item.is === "value" && item.value.field === "age") cost -= 1
  else if (item.is === "value" && item.value.field === "sex") cost -= 0.5
  else if (item.is !== "role") cost += 1

  // "A 39-year-old | female" is one person.
  if (gap.length === 0 && item.is === "value" && previous.is === "value") {
    if (previous.value.field === "age" && item.value.field === "sex") cost += 6
  }
  const last = gap[gap.length - 1]
  if (last === "a" || last === "an") cost -= 0.5
  if ([...phrases].some(([role, start]) => start < i && i <= role)) cost += 4
  // Values usually follow "the donor". "He is the donor" comes after them.
  if (previous.is === "role" && !previous.predicate) cost += 3
  if (item.is === "role" && item.predicate) cost += 6
  if (previous.is === "one") cost += 3
  return Math.max(cost, 0.25)
}

/** How odd it would be for part `i` to be about the same person as `start` to `i - 1`. */
function joinCost(
  parts: Part[],
  tokens: Token[],
  phrases: Map<number, number>,
  start: number,
  i: number
) {
  const { item, fixed } = parts[i]
  const earlier = parts.slice(start, i).map((part) => part.item)
  if (earlier.length === 0) return 0
  let cost = 0

  if (item.is === "role") {
    const phrase = phrases.get(i) ?? i
    const outside = phrase > start
    if (earlier.some((e) => e.is === "role" && e.role !== item.role)) return Infinity
    if (outside && isFresh(item)) return Infinity
    if (earlier.some((e) => e.is === "role" && differentSlots(e.slot, item.slot))) return Infinity
    const described = parts
      .slice(start, Math.max(start, phrase))
      .some((part) => part.item.is === "value" || part.item.is === "bare")
    // Saying "the donor" again usually starts a new sentence. If it is about the
    // same donor after all, the two are put together later.
    if (outside && earlier.some((e) => e.is === "role")) cost += 8
    else if (outside && described && !item.predicate) {
      const gap = gapBefore(parts, tokens, phrase).map(({ text }) => text)
      const opens =
        item.article !== null ||
        gap.some((text) => SENTENCE_ENDS.has(text) || JOINING_WORDS.has(text))
      cost += item.subject || opens ? 5 : 0.5
    }
  }
  if (item.is === "one") {
    // "The second donor is the tall one" is still one person.
    if (item.fresh || item.other || earlier.some((e) => e.is !== "role" && e.is !== "name")) {
      return Infinity
    }
  }
  if (item.is === "name") {
    earlier.forEach((e, k) => {
      if (e.is !== "name" || samePerson(e.name, item.name)) return
      // "John from Miami" is one person. "The Miami donor is 40… John is 52" is two.
      const described = earlier.slice(k).some((other) => other.is === "value")
      if (e.place === item.place || (e.place && described)) cost += 10
    })
  }
  if (item.is === "value") {
    for (const e of earlier) {
      if (e.is !== "value" || fixed || !disagree(e.value, item.value)) continue
      const guess =
        (e.value.field === "sex" && !e.value.sure) ||
        (item.value.field === "sex" && !item.value.sure)
      cost += guess ? 4 : 12
    }
  }
  return cost
}

function differentSlots(a: number | null, b: number | null) {
  return a !== null && b !== null && a !== b
}

/** "Smith" and "John Smith", or Sammy and Sammie. */
export function samePerson(a: string, b: string) {
  const [short, long] = [a, b]
    .map((name) => name.split(/[^\p{L}\d]+/u).filter(Boolean))
    .sort((x, y) => x.length - y.length)
  return short.length > 0 && short.every((part) => long.some((other) => sameName(part, other)))
}

/* ── Summing up one person ─────────────────────────────────────────────── */

function describe(parts: Part[]): Mention {
  const mention: Mention = {
    role: null,
    slot: null,
    fresh: false,
    other: false,
    article: null,
    predicate: false,
    name: null,
    values: [],
    bare: [],
    fixed: parts.some(({ fixed }) => fixed),
  }
  let place = false
  for (const { item } of parts) {
    if (item.is === "role") {
      mention.role = item.role
      mention.article ??= item.article
      mention.predicate ||= item.predicate
    }
    if (item.is === "role" || item.is === "one") {
      mention.slot ??= item.slot
      mention.fresh ||= item.fresh
      mention.other ||= item.other
    }
    // "John from Miami" is called John.
    if (item.is === "name" && (mention.name === null || place || !item.place)) {
      mention.name = item.name
      place = item.place
    }
    if (item.is === "bare") mention.bare.push(item.number)
    if (item.is === "value") mention.values = withValue(mention.values, item.value)
  }
  return mention
}

/** Keeps one value per field: the clearer one, or the later one if they disagree. */
function withValue(values: Value[], next: Value): Value[] {
  const old = values.find(({ field }) => field === next.field)
  if (!old) return [...values, next]
  const oldIsGuess = old.field === "sex" && !old.sure
  const nextIsGuess = next.field === "sex" && !next.sure
  const nextIsClearer =
    (old.field === "weight" && old.unit === null) || (old.field === "height" && old.heightM === null)
  const replace = nextIsGuess ? false : oldIsGuess || nextIsClearer || disagree(old, next)
  return replace ? values.map((value) => (value === old ? next : value)) : values
}
