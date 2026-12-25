/**
 * Test helper: makes up cases and says them the way people do, with values in any
 * order, mixed units and different wording. Not used by the app itself.
 */
import type { Role } from "../board.ts"
import type { Sex } from "../phm.ts"

export type Truth = {
  role: Role
  name: string | null
  sex: Sex
  age: number
  /** Inches or centimeters, as measured. */
  height: { inches: number } | { cm: number }
  weight: { amount: number; unit: "kg" | "lb" }
}

/** Repeatable randomness, so a failing case can be run again. */
export function dice(seed: number) {
  let state = seed >>> 0
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const int = (min: number, max: number) => min + Math.floor(next() * (max - min + 1))
  const pick = <T,>(list: readonly T[]) => list[int(0, list.length - 1)]
  const shuffle = <T,>(list: readonly T[]) => {
    const out = [...list]
    for (let i = out.length - 1; i > 0; i -= 1) {
      const j = int(0, i)
      ;[out[i], out[j]] = [out[j], out[i]]
    }
    return out
  }
  return { next, int, pick, shuffle }
}

export type Dice = ReturnType<typeof dice>

const PLACES = ["Miami", "Georgia", "Fort Lauderdale", "Tampa", "West Palm Beach", "Orlando"]
const NAMES = ["John", "Bill", "Sammy", "Maria", "Mr. Lee", "Mrs. Garcia", "Smith"]

export function makePerson(d: Dice, role: Role, name: string | null): Truth {
  const sex = d.pick(["male", "female"] as const)
  const inches = sex === "male" ? d.int(65, 76) : d.int(60, 71)
  const meters = inches * 0.0254
  const kg = Math.round(d.int(19, 36) * meters * meters)
  const metricHeight = d.next() < 0.3
  const metricWeight = d.next() < 0.5
  return {
    role,
    name,
    sex,
    age: d.int(18, 72),
    height: metricHeight ? { cm: Math.round(inches * 2.54) } : { inches },
    weight: metricWeight ? { amount: kg, unit: "kg" } : { amount: Math.round(kg * 2.2046), unit: "lb" },
  }
}

export function makeCase(d: Dice): Truth[] {
  const donors = d.int(1, 4)
  const recipients = d.int(1, 4)
  const places = d.shuffle(PLACES)
  const names = d.shuffle(NAMES)
  const named = d.next() < 0.6
  const people = [
    ...Array.from({ length: donors }, (_, i) =>
      makePerson(d, "donor", donors > 1 ? (named ? places[i] : null) : d.next() < 0.4 ? places[i] : null)
    ),
    ...Array.from({ length: recipients }, (_, i) =>
      makePerson(d, "recipient", recipients > 1 ? (named ? names[i] : null) : d.next() < 0.4 ? names[i] : null)
    ),
  ]
  const groups = [people.slice(0, donors), people.slice(donors)]
  return (d.next() < 0.5 ? groups : groups.reverse()).flat()
}

/* ── Saying it ─────────────────────────────────────────────────────────── */

const ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ")
const TENS = "_ _ twenty thirty forty fifty sixty seventy eighty ninety".split(" ")

export function inWords(n: number, d: Dice): string {
  if (n < 20) return ONES[n]
  if (n < 100) return `${TENS[Math.floor(n / 10)]}${n % 10 ? `${d.pick([" ", "-"])}${ONES[n % 10]}` : ""}`
  const rest = n % 100
  if (rest === 0) return `${d.pick([ONES[n / 100], "a"].slice(0, n < 200 ? 2 : 1))} hundred`
  const spoken = rest < 10 ? `oh ${ONES[rest]}` : inWords(rest, d)
  const hundreds = `${ONES[Math.floor(n / 100)]} hundred ${d.pick(["", "and "])}${inWords(rest, d)}`
  return d.next() < 0.5 ? `${ONES[Math.floor(n / 100)]} ${spoken}` : hundreds
}

const numeral = (n: number, d: Dice) => (d.next() < 0.75 ? String(n) : inWords(n, d))

export function saySex({ sex }: Truth, d: Dice) {
  return sex === "male" ? d.pick(["male", "man", "a male", "a man"]) : d.pick(["female", "woman", "a female", "a woman"])
}

export function sayAge({ age, sex }: Truth, d: Dice) {
  const n = numeral(age, d)
  const he = sex === "male" ? "he" : "she"
  return d.pick([`${n} years old`, `${n}-year-old`, `${n} year old`, `age ${n}`, `${he}'s ${n}`, `${n} years of age`, `aged ${n}`])
}

export function sayHeight({ height, sex }: Truth, d: Dice) {
  const his = sex === "male" ? "his" : "her"
  if ("cm" in height) {
    const { cm } = height
    return d.pick([
      `${cm} centimeters`,
      `${cm} cm`,
      `height ${cm}`,
      `height ${cm} centimeters`,
      `${(cm / 100).toFixed(2)} meters`,
      `${his} height is ${cm} centimeters`,
      `${cm} centimeters tall`,
    ])
  }
  const feet = Math.floor(height.inches / 12)
  const inches = height.inches % 12
  if (inches === 0) return d.pick([`${feet} feet`, `${feet} foot`, `${feet}'0"`, `${ONES[feet]} feet tall`, `${feet} ft`])
  return d.pick([
    `${feet}'${inches}"`,
    `${feet}'${inches}`,
    `${feet} foot ${inches}`,
    `${feet} feet ${inches} inches`,
    `${feet} feet, ${inches} inches`,
    `${ONES[feet]} foot ${ONES[inches]}`,
    `${ONES[feet]} ${ONES[inches]}`,
    `${feet}’${inches}”`,
    `${feet} ft ${inches} in`,
    `height ${feet} foot ${inches}`,
    `${feet} foot ${inches} tall`,
    `${height.inches} inches`,
    `height ${feet}'${inches}"`,
  ])
}

export function sayWeight({ weight, sex }: Truth, d: Dice) {
  const n = numeral(weight.amount, d)
  const unit = weight.unit === "kg" ? d.pick(["kilos", "kg", "kilograms"]) : d.pick(["pounds", "lbs", "pounds"])
  const he = sex === "male" ? "he" : "she"
  return d.pick([
    `${n} ${unit}`,
    `${n} ${unit}`,
    `weighs ${n} ${unit}`,
    `weight ${n} ${unit}`,
    `weight is ${n} ${unit}`,
    `${he} weighs ${n} ${unit}`,
    `weighing ${n} ${unit}`,
  ])
}

export function sayValues(person: Truth, d: Dice, order = d.shuffle(["sex", "age", "height", "weight"] as const)) {
  const say = { sex: saySex, age: sayAge, height: sayHeight, weight: sayWeight }
  const parts = order.map((field) => say[field](person, d))
  const joint = d.pick([", ", ", ", " ", " and "])
  const [last] = parts.splice(-1)
  return `${parts.join(joint === " and " ? ", " : joint)}${joint === " and " ? " and " : joint}${last}`
}

const noun = (role: Role, d: Dice) => (role === "donor" ? "donor" : d.pick(["recipient", "recipient", "patient"]))

/** One person, introduced in one of the ways people do. `nth` counts from 0. */
export function sayPerson(person: Truth, d: Dice, nth: number, of: number): string {
  const { role, name, sex, age } = person
  const who = noun(role, d)
  const values = sayValues(person, d)
  const ordinals = d.next() < 0.3 ? ["1st", "2nd", "3rd", "4th"] : ["first", "second", "third", "fourth"]
  const ordinal = ordinals[nth]
  const letter = "ABCD"[nth]
  const phrase = `${numeral(age, d)}-year-old ${sex}`
  const others = d.shuffle(["height", "weight"] as const)
  const rest = others.map((field) => (field === "height" ? sayHeight(person, d) : sayWeight(person, d))).join(", ")
  if (name !== null) {
    const isPlace = PLACES.includes(name)
    return d.pick(
      isPlace
        ? [
            `I have a ${who} in ${name}, ${values}`,
            `I've got a ${who} from ${name}. ${capital(values)}`,
            `The ${name} ${who} is ${values}`,
            `${name} ${who}, ${values}`,
            `A ${who} in ${name}, ${phrase}, ${rest}`,
            `The ${name} ${who}: ${values}`,
          ]
        : [
            `${capital(who)} ${name}, ${values}`,
            `The ${who} is ${name}, ${values}`,
            `${name} is a ${who}, ${values}`,
            `My ${who} ${name} is ${values}`,
            `${capital(who)} ${name}: ${values}`,
            `A ${who} named ${name}, ${phrase}, ${rest}`,
          ]
    )
  }
  if (of === 1) {
    return d.pick([
      `The ${who} is ${values}`,
      `${capital(who)} ${values}`,
      `${capital(who)}: ${values}`,
      `I have a ${phrase} ${who}, ${rest}`,
      `I've got a ${who}, ${values}`,
      `My ${who} is a ${phrase}, ${rest}`,
      `The ${who} is a ${phrase}, ${rest}`,
    ])
  }
  return d.pick([
    `The ${ordinal} ${who} is ${values}`,
    `${capital(who)} ${letter} is ${values}`,
    `${capital(who)} number ${nth + 1}, ${values}`,
    `${nth === 0 ? "One" : "Another"} ${who}, ${values}`,
    `${nth === 0 ? "I have a" : "I have another"} ${phrase} ${who}, ${rest}`,
    `${capital(who)} ${nth + 1} is a ${phrase}, ${rest}`,
  ])
}

export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

const CLINICAL = [
  "blood type O",
  "EF 55 percent",
  "status 2",
  "300 miles away",
  "on 2 pressors",
  "down time 20 minutes",
  "brain dead",
  "O positive",
  "CMV negative",
  "waiting 2 years",
  "creatinine 1.1",
  "cause of death was a stroke",
  "with an LVAD",
  "ischemic time 4 hours",
]
const FILLERS = ["um", "uh", "let's see", "okay", "so"]

/** Adds what real speech has: hesitation, other details, and lost punctuation. */
export function roughen(text: string, d: Dice): string {
  let rough = text.replace(/, (\d+ inches)?/g, (_, inches = "") => {
    const roll = d.next()
    if (roll < 0.08) return `, ${d.pick(FILLERS)}, ${inches}`
    if (roll < 0.16 && !inches) return `, ${d.pick(CLINICAL)}, `
    return `, ${inches}`
  })
  if (d.next() < 0.35) rough = rough.replace(/,/g, "")
  if (d.next() < 0.2) rough = rough.replace(/\.(?=\s|$)/g, "")
  return rough
}

export function sayCase(people: Truth[], d: Dice): string {
  const joint = d.pick([". ", ". ", ", and ", " and ", ". And ", ". Then "])
  const lines = people.map((person) => {
    const side = people.filter(({ role }) => role === person.role)
    return sayPerson(person, d, side.indexOf(person), side.length)
  })
  return `${lines.join(joint)}.`
}
