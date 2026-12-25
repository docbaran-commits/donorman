"use client"

import { useEffect, useRef } from "react"

import { KeypadIcon, MicIcon, SpeakerIcon, WaveIcon } from "@/components/icons"
import { cn } from "@/lib/cn"
import { FIELDS, echoValue, valueText, type Board, type Field, type Role } from "@/lib/board"
import type { Session, Trouble } from "@/lib/voice/assistant"
import { assistant, openPhoneSettings } from "@/lib/voice/iphone"
import { OPENING, capital, nameOf } from "@/lib/voice/phrases"
import { choicesFor, fieldsOf } from "@/lib/voice/talk"
import {
  everyone,
  peopleFrom,
  personAt,
  sameWho,
  type Doubt,
  type People,
  type Who,
} from "@/lib/voice/understand"
import type { VoiceChoice } from "@/lib/voice/voices"

/** `brief` is for under the results, where there is room for two lines. */
const TROUBLES: Record<Trouble, { title: string; help: string; brief: string }> = {
  microphone: {
    title: "DonorMan can’t hear you",
    help: "Turn on the microphone for DonorMan in Settings, then tap the microphone here.",
    brief: "The microphone is off for DonorMan in Settings.",
  },
  unsupported: {
    title: "This device can’t listen on its own",
    help: "DonorMan only listens when nothing has to leave the phone. Please type instead.",
    brief: "This device can’t listen on its own.",
  },
  download: {
    title: "DonorMan can’t listen just yet",
    help: "It needs Apple’s speech recognition, a one-time download. Connect to the internet and tap the microphone again, or type instead.",
    brief: "Can’t listen yet. Connect to the internet and tap again.",
  },
  failed: {
    title: "The microphone stopped",
    help: "Tap it to try again. Everything you said is still here.",
    brief: "The microphone stopped. Tap it to try again.",
  },
}

/** While DonorMan is asking or checking: the question, and everything heard so far. */
export function VoicePanel({
  board,
  session,
  voice,
  onEdit,
  onType,
  onVoice,
}: {
  board: Board
  session: Session
  voice: VoiceChoice | null
  /** Tapping a value types that one instead. */
  onEdit: (role: Role, slot: number, field: Field) => void
  onType: () => void
  onVoice: () => void
}) {
  const { talk, heard, trouble } = session
  const people = heard?.people ?? talk?.people ?? peopleFrom(board)
  const known = withNext(people, talk?.asked?.who)
  const checking = talk?.stage === "check"
  const all = talk ? choicesFor(talk) : []
  // "Yes, show the PHM" and "Cancel" are clear without the question above them.
  const choices = trouble && all.length > 1 ? [] : all
  const list = useRef<HTMLDivElement>(null)

  // Keep whoever is being talked about in sight.
  const subject = heard?.values[heard.values.length - 1]?.who ?? talk?.asked?.who ?? people.focus
  const subjectKey = subject ? keyOf(subject) : null
  useEffect(() => {
    const card = subjectKey && list.current?.querySelector(`[data-who="${subjectKey}"]`)
    if (card) card.scrollIntoView({ block: "nearest", behavior: "smooth" })
  }, [subjectKey])

  return (
    <main className="area-voice">
      <div className="voice-ask" aria-live={voice?.id ? "off" : "polite"}>
        <p className="voice-question">
          {trouble ? TROUBLES[trouble].title : (talk?.question ?? OPENING)}
        </p>
        {trouble && <p className="voice-help">{TROUBLES[trouble].help}</p>}
        {trouble === "microphone" && (
          <button type="button" onClick={() => void openPhoneSettings()} className="action-button">
            Open Settings
          </button>
        )}
      </div>

      <div ref={list} className="voice-people" data-size={sizeFor(known.length)}>
        <div className="voice-values voice-columns" aria-hidden="true">
          {FIELDS.map((field) => (
            <span key={field} className="cell-name">
              {field}
            </span>
          ))}
        </div>
        {known.map((who) => (
          <PersonCard key={keyOf(who)} people={people} who={who} session={session} onEdit={onEdit} />
        ))}
        {known.length === 0 && !trouble && (
          <div className="voice-example">
            <p className="font-bold">You could say:</p>
            <p>
              “I have a donor in Miami, 35, male, 6 feet, 180 pounds. My recipient John is 52, 5 foot
              10, 90 kilos.”
            </p>
          </div>
        )}
        {checking && <p className="voice-hint">Tap a value to change it.</p>}
      </div>

      {choices.length > 0 && (
        <div className="voice-choices" data-count={choices.length}>
          {choices.map((choice) => (
            <button
              key={choice}
              type="button"
              onClick={() => void assistant.say(choice)}
              className={cn("action-button", all.length === 1 && !checking && "action-quiet")}
            >
              {checking ? "Yes, show the PHM" : choice}
            </button>
          ))}
        </div>
      )}

      <div className="voice-bar">
        <p className="voice-words" data-spoken={session.words !== "" ? "" : undefined}>
          {statusOf(session, 120)}
        </p>
        <div className="voice-controls">
          <button type="button" onClick={onType} className="voice-side">
            <KeypadIcon className="size-7" />
            Type
          </button>
          <MicButton board={board} session={session} />
          <button type="button" onClick={onVoice} className="voice-side">
            <SpeakerIcon className="size-7" muted={!voice?.id} />
            <span className="sr-only">Voice: </span>
            {voice?.accent ?? "Voice"}
          </button>
        </div>
      </div>
    </main>
  )
}

/** Under the results: ask for a pair, or go on talking. */
export function VoiceStrip({
  board,
  session,
  voice,
  onVoice,
}: {
  board: Board
  session: Session
  voice: VoiceChoice | null
  onVoice: () => void
}) {
  const { phase, said, trouble, words } = session
  return (
    <div className="voice-strip">
      <MicButton board={board} session={session} />
      <p className="voice-words" data-spoken={words !== "" ? "" : undefined}>
        {trouble
          ? TROUBLES[trouble].brief
          : phase === "speaking" && said !== ""
            ? said
            : statusOf(session, 60)}
      </p>
      {trouble === "microphone" ? (
        <button type="button" onClick={() => void openPhoneSettings()} className="quiet-button">
          Settings
        </button>
      ) : (
        <button
          type="button"
          onClick={onVoice}
          aria-label={`Voice: ${voice?.accent ?? "none"}`}
          className="icon-button"
        >
          <SpeakerIcon className="size-6" muted={!voice?.id} />
        </button>
      )}
    </div>
  )
}

/** Everyone so far, with an empty place for whoever is asked about next. */
function withNext(people: People, next: Who | undefined): Who[] {
  const known = everyone(people)
  if (!next?.role || known.some((who) => sameWho(who, next))) return known
  const side = ({ role }: Who) => (role === null ? 2 : role === people.board.first ? 0 : 1)
  return [...known, next].sort((a, b) => side(a) - side(b) || a.slot - b.slot)
}

/** The fewer people, the larger their values. Eight fit on a current iPhone held upright. */
const sizeFor = (people: number) =>
  people <= 2 ? "large" : people <= 4 ? "medium" : people === 5 ? "small" : "tiny"

const keyOf = ({ role, slot }: Who) => `${role ?? "someone"}-${slot}`

/** The live words, or what is happening when there are none. */
function statusOf({ phase, words, progress, trouble, talk }: Session, room: number): string {
  if (words !== "") return `“${lastWords(words, room)}”`
  if (phase === "starting") {
    return progress === null
      ? "Getting ready…"
      : `Getting speech recognition from Apple, once: ${Math.round(progress * 100)}%`
  }
  const results = talk?.stage === "result"
  if (phase === "listening") return results ? talk.question : "Listening…"
  if (phase === "resting" && results) return "Tap and ask for any pair, or add someone."
  if (phase === "resting" && !trouble) return "Paused. Tap to talk."
  return "\u00a0"
}

/** The end of a long story, because that is what was just said. */
function lastWords(words: string, room: number) {
  if (words.length <= room) return words
  const tail = words.slice(-room)
  return `…${tail.slice(tail.indexOf(" ") + 1)}`
}

const MIC_LABELS: Record<Session["phase"], string> = {
  off: "Talk to DonorMan",
  resting: "Talk to DonorMan",
  starting: "Getting ready",
  speaking: "Interrupt and talk",
  listening: "Done talking",
  thinking: "One moment",
}

function MicButton({ board, session: { phase } }: { board: Board; session: Session }) {
  const button = useRef<HTMLButtonElement>(null)

  useEffect(
    () =>
      assistant.onLoudness((loudness) =>
        button.current?.style.setProperty("--loudness", loudness.toFixed(2))
      ),
    []
  )

  return (
    <button
      ref={button}
      type="button"
      aria-label={MIC_LABELS[phase]}
      data-phase={phase}
      onClick={() => void assistant.tap(board)}
      className="mic-button"
    >
      {phase === "speaking" ? <WaveIcon /> : <MicIcon />}
    </button>
  )
}

function PersonCard({
  people,
  who,
  session: { talk, heard },
  onEdit,
}: {
  people: People
  who: Who
  session: Session
  onEdit: (role: Role, slot: number, field: Field) => void
}) {
  const { role, slot } = who
  const person = personAt(people, who)
  // The same name that DonorMan says out loud.
  const name = capital(nameOf(people, who).replace(/^the /, ""))
  const sayRole = !role || !name.toLowerCase().includes(role)
  const asked = talk?.asked && sameWho(talk.asked.who, who) ? talk.asked.fields : []

  return (
    <section data-who={keyOf(who)} data-role={role ?? "someone"} className="person voice-person">
      <h2 className="person-name">
        {name}
        {sayRole && <span className="voice-role">{role ?? "donor or recipient?"}</span>}
      </h2>
      <div className="voice-values">
        {FIELDS.map((field) => {
          const value = valueText(person, field)
          const doubt = people.doubts.find(
            (one) => sameWho(one.who, who) && fieldsOf(one).includes(field)
          )
          const isNew = heard?.values.some((one) => one.field === field && sameWho(one.who, who))
          const [shown, unit] = (value ?? (doubt ? inDoubt(doubt) : "–")).split(" ")
          return (
            <button
              key={field}
              type="button"
              disabled={!role}
              aria-label={`${name} ${field}: ${value ?? "not entered"}`}
              aria-current={asked.includes(field) ? "step" : undefined}
              data-empty={value === null ? "" : undefined}
              data-doubt={doubt ? "" : undefined}
              data-new={isNew ? "" : undefined}
              onClick={() => role && onEdit(role, slot, field)}
              className="cell"
            >
              <span className="cell-name">{field}</span>
              <span className="cell-value">
                {shown}
                {unit && <span className="cell-unit">{unit}</span>}
              </span>
              <span className={cn("cell-echo", "voice-echo")}>
                {echoValue(person, field) ?? (field === "age" && value ? "years" : "\u00a0")}
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}

/** What was said, with a question mark, until it is clear what it means. */
function inDoubt(doubt: Doubt) {
  if (doubt.about === "unit") return `${doubt.amount}?`
  if (doubt.about === "feet") return `${doubt.digits}?`
  if (doubt.about === "number") return `${doubt.number}?`
  return "?"
}
