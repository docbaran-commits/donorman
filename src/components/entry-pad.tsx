"use client"

import { useRef, type Dispatch, type ReactNode } from "react"

import { FemaleIcon, MaleIcon } from "@/components/sex-icons"
import {
  FEET_CHOICES,
  isBlank,
  isNewcomer,
  nextMissing,
  personOf,
  titleOf,
  type Action,
  type Board,
  type Cell,
} from "@/lib/board"
import { cn } from "@/lib/cn"
import type { HeightUnit, WeightUnit } from "@/lib/phm"

const HEIGHT_UNITS: { id: HeightUnit; label: string }[] = [
  { id: "ftin", label: "ft in" },
  { id: "cm", label: "cm" },
  { id: "m", label: "m" },
]

const WEIGHT_UNITS: { id: WeightUnit; label: string }[] = [
  { id: "kg", label: "kg" },
  { id: "lb", label: "lb" },
]

const INCHES = Array.from({ length: 12 }, (_, i) => i)

/**
 * The control for whichever value is being asked for: two big buttons for sex,
 * feet and inches tiles for height, and a number pad for everything else. It
 * replaces the phone keyboard so the PHM answer never leaves the screen.
 */
export function EntryPad({
  board,
  cell,
  dispatch,
  onClear,
  onUndo,
}: {
  board: Board
  cell: Cell
  dispatch: Dispatch<Action>
  /** Empties the person being entered. */
  onClear: () => void
  /** Set right after a clear, until something new is entered. */
  onUndo: (() => void) | null
}) {
  const person = personOf(board, cell.role)
  const after = nextMissing(board, cell)
  const nothingElse = after === null || (after.role === cell.role && after.field === cell.field)
  const allEntered = nextMissing(board, null) === null
  const feetAndInches = cell.field === "height" && person.heightUnit === "ftin"
  const who = titleOf(board, cell.role)
  // Height and weight use this space for their units.
  const hasRoom = cell.field === "sex" || cell.field === "age"
  const canClear = hasRoom && !isBlank(person)
  const canCancel = hasRoom && isNewcomer(board, cell.role)

  return (
    <section className="area-panel" aria-label="Enter a value">
      <div className="pad-head">
        {board.error ? (
          <p role="alert" className="text-[0.95rem] font-bold leading-tight text-caution">
            {board.error}
          </p>
        ) : (
          <p className="pad-title">
            <span
              className={cn("pad-who", cell.role === "recipient" ? "text-recipient" : "text-donor")}
            >
              {who}
            </span>
            <span aria-hidden="true" className="px-1.5 text-muted">
              ›
            </span>
            <span className="capitalize">{cell.field}</span>
          </p>
        )}
        <div className="flex shrink-0 items-center gap-2">
          {cell.field === "height" && (
            <UnitToggle
              name="Height unit"
              options={HEIGHT_UNITS}
              value={person.heightUnit}
              onChange={(unit) => dispatch({ type: "height-unit", unit })}
            />
          )}
          {cell.field === "weight" && (
            <UnitToggle
              name="Weight unit"
              options={WEIGHT_UNITS}
              value={person.weightUnit}
              onChange={(unit) => dispatch({ type: "weight-unit", unit })}
            />
          )}
          {onUndo ? (
            <button type="button" onClick={onUndo} className="quiet-button">
              Undo clear
            </button>
          ) : canClear ? (
            <button type="button" onClick={onClear} className="quiet-button">
              Clear {cell.role}
            </button>
          ) : (
            canCancel && (
              <button
                type="button"
                onClick={() => dispatch({ type: "cancel-add", role: cell.role })}
                className="quiet-button"
              >
                Cancel
              </button>
            )
          )}
          {allEntered && (cell.field === "sex" || feetAndInches) && (
            <button
              type="button"
              onClick={() => dispatch({ type: "activate", cell: null })}
              className="quiet-button"
            >
              Done
            </button>
          )}
        </div>
      </div>

      {cell.field === "sex" ? (
        <div key="sex" className="pad pad-sex" role="group" aria-label={`${who} sex`}>
          {(
            [
              { sex: "female", label: "Female", Icon: FemaleIcon },
              { sex: "male", label: "Male", Icon: MaleIcon },
            ] as const
          ).map(({ sex, label, Icon }) => (
            <Key
              key={sex}
              pressed={person.sex === sex}
              onPress={() => dispatch({ type: "sex", sex })}
              className="flex-col gap-2"
            >
              <Icon className="size-9" />
              {label}
            </Key>
          ))}
        </div>
      ) : feetAndInches ? (
        <div
          key="feet"
          className="pad pad-feet"
          role="group"
          aria-label={`${who} height in feet and inches`}
        >
          {FEET_CHOICES.map((feet) => (
            <Key
              key={`ft-${feet}`}
              pressed={board.draft.feet === feet}
              onPress={() => dispatch({ type: "feet", feet })}
              className="key-tinted"
            >
              {feet}
              <Unit>ft</Unit>
            </Key>
          ))}
          <Key
            pressed={board.draft.half}
            onPress={() => dispatch({ type: "half" })}
            label="Add a half inch"
            className="key-tinted"
          >
            +½
          </Key>
          {INCHES.map((inches) => (
            <Key
              key={`in-${inches}`}
              pressed={board.draft.inches === inches}
              onPress={() => dispatch({ type: "inches", inches })}
            >
              {inches}
              <Unit>in</Unit>
            </Key>
          ))}
        </div>
      ) : (
        // Keyed by cell, so a tap that finishes one value never lands on the next.
        <div
          key={`${cell.role}-${cell.field}`}
          className="pad"
          role="group"
          aria-label={`${who} ${cell.field} number pad`}
        >
          {["1", "2", "3"].map((digit) => (
            <Digit key={digit} digit={digit} dispatch={dispatch} />
          ))}
          <Key
            label="Delete"
            onPress={() => dispatch({ type: "backspace" })}
            className="key-tinted"
          >
            <DeleteIcon />
          </Key>
          {["4", "5", "6"].map((digit) => (
            <Digit key={digit} digit={digit} dispatch={dispatch} />
          ))}
          <Key
            onPress={() => dispatch({ type: "next" })}
            className="key-action row-span-3"
          >
            {nothingElse ? "Done" : "Next"}
          </Key>
          {["7", "8", "9"].map((digit) => (
            <Digit key={digit} digit={digit} dispatch={dispatch} />
          ))}
          {cell.field === "weight" ? (
            <Key label="Decimal point" onPress={() => dispatch({ type: "digit", digit: "." })}>
              .
            </Key>
          ) : (
            <span />
          )}
          <Key
            onPress={() => dispatch({ type: "digit", digit: "0" })}
            className="col-span-2"
          >
            0
          </Key>
        </div>
      )}
    </section>
  )
}

function Digit({ digit, dispatch }: { digit: string; dispatch: Dispatch<Action> }) {
  return <Key onPress={() => dispatch({ type: "digit", digit })}>{digit}</Key>
}

/**
 * Responds on touch-down so fast, overlapping thumb taps are never dropped.
 * Keyboards and VoiceOver arrive as a click with no pointer press before it.
 */
function Key({
  children,
  onPress,
  pressed,
  label,
  className,
}: {
  children: ReactNode
  onPress: () => void
  pressed?: boolean
  label?: string
  className?: string
}) {
  const handled = useRef(false)
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      onPointerDown={(event) => {
        if (event.button !== 0) return
        handled.current = true
        onPress()
      }}
      onClick={() => {
        if (!handled.current) onPress()
        handled.current = false
      }}
      className={cn("key", className)}
    >
      {children}
    </button>
  )
}

function Unit({ children }: { children: ReactNode }) {
  return <span className="ml-1 text-[0.8rem] font-semibold opacity-70">{children}</span>
}

function UnitToggle<T extends string>({
  name,
  options,
  value,
  onChange,
}: {
  name: string
  options: { id: T; label: string }[]
  value: T
  onChange: (next: T) => void
}) {
  return (
    <div role="group" aria-label={name} className="flex rounded-full bg-key p-0.5">
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-pressed={value === option.id}
          onClick={() => onChange(option.id)}
          className="unit-choice"
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

function DeleteIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-7"
      aria-hidden="true"
    >
      <path d="M9 5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6-7z" />
      <path d="m12 9.5 5 5m0-5-5 5" />
    </svg>
  )
}
