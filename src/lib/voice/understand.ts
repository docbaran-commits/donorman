/**
 * Puts what was just said in the right place.
 *
 * `hear` never changes what it is given: it returns the case as it would be with
 * these words added, so it can run again on every new word while someone talks.
 * Whatever is unclear becomes a doubt to ask about. Nothing is guessed, and a
 * value in doubt is left empty, so no PHM can be worked out from it.
 */
import {
  FIELDS,
  ROLES,
  SLOT_LETTERS,
  blankPerson,
  hasValue,
  missingFields,
  putPerson,
  rolesInOrder,
  usedSlots,
  type Board,
  type Field,
  type Person,
  type Role,
} from "../board.ts"
import {
  bodyMassIndex,
  combineFeetInches,
  isValidAdultMetrics,
  lbToKg,
  totalInchesToM,
  type WeightUnit,
} from "../phm.ts"
import { findItems, readPlainHeight, type Value } from "./items.ts"
import { disagree, findPeople, samePerson, type Mention } from "./people.ts"
import { AGE_CUES, HEIGHT_CUES, ORDINALS, WEIGHT_CUES } from "./vocabulary.ts"
import {
  FOOT_WORDS,
  INCH_WORDS,
  KG_WORDS,
  LB_WORDS,
  YEAR_WORDS,
  tokenize,
  type Token,
} from "./words.ts"

/** Someone on the board, or in the waiting list of people without a role yet. */
export type Who = { role: Role | null; slot: number }

export type Doubt = { who: Who } & (
  /** 200: pounds or kilos? */
  | { about: "unit"; amount: number; said: WeightUnit | null }
  /** 58: 5 foot 8, or 58 inches? */
  | { about: "feet"; digits: number }
  /** 52: the age or the weight? */
  | { about: "number"; number: number; fields: Field[] }
  /** Outside what DonorMan covers. */
  | { about: "range"; field: Field }
)

export type People = {
  board: Board
  /** People nobody has called a donor or a recipient yet. */
  loose: (Person | null)[]
  /** How many there are, as far as anyone said. */
  expected: Record<Role, number>
  doubts: Doubt[]
  /** Details for one of several people, such as "the donor is 41" with two donors. */
  waiting: { mention: Mention; among: Who[] } | null
  /** Who was talked about last. */
  focus: Who | null
  /** The weight unit used last. */
  weightUnit: WeightUnit | null
}

/** What was just asked, which is how "40" becomes the donor's age. */
export type Asked = { who: Who; fields: Field[]; doubt?: Doubt } | null

export type Heard = {
  people: People
  /** Every value that was just said, to light up and to read back. */
  values: { who: Who; field: Field }[]
  /** People who were just given a name. */
  labeled: Who[]
  /** People mentioned without anything new about them: "Sammy and the Miami donor". */
  named: Who[]
  /** Numbers that could not be placed. */
  stray: number[]
  /** A fifth donor or recipient. */
  full: Role | null
  /** True when any part of it was understood. */
  understood: boolean
}

export function peopleFrom(board: Board): People {
  return {
    board,
    loose: [],
    expected: { recipient: 0, donor: 0 },
    doubts: [],
    waiting: null,
    focus: null,
    weightUnit: null,
  }
}

/* ── Looking people up ─────────────────────────────────────────────────── */

export const otherRole = (role: Role): Role => (role === "donor" ? "recipient" : "donor")

export function sameWho(a: Who | null | undefined, b: Who | null | undefined) {
  return !!a && !!b && a.role === b.role && a.slot === b.slot
}

export function personAt({ board, loose }: People, { role, slot }: Who): Person {
  return (role ? board[role].slots[slot] : loose[slot]) ?? blankPerson()
}

/** The places on one side that are taken, even if the only value is still in doubt. */
export function slotsOf({ board, doubts }: People, role: Role): number[] {
  const used = usedSlots(board, role)
  return SLOT_LETTERS.map((_, slot) => slot).filter(
    (slot) => used.includes(slot) || doubts.some(({ who }) => sameWho(who, { role, slot }))
  )
}

/** Everyone with something said about them: the board in order, then the rest. */
export function everyone(people: People): Who[] {
  const { board, loose } = people
  return [
    ...rolesInOrder(board).flatMap((role) =>
      slotsOf(people, role).map((slot): Who => ({ role, slot }))
    ),
    ...loose.flatMap((person, slot): Who[] => (person ? [{ role: null, slot }] : [])),
  ]
}

const hasAnyValue = (person: Person) => missingFields(person).length < FIELDS.length

function asValues(person: Person): Value[] {
  const { sex, ageYears, heightM, weightKg, heightUnit } = person
  return [
    ...(sex ? [{ field: "sex" as const, sex, sure: true }] : []),
    ...(ageYears !== null ? [{ field: "age" as const, years: ageYears }] : []),
    ...(heightM !== null ? [{ field: "height" as const, heightM, unit: heightUnit }] : []),
    ...(weightKg !== null ? [{ field: "weight" as const, amount: weightKg, unit: "kg" as const }] : []),
  ]
}

/** How many of someone's values are different from what was just said. */
function conflicts(person: Person, mention: Mention) {
  const known = asValues(person)
  return mention.values.filter((value) => known.some((old) => disagree(old, value))).length
}

/* ── Can this number be right? ─────────────────────────────────────────── */

const ORDINARY = { sex: "male", ageYears: 40, heightM: 1.7, weightKg: 70 } as const

const inRange = (value: { ageYears: number } | { heightM: number } | { weightKg: number }) =>
  isValidAdultMetrics({ ...ORDINARY, ...value })

const toKg = (amount: number, unit: WeightUnit) => (unit === "kg" ? amount : lbToKg(amount))

const LOW_BMI = 14
const HIGH_BMI = 45

/** Whether a weight suits the height. Without a height, any allowed weight does. */
function suits(person: Person, amount: number, unit: WeightUnit) {
  const weightKg = toKg(amount, unit)
  if (!inRange({ weightKg })) return false
  if (person.heightM === null) return true
  const bmi = bodyMassIndex(person.heightM, weightKg)
  return bmi >= LOW_BMI && bmi <= HIGH_BMI
}

/** Whether a number on its own could be this value for this person. */
function couldBe(person: Person, field: Field, number: number) {
  if (field === "age") return Number.isInteger(number) && inRange({ ageYears: number })
  if (field === "height") {
    // Nobody says "four zero" for a height, and 40 inches is a small child.
    if (number < 100 && number > 8 && (number < 51 || number > 84)) return false
    const value = readPlainHeight(number)
    if (value?.field !== "height") return false
    return value.heightM === null || inRange({ heightM: value.heightM })
  }
  if (field === "weight") return suits(person, number, "kg") || suits(person, number, "lb")
  return false
}

/** A bare number, once it is known what it stands for. */
function valueOf(field: Field, number: number): Value | null {
  if (field === "age") return { field, years: number }
  if (field === "weight") return { field, amount: number, unit: null }
  if (field !== "height") return null
  // "Six", when asked how tall someone is
  if (Number.isInteger(number) && number >= 4 && number <= 7) {
    return { field, heightM: totalInchesToM(number * 12), unit: "ftin" }
  }
  // "5.8" is how speech-to-text writes "five eight".
  const dotted = Math.round(number * 10)
  if (number >= 4 && number < 8 && dotted % 10 > 0) return { field, heightM: null, digits: dotted }
  return readPlainHeight(number) ?? { field, heightM: number / 100, unit: "cm" }
}

/** Every way to hand these numbers out, one per field, that makes sense. */
function waysToPlace(person: Person, numbers: number[], fields: Field[]): Field[][] {
  if (numbers.length === 0) return [[]]
  const [first, ...rest] = numbers
  return fields
    .filter((field) => couldBe(person, field, first))
    .flatMap((field) =>
      waysToPlace(
        person,
        rest,
        fields.filter((other) => other !== field)
      ).map((ways) => [field, ...ways])
    )
}

/* ── Hearing ───────────────────────────────────────────────────────────── */

export function hear(base: People, asked: Asked, text: string): Heard {
  const tokens = tokenize(text)
  const names = everyone(base).flatMap((who) => personAt(base, who).label.trim() || [])
  return new Listener(base, asked).run(tokens, names)
}

class Listener {
  private people: People
  private asked: Asked
  private values: Heard["values"] = []
  private labeled: Who[] = []
  private named: Who[] = []
  private stray: number[] = []
  private full: Role | null = null
  private touched = false
  /** The role of a list that is being read out: "3 recipients: John, Bill…". */
  private listing: Role | null = null
  private recent: Who | null = null
  /** Whose doubt was just settled. */
  private answered: Who | null = null
  /** People described before anyone was called a donor or a recipient. */
  private unlabeled: Who[] = []
  private sawLabel = false
  /** There was no room for whoever came last, so "he weighs 80" is about nobody here. */
  private turnedAway = false
  /** Weights still without a unit, which may come later: "80 and 90 kilos". */
  private unitless: { who: Who; amount: number }[] = []
  /** Weights whose unit someone confirmed. */
  private settled: Who[] = []

  constructor(base: People, asked: Asked) {
    this.people = base
    this.asked = asked
  }

  run(tokens: Token[], names: string[]): Heard {
    this.answerDoubt(tokens)
    for (const part of findPeople(tokens, findItems(tokens, names, this.asksForSomeone()))) {
      if (part.is === "count") this.countPeople(part.role, part.count, part.more)
      else this.readMention(part.mention)
    }
    this.finishUnits()
    this.checkUnits()
    // "I have a donor" is not about anyone in particular yet.
    const known = everyone(this.people)
    const focus = known.find((who) => sameWho(who, this.recent)) ?? this.answered
    if (focus) this.people = { ...this.people, focus }
    return {
      people: this.people,
      values: this.values,
      labeled: this.labeled,
      named: this.named,
      stray: this.stray,
      full: this.full,
      understood: this.touched,
    }
  }

  private person(who: Who) {
    return personAt(this.people, who)
  }

  private used(role: Role) {
    return slotsOf(this.people, role)
  }

  /* ── Changing the case ───────────────────────────────────────────────── */

  private patch(who: Who, change: Partial<Person>) {
    const { people } = this
    const next = { ...this.person(who), ...change }
    if (who.role) {
      const { role, slot } = who
      // Whoever comes first in an empty case sits on top.
      const empty = ROLES.every(
        (side) => this.used(side).length === 0 && people.expected[side] === 0
      )
      const board = putPerson(empty ? { ...people.board, first: role } : people.board, role, slot, next)
      const expected = { ...people.expected }
      expected[role] = Math.max(expected[role], usedSlots(board, role).length)
      this.people = { ...people, board, expected }
    } else {
      const loose = [...people.loose]
      loose[who.slot] = next
      this.people = { ...people, loose }
    }
    this.touched = true
  }

  private dropDoubts(who: Who, field: Field) {
    const about = (doubt: Doubt) => {
      if (doubt.about === "unit") return field === "weight"
      if (doubt.about === "feet") return field === "height"
      return doubt.about === "range" ? doubt.field === field : doubt.fields.includes(field)
    }
    const doubts = this.people.doubts.filter((doubt) => !(sameWho(doubt.who, who) && about(doubt)))
    this.people = { ...this.people, doubts }
  }

  private doubt(doubt: Doubt) {
    this.people = { ...this.people, doubts: [...this.people.doubts, doubt] }
    this.touched = true
  }

  /** Store one value, or a question about it. */
  private store(who: Who, value: Value) {
    const person = this.person(who)
    if (value.field === "sex") {
      // "He" never overrules a "female" that was said outright.
      if (!value.sure && person.sex !== null) return
      this.patch(who, { sex: value.sex })
      this.heard(who, "sex")
      return
    }
    const { field } = value
    this.dropDoubts(who, field)
    if (value.field === "age") {
      const ok = inRange({ ageYears: value.years })
      this.patch(who, { ageYears: ok ? value.years : null })
      if (!ok) return this.doubt({ who, about: "range", field })
    } else if (value.field === "height") {
      const { heightM } = value
      if (heightM === null) {
        this.patch(who, { heightM: null })
        return this.doubt({ who, about: "feet", digits: value.digits })
      }
      const ok = inRange({ heightM })
      this.patch(who, { heightM: ok ? heightM : null, heightUnit: value.unit })
      if (!ok) return this.doubt({ who, about: "range", field })
    } else {
      const { amount, unit } = value
      if (unit === null) {
        this.patch(who, { weightKg: null })
        this.unitless.push({ who, amount })
        return
      }
      this.unitless = this.unitless.filter((late) => !sameWho(late.who, who))
      const weightKg = toKg(amount, unit)
      const ok = inRange({ weightKg })
      this.patch(who, { weightKg: ok ? weightKg : null, weightUnit: unit })
      this.people = { ...this.people, weightUnit: unit }
      if (!ok) return this.doubt({ who, about: "range", field })
    }
    this.heard(who, field)
  }

  private heard(who: Who, field: Field) {
    if (!this.values.some((v) => sameWho(v.who, who) && v.field === field)) {
      this.values.push({ who, field })
    }
  }

  /** Someone turns out to be a donor or a recipient. */
  private move(from: Who, role: Role): Who | null {
    const person = this.person(from)
    const slot = this.freeSlot(role, person.label)
    if (slot === null) {
      this.full = role
      return null
    }
    const to: Who = { role, slot }
    const label = person.label || this.person(to).label
    if (from.role) this.patch(from, blankPerson(person))
    else {
      const loose = this.people.loose.map((p, i) => (i === from.slot ? null : p))
      this.people = { ...this.people, loose }
    }
    this.patch(to, { ...person, label })
    const follow = (who: Who) => (sameWho(who, from) ? to : who)
    this.values = this.values.map((v) => ({ ...v, who: follow(v.who) }))
    this.unitless = this.unitless.map((v) => ({ ...v, who: follow(v.who) }))
    this.named = this.named.map(follow)
    this.labeled = this.labeled.map(follow)
    this.unlabeled = this.unlabeled.filter((who) => !sameWho(who, from))
    if (this.recent) this.recent = follow(this.recent)
    const doubts = this.people.doubts.map((d) => ({ ...d, who: follow(d.who) }))
    this.people = { ...this.people, doubts }
    return to
  }

  /* ── Who is it? ──────────────────────────────────────────────────────── */

  /** "Now tell me about the next donor." Then "Miami" on its own is an answer. */
  private asksForSomeone() {
    const { asked } = this
    const wantsAll = !!asked?.who.role && !asked.doubt && asked.fields.length === FIELDS.length
    return wantsAll && this.person(asked.who).label.trim() === ""
  }

  private nameFits(who: Who, name: string | null) {
    const label = this.person(who).label.trim()
    return name === null || label === "" || samePerson(label, name)
  }

  /** The first place on one side without any values, skipping other people's names. */
  private freeSlot(role: Role, name: string | null): number | null {
    const free = SLOT_LETTERS.findIndex((_, slot) => {
      const who = { role, slot }
      return !hasAnyValue(this.person(who)) && !this.isDoubted(who) && this.nameFits(who, name || null)
    })
    return free < 0 ? null : free
  }

  private isDoubted(who: Who) {
    return (
      this.people.doubts.some((doubt) => sameWho(doubt.who, who)) ||
      this.unitless.some((late) => sameWho(late.who, who))
    )
  }

  private newPerson(role: Role | null, name: string | null): Who | null {
    if (role === null) return { role, slot: this.people.loose.length }
    const slot = this.freeSlot(role, name)
    if (slot === null) this.full = role
    return slot === null ? null : { role, slot }
  }

  /** Which side an unlabeled newcomer must be on, if that is clear. */
  private roleOfNext(): Role | null {
    const open = ROLES.filter((role) => this.people.expected[role] > this.used(role).length)
    // "Two donors": after the first one comes the second.
    const same = this.recent?.role
    if (same && open.includes(same)) return same
    if (this.listing) {
      const other = otherRole(this.listing)
      return open.includes(other) && this.people.expected[other] > 1 ? null : this.listing
    }
    return open.length === 1 ? open[0] : null
  }

  private find(m: Mention): Who | Who[] | null {
    const { asked } = this
    if (m.name !== null) {
      const { name } = m
      const matches = everyone(this.people).filter((who) => {
        const { label } = this.person(who)
        return label.trim() !== "" && samePerson(label, name)
      })
      const right = matches.filter(({ role }) => !m.role || role === null || role === m.role)
      const [match] = right
      if (right.length > 1) return right
      if (match) return m.role && match.role === null ? this.move(match, m.role) : match
      // "No, John is a donor": he was on the other side.
      const moves = m.predicate && m.values.length === 0 && m.bare.length === 0
      if (matches.length === 1 && m.role && moves) return this.move(matches[0], m.role)
    }
    if (m.role === null) return this.findUnlabeled(m)

    const { role } = m
    // "Is the 52-year-old man a donor or a recipient?" "The recipient."
    if (asked && asked.who.role === null && !m.fresh && !m.other && this.people.loose[asked.who.slot]) {
      if (conflicts(this.person(asked.who), m) === 0 && this.nameFits(asked.who, m.name)) {
        return this.move(asked.who, role)
      }
    }
    return this.findInRole(m, role, asked?.who.role === role ? asked.who : null)
  }

  private findInRole(m: Mention, role: Role, askedWho: Who | null): Who | Who[] | null {
    if (m.slot !== null && m.slot < SLOT_LETTERS.length) return { role, slot: m.slot }
    if (m.slot !== null) {
      this.full = role
      return null
    }
    const used = this.used(role).map((slot): Who => ({ role, slot }))
    const near = [this.recent, askedWho].find((who) => who?.role === role) ?? null
    // "Now tell me about the next donor." So "the donor" is them, and nobody who is already here.
    const isNewcomer = near !== null && !used.some((who) => sameWho(who, near))
    if (isNewcomer && !m.fixed) return near
    if (m.other && used.length > 1) {
      const rest = used.filter((who) => !sameWho(who, near ?? this.people.focus))
      return rest.length === 1 ? rest[0] : rest
    }
    if (m.fresh || m.other) return this.newPerson(role, m.name)

    const fit = used.filter((who) => this.nameFits(who, m.name))
    const clash = (who: Who) => conflicts(this.person(who), m)
    if (m.article === "a" && !m.predicate) {
      const same = askedWho && fit.some((who) => sameWho(who, askedWho)) && clash(askedWho) === 0
      return same && !this.sawLabel ? askedWho : this.newPerson(role, m.name)
    }
    // One different value is a correction. Two make it someone else.
    const limit = m.fixed ? Infinity : m.name !== null ? 1 : 2
    const same = fit.filter((who) => clash(who) < limit)
    if (same.length === 0) return this.newPerson(role, m.name)
    if (same.length === 1) return same[0]
    if (near && same.some((who) => sameWho(who, near))) return near
    const open = same.filter((who) => missingFields(this.person(who)).length > 0)
    return open.length === 1 && m.values.length > 0 ? open[0] : same
  }

  private findUnlabeled(m: Mention): Who | Who[] | null {
    const { asked, people } = this
    const askedWho = asked?.who ?? null
    const context = this.recent ?? askedWho ?? people.focus
    if (m.fresh || m.other || (m.slot !== null && m.name === null)) {
      const role = this.listing ?? context?.role ?? null
      if (role) return this.findInRole(m, role, askedWho)
      return this.newPerson(null, m.name)
    }

    const isFirst = this.recent === null && !this.sawLabel
    if (askedWho && isFirst) {
      const person = this.person(askedWho)
      // A new name while someone else's details are asked for is a new person.
      const named = m.name !== null && (hasAnyValue(person) || person.label.trim() !== "")
      if (!named && (m.fixed || conflicts(person, m) < 2)) return askedWho
    }
    const role = this.roleOfNext()
    if (role) return this.newPerson(role, m.name)
    if (isFirst && m.name === null) {
      const everybody = everyone(people)
      // With just one person so far, or one that was just discussed, it is about them.
      const fits = everybody.filter((who) => conflicts(this.person(who), m) === 0)
      const open = fits.filter((who) => m.values.some(({ field }) => !hasValue(this.person(who), field)))
      const focus = people.focus
      if (focus && open.some((who) => sameWho(who, focus))) return focus
      // "No, 41", "she's 42" or just "male" changes someone we already have.
      const pronoun = m.values.some((value) => value.field === "sex" && !value.sure)
      const details = m.values.filter(({ field }) => field !== "sex")
      if (m.fixed || details.length === 0 || (pronoun && details.length === 1)) {
        const near = focus ? conflicts(this.person(focus), m) : Infinity
        return focus && near < 2 && details.length > 0 && this.isAlike(focus, m)
          ? focus
          : this.whoseCorrection(m, everybody)
      }
    }
    return this.newPerson(null, m.name)
  }

  /** "No, she's 41": hers, if there is only one woman. Otherwise it is a question. */
  private whoseCorrection(m: Mention, everybody: Who[]): Who | Who[] | null {
    const onlySex = m.values.every(({ field }) => field === "sex")
    const among = onlySex ? everybody : everybody.filter((who) => this.isAlike(who, m))
    if (among.length === 0) return this.newPerson(null, m.name)
    return among.length === 1 ? among[0] : among
  }

  /** Whether "he" or "she" fits, when that is all that points to someone. */
  private isAlike(who: Who, m: Mention) {
    const { sex } = this.person(who)
    return m.values.every((value) => value.field !== "sex" || sex === null || value.sex === sex)
  }

  /* ── One sentence at a time ──────────────────────────────────────────── */

  private countPeople(role: Role, count: number | null, more: boolean) {
    // "They're all recipients"
    const loose = this.people.loose.flatMap((person, slot): Who[] => (person ? [{ role: null, slot }] : []))
    if (this.asked?.who.role === null && loose.length > 0 && !this.sawLabel) {
      for (const who of loose) this.move(who, role)
      this.recent = null
    } else {
      this.labelEarlier(role)
    }
    this.listing = role
    this.mentionFirst(role)
    if (count !== null) {
      const expected = { ...this.people.expected }
      const total = more ? this.used(role).length + count : count
      expected[role] = Math.min(SLOT_LETTERS.length, Math.max(total, this.used(role).length))
      if (total > SLOT_LETTERS.length) this.full = role
      this.people = { ...this.people, expected }
    }
    this.sawLabel = true
    this.touched = true
  }

  /** Whoever is mentioned first is asked about first, and sits on top. */
  private mentionFirst(role: Role) {
    const { people } = this
    const isFirst =
      everyone(people).length === 0 && ROLES.every((side) => people.expected[side] === 0)
    if (isFirst) this.people = { ...people, board: { ...people.board, first: role } }
  }

  /** "A 52-year-old man… and I have two donors": the man must be the recipient. */
  private labelEarlier(role: Role) {
    if (this.sawLabel) return
    for (const who of this.unlabeled) this.move(who, otherRole(role))
    this.unlabeled = []
  }

  private readMention(m: Mention) {
    if (this.answerWhich(m)) return
    if (m.role) this.labelEarlier(m.role)
    const nothingNew = m.values.length === 0 && m.bare.length === 0
    const goesOn = m.role === null && m.name === null && m.slot === null && !m.fresh && !m.other
    if (this.turnedAway && goesOn) return
    const found = this.find(m)
    this.turnedAway = found === null
    if (m.role) {
      this.sawLabel = true
      if (this.listing !== m.role) this.listing = null
    }
    if (found === null) return
    if (Array.isArray(found)) {
      this.touched = true
      if (!nothingNew) this.people = { ...this.people, waiting: { mention: m, among: found } }
      return
    }
    const isNew = !everyone(this.people).some((who) => sameWho(who, found))
    if (nothingNew && !isNew) this.named.push(found)
    if (nothingNew && isNew && m.name === null) {
      // "I have a donor": nobody to write down yet, but someone to ask about.
      if (m.role) this.expect(m.role, found)
      return
    }
    this.apply(found, m)
  }

  private expect(role: Role, who: Who) {
    this.mentionFirst(role)
    const expected = { ...this.people.expected }
    expected[role] = Math.max(expected[role], this.used(role).length + 1)
    this.people = { ...this.people, expected }
    this.recent = who
    this.touched = true
  }

  private apply(who: Who, m: Mention) {
    if (who.role === null && !this.people.loose[who.slot]) {
      if (!this.sawLabel) this.unlabeled.push(who)
      this.patch(who, blankPerson())
    }
    if (m.name !== null && this.person(who).label.trim() === "") {
      this.patch(who, { label: m.name })
      this.labeled.push(who)
    }
    for (const value of m.values) this.store(who, value)
    this.placeNumbers(who, m)
    this.recent = who
    this.touched = true
  }

  /** "Which donor?" "The Miami one." */
  private answerWhich(m: Mention): boolean {
    const { waiting } = this.people
    if (!waiting) return false
    const { among, mention } = waiting
    const { name } = m
    const picked =
      m.slot !== null && m.role === null
        ? among.slice(m.slot, m.slot + 1)
        : among.filter((who) => {
            const { label } = this.person(who)
            if (name !== null) return label.trim() !== "" && samePerson(label, name)
            if (m.role && who.role !== m.role) return false
            return m.slot === null || who.slot === m.slot
          })
    if (picked.length !== 1) return false
    this.people = { ...this.people, waiting: null }
    this.apply(picked[0], mention)
    return m.values.length === 0 && m.bare.length === 0
  }

  /* ── Numbers and units ───────────────────────────────────────────────── */

  private placeNumbers(who: Who, m: Mention) {
    if (m.bare.length === 0) return
    const person = this.person(who)
    const { asked } = this
    const said = new Set<Field>(m.values.map(({ field }) => field))
    const wanted = asked && sameWho(asked.who, who) ? asked.fields : []
    const open = (field: Field) => field !== "sex" && !said.has(field)
    // "No, 41" may be about something said earlier, not about the question.
    if (wanted.length === 1 && m.bare.length === 1 && open(wanted[0]) && !m.fixed) {
      const value = valueOf(wanted[0], m.bare[0])
      if (value) return this.store(who, value)
    }
    const gaps = FIELDS.filter((field) => open(field) && !hasValue(person, field))
    const ways = waysToPlace(person, m.bare, m.fixed || gaps.length === 0 ? FIELDS.filter(open) : gaps)
    // "40, 170, 80", when asked for the age, height and weight, or just "40" to begin with
    const inOrder = wanted.filter(open)
    const ageFirst = inOrder[0] === "age" && !m.fixed
    const answersInOrder = ways.find(
      (way) => way.join() === (ageFirst ? inOrder.slice(0, way.length) : inOrder).join()
    )
    const way = ways.length === 1 ? ways[0] : answersInOrder
    if (way) {
      way.forEach((field, i) => {
        const value = valueOf(field, m.bare[i])
        if (value) this.store(who, value)
      })
    } else if (ways.length > 1 && m.bare.length === 1) {
      const fields = ways.map(([field]) => field)
      this.doubt({ who, about: "number", number: m.bare[0], fields })
    } else {
      this.stray.push(...m.bare)
    }
  }

  /** "80" after "70 kilos" is kilos too, if that suits the person. Otherwise ask. */
  private finishUnits() {
    for (const { who, amount } of this.unitless) {
      const unit = this.people.weightUnit
      if (unit && suits(this.person(who), amount, unit)) {
        this.patch(who, { weightKg: toKg(amount, unit), weightUnit: unit })
        this.heard(who, "weight")
      } else {
        this.doubt({ who, about: "unit", amount, said: null })
      }
    }
    this.unitless = []
  }

  /** 200 kilos at 5 foot 10 is more likely 200 pounds, so ask. */
  private checkUnits() {
    for (const { who, field } of [...this.values]) {
      if (field !== "weight" && field !== "height") continue
      if (this.settled.some((settled) => sameWho(settled, who))) continue
      const person = this.person(who)
      const { heightM, weightKg, weightUnit: said } = person
      if (heightM === null || weightKg === null) continue
      const amount = said === "kg" ? weightKg : weightKg / lbToKg(1)
      if (suits(person, amount, said) || !suits(person, amount, said === "kg" ? "lb" : "kg")) continue
      const bmi = bodyMassIndex(heightM, weightKg)
      if (said === "kg" ? bmi < HIGH_BMI : bmi > LOW_BMI) continue
      this.patch(who, { weightKg: null })
      this.values = this.values.filter((v) => !(sameWho(v.who, who) && v.field === "weight"))
      this.doubt({ who, about: "unit", amount: Math.round(amount * 10) / 10, said })
    }
  }

  /** Short answers to a doubt: "pounds", "inches", "the age", "the first one". */
  private answerDoubt(tokens: Token[]) {
    const doubt = this.asked?.doubt
    if (!doubt) return
    const { who } = doubt
    const said = (words: ReadonlySet<string>) =>
      tokens.some(({ text }, i) => words.has(text) && tokens[i - 1]?.text !== "not")
    if (tokens.some(({ kind }) => kind === "number")) {
      // "200 kilos" is read like any other value. It is just not asked about again.
      if (doubt.about === "unit" && said(KG_WORDS) !== said(LB_WORDS)) this.settled.push(who)
      return
    }
    const picks = tokens.map(({ text }) => ORDINALS.get(text)).find((slot) => slot !== undefined)
    const pick = <T,>(...options: [boolean, T][]) => {
      const chosen = options.filter(([matches]) => matches)
      return chosen.length === 1 ? chosen[0][1] : chosen.length === 0 && picks !== undefined ? options[picks]?.[1] : undefined
    }

    if (doubt.about === "unit") {
      const inKg: [boolean, WeightUnit] = [said(KG_WORDS), "kg"]
      const inLb: [boolean, WeightUnit] = [said(LB_WORDS), "lb"]
      const unit = doubt.said === "kg" ? pick(inKg, inLb) : pick(inLb, inKg)
      if (!unit) return
      this.settled.push(who)
      this.store(who, { field: "weight", amount: doubt.amount, unit })
    }
    if (doubt.about === "feet") {
      const { digits } = doubt
      const total = pick(
        [said(FOOT_WORDS), combineFeetInches(Math.floor(digits / 10), digits % 10)],
        [said(INCH_WORDS), digits]
      )
      if (total) this.store(who, { field: "height", heightM: totalInchesToM(total), unit: "ftin" })
    }
    if (doubt.about === "number") {
      const cues: Record<Field, boolean> = {
        sex: false,
        age: said(AGE_CUES) || said(YEAR_WORDS) || said(new Set(["old"])),
        height: said(HEIGHT_CUES) || said(INCH_WORDS) || said(FOOT_WORDS),
        weight: said(WEIGHT_CUES) || said(KG_WORDS) || said(LB_WORDS),
      }
      const field = pick(...doubt.fields.map((f): [boolean, Field] => [cues[f], f]))
      if (!field) return
      const unit = said(KG_WORDS) ? "kg" : said(LB_WORDS) ? "lb" : null
      const value = valueOf(field, doubt.number)
      const doubts = this.people.doubts.filter((other) => other !== doubt)
      this.people = { ...this.people, doubts }
      if (value) this.store(who, value.field === "weight" ? { ...value, unit } : value)
    }
    if (this.touched) this.answered = who
  }
}

/** Forget someone who turned out not to be in the case. */
export function removePerson(people: People, who: Who): People {
  const expected = { ...people.expected }
  let { board, loose } = people
  if (who.role) {
    board = putPerson(board, who.role, who.slot, blankPerson(personAt(people, who)))
    expected[who.role] = Math.max(usedSlots(board, who.role).length, expected[who.role] - 1)
  } else {
    loose = loose.map((person, i) => (i === who.slot ? null : person))
  }
  return {
    ...people,
    board,
    loose,
    expected,
    doubts: people.doubts.filter((doubt) => !sameWho(doubt.who, who)),
    focus: sameWho(people.focus, who) ? null : people.focus,
  }
}

