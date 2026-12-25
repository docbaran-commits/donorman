import assert from "node:assert/strict"
import { afterEach, beforeEach, describe, it, mock } from "node:test"

import { boardReducer, createBoard, usedSlots, type Board } from "../board.ts"
import {
  Assistant,
  OFF,
  PhoneError,
  screenFor,
  type Hearing,
  type Phone,
  type Session,
  type Trouble,
} from "./assistant.ts"
import { answer, openTalk } from "./talk.ts"
import { createEar, isOver, nobodySpoke, startTurn, waitFor } from "./turn.ts"

const PAIR = "Donor 40 female 5'7 70 kilos, recipient 52 male 5'10 90 kilos"

/** Runs a few promises that are waiting for each other. */
const settle = async () => {
  for (let i = 0; i < 30; i += 1) await Promise.resolve()
}

async function wait(ms: number) {
  for (let passed = 0; passed < ms; passed += 100) {
    mock.timers.tick(100)
    await settle()
  }
}

/** A phone that speaks instantly and hears what the test tells it to. */
function pretendPhone(change: Partial<Phone> = {}) {
  const log: string[] = []
  let on: Hearing | null = null
  let text = ""
  const phone: Phone = {
    prepare: async () => {},
    listen: async (_, handlers) => {
      on = handlers
      text = ""
    },
    finish: async () => {
      on = null
      return text
    },
    cancel: async () => {
      on = null
    },
    speak: async (words) => {
      log.push(words)
    },
    hush: async () => {},
    rest: async () => {
      on = null
      log.push("(rests)")
    },
    ...change,
  }
  return {
    phone,
    log,
    isListening: () => on !== null,
    /** Says it word by word, the way the phone reports it. */
    async hears(said: string, pause = 250) {
      assert.ok(on, `not listening for “${said}” after: ${log.join(" | ")}`)
      for (const word of said.split(" ")) {
        text = `${text} ${word}`.trim()
        on?.text(text)
        await wait(pause)
      }
    },
    level: (decibels: number) => on?.level(decibels),
    loses: (trouble: Trouble) => on?.lost(trouble),
  }
}

async function begin(change?: Partial<Phone>, board = createBoard()) {
  const pretend = pretendPhone(change)
  const assistant = new Assistant(pretend.phone)
  let latest: Board = board
  const onShare = mock.fn()
  assistant.follow((next) => {
    latest = next
  }, onShare)
  void assistant.start(board)
  await settle()
  return { ...pretend, assistant, board: () => latest, onShare }
}

beforeEach(() => mock.timers.enable({ apis: ["setInterval", "setTimeout", "Date"], now: 1_000_000 }))
afterEach(() => mock.timers.reset())

describe("a conversation out loud", () => {
  it("asks, listens, answers and ends with the PHM, without a touch", async () => {
    const { log, hears, board, assistant } = await begin()
    await hears("I have a donor 40 female 5 foot 7")
    await wait(3000)
    await hears("70 kilos")
    await wait(1500)
    await hears("John 52 male 5'10\" 90 kilos")
    await wait(3000)
    await hears("yes")
    await wait(1500)
    assert.deepEqual(log, [
      "Tell me about the donor and the recipient, in any order.",
      "Thank you. The donor: 40-year-old woman, 5 foot 7. How much does the donor weigh?",
      "Got it. 70 kilos. Now tell me about the recipient.",
      "Thank you. John: 52-year-old man, 5 foot 10, 90 kilos. Is everything right?",
      "The PHM ratio is 0.72, severely undersized.",
    ])
    assert.deepEqual(usedSlots(board(), "donor"), [0])
    assert.equal(board().recipient.slots[0].label, "John")
    assert.equal(assistant.getSession().phase, "listening")
  })

  it("shows values while they are being said, without keeping them yet", async () => {
    const { hears, assistant, board } = await begin()
    await hears("the donor is 40 female")
    const { heard, talk } = assistant.getSession()
    assert.equal(heard?.people.board.donor.slots[0].ageYears, 40)
    assert.equal(talk?.people.board.donor.slots[0].ageYears, null)
    assert.deepEqual(usedSlots(board(), "donor"), [])
  })

  it("leaves what was said on the screen while it answers", async () => {
    const { hears, assistant } = await begin({
      speak: (text) => (text.startsWith("Tell me") ? Promise.resolve() : new Promise(() => {})),
    })
    await hears("the donor is 40 female")
    await wait(2500)
    const { phase, words, heard } = assistant.getSession()
    assert.deepEqual([phase, words, heard], ["speaking", "the donor is 40 female", null])
    // Something else was tapped, so those words are over.
    void assistant.say("undo")
    assert.equal(assistant.getSession().words, "")
  })

  it("waits through a pause in the middle of a sentence", async () => {
    const { log, hears } = await begin()
    await hears("the donor is 40 female 5 foot 7 and she weighs")
    await wait(3000)
    assert.equal(log.length, 1)
    await hears("70 kilos")
    await wait(3000)
    assert.equal(log[1], "Thank you. The donor: 40-year-old woman, 5 foot 7, 70 kilos. Now tell me about the recipient.")
  })

  it("keeps listening while it sounds like talking, but not for ever", async () => {
    const { log, hears, level } = await begin()
    await hears("the donor is 40 female")
    for (let i = 0; i < 20; i += 1) level(-60)
    for (let i = 0; i < 24; i += 1) {
      level(-20)
      await wait(100)
    }
    assert.equal(log.length, 1)
    for (let i = 0; i < 30; i += 1) {
      level(-20)
      await wait(100)
    }
    assert.equal(log.length, 2)
  })

  it("asks once more when nobody answers, then lets go of the microphone", async () => {
    const { log, assistant } = await begin()
    await wait(8500)
    assert.equal(log[1], log[0])
    await wait(8500)
    assert.equal(log[2], "(rests)")
    assert.equal(assistant.getSession().phase, "resting")
  })

  it("shows the pictures when asked to send the results", async () => {
    const { log, hears, assistant, onShare } = await begin()
    await hears(PAIR)
    await wait(2000)
    await hears("yes")
    await wait(1500)
    assert.equal(onShare.mock.callCount(), 0)
    await hears("send it to Dr. Smith")
    await wait(3000)
    assert.equal(onShare.mock.callCount(), 1)
    assert.deepEqual(log.slice(-2), ["Okay. Tap the picture you want to send.", "(rests)"])
    assert.equal(assistant.getSession().phase, "resting")
  })

  it("does not answer talk that is not meant for it", async () => {
    const { log, hears, assistant } = await begin()
    await hears(PAIR)
    await wait(2000)
    await hears("yes")
    await wait(1500)
    const before = log.length
    await hears("did anyone call the family")
    await wait(3000)
    assert.equal(log[before], "Sorry, I didn’t get that. Ask for any pair, or add someone.")
    await hears("they are on their way in")
    await wait(3000)
    assert.equal(log.length, before + 1)
    assert.equal(assistant.getSession().phase, "listening")
  })

  it("stops asking when nothing makes sense", async () => {
    const { log, hears, assistant } = await begin()
    for (const noise of ["blah blah", "what a day", "such weather"]) {
      await hears(noise)
      await wait(3000)
    }
    assert.deepEqual(log.slice(-2), ["I’ll wait. Tap the microphone when you’re ready.", "(rests)"])
    assert.equal(assistant.getSession().phase, "resting")
  })

  it("uses the words so far when the final check never comes", async () => {
    const { log, hears } = await begin({ finish: () => new Promise(() => {}) })
    await hears("the donor is 40 female 5 foot 7 70 kilos")
    await wait(8000)
    assert.equal(log[1], "Thank you. The donor: 40-year-old woman, 5 foot 7, 70 kilos. Now tell me about the recipient.")
  })
})

describe("the microphone button", () => {
  it("is blue only while the phone is really listening", async () => {
    let open = () => {}
    const slow = { listen: () => new Promise<void>((resolve) => (open = resolve)) }
    const { assistant, log } = await begin(slow, answer(openTalk(createBoard()).talk, PAIR).talk.people.board)
    // Nothing to say first, so it is still getting ready.
    assert.deepEqual([assistant.getSession().phase, log], ["starting", []])
    open()
    await settle()
    assert.equal(assistant.getSession().phase, "listening")
    void assistant.say("read them all")
    assert.equal(assistant.getSession().phase, "speaking")
    await settle()
    assert.equal(assistant.getSession().phase, "thinking")
    open()
    await settle()
    assert.equal(assistant.getSession().phase, "listening")
  })

  it("closes a microphone that was still opening", async () => {
    const cancel = mock.fn(async () => {})
    const { assistant, log } = await begin({ listen: () => new Promise(() => {}), cancel })
    void assistant.say("help")
    await settle()
    assert.equal(cancel.mock.callCount(), 1)
    assert.match(log[1], /You can give them names/)
  })

  it("interrupts, ends a turn early, and pauses", async () => {
    let finishSpeaking = () => {}
    const { log, hears, assistant } = await begin({
      speak: () => new Promise((resolve) => (finishSpeaking = resolve)),
      hush: async () => finishSpeaking(),
    })
    assert.equal(assistant.getSession().phase, "speaking")
    await assistant.tap(createBoard())
    assert.equal(assistant.getSession().phase, "listening")
    await hears("the donor is 40")
    void assistant.tap(createBoard())
    await settle()
    assert.equal(assistant.getSession().phase, "speaking")
    assert.equal(assistant.getSession().talk?.people.board.donor.slots[0].ageYears, 40)
    await assistant.tap(createBoard())
    await assistant.tap(createBoard())
    assert.equal(assistant.getSession().phase, "resting")
    assert.equal(log[log.length - 1], "(rests)")
  })

  it("picks up where it was, with what was typed in between", async () => {
    const { log, hears, assistant, board } = await begin()
    await hears("the donor is 40 female 5 foot 7")
    await wait(3000)
    await assistant.rest()
    let typed = boardReducer(board(), { type: "activate", cell: { role: "donor", field: "weight" } })
    typed = boardReducer(typed, { type: "digit", digit: "7" })
    typed = boardReducer(typed, { type: "digit", digit: "0" })
    typed = boardReducer(typed, { type: "activate", cell: null })
    assistant.adopt(typed)
    void assistant.tap(typed)
    await settle()
    assert.equal(log[log.length - 1], "Now tell me about the recipient.")
    assert.equal(assistant.getSession().phase, "listening")
  })

  it("keeps what was just said when someone starts to type", async () => {
    const { hears, assistant, board } = await begin()
    await hears("the donor is 40 female")
    void assistant.pause()
    assert.equal(board().donor.slots[0].ageYears, 40)
    await settle()
    assert.equal(assistant.getSession().phase, "resting")
    assert.equal(assistant.getSession().talk?.question, "What are the donor’s height and weight?")
  })

  it("keeps the last words when someone types while the phone is checking them", async () => {
    const { hears, assistant, board } = await begin({ finish: () => new Promise(() => {}) })
    await hears("the donor is 40 female")
    await wait(2500)
    assert.equal(assistant.getSession().phase, "thinking")
    void assistant.pause()
    assert.equal(board().donor.slots[0].ageYears, 40)
  })

  it("keeps half a sentence when a call comes in, and still reads it back", async () => {
    const { log, hears, assistant, board } = await begin()
    await hears("the donor is 40 female 5 foot 7")
    void assistant.pause()
    await settle()
    void assistant.tap(board())
    await settle()
    assert.equal(log[log.length - 1], "How much does the donor weigh?")
    await hears("70 kilos")
    await wait(1500)
    await hears("recipient 52 male 5'10 90 kilos")
    await wait(3000)
    assert.equal(
      log[log.length - 1],
      "Thank you. 52-year-old man, 5 foot 10, 90 kilos. The donor: 40-year-old woman, 5 foot 7. Is everything right?"
    )
  })

  it("begins at the beginning when a call came in before anything was said", async () => {
    const { log, assistant, board } = await begin()
    await assistant.pause()
    void assistant.tap(board())
    await settle()
    assert.deepEqual([log[0], log[2]], [log[0], log[0]])
  })

  it("comes back to a conversation that was cleared by mistake", async () => {
    const { log, hears, assistant, board } = await begin()
    await hears(PAIR)
    await wait(2000)
    const { talk } = assistant.getSession()
    assert.ok(talk)
    await assistant.stop()
    assistant.recall(talk)
    assert.deepEqual([assistant.getSession().phase, assistant.getSession().talk?.stage], ["resting", "check"])
    void assistant.tap(board())
    await settle()
    assert.equal(log[log.length - 1], "Is everything right?")
  })

  it("answers a button on the screen", async () => {
    const { log, hears, assistant } = await begin()
    await hears(PAIR)
    await wait(2000)
    void assistant.say("yes")
    await settle()
    assert.equal(log[log.length - 1], "The PHM ratio is 0.72, severely undersized.")
    assert.equal(assistant.getSession().talk?.stage, "result")
  })

  it("stays silent when the button is tapped while resting", async () => {
    const { log, hears, assistant } = await begin()
    await hears(PAIR)
    await wait(2000)
    await assistant.rest()
    const before = log.length
    await assistant.say("yes")
    assert.equal(log.length, before)
    assert.equal(assistant.getSession().phase, "resting")
    assert.equal(assistant.getSession().talk?.stage, "result")
  })
})

describe("adding someone", () => {
  const typed = answer(answer(openTalk(createBoard()).talk, PAIR).talk, "yes").talk.people.board

  /** A conversation that has just given its first PHM. */
  async function withResults(change?: Partial<Phone>) {
    const all = await begin(change)
    await all.hears(PAIR)
    await wait(2000)
    await all.hears("yes")
    await wait(1500)
    assert.equal(screenFor(all.board(), all.assistant.getSession()), "results")
    return all
  }

  it("listens right away, without a word", async () => {
    const { log, hears, assistant, board, isListening } = await withResults()
    const before = log.length
    void assistant.add(board(), "donor")
    // The screen does not wait for the phone.
    assert.equal(screenFor(board(), assistant.getSession()), "talk")
    assert.equal(assistant.getSession().talk?.question, "Now tell me about the next donor.")
    await settle()
    assert.deepEqual([assistant.getSession().phase, isListening(), log.length], ["listening", true, before])
    await hears("Miami 35 male 6 foot 180 pounds")
    await wait(2000)
    await hears("yes")
    await wait(1500)
    assert.equal(log[log.length - 1], "The PHM ratio for the recipient and the Miami donor is 0.98, acceptable size.")
    assert.deepEqual(usedSlots(board(), "donor"), [0, 1])
    assert.equal(board().donor.index, 1)
  })

  it("wakes up for it when it was resting", async () => {
    const { log, assistant, board, isListening } = await withResults()
    await assistant.rest()
    const before = log.length
    void assistant.add(board(), "recipient")
    assert.equal(screenFor(board(), assistant.getSession()), "talk")
    await settle()
    assert.deepEqual([assistant.getSession().phase, isListening(), log.length], ["listening", true, before])
    assert.equal(assistant.getSession().talk?.question, "Now tell me about the next recipient.")
  })

  it("stops talking for it", async () => {
    let finishSpeaking = () => {}
    const { assistant, board, isListening } = await withResults({
      speak: (text) =>
        text.startsWith("The PHM") ? new Promise((resolve) => (finishSpeaking = resolve)) : Promise.resolve(),
      hush: async () => finishSpeaking(),
    })
    assert.equal(assistant.getSession().phase, "speaking")
    void assistant.add(board(), "donor")
    await settle()
    assert.deepEqual([assistant.getSession().phase, isListening()], ["listening", true])
  })

  it("asks once when nobody says anything, then lets go of the microphone", async () => {
    const { log, assistant, board } = await withResults()
    void assistant.add(board(), "donor")
    await settle()
    await wait(8500)
    assert.equal(log[log.length - 1], "Now tell me about the next donor.")
    await wait(8500)
    assert.equal(assistant.getSession().phase, "resting")
    assert.equal(screenFor(board(), assistant.getSession()), "talk")
    // Changing their mind works without the microphone.
    await assistant.say("Cancel")
    assert.equal(screenFor(board(), assistant.getSession()), "results")
  })

  it("begins with someone new when the rest was typed", async () => {
    const pretend = pretendPhone()
    const assistant = new Assistant(pretend.phone)
    void assistant.start(typed, "donor")
    assert.equal(screenFor(typed, assistant.getSession()), "talk")
    await settle()
    assert.deepEqual([assistant.getSession().phase, pretend.log], ["listening", []])
    assert.equal(assistant.getSession().talk?.question, "Now tell me about the next donor.")
  })

  it("keeps the pair that was chosen while the phone was getting ready", async () => {
    let ready = () => {}
    const two = answer(answer(openTalk(typed).talk, "another donor, 35 male 6 foot 180 pounds").talk, "yes").talk
      .people.board
    const { assistant, board } = await begin(
      { prepare: () => new Promise((resolve) => (ready = resolve)) },
      boardReducer(two, { type: "select", donor: 1 })
    )
    assistant.adopt(boardReducer(two, { type: "select", donor: 0 }))
    ready()
    await settle()
    assert.equal(assistant.getSession().phase, "listening")
    assert.equal(board().donor.index, 0)
  })

  it("turns to a finished pair rather than showing nobody", async () => {
    const { assistant, board } = await withResults()
    const nobody = boardReducer(boardReducer(board(), { type: "add", role: "donor" }), { type: "activate", cell: null })
    assert.equal(nobody.donor.index, 1)
    assistant.adopt(nobody)
    assert.equal(board().donor.index, 0)
    assert.equal(screenFor(board(), assistant.getSession()), "results")
  })
})

describe("which screen to show", () => {
  const blank = createBoard()
  const results = answer(answer(openTalk(blank).talk, PAIR).talk, "yes").talk
  const pair = results.people.board
  const session = (change: Partial<Session>): Session => ({ ...OFF, phase: "listening", ...change })

  it("follows the conversation", () => {
    assert.equal(screenFor(blank, OFF), "start")
    assert.equal(screenFor(pair, OFF), "results")
    assert.equal(screenFor(boardReducer(blank, { type: "begin", first: "donor" }), OFF), "type")
    assert.equal(screenFor(pair, session({ talk: results })), "results")
    const checking = answer(openTalk(blank).talk, PAIR).talk
    assert.equal(screenFor(checking.people.board, session({ talk: checking })), "talk")
  })

  it("never offers to start while the microphone is on", () => {
    for (const phase of ["starting", "speaking", "listening", "thinking", "resting"] as const) {
      for (const talk of [null, openTalk(blank).talk, results]) {
        assert.equal(screenFor(blank, session({ phase, talk })), "talk")
      }
    }
  })

  it("shows results that were typed after the microphone was refused", () => {
    assert.equal(screenFor(pair, session({ phase: "resting", trouble: "microphone" })), "results")
  })
})

describe("when the phone cannot", () => {
  it("says why, and can try again", async () => {
    let allowed = false
    const { assistant, log } = await begin({
      prepare: async () => {
        if (!allowed) throw new PhoneError("microphone")
      },
    })
    assert.deepEqual([assistant.getSession().phase, assistant.getSession().trouble], ["resting", "microphone"])
    allowed = true
    void assistant.tap(createBoard())
    await settle()
    assert.equal(assistant.getSession().trouble, null)
    assert.equal(log[log.length - 1], "Tell me about the donor and the recipient, in any order.")
  })

  it("says so when the download gets stuck, and can try again", async () => {
    let onProgress: (done: number) => void = () => {}
    let ready = () => {}
    const { assistant, log } = await begin({
      prepare: (progress) => {
        onProgress = progress
        return new Promise((resolve) => (ready = resolve))
      },
    })
    // Nobody has to hurry to allow the microphone.
    await wait(120_000)
    assert.equal(assistant.getSession().phase, "starting")
    onProgress(0)
    await wait(40_000)
    onProgress(0.5)
    await wait(40_000)
    assert.equal(assistant.getSession().progress, 0.5)
    await wait(6000)
    assert.equal(assistant.getSession().trouble, "download")
    assert.equal(assistant.getSession().phase, "resting")
    // The first attempt still comes in, but nobody is waiting for it.
    ready()
    await settle()
    assert.deepEqual(log, ["(rests)"])
    void assistant.tap(createBoard())
    await settle()
    ready()
    await settle()
    assert.equal(assistant.getSession().trouble, null)
    assert.equal(log[1], "Tell me about the donor and the recipient, in any order.")
  })

  it("keeps the words and says so when it stops listening by itself", async () => {
    const { log, hears, loses, assistant, board } = await begin()
    await hears("the donor is 40 female")
    loses("failed")
    await settle()
    assert.equal(board().donor.slots[0].ageYears, 40)
    assert.equal(assistant.getSession().phase, "resting")
    assert.equal(assistant.getSession().trouble, "failed")
    void assistant.tap(board())
    await settle()
    assert.equal(assistant.getSession().trouble, null)
    assert.equal(log[log.length - 1], "What are the donor’s height and weight?")
  })

  it("gives up on a microphone that never starts", async () => {
    const { assistant } = await begin({ listen: () => new Promise(() => {}) })
    await wait(8500)
    assert.equal(assistant.getSession().trouble, "failed")
  })

  it("ignores a start that finishes after it was stopped", async () => {
    let ready = () => {}
    const { assistant, log } = await begin({ prepare: () => new Promise((resolve) => (ready = resolve)) })
    await assistant.stop()
    ready()
    await settle()
    assert.deepEqual(log, ["(rests)"])
    assert.equal(assistant.getSession().phase, "off")
  })
})

describe("knowing when someone has finished", () => {
  const start = openTalk(createBoard()).talk
  const asking = answer(start, "Donor 40 female 5'7, recipient 52 male 5'10 90 kilos").talk
  const checking = answer(asking, "70 kilos").talk

  it("is quick after an answer and patient with a story", () => {
    assert.equal(waitFor(checking, "yes"), 1000)
    assert.equal(waitFor(asking, "70 kilos"), 1000)
    assert.equal(waitFor(start, PAIR), 1500)
    assert.equal(waitFor(start, "the donor is 40"), 2500)
    assert.equal(waitFor(start, "the donor is 40 and she weighs"), 3500)
    assert.equal(waitFor(start, "I've got a donor in Miami, um,"), 3500)
  })

  it("takes “the weight” as an answer when that was the question", () => {
    const talk = answer(answer(checking, "no, 41").talk, "the donor").talk
    assert.equal(talk.question, "Is 41 the donor’s age, or weight?")
    assert.equal(waitFor(talk, "the weight"), 1000)
  })

  it("waits longer when only one of a pair was named", () => {
    const results = answer(checking, "yes").talk
    assert.equal(waitFor(results, "what about the donor"), 1500)
    assert.equal(waitFor(results, "the donor against the recipient"), 1000)
    assert.equal(waitFor(results, "the donor against"), 3500)
  })

  it("ends a turn that never goes quiet", () => {
    const turn = { ...startTurn(0), text: "la la la", wait: 2500 }
    assert.equal(isOver({ ...turn, textAt: 179_000 }, 179_500), false)
    assert.equal(isOver({ ...turn, textAt: 180_000 }, 180_000), true)
  })

  it("is in no hurry once the results are up", () => {
    const results = answer(checking, "yes").talk
    assert.equal(nobodySpoke(startTurn(0), start, 8000), true)
    assert.equal(nobodySpoke(startTurn(0), results, 8000), false)
    assert.equal(nobodySpoke(startTurn(0), results, 25000), true)
  })

  it("tells a voice from the hum of the room", () => {
    const ear = createEar()
    for (let i = 0; i < 50; i += 1) assert.equal(ear.hear(-52).talking, false)
    assert.equal(ear.hear(-25).talking, true)
    const loudRoom = createEar()
    for (let i = 0; i < 600; i += 1) loudRoom.hear(-32)
    assert.equal(loudRoom.hear(-32).talking, false)
    assert.equal(loudRoom.hear(-12).talking, true)
  })
})
