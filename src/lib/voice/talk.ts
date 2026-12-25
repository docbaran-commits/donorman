/**
 * The conversation: hear something, thank them, read it back, ask for whatever
 * is missing, check it all, then give the PHM. No microphone, voice or screen in
 * here, so whole conversations can be tested.
 */
import {
  FIELDS,
  SLOT_LETTERS,
  createBoard,
  joinWords,
  matchPeople,
  missingFields,
  rolesInOrder,
  valueText,
  type Board,
  type Field,
} from "../board.ts"
import {
  CHECK,
  HELP,
  OPENING,
  askWhich,
  capital,
  describe,
  nameOf,
  questionFor,
  sayMissing,
  sayResults,
  type Result,
} from "./phrases.ts"
import {
  everyone,
  hear,
  peopleFrom,
  personAt,
  removePerson,
  sameWho,
  slotsOf,
  type Asked,
  type Doubt,
  type Heard,
  type People,
  type Who,
} from "./understand.ts"

/** Up to this many results are read out without being asked for. */
const FEW = 4

export type Talk = {
  people: People
  /** Asking for values, checking them, or answering questions about the PHM. */
  stage: "ask" | "check" | "result"
  asked: Asked
  /** The question on screen, which is also what "repeat" repeats. */
  question: string
  /** Values already read back, so nothing is read twice. */
  told: string[]
  /** Values nobody knows, which are not asked for again. */
  unknown: string[]
  /** Something was said that has not been checked yet, so there is no PHM yet. */
  unchecked: boolean
  /** Who the last answer was about, so "and Bill?" keeps the donor. */
  about: { recipient: Who | null; donor: Who | null }
  turns: number
  undo: Talk | null
}

export type Reply = {
  talk: Talk
  say: string
  /** False when it is time to rest until someone taps the microphone. */
  listen: boolean
  /** Nothing was understood. It may not even have been meant for DonorMan. */
  missed?: true
  /** They want to send the results, which takes a tap on a picture. */
  share?: true
}

const NOBODY = { recipient: null, donor: null }

/* ── Starting ──────────────────────────────────────────────────────────── */

/** Voice can start on a blank board, or carry on from one that was typed. */
export function openTalk(board: Board): Reply {
  const talk: Talk = {
    people: peopleFrom(board),
    stage: "ask",
    asked: null,
    question: OPENING,
    told: [],
    unknown: [],
    unchecked: false,
    about: NOBODY,
    turns: 0,
    undo: null,
  }
  if (everyone(talk.people).length === 0) return { talk, say: OPENING, listen: true }
  // Typed values were entered by hand, so they are not read back.
  const known = { ...talk, told: everyone(talk.people).flatMap((who) => keysOf(talk.people, who)) }
  return isComplete(known) ? quietly(known) : step(known)
}

const ASK_ANYTHING = "Ask for any pair, or add someone."

/**
 * Back to talking after something was typed or tapped. Whatever was typed is not
 * read back, and settles any question about it.
 */
export function resume(talk: Talk, board: Board): Reply {
  const before = talk.people
  const after: People = { ...before, board }
  const typed = (who: Who, field: Field) => keyOf(before, who, field) !== keyOf(after, who, field)
  const people: People = {
    ...after,
    doubts: before.doubts.filter(({ who, ...doubt }) => !fieldsOf(doubt).some((field) => typed(who, field))),
  }
  const typedKeys = everyone(people).flatMap((who) =>
    FIELDS.filter((field) => typed(who, field)).map((field) => keyOf(people, who, field))
  )
  // An "undo" from before the typing would lose what was typed.
  const next: Talk = {
    ...talk,
    people,
    told: [...talk.told, ...typedKeys],
    undo: typedKeys.length > 0 ? null : talk.undo,
  }
  const { expected } = people
  if (everyone(people).length === 0 && expected.donor + expected.recipient === 0) {
    return { talk: { ...next, stage: "ask", asked: null, question: OPENING }, say: OPENING, listen: true }
  }
  return isComplete(next) && !next.unchecked ? quietly(next) : step(next)
}

const isComplete = (talk: Talk) => nextQuestion(talk) === null && resultsOf(talk.people).length > 0

/** Straight to the results, which are on the screen, without a word. */
const quietly = (talk: Talk): Reply => ({
  talk: { ...talk, stage: "result", asked: null, question: ASK_ANYTHING },
  say: "",
  listen: true,
})

/* ── Answering ─────────────────────────────────────────────────────────── */

/** What the case would look like with these words, while they are still being said. */
export function preview(talk: Talk, text: string): Heard {
  return hear(talk.people, talk.asked, text)
}

export function answer(talk: Talk, text: string): Reply {
  const order = commandIn(text, talk)
  if (order) return obey(talk, order, text)

  const heard = hear(talk.people, talk.asked, text)
  const changed = heard.people !== talk.people && isNews(talk.people, heard)
  if (!changed) return answerQuestion(talk, heard, text)

  const next: Talk = {
    ...talk,
    people: heard.people,
    stage: "ask",
    unchecked: true,
    told: [...talk.told, ...movedKeys(talk, heard.people)],
    turns: talk.turns + 1,
    undo: talk,
  }
  const back = readBack(next, heard, talk.asked?.who ?? null)
  // No thanks for something that could not be used: the reason comes next.
  const refused = heard.values.length === 0 && heard.people.doubts.some(({ about }) => about === "range")
  const thanks = refused ? "Sorry." : talk.turns % 2 === 0 ? "Thank you." : "Got it."
  const extra = heard.full ? ` I can only hold three ${heard.full}s.` : ""
  const asides = heard.stray.length > 0 ? ` I wasn’t sure about ${joinWords(heard.stray.map(String))}.` : ""
  return step({ ...next, told: back.told }, `${thanks}${back.text && ` ${back.text}`}${extra}${asides}`)
}

/** Whether anything was added, rather than only talked about. */
function isNews(before: People, heard: Heard) {
  const { people } = heard
  return (
    people.board !== before.board ||
    people.loose !== before.loose ||
    people.doubts !== before.doubts ||
    people.waiting !== before.waiting ||
    people.expected.donor !== before.expected.donor ||
    people.expected.recipient !== before.expected.recipient
  )
}

const keyOf = (people: People, who: Who, field: Field) =>
  `${who.role ?? "?"}${who.slot}:${field}:${valueText(personAt(people, who), field)}`

function keysOf(people: People, who: Who) {
  const missing = missingFields(personAt(people, who))
  return FIELDS.filter((field) => !missing.includes(field)).map((field) => keyOf(people, who, field))
}

/** Someone who was just called a donor keeps what was already read back. */
function movedKeys({ people, told }: Talk, after: People): string[] {
  return people.loose.flatMap((person, slot) => {
    const from: Who = { role: null, slot }
    if (!person || after.loose[slot]) return []
    const to = everyone(after).find((who) =>
      FIELDS.every((field) => {
        const value = valueText(person, field)
        return value === null || value === valueText(personAt(after, who), field)
      })
    )
    if (!to) return []
    return FIELDS.filter((field) => told.includes(keyOf(people, from, field))).map((field) =>
      keyOf(after, to, field)
    )
  })
}

/** Read back what was just said. The name is left out when it was just asked about. */
function readBack(talk: Talk, heard: Heard, askedWho: Who | null) {
  const { people } = talk
  const told = [...talk.told]
  const lines: string[] = []
  const nameOnly: string[] = []
  const mentioned = everyone(people).filter(
    (who) =>
      heard.values.some((value) => sameWho(value.who, who)) ||
      heard.labeled.some((one) => sameWho(one, who))
  )
  for (const who of mentioned) {
    const fields = heard.values.filter((value) => sameWho(value.who, who)).map(({ field }) => field)
    const text = describe(personAt(people, who), fields)
    const named = heard.labeled.some((one) => sameWho(one, who))
    if (text === "") nameOnly.push(nameOf(people, who))
    else if (mentioned.length === 1 && !named && (sameWho(who, askedWho) || who.role === null)) {
      lines.push(`${capital(text)}.`)
    } else lines.push(`${capital(nameOf(people, who))}: ${text}.`)
    told.push(...fields.map((field) => keyOf(people, who, field)))
  }
  if (nameOnly.length > 0) lines.push(`${capital(joinWords(nameOnly))}.`)
  return { text: lines.join(" "), told }
}

/* ── What to ask next ──────────────────────────────────────────────────── */

function step(talk: Talk, before = ""): Reply {
  const { people } = talk
  const say = (question: string) => (before === "" ? question : `${before} ${question}`)
  if (people.waiting) {
    const question = askWhich(people, people.waiting.among)
    return { talk: { ...talk, stage: "ask", asked: null, question }, say: say(question), listen: true }
  }
  const asked = nextQuestion(talk)
  if (asked) {
    const question = questionFor(people, asked)
    return { talk: { ...talk, stage: "ask", asked, question }, say: say(question), listen: true }
  }
  if (resultsOf(people).length === 0) {
    const gap = nextQuestion({ ...talk, unknown: [] })
    const question = gap ? questionFor(people, gap) : OPENING
    const rest = "I can’t work out the PHM without that. Tell me when you have it."
    return { talk: { ...talk, stage: "ask", asked: gap, question }, say: say(rest), listen: false }
  }
  // Everything is here. Read back only what has not been said yet.
  const unread = everyone(people).flatMap((who) => {
    const missing = missingFields(personAt(people, who))
    const fields = FIELDS.filter(
      (field) => !missing.includes(field) && !talk.told.includes(keyOf(people, who, field))
    )
    return fields.length > 0 ? [{ who, fields }] : []
  })
  const lines = unread.map(
    ({ who, fields }) => `${capital(nameOf(people, who))}: ${describe(personAt(people, who), fields)}.`
  )
  const told = [
    ...talk.told,
    ...unread.flatMap(({ who, fields }) => fields.map((field) => keyOf(people, who, field))),
  ]
  const checking: Talk = { ...talk, stage: "check", asked: null, question: CHECK, told }
  return { talk: checking, say: say([...lines, CHECK].join(" ")), listen: true }
}

const unknownKey = (who: Who, field: Field) => `${who.role ?? "?"}${who.slot}:${field}`

type About = Doubt extends infer D ? (D extends Doubt ? Omit<D, "who"> : never) : never

/** What a doubt is about. */
export function fieldsOf(doubt: About): Field[] {
  if (doubt.about === "number") return doubt.fields
  if (doubt.about === "range") return [doubt.field]
  return [doubt.about === "unit" ? "weight" : "height"]
}

/** Doubts first, then who is who, then gaps, then people still to come. */
function nextQuestion({ people, unknown }: Talk): Asked {
  const { doubts, focus } = people
  const doubt = doubts.find(({ who }) => sameWho(who, focus)) ?? doubts[0]
  if (doubt) return { who: doubt.who, fields: fieldsOf(doubt), doubt }
  const loose = people.loose.findIndex((person) => person !== null)
  if (loose >= 0) return { who: { role: null, slot: loose }, fields: [] }

  const gapsOf = (who: Who) =>
    missingFields(personAt(people, who)).filter((field) => !unknown.includes(unknownKey(who, field)))
  // Finish whoever was started, then take the others in order.
  const known = everyone(people)
  const started = known.filter((who) => gapsOf(who).length < FIELDS.length)
  const near = started.filter((who) => sameWho(who, focus))
  const unfinished = [...near, ...started, ...known].find((who) => gapsOf(who).length > 0)
  if (unfinished) return { who: unfinished, fields: gapsOf(unfinished) }

  const order = rolesInOrder(people.board)
  for (const role of focus?.role === order[1] ? [order[1], order[0]] : order) {
    const used = slotsOf(people, role)
    if (used.length >= Math.max(1, people.expected[role])) continue
    const slot = SLOT_LETTERS.findIndex((_, n) => !used.includes(n))
    if (slot >= 0) return { who: { role, slot }, fields: [...FIELDS] }
  }
  return null
}

/* ── The PHM ───────────────────────────────────────────────────────────── */

function resultsOf(people: People, only: { recipients?: Who[]; donors?: Who[] } = {}): Result[] {
  const side = (role: "recipient" | "donor") =>
    slotsOf(people, role).map((slot): Who => ({ role, slot }))
  return (only.donors ?? side("donor")).flatMap((donor) =>
    (only.recipients ?? side("recipient")).flatMap((recipient) => {
      const match = matchPeople(personAt(people, recipient), personAt(people, donor))
      return match ? [{ recipient, donor, match }] : []
    })
  )
}

/** Turn the sliders to the pair that is being talked about. */
function show(people: People, { recipient, donor }: { recipient?: Who; donor?: Who }): People {
  const board = { ...people.board }
  if (recipient) board.recipient = { ...board.recipient, index: recipient.slot }
  if (donor) board.donor = { ...board.donor, index: donor.slot }
  return { ...people, board }
}

function giveResults(talk: Talk, everything = false): Reply {
  const { people } = talk
  const results = resultsOf(people)
  const [first] = results
  if (!first) return step(talk)
  const current = results.find(
    ({ recipient, donor }) =>
      recipient.slot === people.board.recipient.index && donor.slot === people.board.donor.index
  )
  const next: Talk = {
    ...talk,
    people: current ? people : show(people, first),
    stage: "result",
    unchecked: false,
    asked: null,
    question: ASK_ANYTHING,
    about: NOBODY,
  }
  if (results.length <= FEW || everything) {
    return { talk: next, say: `${sayResults(people, results)}${sayMissing(people)}`, listen: true }
  }
  const example = [first.recipient, first.donor].map((who) => nameOf(people, who)).join(" and ")
  const say = `All ${results.length} combinations are on the screen.${sayMissing(people)} Ask for any pair, like ${example}, or say: read them all.`
  return { talk: next, say, listen: true }
}

/** "Sammy against the Miami donor", "and Bill?", "what's the PHM?" */
function answerQuestion(talk: Talk, heard: Heard, text: string): Reply {
  const { people } = talk
  const again = (say: string): Reply => ({ talk, say: `${say} ${talk.question}`, listen: true })
  if (heard.full) return again(`I can only hold three ${heard.full}s.`)
  if (heard.stray.length > 0) {
    const [number] = heard.stray
    return again(`What is ${number}? For example, say: the donor is ${number} years old.`)
  }

  const named = heard.named
  const about = fieldAskedAbout(text)
  if (about && named.length > 0) {
    const lines = named.map((who) => {
      const value = describe(personAt(people, who), about)
      return `${capital(nameOf(people, who))}: ${value || "not given yet"}.`
    })
    return { talk, say: lines.join(" "), listen: true }
  }

  const wantsResult = named.length > 0 || /\b(phm|p h m|ratio|results?|numbers?|match)\b/i.test(text)
  if (talk.stage === "check" && named.length === 0) {
    if (/\b(not|no|wrong|incorrect|change)\b/i.test(text)) return obey(talk, "no", text)
    if (/^\W*(yes|yeah|yep|correct|right|everything)\b/i.test(text)) return giveResults(talk)
  }
  if (!wantsResult) return { ...again("Sorry, I didn’t get that."), missed: true }
  if (talk.stage !== "result") return notYet(talk, named)
  if (named.length === 0) return giveResults(talk)

  const pick = (role: "recipient" | "donor") => named.filter((who) => who.role === role)
  const donors = pick("donor")
  const recipients = pick("recipient")
  const results = resultsOf(people, {
    donors: donors.length > 0 ? donors : talk.about.donor ? [talk.about.donor] : undefined,
    recipients: recipients.length > 0 ? recipients : talk.about.recipient ? [talk.about.recipient] : undefined,
  })
  const [first] = results
  if (!first) {
    const gap = named.find((who) => missingFields(personAt(people, who)).length > 0) ?? null
    return step({ ...talk, unknown: [], people: { ...people, focus: gap } }, "I need a little more first.")
  }
  const one = results.length === 1
  const next: Talk = {
    ...talk,
    people: show(people, first),
    about: one ? { recipient: first.recipient, donor: first.donor } : talk.about,
  }
  return { talk: next, say: sayResults(people, results), listen: true }
}

/** There are no results yet: ask for what is missing, first about the people they named. */
function notYet(talk: Talk, named: Who[] = []): Reply {
  const { people, stage, question } = talk
  if (stage === "check") return { talk, say: `Let me check first. ${question}`, listen: true }
  const gap = named.find((who) => missingFields(personAt(people, who)).length > 0)
  const focused = gap ? { ...people, focus: gap } : people
  return step({ ...talk, people: focused }, "I need a little more first.")
}

/** "How old is John?", "what's the Miami donor's weight?" */
function fieldAskedAbout(text: string): Field[] | null {
  if (/\bhow old\b|\bwhat.*\bage\b/i.test(text)) return ["age"]
  if (/\bhow tall\b|\bwhat.*\bheight\b/i.test(text)) return ["height"]
  if (/\bhow (much|heavy)\b|\bwhat.*\bweight?\b/i.test(text)) return ["weight"]
  if (/\b(what do you have|what have you got|read back|details)\b/i.test(text)) return [...FIELDS]
  return null
}

/* ── Commands ──────────────────────────────────────────────────────────── */

type Command =
  | "yes"
  | "no"
  | "repeat"
  | "undo"
  | "restart"
  | "stop"
  | "skip"
  | "help"
  | "wait"
  | "done"
  | "all"
  | "readback"
  | "advice"
  | "swap"
  | "remove"
  | "share"

const YES =
  /^(yes|yeah|yep|yup|yea|correct|right|perfect|good|great|ok|okay|sure|exactly|affirmative|all good|all correct|go ahead|(that|it|everything|all of it)('s| is| looks| sounds)? (right|correct|good|perfect|fine)|(sounds|looks) (right|correct|good|perfect|fine)|it is|they are|that's it)( (yes|yeah|it is|that's (right|correct)|they are|please|thanks|thank you|correct|right|everything('s| is) (right|correct)))*$/
const NO = /^(no|nope|nah|wrong|incorrect|not (quite|right|correct)|(that|it)('s| is) (wrong|not right|not correct|incorrect))$/

const COMMANDS: [Command, RegExp][] = [
  ["repeat", /^(repeat( that| it)?|say (that|it) again|again|what|what was that|what did you say|pardon( me)?|sorry|come again|excuse me|huh|one more time)$/],
  ["undo", /^(undo( that| it)?|go back|scratch that|strike that|take that back|cancel( that)?)$/],
  ["restart", /^((let's )?start (over|again)|(start )?(a )?new case|clear (everything|all|it all)|reset|erase everything|begin again)$/],
  ["stop", /^(stop( (listening|talking|it))?|pause|be quiet|quiet|goodbye|bye|good night|never mind|(no )?(thank you|thanks)( (goodbye|bye|that's all|that is all|donorman))?|(that's|that is) all (thanks|thank you))$/],
  ["skip", /^(skip( it| that| this)?|(i |we )?(don't|do not) (know|have (it|that))( that| yet)?|(i'm |i am )?not sure|unknown|no idea|i'll (find out|check|get back to you))$/],
  ["help", /^(help( me)?|what can i (say|do|ask)|how does (this|it) work|what do you need)$/],
  ["wait", /^(wait( a (second|minute|moment|sec))?|hold on( a (second|minute|moment|sec))?|hang on|(just )?(one|a|1) (second|moment|minute|sec)|just a (second|minute|moment|sec)|give me a (second|minute|moment|sec)|let me (think|see|check))$/],
  ["done", /^((that's|that is) (it|all|everyone|everybody|everything)|no more|nobody else|no one else|no others?|(i'm |we're )?done|(there are )?none|(there's )?(just|only) (the )?(one|two|three|these|those|1|2|3))$/],
  ["all", /^((please )?(read|tell|give|show|say|list|go through)( me)? (them |it )?all( of (them|it))?|all( of them)?|every(thing| pair| combination| one)|(read|tell|give|show)( me)? (the )?(whole |entire )?(table|everything|every (pair|combination)|results))$/],
  ["readback", /^(read (it|that|them|everything) back( to me)?|what (do you have|have you got)( so far)?|what did i say)$/],
  ["advice", /\b(best|better|should (i|we)|recommend|would you (take|pick|choose|use)|which (one|donor|recipient|heart|patient)s? (is|should|would|do you)|accept (it|this|the)|turn (it|this) down)\b/],
  ["swap", /^(swap|switch|reverse|flip)( (them|it|that|around|(the )?donors? and (the )?recipients?|(the )?recipients? and (the )?donors?))*$/],
  ["remove", /^(please )?(remove|delete|drop|forget|erase|get rid of|take out|clear)\b/],
  // "Send it to my colleagues", "text this to the surgeon". A whole case has numbers in it.
  ["share", /^((ok|okay|now|and|can you|could you|i want to|i'd like to|i would like to|let me|let's) )*(share|send|text|e ?mail|message|forward)( [^\s\d]+){0,8}$/],
]

/** Recognized only when it is all that was said, so a case is never mistaken for one. */
export function commandIn(text: string, talk: Talk): Command | null {
  const plain = text
    .toLowerCase()
    .replace(/’/g, "'")
    .replace(/[^\p{L}\d' ]+/gu, " ")
    .replace(/\b(um|uh|please|hey donorman|donorman|donor man)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim()
  if (plain === "") return null
  if (talk.stage === "check") {
    if (YES.test(plain)) return "yes"
    if (NO.test(plain)) return "no"
  }
  const found = COMMANDS.find(([, pattern]) => pattern.test(plain))?.[0] ?? null
  if (found === "advice" && talk.stage !== "result") return null
  return found
}

function obey(talk: Talk, command: Command, text: string): Reply {
  const { people } = talk
  const stay = (say: string, listen = true): Reply => ({ talk, say, listen })
  switch (command) {
    case "yes":
      return giveResults(talk)
    case "no":
      return stay("What should I change? For example, say: the donor is 41 years old.")
    case "repeat":
      return talk.stage === "result" ? repeatResults(talk) : stay(talk.question)
    case "stop":
      return stay("", false)
    case "wait":
      return stay("Take your time.")
    case "help":
      return stay(`${HELP} ${talk.stage === "result" ? "" : talk.question}`.trim())
    case "readback":
      return stay(`${readEveryone(people)} ${talk.question}`)
    case "all":
      return talk.stage === "result" ? giveResults(talk, true) : stay(talk.question)
    case "advice": {
      const heard = hear(people, null, text)
      const reply = heard.named.length > 0 ? answerQuestion(talk, heard, "") : giveResults(talk)
      return { ...reply, say: `That choice is yours. ${reply.say}` }
    }
    case "undo": {
      if (!talk.undo) return stay(`There is nothing to undo. ${talk.question}`)
      const back = talk.undo
      const resting = back.stage === "result" ? "" : ` ${back.question}`
      return { talk: back, say: `Okay, I took that back.${resting}`, listen: true }
    }
    case "restart": {
      const { talk: fresh } = openTalk(createBoard(people.board))
      return { talk: { ...fresh, undo: talk }, say: `Okay, a new case. ${OPENING}`, listen: true }
    }
    case "skip":
      return skip(talk)
    case "done":
      return finish(talk)
    case "swap":
      return swap(talk)
    case "remove":
      return remove(talk, text)
    case "share":
      if (talk.stage !== "result") return notYet(talk)
      return { ...stay("Okay. Tap the picture you want to send.", false), share: true }
  }
}

function repeatResults(talk: Talk): Reply {
  const { recipient, donor } = talk.about
  if (!recipient || !donor) return giveResults(talk)
  const results = resultsOf(talk.people, { recipients: [recipient], donors: [donor] })
  return { talk, say: sayResults(talk.people, results), listen: true }
}

function readEveryone(people: People) {
  const lines = everyone(people).map((who) => {
    const text = describe(personAt(people, who))
    return `${capital(nameOf(people, who))}: ${text || "nothing yet"}.`
  })
  return lines.length > 0 ? lines.join(" ") : "I have nothing yet."
}

/** "I don't know": leave it and move on to whatever else is missing. */
function skip(talk: Talk): Reply {
  const { asked, people } = talk
  if (!asked) return { talk, say: talk.question, listen: true }
  const { who, fields, doubt } = asked
  const nobodyYet = who.role && !slotsOf(people, who.role).includes(who.slot)
  if (nobodyYet) return finish(talk)
  return step(
    {
      ...talk,
      unknown: [...talk.unknown, ...fields.map((field) => unknownKey(who, field))],
      people: { ...people, doubts: people.doubts.filter((other) => other !== doubt), focus: null },
      undo: talk,
    },
    "Okay."
  )
}

/** "That's all": nobody else is coming. */
function finish(talk: Talk): Reply {
  if (talk.stage === "result") return { talk, say: "", listen: false }
  if (talk.stage === "check") return giveResults(talk)
  const { people } = talk
  const expected = {
    recipient: slotsOf(people, "recipient").length,
    donor: slotsOf(people, "donor").length,
  }
  return step({ ...talk, people: { ...people, expected } }, "Okay.")
}

function swap(talk: Talk): Reply {
  const { people } = talk
  const { board, expected, doubts } = people
  const turned: People = {
    ...people,
    board: { ...board, recipient: board.donor, donor: board.recipient },
    expected: { recipient: expected.donor, donor: expected.recipient },
    doubts: doubts.map((doubt) => ({ ...doubt, who: flip(doubt.who) })),
    focus: people.focus && flip(people.focus),
  }
  // Everything is read again, because every value now belongs to someone else.
  const next: Talk = { ...talk, people: turned, told: [], unknown: [], about: NOBODY, undo: talk }
  return step({ ...next, unchecked: true }, "Okay, swapped.")
}

const flip = ({ role, slot }: Who): Who => ({
  role: role === "donor" ? "recipient" : role === "recipient" ? "donor" : null,
  slot,
})

function remove(talk: Talk, text: string): Reply {
  const { named } = hear(talk.people, null, text)
  if (named.length === 0) {
    return { talk, say: `Who should I remove? For example, say: remove the second donor.`, listen: true }
  }
  const names = joinWords(named.map((who) => nameOf(talk.people, who)))
  const people = named.reduce(removePerson, talk.people)
  const next: Talk = { ...talk, people, about: NOBODY, unchecked: true, undo: talk }
  return step(next, `Okay, I removed ${names}.`)
}

/* ── Tapping an answer ─────────────────────────────────────────────────── */

/** Questions with only a few possible answers can be answered with a tap as well. */
export function choicesFor({ people, stage, asked }: Talk): string[] {
  if (stage === "result") return []
  if (stage === "check") return ["Yes"]
  if (people.waiting) return people.waiting.among.map((who) => capital(nameOf(people, who)))
  if (!asked) return []
  const { who, fields, doubt } = asked
  if (doubt?.about === "unit") return [`${doubt.amount} pounds`, `${doubt.amount} kilos`]
  if (doubt?.about === "feet") {
    return [`${Math.floor(doubt.digits / 10)} foot ${doubt.digits % 10}`, `${doubt.digits} inches`]
  }
  if (doubt?.about === "number") return doubt.fields.map(capital)
  if (who.role === null) return ["Donor", "Recipient"]
  if (fields.length === 1 && fields[0] === "sex") {
    const { ageYears } = personAt(people, who)
    return ageYears !== null && ageYears < 18 ? ["Girl", "Boy"] : ["Woman", "Man"]
  }
  return []
}
