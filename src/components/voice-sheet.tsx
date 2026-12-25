"use client"

import { CheckIcon } from "@/components/icons"
import { Sheet } from "@/components/sheet"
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
  return (
    <Sheet open={open} title="How should DonorMan sound?" onClose={onClose}>
      <div role="radiogroup" aria-label="Voice" className="voice-list">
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
              <span className="text-[0.9375rem] opacity-80">
                {choice.name}
                {choice.grade && ` · ${choice.grade}`}
              </span>
              {chosen && <CheckIcon className="ml-auto size-6" />}
            </button>
          )
        })}
      </div>
      {voice?.grade !== "Premium" && (
        <p className="mt-4 text-[0.9375rem] leading-snug text-muted">
          <strong>Want a smoother voice?</strong> Apple has better ones, for free. In the Settings
          app, tap Accessibility, Read &amp; Speak, Voices, then English. Download one marked
          Enhanced or Premium, and it shows up here.
        </p>
      )}
    </Sheet>
  )
}
