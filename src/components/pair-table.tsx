import type { Dispatch } from "react"

import {
  SLOT_LETTERS,
  matchPeople,
  titleOf,
  usedSlots,
  type Action,
  type Board,
  type Role,
} from "@/lib/board"
import { ratioText, verdictFor } from "@/lib/verdict"

/**
 * Every donor against every recipient. Tapping a square makes that pair the
 * answer at the top of the screen.
 */
export function PairTable({ board, send }: { board: Board; send: Dispatch<Action> }) {
  const donors = usedSlots(board, "donor")
  const recipients = usedSlots(board, "recipient")

  return (
    <table
      className="pair-table"
      data-columns={recipients.length}
      aria-label="PHM ratio for every donor and recipient"
    >
      <thead>
        <tr>
          <td />
          {recipients.map((r) => (
            <th key={r} scope="col" className="text-recipient">
              <PersonTitle board={board} role="recipient" index={r} />
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {donors.map((d) => (
          <tr key={d}>
            <th scope="row" className="text-donor">
              <PersonTitle board={board} role="donor" index={d} />
            </th>
            {recipients.map((r) => (
              <td key={r}>
                <PairSquare board={board} recipient={r} donor={d} send={send} />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function PairSquare({
  board,
  recipient,
  donor,
  send,
}: {
  board: Board
  recipient: number
  donor: number
  send: Dispatch<Action>
}) {
  const match = matchPeople(board.recipient.slots[recipient], board.donor.slots[donor])
  const verdict = match && verdictFor(match.phmRatio)
  const chosen = board.recipient.index === recipient && board.donor.index === donor
  return (
    <button
      type="button"
      aria-pressed={chosen}
      aria-label={`${titleOf(board, "donor", donor)} with ${titleOf(board, "recipient", recipient)}: ${
        match && verdict ? `${ratioText(match.phmRatio)}, ${verdict.title}` : "not complete"
      }`}
      data-tone={verdict?.tone}
      onClick={() => send({ type: "select", recipient, donor })}
      className="pair"
    >
      <span className="pair-ratio">{match ? ratioText(match.phmRatio) : "–"}</span>
      <span className="pair-word">
        {verdict ? verdict.title.replace("Acceptable size", "Acceptable") : "Not complete"}
      </span>
    </button>
  )
}

/** Someone's name. `data-name` is what a shared picture shows when names are left out. */
export function PersonTitle({ board, role, index }: { board: Board; role: Role; index: number }) {
  const several = usedSlots(board, role).length > 1
  const nameless = role === "donor" ? "Donor" : "Recipient"
  return (
    <span
      data-name={several ? `${nameless} ${SLOT_LETTERS[index]}` : nameless}
      className="person-title"
    >
      {titleOf(board, role, index)}
    </span>
  )
}
