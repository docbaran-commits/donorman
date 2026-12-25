"use client"

import { useEffect, useRef, type Dispatch } from "react"

import {
  FIELDS,
  LABEL_MAX_LENGTH,
  SLOT_LETTERS,
  echoValue,
  formatDraft,
  hasValue,
  isBlank,
  titleOf,
  usedSlots,
  valueText,
  type Action,
  type Board,
  type Field,
  type Role,
} from "@/lib/board"

const ROLE_NAMES: Record<Role, string> = { recipient: "Recipient", donor: "Donor" }

/**
 * One side of the match: up to four people on a slider. Swipe it, or tap a
 * letter; both the answer above and the table below follow.
 */
export function PersonRow({
  board,
  role,
  send,
}: {
  board: Board
  role: Role
  send: Dispatch<Action>
}) {
  const { slots, index } = board[role]
  const several = usedSlots(board, role).length > 1
  const track = useRef<HTMLDivElement>(null)
  const shown = useRef<number | null>(null)
  const settling = useRef(0)

  // The slider follows the board, whoever moved it: a letter, the table or a voice.
  useEffect(() => {
    const slider = track.current
    if (!slider) return
    const left = index * slider.clientWidth
    const behavior = shown.current === null ? "instant" : "smooth"
    shown.current = index
    if (Math.abs(slider.scrollLeft - left) > 1) slider.scrollTo({ left, behavior })
  }, [index])

  // Turning the phone changes the width of every slide.
  useEffect(() => {
    const slider = track.current
    if (!slider) return
    const observer = new ResizeObserver(() => {
      slider.scrollTo({ left: (shown.current ?? 0) * slider.clientWidth, behavior: "instant" })
    })
    observer.observe(slider)
    return () => {
      observer.disconnect()
      window.clearTimeout(settling.current)
    }
  }, [])

  /** A swipe counts once the slider has come to rest exactly on someone. */
  function onScroll() {
    window.clearTimeout(settling.current)
    settling.current = window.setTimeout(() => {
      const slider = track.current
      if (!slider || slider.clientWidth === 0) return
      const next = Math.round(slider.scrollLeft / slider.clientWidth)
      if (next === shown.current) return
      if (Math.abs(slider.scrollLeft - next * slider.clientWidth) > 2) return
      send(role === "donor" ? { type: "select", donor: next } : { type: "select", recipient: next })
    }, 80)
  }

  return (
    <section aria-label={ROLE_NAMES[role]} data-role={role} className="person">
      <div className="person-head">
        <h2 className="person-name">{ROLE_NAMES[role]}</h2>
        <div role="group" aria-label={`Choose a ${role}`} className="slots">
          {slots.map((slot, i) => (
            <button
              key={SLOT_LETTERS[i]}
              type="button"
              aria-pressed={i === index}
              aria-label={`${titleOf(board, role, i)}${isBlank(slot) ? ", empty" : ""}`}
              data-empty={isBlank(slot) ? "" : undefined}
              data-share-hide={!several || isBlank(slot) ? "" : undefined}
              onClick={() =>
                send(role === "donor" ? { type: "select", donor: i } : { type: "select", recipient: i })
              }
              className="slot"
            >
              {SLOT_LETTERS[i]}
            </button>
          ))}
        </div>
        {/* Keyed by person, so moving to someone else also puts the keyboard away. */}
        <input
          key={index}
          type="text"
          data-label-input
          enterKeyHint="done"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="words"
          spellCheck={false}
          maxLength={LABEL_MAX_LENGTH}
          placeholder="Add name"
          aria-label={`Name for ${role} ${SLOT_LETTERS[index]}`}
          value={slots[index].label}
          onChange={(event) => send({ type: "label", role, label: event.target.value })}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur()
          }}
          className="label-input"
        />
      </div>
      <div ref={track} onScroll={onScroll} className="slider">
        {slots.map((_, i) => (
          <div
            key={SLOT_LETTERS[i]}
            inert={i !== index}
            data-share-hide={i === index ? undefined : ""}
            className="slide"
          >
            {FIELDS.map((field) => (
              <ValueCell key={field} board={board} role={role} index={i} field={field} send={send} />
            ))}
          </div>
        ))}
      </div>
    </section>
  )
}

function ValueCell({
  board,
  role,
  index,
  field,
  send,
}: {
  board: Board
  role: Role
  index: number
  field: Field
  send: Dispatch<Action>
}) {
  const person = board[role].slots[index]
  const active =
    board[role].index === index && board.active?.role === role && board.active.field === field
  const typed = active ? board.draft.text : null
  const value = typed === null ? valueText(person, field) : formatDraft(person, field, typed)
  const partial =
    active && field === "height" && person.heightM === null && typed === null
      ? partialHeight(board)
      : null
  const echo = echoValue(person, field)
  const [shown, unit] = (partial ?? value ?? "–").split(" ")

  return (
    <button
      type="button"
      aria-label={`${titleOf(board, role, index)} ${field}: ${
        hasValue(person, field) ? valueText(person, field) : "not entered"
      }`}
      aria-current={active ? "step" : undefined}
      data-empty={value === null && partial === null ? "" : undefined}
      onClick={() => send({ type: "activate", cell: { role, field } })}
      className="cell"
    >
      <span className="cell-name">{field}</span>
      <span className="cell-value">
        {shown}
        {unit && <span className="cell-unit">{unit}</span>}
        {typed !== null && <span className="caret" aria-hidden="true" />}
      </span>
      <span className="cell-echo">{echo ?? (field === "age" && value ? "years" : "\u00a0")}</span>
    </button>
  )
}

function partialHeight({ draft }: Board) {
  if (draft.feet === null && draft.inches === null) return null
  return `${draft.feet ?? "–"}′${draft.inches ?? "–"}″`
}
