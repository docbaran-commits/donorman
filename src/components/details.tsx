import type { Dispatch, ReactNode } from "react"

import { Term } from "@/components/guide"
import { PairTable, PersonTitle } from "@/components/pair-table"
import { personOf, rolesInOrder, usedSlots, type Action, type Board } from "@/lib/board"
import type { TermId } from "@/lib/glossary"
import {
  formatBmi,
  formatBsa,
  formatGrams,
  type MatchResult,
  type PhmBreakdown,
} from "@/lib/phm"

const ROWS: { term: TermId; name: string; show: (p: PhmBreakdown) => string }[] = [
  {
    term: "heart-mass",
    name: "Predicted heart mass",
    show: (p) => formatGrams(p.predictedHeartMassG),
  },
  {
    term: "ventricles",
    name: "LV / RV",
    show: (p) => `${p.leftVentricularMassG.toFixed(0)} / ${formatGrams(p.rightVentricularMassG)}`,
  },
  { term: "bmi", name: "BMI", show: (p) => formatBmi(p.bmi) },
  { term: "bsa", name: "BSA", show: (p) => formatBsa(p.bsaM2) },
]

/** Below the answer: every combination when there are several, then the numbers behind this one. */
export function Details({
  board,
  match,
  send,
  children,
}: {
  board: Board
  match: MatchResult
  send: Dispatch<Action>
  /** Buttons that stay put while the numbers scroll. */
  children?: ReactNode
}) {
  const several =
    usedSlots(board, "donor").length > 1 || usedSlots(board, "recipient").length > 1
  const order = rolesInOrder(board)

  return (
    <section className="area-panel" aria-label="Details">
      <div className="details-scroll">
        {several && <PairTable board={board} send={send} />}
        <table className="details-table">
          <thead>
            <tr>
              <td />
              {order.map((role) => (
                <th
                  key={role}
                  scope="col"
                  className={role === "donor" ? "text-donor" : "text-recipient"}
                >
                  <PersonTitle board={board} role={role} index={board[role].index} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map(({ term, name, show }, i) => (
              <tr key={term} className={i === 0 ? "font-bold" : undefined}>
                <th scope="row">
                  <Term id={term}>{name}</Term>
                </th>
                {order.map((role) => (
                  <td key={role}>{show(match[role])}</td>
                ))}
              </tr>
            ))}
            <tr>
              <th scope="row" colSpan={2}>
                <Term id="weight-ratio">Donor ÷ recipient weight</Term>
              </th>
              <td>{weightRatio(board)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      {children}
    </section>
  )
}

function weightRatio(board: Board) {
  const recipient = personOf(board, "recipient").weightKg
  const donor = personOf(board, "donor").weightKg
  return recipient && donor ? `${((donor / recipient) * 100).toFixed(0)}%` : "–"
}
