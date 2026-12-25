"use client"

import {
  useContext,
  useEffect,
  useReducer,
  useRef,
  useState,
  type Dispatch,
  type PointerEvent,
} from "react"
import { flushSync } from "react-dom"

import { EntryPad } from "@/components/entry-pad"
import { Breadcrumbs, ExplainProvider, GuideContent, Term } from "@/components/guide"
import { TrialCountdownContext } from "@/components/purchase-gate"
import {
  FIELDS,
  LABEL_MAX_LENGTH,
  SLOT_LETTERS,
  boardReducer,
  createBoard,
  echoValue,
  formatDraft,
  formatHeight,
  formatWeight,
  hasValue,
  matchOf,
  matchPeople,
  missingFields,
  personOf,
  stillNeeded,
  type Action,
  type Board,
  type Field,
  type Person,
  type Role,
} from "@/lib/board"
import { cn } from "@/lib/cn"
import type { TermId } from "@/lib/glossary"
import {
  PHM_OVERSIZE_RATIO,
  PHM_UNDERSIZE_RATIO,
  formatBmi,
  formatBsa,
  formatGrams,
  type MatchResult,
  type PhmBreakdown,
} from "@/lib/phm"
import { shareResult } from "@/lib/share"
import { describeDifference, ratioText, scalePercent, verdictFor } from "@/lib/verdict"

const ROLE_NAMES: Record<Role, string> = { recipient: "Recipient", donor: "Donor" }

export function MatchBoard() {
  const [board, dispatch] = useReducer(boardReducer, undefined, () => createBoard())
  const [beforeClear, setBeforeClear] = useState<Board | null>(null)
  const [page, setPage] = useState<"calculator" | "guide">("calculator")
  const [sharing, setSharing] = useState(false)
  const shellRef = useRef<HTMLDivElement>(null)
  const countdown = useContext(TrialCountdownContext)

  const match = matchOf(board)
  const recipientAge = personOf(board, "recipient").ageYears

  const send: Dispatch<Action> = (action) => {
    if (action.type !== "activate") setBeforeClear(null)
    dispatch(action)
  }

  function clear(action: Action) {
    setBeforeClear(board)
    dispatch(action)
  }

  // iPad keyboards: digits, Delete and Return work without tapping the pad.
  useEffect(() => {
    if (page !== "calculator") return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (event.target instanceof HTMLInputElement) return
      if (document.querySelector("dialog[open]")) return
      // The purchase screen covers the calculator; keys must not reach it.
      if (shellRef.current?.closest("[aria-hidden='true']")) return
      if (/^[0-9.]$/.test(event.key)) dispatch({ type: "digit", digit: event.key })
      else if (event.key === "Backspace") dispatch({ type: "backspace" })
      else if (event.key === "Enter" && !(event.target instanceof HTMLButtonElement)) {
        dispatch({ type: "next" })
      } else return
      setBeforeClear(null)
      event.preventDefault()
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [page])

  async function handleShare() {
    if (!shellRef.current || sharing) return
    // The picture shows the details, so close the number pad first.
    flushSync(() => {
      setSharing(true)
      dispatch({ type: "activate", cell: null })
    })
    try {
      await shareResult(shellRef.current)
    } finally {
      setSharing(false)
    }
  }

  if (page === "guide") {
    return (
      <div className="phone-shell guide-page">
        <header className="phone-header area-header">
          <Breadcrumbs
            trail={[
              { label: "Calculator", onSelect: () => setPage("calculator") },
              { label: "Guide" },
            ]}
          />
        </header>
        <main className="min-h-0 overflow-y-auto overscroll-y-contain pb-6">
          <GuideContent />
        </main>
      </div>
    )
  }

  return (
    <ExplainProvider onOpenGuide={() => setPage("guide")}>
      <div ref={shellRef} className="phone-shell">
        <header className="phone-header area-header">
          <div>
            <h1 className="font-heading text-[1.4rem] leading-tight">DonorMan</h1>
            {countdown && (
              <p className="text-[0.75rem] font-semibold text-muted" data-share-hide>
                {countdown}
              </p>
            )}
          </div>
          <div className="flex items-center" data-share-hide>
            <button
              type="button"
              aria-label="Guide: what everything means"
              onClick={() => setPage("guide")}
              className="icon-button"
            >
              <HelpIcon />
            </button>
            <button
              type="button"
              aria-label="Share result"
              disabled={!match || sharing}
              onClick={handleShare}
              className="icon-button -mr-2"
            >
              <ShareIcon />
            </button>
          </div>
        </header>

        <Answer
          match={match}
          needed={stillNeeded(board)}
          pediatric={recipientAge !== null && recipientAge < 18}
        />

        <main className="area-people">
          <PersonRow board={board} role="recipient" send={send} />
          <PersonRow board={board} role="donor" send={send} />
        </main>

        {board.active ? (
          <EntryPad
            board={board}
            cell={board.active}
            dispatch={send}
            onUndo={beforeClear && (() => send({ type: "restore", board: beforeClear }))}
          />
        ) : (
          match && (
            <Details
              match={match}
              weightRatio={weightRatio(board)}
              onNewDonor={() => clear({ type: "new-donor" })}
              onStartOver={() => clear({ type: "start-over" })}
            />
          )
        )}
      </div>
    </ExplainProvider>
  )
}

/* ── The answer ────────────────────────────────────────────────────────── */

function Answer({
  match,
  needed,
  pediatric,
}: {
  match: MatchResult | null
  needed: string | null
  pediatric: boolean
}) {
  const verdict = match ? verdictFor(match.phmRatio) : null
  return (
    <section className="area-answer" data-tone={verdict?.tone} aria-live="polite" aria-atomic="true">
      <div className="answer-top">
        <p className="answer-number">{match ? ratioText(match.phmRatio) : "–"}</p>
        {verdict ? (
          <div className="min-w-0">
            {verdict.tone !== "good" && (
              <p className="flex items-center gap-1 text-[0.85rem] font-bold uppercase tracking-wide text-caution">
                <CautionIcon />
                Caution
              </p>
            )}
            <p
              className={cn(
                "text-[1.45rem] font-bold leading-[1.15]",
                verdict.tone === "good" ? "text-good" : "text-caution"
              )}
            >
              {verdict.title}
            </p>
          </div>
        ) : (
          <p className="text-[1.1rem] leading-snug">{needed}</p>
        )}
      </div>
      <div className="answer-line">
        <p className="font-bold">
          <Term id="phm-ratio">PHM ratio</Term>
        </p>
        {match && <p>{describeDifference(match.phmPercentDifference)}</p>}
      </div>

      <div className="scale" aria-hidden="true">
        <div className="scale-track">
          <span className="scale-caution" style={{ width: `${scalePercent(PHM_UNDERSIZE_RATIO)}%` }} />
          <span className="scale-good" />
          <span
            className="scale-caution"
            style={{ width: `${100 - scalePercent(PHM_OVERSIZE_RATIO)}%` }}
          />
          {match && (
            <span className="scale-marker" style={{ left: `${scalePercent(match.phmRatio)}%` }} />
          )}
        </div>
        <div className="scale-labels">
          <span className="left-0">Undersized</span>
          <span className="scale-tick" style={{ left: `${scalePercent(PHM_UNDERSIZE_RATIO)}%` }}>
            {PHM_UNDERSIZE_RATIO.toFixed(2)}
          </span>
          <span className="scale-tick" style={{ left: `${scalePercent(PHM_OVERSIZE_RATIO)}%` }}>
            {PHM_OVERSIZE_RATIO.toFixed(2)}
          </span>
          <span className="right-0">Oversized</span>
        </div>
      </div>

      {pediatric && (
        <p role="status" className="mt-2 text-center text-[0.9rem] font-bold text-caution">
          Not validated for pediatric recipients
        </p>
      )}
    </section>
  )
}

/* ── Recipient and donor ───────────────────────────────────────────────── */

function PersonRow({
  board,
  role,
  send,
}: {
  board: Board
  role: Role
  send: Dispatch<Action>
}) {
  const side = board[role]
  const person = personOf(board, role)
  const other = personOf(board, role === "recipient" ? "donor" : "recipient")
  const several = side.slots.length > 1
  const canCompare = side.slots.length < SLOT_LETTERS.length && missingFields(person).length === 0
  const swipe = useRef<{ x: number; y: number; moved: boolean } | null>(null)

  function endSwipe(event: PointerEvent) {
    const start = swipe.current
    if (!start || !several) return
    const dx = event.clientX - start.x
    if (Math.abs(dx) < 42 || Math.abs(dx) < Math.abs(event.clientY - start.y)) return
    start.moved = true
    send({ type: "select-slot", role, index: side.index + (dx < 0 ? 1 : -1) })
  }

  return (
    <section aria-label={ROLE_NAMES[role]} data-role={role} className="person">
      <div className="person-head">
        <h2 className="person-name">{ROLE_NAMES[role]}</h2>
        {several &&
          side.slots.map((slot, i) => {
            const ratio =
              role === "recipient" ? matchPeople(slot, other) : matchPeople(other, slot)
            return (
              <button
                key={SLOT_LETTERS[i]}
                type="button"
                aria-pressed={i === side.index}
                aria-label={`${ROLE_NAMES[role]} ${SLOT_LETTERS[i]}${
                  ratio ? `, PHM ratio ${ratioText(ratio.phmRatio)}` : ""
                }`}
                onClick={() => send({ type: "select-slot", role, index: i })}
                className="slot"
              >
                {SLOT_LETTERS[i]}
                {ratio && <span className="font-semibold">{ratioText(ratio.phmRatio)}</span>}
              </button>
            )
          })}
        {canCompare && (
          <button
            type="button"
            data-share-hide
            aria-label={`Compare another ${role}`}
            onClick={() => send({ type: "add-slot", role })}
            className="quiet-button"
          >
            {several ? "+" : "+ Compare"}
          </button>
        )}
        {(person.label !== "" || missingFields(person).length === 0) && (
          <input
            type="text"
            data-label-input
            enterKeyHint="done"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            maxLength={LABEL_MAX_LENGTH}
            placeholder={several ? "Label" : "Add label"}
            aria-label={`Label for ${role}`}
            value={person.label}
            onChange={(event) => send({ type: "label", role, label: event.target.value })}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur()
            }}
            className="label-input"
          />
        )}
      </div>
      <div
        className="grid touch-pan-y grid-cols-4 gap-1.5"
        onPointerDown={(event) => {
          swipe.current = { x: event.clientX, y: event.clientY, moved: false }
        }}
        onPointerUp={endSwipe}
        onClickCapture={(event) => {
          if (swipe.current?.moved) event.stopPropagation()
          swipe.current = null
        }}
      >
        {FIELDS.map((field) => (
          <ValueCell key={field} board={board} role={role} field={field} send={send} />
        ))}
      </div>
    </section>
  )
}

function ValueCell({
  board,
  role,
  field,
  send,
}: {
  board: Board
  role: Role
  field: Field
  send: Dispatch<Action>
}) {
  const person = personOf(board, role)
  const active = board.active?.role === role && board.active.field === field
  const typed = active ? board.draft.text : null
  const value = typed === null ? storedText(person, field) : formatDraft(person, field, typed)
  const partial =
    active && field === "height" && person.heightM === null && typed === null
      ? partialHeight(board)
      : null
  const echo = echoValue(person, field)
  const [shown, unit] = (partial ?? value ?? "–").split(" ")

  return (
    <button
      type="button"
      aria-label={`${ROLE_NAMES[role]} ${field}: ${
        hasValue(person, field) ? storedText(person, field) : "not entered"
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

function storedText(person: Person, field: Field) {
  if (field === "sex") {
    return person.sex === null ? null : person.sex === "female" ? "Female" : "Male"
  }
  if (field === "age") return person.ageYears === null ? null : String(person.ageYears)
  if (field === "height") {
    return person.heightM === null ? null : formatHeight(person.heightM, person.heightUnit)
  }
  return person.weightKg === null ? null : formatWeight(person.weightKg, person.weightUnit)
}

function partialHeight({ draft }: Board) {
  if (draft.feet === null && draft.inches === null) return null
  return `${draft.feet ?? "–"}′${draft.inches ?? "–"}″`
}

/* ── The numbers behind the answer ─────────────────────────────────────── */

function Details({
  match: { recipient, donor },
  weightRatio,
  onNewDonor,
  onStartOver,
}: {
  match: MatchResult
  weightRatio: string
  onNewDonor: () => void
  onStartOver: () => void
}) {
  const rows: { term: TermId; name: string; show: (p: PhmBreakdown) => string }[] = [
    {
      term: "heart-mass",
      name: "Predicted heart mass",
      show: (p) => formatGrams(p.predictedHeartMassG),
    },
    {
      term: "ventricles",
      name: "LV / RV",
      show: (p) =>
        `${p.leftVentricularMassG.toFixed(0)} / ${formatGrams(p.rightVentricularMassG)}`,
    },
    { term: "bmi", name: "BMI", show: (p) => formatBmi(p.bmi) },
    { term: "bsa", name: "BSA", show: (p) => formatBsa(p.bsaM2) },
  ]

  return (
    <section className="area-panel area-details" aria-label="Details">
      <table className="details-table">
        <thead>
          <tr>
            <td />
            <th scope="col" className="text-recipient">
              Recipient
            </th>
            <th scope="col" className="text-donor">
              Donor
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ term, name, show }, i) => (
            <tr key={term} className={i === 0 ? "font-bold" : undefined}>
              <th scope="row">
                <Term id={term}>{name}</Term>
              </th>
              <td>{show(recipient)}</td>
              <td>{show(donor)}</td>
            </tr>
          ))}
          <tr>
            <th scope="row" colSpan={2}>
              <Term id="weight-ratio">Donor ÷ recipient weight</Term>
            </th>
            <td>{weightRatio}</td>
          </tr>
        </tbody>
      </table>
      <div className="details-actions" data-share-hide>
        <button type="button" onClick={onNewDonor} className="action-button">
          New donor
          <span className="action-note">Keep this recipient</span>
        </button>
        <button type="button" onClick={onStartOver} className="action-button action-quiet">
          Start over
          <span className="action-note">Clear everything</span>
        </button>
      </div>
    </section>
  )
}

function weightRatio(board: Board) {
  const recipient = personOf(board, "recipient").weightKg
  const donor = personOf(board, "donor").weightKg
  return recipient && donor ? `${((donor / recipient) * 100).toFixed(0)}%` : "–"
}

/* ── Icons ─────────────────────────────────────────────────────────────── */

const iconProps = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const

function ShareIcon() {
  return (
    <svg {...iconProps} strokeWidth={2.2} className="size-6">
      <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
      <polyline points="16 6 12 2 8 6" />
      <line x1="12" y1="2" x2="12" y2="15" />
    </svg>
  )
}

function HelpIcon() {
  return (
    <svg {...iconProps} strokeWidth={2.2} className="size-[1.65rem]">
      <circle cx="12" cy="12" r="9.5" />
      <path d="M9.3 9.2a2.8 2.8 0 0 1 5.4.9c0 1.9-2.7 2.3-2.7 4" />
      <path d="M12 17.4v.01" />
    </svg>
  )
}

function CautionIcon() {
  return (
    <svg {...iconProps} strokeWidth={2.4} className="size-4">
      <path d="M12 3.5 2.5 20h19z" />
      <path d="M12 10v4.5" />
      <path d="M12 17.2v.01" />
    </svg>
  )
}
