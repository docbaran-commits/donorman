/**
 * Knowing when someone has finished talking. Too soon cuts them off in the middle
 * of a weight, and too late feels broken, so the wait depends on what was said.
 * All times are in milliseconds.
 */
import { answer, commandIn, preview, type Talk } from "./talk.ts"
import { sameWho } from "./understand.ts"

/** The question was answered, or it was a command such as "yes". */
const ANSWERED = 1000
/** Everything asked for is there, but they may have more to say. */
const COMPLETE = 1500
/** Reading out a case, with pauses to find the next number. */
const TELLING = 2500
/** The sentence itself is not finished: "and he weighs". */
const MID_SENTENCE = 3500

/** After this long without a word, DonorMan asks again, and then rests. */
const NO_ANSWER = 8000
/** With the results on screen there is no hurry. */
const NO_QUESTION = 25000
/** So that a television in the room cannot keep a turn going for ever. */
const LONGEST_TURN = 180000

const MID_SENTENCE_WORDS =
  /(?:^|[\s,])(?:and|or|but|also|then|plus|um|uh|er|the|a|an|is|was|are|has|have|with|against|versus|for|of|at|to|about|my|his|her|their|he|she|he's|she's|it's|who|who's|i've|i|got|weighs?|weighing|weight|height|age|aged|foot|feet|ft|point|number|named|called)$/i

function endsMidSentence(talk: Talk, text: string) {
  const plain = text.replace(/’/g, "'").replace(/[\s.,;:!?…-]+$/, "")
  if (!MID_SENTENCE_WORDS.test(plain)) return false
  // "Is 41 the age or the weight?" can be answered with "the weight".
  const naming = talk.asked?.doubt?.about === "number" && /(age|weight|height)$/i.test(plain)
  return !naming
}

/** How long to stay quiet after these words before answering. */
export function waitFor(talk: Talk, text: string): number {
  if (commandIn(text, talk)) return ANSWERED
  if (endsMidSentence(talk, text)) return MID_SENTENCE
  const { asked } = talk
  const { people, values, named } = preview(talk, text)
  if (talk.stage === "result" && values.length === 0) return named.length > 1 ? ANSWERED : COMPLETE

  if (asked?.doubt && !people.doubts.includes(asked.doubt)) return ANSWERED
  if (asked && asked.who.role === null && !people.loose[asked.who.slot]) return ANSWERED
  if (talk.people.waiting && !people.waiting) return ANSWERED
  const given = asked?.fields.filter((field) =>
    values.some((value) => value.field === field && sameWho(value.who, asked.who))
  )
  if (asked && given && given.length > 0 && given.length === asked.fields.length) {
    return given.length === 1 ? ANSWERED : COMPLETE
  }
  return answer(talk, text).talk.stage === "check" ? COMPLETE : TELLING
}

export type Turn = {
  text: string
  startedAt: number
  /** When the words last changed, and when it last sounded like talking. */
  textAt: number
  loudAt: number
  /** What `waitFor` says about the words so far. */
  wait: number
}

export const startTurn = (now: number): Turn => ({
  text: "",
  startedAt: now,
  textAt: now,
  loudAt: 0,
  wait: 0,
})

/**
 * Words arrive a moment after they are spoken, so the sound of talking keeps a
 * turn open. Only for a while, because a loud room never goes quiet.
 */
function quietFor({ textAt, loudAt }: Turn, now: number, atMost: number) {
  return now - Math.max(textAt, Math.min(loudAt, textAt + atMost))
}

export function isOver(turn: Turn, now: number) {
  if (turn.text === "") return false
  return quietFor(turn, now, turn.wait) >= turn.wait || now - turn.startedAt >= LONGEST_TURN
}

export function nobodySpoke(turn: Turn, talk: Talk, now: number) {
  const patience = talk.stage === "result" ? NO_QUESTION : NO_ANSWER
  return turn.text === "" && quietFor(turn, now, patience) >= patience
}

/**
 * Tells talking from the hum of the room. Levels are in decibels, where 0 is the
 * loudest the microphone can hear. The room is the quietest it has been lately.
 */
export function createEar() {
  let room = -50
  return {
    hear(level: number) {
      room = level < room ? Math.max(level, -70) : room + 0.05
      return { talking: level > room + 12 && level > -48, loudness: clamp((level - room - 4) / 30) }
    },
  }
}

const clamp = (n: number) => Math.min(1, Math.max(0, n))
