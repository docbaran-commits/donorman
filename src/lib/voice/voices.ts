/** Which of the phone's own voices DonorMan can speak with. */

/** A voice that is on the phone. `quality`: 1 standard, 2 enhanced, 3 premium. */
export type PhoneVoice = { id: string; name: string; language: string; quality: number }

export type VoiceChoice = {
  /** null = no voice: the questions are only shown. */
  id: string | null
  /** "Australian" */
  accent: string
  /** "Karen" */
  name: string
  /** Apple's own word for its smoother versions, which people download themselves. */
  grade?: "Enhanced" | "Premium"
}

const ACCENTS: [language: string, accent: string][] = [
  ["en-US", "American"],
  ["en-GB", "British"],
  ["en-AU", "Australian"],
  ["en-IE", "Irish"],
  ["en-GB-u-sd-gbsct", "Scottish"],
  ["en-IN", "Indian"],
  ["en-ZA", "South African"],
  ["en-CA", "Canadian"],
  ["en-NZ", "New Zealand"],
]

export const SILENT: VoiceChoice = { id: null, accent: "Silent", name: "Questions on the screen only" }

const gradeOf = ({ quality }: PhoneVoice) =>
  quality === 3 ? "Premium" : quality === 2 ? "Enhanced" : undefined

/** A phone can have the same standard voice twice. The "super compact" one sounds worse. */
const rankOf = ({ id, quality }: PhoneVoice) => (id.includes(".super-compact.") ? quality - 0.5 : quality)

/** One entry per accent and name, the smoothest on this phone, familiar accents first. */
export function voiceChoices(voices: PhoneVoice[]): VoiceChoice[] {
  const best = new Map<string, { choice: VoiceChoice; order: number; rank: number }>()
  for (const voice of voices) {
    const order = ACCENTS.findIndex(([language]) => language === voice.language)
    if (order < 0) continue
    // "Ava (Premium)" and "Ava" are the same person.
    const name = voice.name.replace(/\s*\(.*\)$/, "")
    const accent = ACCENTS[order][1]
    const key = `${accent}:${name}`
    const rank = rankOf(voice)
    if ((best.get(key)?.rank ?? 0) >= rank) continue
    best.set(key, { order, rank, choice: { id: voice.id, accent, name, grade: gradeOf(voice) } })
  }
  return [...best.values()]
    .sort(
      (a, b) => a.order - b.order || b.rank - a.rank || a.choice.name.localeCompare(b.choice.name)
    )
    .map(({ choice }) => choice)
}

/** The voice picked before, or else one that sounds like the phone's own language. */
export function chosenVoice(
  voices: PhoneVoice[],
  saved: string | null,
  language: string
): VoiceChoice {
  if (saved === SILENT_KEY) return SILENT
  const choices = voiceChoices(voices)
  const same = choices.find(({ id }) => id === saved)
  if (same) return same
  // "com.apple.voice.compact.en-AU.Karen": Karen may be here in a smoother version by now,
  // or that version may have been deleted.
  const [, savedLanguage = language, savedName] =
    /\.(en-[\w-]+)\.([^.]+)$/.exec(saved ?? "") ?? []
  const accent = ACCENTS.find(([code]) => code === savedLanguage)?.[1]
  const sameAccent = choices.filter((choice) => choice.accent === accent)
  return (
    sameAccent.find(({ name }) => name === savedName) ??
    sameAccent[0] ??
    choices.find((choice) => choice.accent === "American") ??
    choices[0] ??
    SILENT
  )
}

const STORAGE_KEY = "donorman.voice"
const SILENT_KEY = "silent"

export function savedVoice(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

export function saveVoice({ id }: VoiceChoice) {
  try {
    localStorage.setItem(STORAGE_KEY, id ?? SILENT_KEY)
  } catch {
    // Private browsing: the choice lasts until the app closes.
  }
}
