/**
 * Runs the conversation out loud: speak, listen, notice when they have finished,
 * answer. The iPhone parts are behind `Phone`, so whole conversations can be
 * tested with a pretend one.
 */
import type { Board } from "../board.ts"
import { SLOT_LETTERS } from "../board.ts"
import { answer, openTalk, preview, resume, type Reply, type Talk } from "./talk.ts"
import {
  createEar,
  isOver,
  nobodySpoke,
  startTurn,
  waitFor,
  type Turn,
} from "./turn.ts"
import { everyone, personAt, type Heard } from "./understand.ts"

export type Trouble =
  /** The microphone is not allowed. */
  | "microphone"
  /** This phone cannot do it. */
  | "unsupported"
  /** The speech model could not be downloaded. */
  | "download"
  | "failed"

export class PhoneError extends Error {
  trouble: Trouble
  constructor(trouble: Trouble, message: string = trouble) {
    super(message)
    this.trouble = trouble
  }
}

export type Phone = {
  /** Gets permission and the speech model. Says how far a download is, from 0 to 1. */
  prepare(onProgress: (done: number) => void): Promise<void>
  /** Starts a turn. `words` are names and terms that are likely to be said. */
  listen(
    words: string[],
    on: { text: (text: string) => void; level: (decibels: number) => void }
  ): Promise<void>
  /** Ends the turn and returns everything that was said. */
  finish(): Promise<string>
  /** Ends the turn and forgets it. */
  cancel(): Promise<void>
  /** Resolves when it has been said, or hushed. */
  speak(text: string): Promise<void>
  hush(): Promise<void>
  /** Lets go of the microphone. */
  rest(): Promise<void>
}

export type Phase = "off" | "starting" | "speaking" | "listening" | "thinking" | "resting"

export type Session = {
  phase: Phase
  talk: Talk | null
  /** What they are saying, or what they said last. */
  words: string
  /** The case as it would be with those words, while they are still talking. */
  heard: Heard | null
  /** What DonorMan said last. */
  said: string
  trouble: Trouble | null
  progress: number | null
}

export const OFF: Session = {
  phase: "off",
  talk: null,
  words: "",
  heard: null,
  said: "",
  trouble: null,
  progress: null,
}

const WAITING = "I’ll wait. Tap the microphone when you’re ready."

/** A download that stands still for this long is stuck, probably without internet. */
const STUCK_LIMIT = 45000
/** Never wait for the phone longer than this. */
const START_LIMIT = 8000
const FINISH_LIMIT = 4000
const speakLimit = (text: string) => 5000 + text.length * 150

export class Assistant {
  private onBoard: (board: Board) => void = noop
  private onShare: () => void = noop
  private showLoudness: (loudness: number) => void = noop
  private phone: Phone
  private session: Session = OFF
  private listeners = new Set<() => void>()
  /** Goes up with every change of course, so anything that comes in late is ignored. */
  private course = 0
  private turn: Turn | null = null
  private clock: ReturnType<typeof setInterval> | undefined
  /** Questions in a row that nobody answered, and answers in a row that made no sense. */
  private unanswered = 0
  private missed = 0

  constructor(phone: Phone) {
    this.phone = phone
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  getSession = () => this.session

  /** Who keeps the board and hears about every change to it, and shows what can be sent. */
  follow(onBoard: (board: Board) => void, onShare: () => void = noop) {
    this.onBoard = onBoard
    this.onShare = onShare
  }

  /** How loud they are talking, from 0 to 1, for the ring around the microphone. */
  onLoudness(show: (loudness: number) => void) {
    this.showLoudness = show
    return () => {
      if (this.showLoudness === show) this.showLoudness = noop
    }
  }

  /** Begin, or carry on where it was left. */
  async start(board: Board) {
    const course = this.changeCourse()
    this.set({ phase: "starting", words: "", heard: null, said: "", trouble: null, progress: null })
    this.unanswered = 0
    this.missed = 0
    try {
      await this.getReady((progress) => {
        if (course === this.course) this.set({ progress })
      })
      if (course !== this.course) return
      const { talk } = this.session
      this.set({ progress: null })
      await this.perform(talk ? resume(talk, board) : openTalk(board))
    } catch (error) {
      if (course === this.course) this.fail(error)
    }
  }

  /** Someone may take their time to allow the microphone, but a download has to move. */
  private async getReady(onProgress: (done: number) => void) {
    let stuck: ReturnType<typeof setTimeout> | undefined
    try {
      await new Promise<void>((resolve, reject) => {
        const work = this.phone.prepare((done) => {
          onProgress(done)
          clearTimeout(stuck)
          stuck = setTimeout(() => reject(new PhoneError("download")), STUCK_LIMIT)
        })
        work.then(resolve, reject)
      })
    } finally {
      clearTimeout(stuck)
    }
  }

  /** The microphone button: interrupt, finish a turn early, or start listening. */
  async tap(board: Board) {
    const { phase } = this.session
    if (phase === "off" || phase === "resting") return this.start(board)
    if (phase === "listening") return this.turn?.text ? this.endTurn() : this.rest()
    if (phase !== "speaking") return
    const course = this.changeCourse()
    await settled(this.phone.hush())
    if (course === this.course) await this.listen()
  }

  /** A button on the screen that stands for saying something. */
  async say(text: string) {
    const { talk, phase } = this.session
    if (!talk) return
    const course = this.changeCourse()
    const reply = answer(talk, text)
    if (phase === "resting") return this.take(reply)
    if (phase === "speaking") await settled(this.phone.hush())
    if (phase === "listening") await settled(this.phone.cancel())
    if (course === this.course) await this.perform(reply)
  }

  /** Something was typed or tapped, so the conversation is about that now. */
  adopt(board: Board) {
    const { talk } = this.session
    if (talk && talk.people.board !== board) this.set({ talk: resume(talk, board).talk })
  }

  /** Someone is about to type, or a call comes in: keep what has been said so far, and stop. */
  async pause() {
    const { talk, words, phase } = this.session
    if (talk && phase === "listening" && words !== "") {
      const reply = answer(talk, words)
      // Nobody heard it being read back, so that still has to happen.
      this.take({ ...reply, talk: { ...reply.talk, told: talk.told } })
    }
    await this.rest()
  }

  /** Back to a conversation that was left, without saying anything yet. */
  recall(talk: Talk) {
    this.changeCourse()
    this.set({ ...OFF, phase: "resting", talk })
  }

  /** Stop talking and listening, but remember everything. */
  async rest() {
    if (this.session.phase === "off" || this.session.phase === "resting") return
    this.changeCourse()
    this.set({ phase: "resting", words: "", heard: null, progress: null })
    await settled(this.phone.rest())
  }

  /** Leave the conversation altogether. */
  async stop() {
    this.changeCourse()
    this.set(OFF)
    await settled(this.phone.rest())
  }

  /* ── Taking turns ────────────────────────────────────────────────────── */

  private take({ talk, say, share }: Reply) {
    const before = this.session.talk?.people.board
    this.set({ talk, said: say, heard: null })
    if (talk.people.board !== before) this.onBoard(talk.people.board)
    if (share) this.onShare()
  }

  private async perform(reply: Reply) {
    const course = this.changeCourse()
    this.set({ phase: reply.say === "" ? "thinking" : "speaking" })
    this.take(reply)
    try {
      if (reply.say !== "") await within(speakLimit(reply.say), this.phone.speak(reply.say), undefined)
      if (course !== this.course) return
      await (reply.listen ? this.listen() : this.rest())
    } catch (error) {
      if (course === this.course) this.fail(error)
    }
  }

  private async listen() {
    const course = this.changeCourse()
    const { talk } = this.session
    if (!talk) return
    const ear = createEar()
    const turn = startTurn(Date.now())
    this.turn = turn
    this.set({ phase: "listening", words: "", heard: null })
    try {
      await inTime(
        START_LIMIT,
        this.phone.listen(likelyWords(talk), {
          text: (text) => {
            const { talk: now } = this.session
            if (course !== this.course || !now || text === turn.text) return
            turn.text = text
            turn.textAt = Date.now()
            turn.wait = waitFor(now, text)
            this.set({ words: text, heard: preview(now, text) })
          },
          level: (decibels) => {
            if (course !== this.course) return
            const { talking, loudness } = ear.hear(decibels)
            if (talking) turn.loudAt = Date.now()
            this.showLoudness(loudness)
          },
        })
      )
    } catch (error) {
      if (course === this.course) this.fail(error)
      return
    }
    if (course !== this.course) return
    // The waiting starts once the phone is really listening.
    if (turn.text === "") turn.startedAt = turn.textAt = Date.now()
    this.clock = setInterval(() => {
      const { talk: now } = this.session
      if (isOver(turn, Date.now())) void this.endTurn()
      else if (now && nobodySpoke(turn, now, Date.now())) void this.askAgain()
    }, 100)
  }

  private async endTurn() {
    const course = this.changeCourse()
    const { words } = this.session
    this.set({ phase: "thinking" })
    // The words so far are nearly always right, if the final check does not arrive.
    const checked = await within(FINISH_LIMIT, this.phone.finish(), "").catch(() => "")
    const { talk } = this.session
    if (course !== this.course || !talk) return
    const text = checked.trim() || words
    this.set({ words: text })
    const reply = answer(talk, text)
    this.unanswered = 0
    this.missed = reply.missed ? this.missed + 1 : 0
    // Twice in a row is probably other talk in the room, and not for DonorMan.
    if (reply.missed && talk.stage === "result" && this.missed > 1) {
      return this.perform({ talk, say: "", listen: this.missed < 5 })
    }
    if (this.missed > 2) return this.perform({ talk, say: WAITING, listen: false })
    return this.perform(reply)
  }

  private async askAgain() {
    const course = this.changeCourse()
    await settled(this.phone.cancel())
    const { talk } = this.session
    if (course !== this.course || !talk) return
    this.unanswered += 1
    if (talk.stage === "result" || this.unanswered > 1) {
      this.set({ phase: "thinking" })
      return this.rest()
    }
    return this.perform({ talk, say: talk.question, listen: true })
  }

  private fail(error: unknown) {
    this.changeCourse()
    const trouble = error instanceof PhoneError ? error.trouble : "failed"
    this.set({ phase: "resting", words: "", heard: null, progress: null, trouble })
    void settled(this.phone.rest())
  }

  private changeCourse() {
    clearInterval(this.clock)
    this.turn = null
    this.showLoudness(0)
    this.course += 1
    return this.course
  }

  private set(change: Partial<Session>) {
    this.session = { ...this.session, ...change }
    for (const listener of this.listeners) listener()
  }
}

/** Names on the board and our own terms, so the phone spells them right. */
export function likelyWords({ people }: Talk): string[] {
  const names = everyone(people).flatMap((who) => {
    const name = personAt(people, who).label.trim()
    return name === "" ? [] : who.role === "donor" ? [name, `${name} donor`] : [name]
  })
  const letters = SLOT_LETTERS.flatMap((letter) => [`donor ${letter}`, `recipient ${letter}`])
  return [...names, "donor", "recipient", "first donor", "first recipient", "PHM", "kilos", ...letters]
}

/** Whatever happens, carry on. */
const settled = (work: Promise<unknown>) => work.then(noop, noop)
function noop() {}

/** The result, or something else to go on with if it takes too long. */
function within<T, E>(limit: number, work: Promise<T>, otherwise: E): Promise<T | E> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve(otherwise), limit)
    work.then(resolve, reject).finally(() => clearTimeout(timer))
  })
}

const LATE = Symbol("late")

async function inTime(limit: number, work: Promise<void>) {
  if ((await within(limit, work, LATE)) === LATE) throw new PhoneError("failed", "The microphone did not start")
}
