"use client"

import { useCallback, useEffect, useReducer, useRef, useState, type Dispatch } from "react"

import { Answer } from "@/components/answer"
import { Details } from "@/components/details"
import { EntryPad } from "@/components/entry-pad"
import { Breadcrumbs, ExplainProvider, GuideContent } from "@/components/guide"
import { HelpIcon, MicIcon, ShareIcon } from "@/components/icons"
import { PersonRow } from "@/components/person-row"
import { PrivacyPolicy } from "@/components/privacy-policy"
import { ShareSheet } from "@/components/share-sheet"
import { StartPanel } from "@/components/start-panel"
import { VoicePanel, VoiceStrip } from "@/components/voice-panel"
import { VoiceSheet } from "@/components/voice-sheet"
import {
  boardReducer,
  createBoard,
  isEmptyBoard,
  isNewcomer,
  matchOf,
  nextMissing,
  personOf,
  rolesInOrder,
  selectPerson,
  stillNeeded,
  usedSlots,
  SLOT_LETTERS,
  type Action,
  type Board,
  type Field,
  type Role,
} from "@/lib/board"
import { drawPicture, hasNames } from "@/lib/picture"
import { sharePicture } from "@/lib/share"
import { screenFor } from "@/lib/voice/assistant"
import { assistant } from "@/lib/voice/iphone"
import type { Talk } from "@/lib/voice/talk"
import { everyone } from "@/lib/voice/understand"
import { useAssistant } from "@/lib/voice/use-assistant"
import { statusText } from "@/licensing/policy"
import {
  LicenseGate,
  LicenseSettings,
  TrialReminder,
  useCountdown,
  useLicense,
  useWorkInProgress,
} from "@/licensing/react"

/** What "undo" goes back to after starting over. */
type Before = { board: Board; talk: Talk | null }

export function MatchBoard() {
  const [board, dispatch] = useReducer(boardReducer, undefined, () => createBoard())
  const [beforeClear, setBeforeClear] = useState<Before | null>(null)
  const [page, setPage] = useState<"calculator" | "guide" | "privacy" | "license">("calculator")
  const [choosingVoice, setChoosingVoice] = useState(false)
  const [choosingPicture, setChoosingPicture] = useState(false)
  const shellRef = useRef<HTMLDivElement>(null)
  const countdown = useCountdown()
  const license = useLicense()
  /** The license screen covers the calculator. */
  const covered = license !== null && !license.open

  const onBoard = useCallback((next: Board) => {
    setBeforeClear(null)
    dispatch({ type: "restore", board: next })
  }, [])
  const choosePicture = useCallback(() => setChoosingPicture(true), [])
  const { session, support, voices, voice, setVoice } = useAssistant(board, onBoard, choosePicture)
  const { talk, phase } = session

  // A trial that ends in the middle of a case lets that case be finished.
  useWorkInProgress(!isEmptyBoard(board) || board.active !== null)
  useEffect(() => {
    if (covered) void assistant.pause()
  }, [covered])

  // What was said gives no PHM until someone has said that it is right.
  const unchecked = talk?.unchecked ?? false
  const match = unchecked ? null : matchOf(board)
  const recipientAge = personOf(board, "recipient").ageYears
  const screen = screenFor(board, session)
  const anythingHeard = talk !== null && everyone(talk.people).length > 0
  /** Someone new is described out loud in a conversation, and typed otherwise. */
  const byVoice = phase !== "off" && session.trouble === null

  const send: Dispatch<Action> = (action) => {
    // Looking around keeps the undo. Entering something new gives it up.
    if (action.type !== "activate" && action.type !== "select") setBeforeClear(null)
    dispatch(action)
  }

  function clear(role: Role) {
    setBeforeClear({ board, talk: null })
    dispatch({ type: "clear", role })
  }

  function startOver() {
    // In a conversation it is the same as saying it, so DonorMan carries on with a new case.
    if (talk && phase !== "resting") return void assistant.say("start over")
    setBeforeClear({ board, talk })
    void assistant.stop()
    dispatch({ type: "start-over" })
  }

  const undo =
    beforeClear &&
    (() => {
      send({ type: "restore", board: beforeClear.board })
      if (beforeClear.talk) assistant.recall(beforeClear.talk)
    })

  /** Start talking, or carry on, with whatever has been entered. */
  function say() {
    const settled = boardReducer(board, { type: "activate", cell: null })
    const added = board.active && isNewcomer(settled, board.active.role) ? board.active.role : undefined
    setBeforeClear(null)
    dispatch({ type: "restore", board: settled })
    void assistant.start(settled, added)
  }

  function add(role: Role) {
    if (!byVoice) return send({ type: "add", role })
    setBeforeClear(null)
    void assistant.add(board, role)
  }

  /** From talking to typing: this value, or else whatever DonorMan is asking for. */
  function typeInstead(cell?: { role: Role; slot: number; field: Field }) {
    void assistant.pause()
    const { talk: latest } = assistant.getSession()
    // Nothing was said yet, so they would rather type everything.
    if (!latest || everyone(latest.people).length === 0) void assistant.stop()

    const asked = latest?.asked
    const role = cell?.role ?? asked?.who.role
    if (role) {
      dispatch(selectPerson(role, cell?.slot ?? asked?.who.slot ?? 0))
      dispatch({ type: "activate", cell: { role, field: cell?.field ?? asked?.fields[0] ?? "sex" } })
      return
    }
    const now = latest?.people.board ?? board
    const [first] = rolesInOrder(now)
    dispatch({ type: "activate", cell: nextMissing(now, null) ?? { role: first, field: "sex" } })
  }

  function openGuide() {
    void assistant.pause()
    setPage("guide")
  }

  function openLicense() {
    void assistant.pause()
    license?.manager.clearNotice()
    setPage("license")
  }

  function openVoices() {
    void assistant.pause()
    setChoosingVoice(true)
  }

  // iPad keyboards: digits, Delete and Return work without tapping the pad.
  useEffect(() => {
    if (page !== "calculator") return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (event.target instanceof HTMLInputElement) return
      if (document.querySelector("dialog[open]")) return
      // The license screen covers the calculator; keys must not reach it.
      if (shellRef.current?.inert) return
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

  /** Straight to the phone's share sheet, unless there are names to think about. */
  async function share() {
    void assistant.rest()
    if (hasNames(board)) return choosePicture()
    try {
      await sharePicture(await drawPicture(board, true))
    } catch {
      choosePicture()
    }
  }

  const gate = (
    <LicenseGate
      existing={
        matchOf(board) && {
          label: "See or send the results you already have",
          onOpen: choosePicture,
        }
      }
    />
  )
  const pictures = choosingPicture && (
    <ShareSheet board={board} onClose={() => setChoosingPicture(false)} />
  )

  if (page !== "calculator") {
    const calculator = { label: "Calculator", onSelect: () => setPage("calculator") }
    const here = { guide: "Guide", privacy: "Privacy policy", license: "License & Access" }[page]
    return (
      <>
        <div className="phone-shell guide-page" inert={covered}>
          <header className="phone-header area-header">
            <Breadcrumbs
              trail={
                page === "guide"
                  ? [calculator, { label: here }]
                  : [
                      calculator,
                      { label: "Guide", onSelect: () => setPage("guide") },
                      { label: here },
                    ]
              }
            />
          </header>
          <main key={page} className="min-h-0 overflow-y-auto overscroll-y-contain pb-6">
            {page === "guide" ? (
              <GuideContent
                onPrivacy={() => setPage("privacy")}
                license={license && { status: statusText(license.license), onOpen: openLicense }}
              />
            ) : page === "privacy" ? (
              <PrivacyPolicy />
            ) : (
              <div className="mx-auto max-w-xl space-y-3">
                <h1 className="text-[1.35rem] font-bold">License &amp; Access</h1>
                <LicenseSettings />
              </div>
            )}
          </main>
        </div>
        {gate}
        {pictures}
      </>
    )
  }

  return (
    <ExplainProvider onOpenGuide={openGuide}>
      <div ref={shellRef} className="phone-shell" data-screen={screen} inert={covered}>
        <header className="phone-header area-header">
          <div>
            <h1 className="font-heading text-[1.4rem] leading-tight">DonorMan</h1>
            {countdown && (
              <button
                type="button"
                onClick={openLicense}
                className="countdown text-[0.75rem] font-semibold text-muted"
              >
                {countdown}
              </button>
            )}
          </div>
          <div className="flex items-center">
            {(screen === "talk" ? anythingHeard : screen === "type" && !match) && (
              <button type="button" onClick={startOver} className="quiet-button">
                Start over
              </button>
            )}
            {support === "yes" && (screen === "type" || (screen === "results" && phase === "off")) && (
              <button type="button" aria-label="Talk to DonorMan" onClick={say} className="icon-button">
                <MicIcon className="size-[1.65rem]" />
              </button>
            )}
            <button
              type="button"
              aria-label="Guide: what everything means"
              onClick={openGuide}
              className="icon-button"
            >
              <HelpIcon className="size-[1.65rem]" />
            </button>
            {match && screen !== "talk" && (
              <button
                type="button"
                aria-label="Send the results"
                onClick={share}
                className="icon-button -mr-2"
              >
                <ShareIcon className="size-6" />
              </button>
            )}
          </div>
        </header>

        {screen === "talk" ? (
          <VoicePanel
            board={board}
            session={session}
            voice={voice}
            onEdit={(role, slot, field) => typeInstead({ role, slot, field })}
            onType={() => typeInstead()}
            onVoice={openVoices}
          />
        ) : screen === "start" ? (
          <StartPanel
            canTalk={support === "yes"}
            note={support === "update" ? "To talk to DonorMan, update to iOS 26 or later." : null}
            onSay={say}
            onType={(first) => send({ type: "begin", first })}
            onUndo={undo}
            // Only here, between two cases, and never next to a number or a question.
            reminder={<TrialReminder />}
          />
        ) : (
          <>
            <Answer
              match={match}
              needed={stillNeeded(board) ?? (unchecked ? "Check the values, then tap Done." : null)}
              pediatric={recipientAge !== null && recipientAge < 18}
            />

            <main
              className="area-people"
              onFocus={({ target }) => {
                // Typing a name: the keyboard and the microphone don't go together.
                if (target instanceof HTMLInputElement) void assistant.rest()
              }}
            >
              {rolesInOrder(board).map((role) => (
                <PersonRow
                  key={role}
                  board={board}
                  role={role}
                  send={send}
                  onAdd={screen === "results" && byVoice ? add : null}
                />
              ))}
            </main>

            {board.active ? (
              <EntryPad
                board={board}
                cell={board.active}
                dispatch={send}
                onClear={() => board.active && clear(board.active.role)}
                onUndo={undo}
              />
            ) : (
              match && (
                <Details board={board} match={match} send={send}>
                  <div className="details-actions">
                    {(["donor", "recipient"] as const).map((role) => (
                      <button
                        key={role}
                        type="button"
                        disabled={usedSlots(board, role).length === SLOT_LETTERS.length}
                        onClick={() => add(role)}
                        className="action-button"
                      >
                        + {role === "donor" ? "Donor" : "Recipient"}
                      </button>
                    ))}
                    <button type="button" onClick={startOver} className="action-button action-quiet">
                      Start over
                    </button>
                  </div>
                  {phase !== "off" && (
                    <VoiceStrip board={board} session={session} voice={voice} onVoice={openVoices} />
                  )}
                </Details>
              )
            )}
          </>
        )}
      </div>
      <VoiceSheet
        open={choosingVoice}
        voices={voices}
        voice={voice}
        onChoose={setVoice}
        onClose={() => {
          setChoosingVoice(false)
          if (phase === "resting") void assistant.start(board)
        }}
      />
      {gate}
      {pictures}
    </ExplainProvider>
  )
}
