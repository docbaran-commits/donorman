import type { ReactNode } from "react"

import { MicIcon } from "@/components/icons"
import type { Role } from "@/lib/board"

const ROLE_CHOICES: { role: Role; label: string }[] = [
  { role: "recipient", label: "Recipient" },
  { role: "donor", label: "Donor" },
]

/** The first screen. Two ways in: say it, or type it starting with either person. */
export function StartPanel({
  canTalk,
  note,
  onSay,
  onType,
  onUndo,
  reminder,
}: {
  canTalk: boolean
  /** Why talking is not on offer, when the person could do something about it. */
  note: string | null
  onSay: () => void
  onType: (first: Role) => void
  /** Set right after starting over, until something new is entered. */
  onUndo: (() => void) | null
  /** The end of the trial coming near, if it is. */
  reminder: ReactNode
}) {
  return (
    <main className="area-start" data-voice={canTalk ? "" : undefined}>
      <p className="start-title">
        {canTalk ? "Tell me about the donor and the recipient" : "Who do you want to enter first?"}
      </p>
      {canTalk && (
        <button type="button" onClick={onSay} className="say-button">
          <span className="say-circle">
            <MicIcon className="size-14" />
          </span>
          <span className="text-[1.75rem] font-bold leading-tight">Say it</span>
          <span className="text-[1.0625rem] font-medium">In any order, in your own words</span>
        </button>
      )}
      <div className="type-choice" role="group" aria-label="Type it">
        {canTalk && <p className="type-title">or type it</p>}
        {ROLE_CHOICES.map(({ role, label }) => (
          <button
            key={role}
            type="button"
            data-role={role}
            onClick={() => onType(role)}
            className="type-button"
          >
            {label}
            {canTalk && " first"}
          </button>
        ))}
      </div>
      {note && <p className="text-center text-[0.9375rem] text-muted">{note}</p>}
      {onUndo && (
        <button type="button" onClick={onUndo} className="quiet-button self-center underline">
          Undo start over
        </button>
      )}
      {reminder}
    </main>
  )
}
