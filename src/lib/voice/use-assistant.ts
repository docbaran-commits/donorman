"use client"

import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from "react"

import type { Board } from "../board"
import { OFF } from "./assistant"
import { assistant, chooseVoice, connectVoice, voiceStatus } from "./iphone"
import { voiceChoices, type VoiceChoice } from "./voices"

type Status = Awaited<ReturnType<typeof voiceStatus>>

/**
 * The conversation, next to the calculator. The board belongs to the calculator:
 * the conversation is told about every change, and hands its own back.
 */
export function useAssistant(board: Board, onBoard: (board: Board) => void, onShare: () => void) {
  const session = useSyncExternalStore(assistant.subscribe, assistant.getSession, () => OFF)
  const [status, setStatus] = useState<Status | null>(null)

  useEffect(() => {
    let open = true
    const look = () =>
      void voiceStatus().then(
        (next) => {
          if (open) setStatus(next)
        },
        () => {}
      )
    // Someone may come back from Settings with a smoother voice.
    const onReturn = () => {
      if (!document.hidden) look()
    }
    look()
    const disconnect = connectVoice(look)
    document.addEventListener("visibilitychange", onReturn)
    return () => {
      open = false
      document.removeEventListener("visibilitychange", onReturn)
      disconnect()
    }
  }, [])

  useLayoutEffect(() => assistant.follow(onBoard, onShare), [onBoard, onShare])
  // Before anything else can be heard, so a spoken value never meets an old board.
  useLayoutEffect(() => assistant.adopt(board), [board])

  // Typing needs quiet.
  const typing = board.active !== null
  useEffect(() => {
    if (typing) void assistant.rest()
  }, [typing])

  return {
    session,
    support: status?.support ?? "no",
    voices: voiceChoices(status?.voices ?? []),
    voice: status?.voice ?? null,
    setVoice(voice: VoiceChoice) {
      chooseVoice(voice)
      setStatus((old) => old && { ...old, voice })
    },
  }
}
