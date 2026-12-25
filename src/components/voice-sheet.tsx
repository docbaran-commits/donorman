"use client"

import { useEffect, useRef } from "react"

import { CheckIcon } from "@/components/icons"
import { playSample } from "@/lib/voice/iphone"
import { SILENT, type VoiceChoice } from "@/lib/voice/voices"

/** Choosing how DonorMan sounds. Tapping a voice plays it. */
export function VoiceSheet({
  open,
  voices,
  voice,
  onChoose,
  onClose,
}: {
  open: boolean
  voices: VoiceChoice[]
  voice: VoiceChoice | null
  onChoose: (voice: VoiceChoice) => void
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      className="explain-sheet"
      aria-labelledby="voice-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <h2 id="voice-title" className="text-[1.35rem] font-bold leading-tight">
          How should DonorMan sound?
        </h2>
        <div role="radiogroup" aria-labelledby="voice-title" className="mt-3 grid gap-1.5">
          {[...voices, SILENT].map((choice) => {
            const chosen = choice.id === voice?.id
            return (
              <button
                key={choice.id ?? "silent"}
                type="button"
                role="radio"
                aria-checked={chosen}
                onClick={() => {
                  onChoose(choice)
                  void playSample(choice)
                }}
                className="voice-choice"
              >
                <span className="font-bold">{choice.accent}</span>
                <span className="text-[0.9375rem] opacity-80">{choice.name}</span>
                {chosen && <CheckIcon className="ml-auto size-6" />}
              </button>
            )
          })}
        </div>
        <button type="button" onClick={onClose} className="action-button mt-4 w-full">
          Done
        </button>
      </div>
    </dialog>
  )
}
