/**
 * Everything DonorMan says. Short sentences, because they are heard once, often
 * in the middle of the night. It gives the numbers and never advice.
 */
import {
  FIELDS,
  SLOT_LETTERS,
  formatHeight,
  joinWords,
  missingFields,
  type Field,
  type Person,
  type Role,
} from "../board.ts"
import {
  MAX_AGE_YEARS,
  MAX_WEIGHT_KG,
  MAX_WEIGHT_LB,
  MIN_AGE_YEARS,
  MIN_WEIGHT_KG,
  MIN_WEIGHT_LB,
  kgToLb,
  type MatchResult,
} from "../phm.ts"
import { ratioText, verdictFor } from "../verdict.ts"
import {
  everyone,
  personAt,
  slotsOf,
  type Asked,
  type Doubt,
  type People,
  type Who,
} from "./understand.ts"

const ORDINALS = ["first", "second", "third", "fourth"]

export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** "The donor's", "James's". */
const whose = (name: string) => `${name}’s`

const orList = (words: string[]) =>
  words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")}, or ${words[words.length - 1]}`

/* ── People and values ─────────────────────────────────────────────────── */

/** "The Miami donor", "John", "the second recipient", or "the 52-year-old man". */
export function nameOf(people: People, who: Who): string {
  const person = personAt(people, who)
  const label = person.label.trim()
  if (who.role === null) {
    if (label !== "") return label
    const words = describe(person, ["sex", "age"])
    if (words === "") return "this person"
    return `the ${words.replace(/ years old$/, "-year-old")}`
  }
  if (label !== "") {
    if (who.role === "recipient") return label
    return /\bdonor\b/i.test(label) ? `the ${label.replace(/^the /i, "")}` : `the ${label} donor`
  }
  const alone =
    who.slot === 0 && people.expected[who.role] < 2 && slotsOf(people, who.role).every((s) => s === 0)
  return alone ? `the ${who.role}` : `the ${ORDINALS[who.slot]} ${who.role}`
}

/** There is no room for another one. */
export const sayFull = (role: Role) => `I can only hold ${SLOT_LETTERS.length} ${role}s.`

function sayHeight({ heightM, heightUnit }: Person) {
  if (heightM === null) return ""
  if (heightUnit === "cm") return `${Math.round(heightM * 100)} centimeters`
  if (heightUnit === "m") return `${heightM.toFixed(2)} meters`
  const [, feet, inches, half] = /^(\d+)′(\d+)(½?)″$/.exec(formatHeight(heightM, "ftin")) ?? []
  if (inches === "0" && !half) return `${feet} feet`
  return `${feet} foot ${inches}${half ? " and a half" : ""}`
}

const plainNumber = (n: number) => Number(n.toFixed(1)).toString()

function sayWeight({ weightKg, weightUnit }: Person) {
  if (weightKg === null) return ""
  return weightUnit === "kg"
    ? `${plainNumber(weightKg)} kilos`
    : `${plainNumber(kgToLb(weightKg))} pounds`
}

/** "52-year-old man, 5 foot 10, 200 pounds", for the values asked for. */
export function describe(person: Person, fields: readonly Field[] = FIELDS): string {
  const { sex, ageYears } = person
  const has = (field: Field) => fields.includes(field)
  const young = ageYears !== null && ageYears < 18
  const noun = sex === "male" ? (young ? "boy" : "man") : young ? "girl" : "woman"
  const words: string[] = []
  if (has("sex") && sex !== null) {
    words.push(has("age") && ageYears !== null ? `${ageYears}-year-old ${noun}` : noun)
  } else if (has("age") && ageYears !== null) words.push(`${ageYears} years old`)
  if (has("height")) words.push(sayHeight(person))
  if (has("weight")) words.push(sayWeight(person))
  return words.filter(Boolean).join(", ")
}

/* ── Questions ─────────────────────────────────────────────────────────── */

export const OPENING = "Tell me about the donor and the recipient, in any order."
export const CHECK = "Is everything right?"
export const HELP =
  "Tell me the sex, age, height and weight of each donor and recipient, in any order. You can give them names. I ask for whatever is missing. Then ask for any pair, or say: send it."

function askField(name: string, field: Field, person: Person) {
  if (field === "sex") {
    const young = person.ageYears !== null && person.ageYears < 18
    return `Is ${name} ${young ? "a boy or a girl" : "a man or a woman"}?`
  }
  if (field === "age") return `How old is ${name}?`
  if (field === "height") return `How tall is ${name}?`
  return `How much does ${name} weigh?`
}

function askDoubt(people: People, doubt: Doubt) {
  const name = nameOf(people, doubt.who)
  const person = personAt(people, doubt.who)
  if (doubt.about === "unit") {
    const units = doubt.said === "kg" ? ["kilos", "pounds"] : ["pounds", "kilos"]
    const [first, second] = units.map((unit) => `${plainNumber(doubt.amount)} ${unit}`)
    return `Is ${whose(name)} weight ${first}, or ${second}?`
  }
  if (doubt.about === "feet") {
    const { digits } = doubt
    return `Is ${name} ${Math.floor(digits / 10)} foot ${digits % 10}, or ${digits} inches?`
  }
  if (doubt.about === "number") {
    return `Is ${plainNumber(doubt.number)} ${whose(name)} ${orList(doubt.fields)}?`
  }
  return `${limits(doubt.field, person)} ${askField(name, doubt.field, person)}`
}

function limits(field: Field, { weightUnit }: Person) {
  if (field === "age") return `I can only use ages ${MIN_AGE_YEARS} to ${MAX_AGE_YEARS}.`
  if (field === "height") return "That height is outside what I can use."
  return weightUnit === "kg"
    ? `I can only use weights from ${MIN_WEIGHT_KG} to ${MAX_WEIGHT_KG} kilos.`
    : `I can only use weights from ${MIN_WEIGHT_LB} to ${MAX_WEIGHT_LB} pounds.`
}

/** The question for whatever is asked about. */
export function questionFor(people: People, asked: NonNullable<Asked>): string {
  if (asked.doubt) return askDoubt(people, asked.doubt)
  const { who, fields } = asked
  const name = nameOf(people, who)
  if (who.role === null) return askRole(people, name)
  const person = personAt(people, who)
  if (fields.length === 1) return askField(name, fields[0], person)
  if (fields.length < FIELDS.length) return `What are ${whose(name)} ${joinWords(fields)}?`
  return person.label.trim() === "" ? askSomeone(people, who.role) : listNeeds(name)
}

const listNeeds = (name: string) => `Tell me about ${name}: sex, age, height and weight.`

/** "Tell me about the next recipient." */
function askSomeone(people: People, role: Role) {
  const others = slotsOf(people, role).length > 0
  const name = others ? `the next ${role}` : `the ${people.expected[role] > 1 ? "first " : ""}${role}`
  const learned = (["donor", "recipient"] as const).some((side) =>
    people.board[side].slots.some((slot) => missingFields(slot).length === 0)
  )
  return learned ? `Now tell me about ${name}.` : listNeeds(name)
}

function askRole(people: People, name: string) {
  const loose = people.loose.flatMap((person, slot): Who[] => (person ? [{ role: null, slot }] : []))
  const names = loose.map((who) => nameOf(people, who))
  const allNamed = loose.every((who) => personAt(people, who).label.trim() !== "")
  return loose.length > 1 && allNamed
    ? `Are ${joinWords(names)} donors or recipients?`
    : `Is ${name} a donor or a recipient?`
}

export function askWhich(people: People, among: Who[]) {
  const roles = new Set(among.map(({ role }) => role))
  const [role] = roles
  const who = roles.size === 1 && role ? `Which ${role}` : "Who"
  return `${who} do you mean: ${orList(among.map((one) => nameOf(people, one)))}?`
}

/* ── Results ───────────────────────────────────────────────────────────── */

export type Result = { recipient: Who; donor: Who; match: MatchResult }

const outcome = ({ phmRatio }: MatchResult) =>
  `${ratioText(phmRatio)}, ${verdictFor(phmRatio).title.toLowerCase()}`

/** The PHM for one pair or several, saying a shared name only once. */
export function sayResults(people: People, results: Result[]): string {
  if (results.length === 0) return ""
  const [first] = results
  const name = (who: Who) => nameOf(people, who)
  const alone =
    slotsOf(people, "donor").length === 1 && slotsOf(people, "recipient").length === 1
  let text: string
  if (results.length === 1) {
    const pair = alone ? "" : ` for ${name(first.recipient)} and ${name(first.donor)}`
    text = `The PHM ratio${pair} is ${outcome(first.match)}.`
  } else {
    const sameDonor = results.every(({ donor }) => donor.slot === first.donor.slot)
    const sameRecipient = results.every(({ recipient }) => recipient.slot === first.recipient.slot)
    if (sameDonor || sameRecipient) {
      const lines = results.map(
        ({ recipient, donor, match }) => `${name(sameDonor ? recipient : donor)}, ${outcome(match)}`
      )
      const shared = sameDonor ? ` with ${name(first.donor)}` : ` for ${name(first.recipient)}`
      const obvious = slotsOf(people, sameDonor ? "donor" : "recipient").length === 1
      text = `PHM ratios${obvious ? "" : shared}: ${lines.join("; ")}.`
    } else {
      text = `PHM ratios. ${groupByDonor(people, results)}`
    }
  }
  const young = results.some(({ recipient }) => (personAt(people, recipient).ageYears ?? 99) < 18)
  return young ? `${text} Caution: PHM is not validated for pediatric recipients.` : text
}

/** Whoever is not in the results yet, so that nobody is left out unnoticed. */
export function sayMissing(people: People): string {
  const gaps = everyone(people).flatMap((who) => {
    const fields = missingFields(personAt(people, who))
    return fields.length > 0 ? [`${whose(nameOf(people, who))} ${joinWords(fields)}`] : []
  })
  return gaps.length > 0 ? ` Still missing: ${gaps.join("; ")}.` : ""
}

function groupByDonor(people: People, results: Result[]) {
  const donors = [...new Set(results.map(({ donor }) => donor.slot))]
  return donors
    .map((slot) => {
      const lines = results
        .filter(({ donor }) => donor.slot === slot)
        .map(({ recipient, match }) => `${nameOf(people, recipient)}, ${outcome(match)}`)
      return `With ${nameOf(people, { role: "donor", slot })}: ${lines.join("; ")}.`
    })
    .join(" ")
}

/** How the text is sent to the voice, so that it is pronounced right. */
export function forVoice(text: string) {
  return text.replace(/\bPHM\b/g, "P H M").replace(/’/g, "'")
}
