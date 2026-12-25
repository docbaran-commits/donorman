"use client"

import { useContext, useEffect, useReducer, useRef, useState, type Dispatch } from "react"
import { flushSync } from "react-dom"

import { Answer } from "@/components/answer"
import { Details } from "@/components/details"
import { EntryPad } from "@/components/entry-pad"
import { Breadcrumbs, ExplainProvider, GuideContent } from "@/components/guide"
import { HelpIcon, ShareIcon } from "@/components/icons"
import { PersonRow } from "@/components/person-row"
import { TrialCountdownContext } from "@/components/purchase-gate"
import { StartPanel } from "@/components/start-panel"
import {
  boardReducer,
  createBoard,
  matchOf,
  personOf,
  rolesInOrder,
  stillNeeded,
  usedSlots,
  SLOT_LETTERS,
  type Action,
  type Board,
} from "@/lib/board"
import { shareResult } from "@/lib/share"

export function MatchBoard() {
  const [board, dispatch] = useReducer(boardReducer, undefined, () => createBoard())
  const [beforeClear, setBeforeClear] = useState<Board | null>(null)
  const [page, setPage] = useState<"calculator" | "guide">("calculator")
  const [sharing, setSharing] = useState(false)
  const shellRef = useRef<HTMLDivElement>(null)
  const countdown = useContext(TrialCountdownContext)

  const match = matchOf(board)
  const starting = !board.active && !match
  const recipientAge = personOf(board, "recipient").ageYears

  const send: Dispatch<Action> = (action) => {
    // Looking around keeps the undo. Entering something new gives it up.
    if (action.type !== "activate" && action.type !== "select") setBeforeClear(null)
    dispatch(action)
  }

  function clear(action: Action) {
    setBeforeClear(board)
    dispatch(action)
  }

  const undo = beforeClear && (() => send({ type: "restore", board: beforeClear }))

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
            {!starting && !match && (
              <button
                type="button"
                onClick={() => clear({ type: "start-over" })}
                className="quiet-button"
              >
                Start over
              </button>
            )}
            <button
              type="button"
              aria-label="Guide: what everything means"
              onClick={() => setPage("guide")}
              className="icon-button"
            >
              <HelpIcon className="size-[1.65rem]" />
            </button>
            {match && (
              <button
                type="button"
                aria-label="Share result"
                disabled={sharing}
                onClick={handleShare}
                className="icon-button -mr-2"
              >
                <ShareIcon className="size-6" />
              </button>
            )}
          </div>
        </header>

        {starting ? (
          <StartPanel
            canTalk={false}
            note={null}
            onSay={() => {}}
            onType={(first) => send({ type: "begin", first })}
            onUndo={undo}
          />
        ) : (
          <>
            <Answer
              match={match}
              needed={stillNeeded(board)}
              pediatric={recipientAge !== null && recipientAge < 18}
            />

            <main className="area-people">
              {rolesInOrder(board).map((role) => (
                <PersonRow key={role} board={board} role={role} send={send} />
              ))}
            </main>

            {board.active ? (
              <EntryPad
                board={board}
                cell={board.active}
                dispatch={send}
                onClear={() => board.active && clear({ type: "clear", role: board.active.role })}
                onUndo={undo}
              />
            ) : (
              match && (
                <Details board={board} match={match} send={send}>
                  <div className="details-actions" data-share-hide>
                    {(["donor", "recipient"] as const).map((role) => (
                      <button
                        key={role}
                        type="button"
                        disabled={usedSlots(board, role).length === SLOT_LETTERS.length}
                        onClick={() => send({ type: "add", role })}
                        className="action-button"
                      >
                        + {role === "donor" ? "Donor" : "Recipient"}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => clear({ type: "start-over" })}
                      className="action-button action-quiet"
                    >
                      Start over
                    </button>
                  </div>
                </Details>
              )
            )}
          </>
        )}
      </div>
    </ExplainProvider>
  )
}
