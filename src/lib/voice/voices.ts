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

/** One entry per accent and name, in the best quality on this phone, familiar accents first. */
export function voiceChoices(voices: PhoneVoice[]): VoiceChoice[] {
  const best = new Map<string, PhoneVoice & { choice: VoiceChoice; order: number }>()
  for (const voice of voices) {
    const order = ACCENTS.findIndex(([language]) => language === voice.language)
    if (order < 0) continue
    // "Ava (Premium)" and "Ava" are the same person.
    const name = voice.name.replace(/\s*\(.*\)$/, "")
    const accent = ACCENTS[order][1]
    const key = `${accent}:${name}`
    if ((best.get(key)?.quality ?? 0) >= voice.quality) continue
    best.set(key, { ...voice, order, choice: { id: voice.id, accent, name } })
  }
  return [...best.values()]
    .sort((a, b) => a.order - b.order || b.quality - a.quality || a.name.localeCompare(b.name))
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
  // A better version of the same voice may have replaced the one that was saved.
  const savedVoice = voices.find(({ id }) => id === saved)
  const [accent] = ACCENTS.flatMap(([code, name]) =>
    code === (savedVoice?.language ?? language) ? [name] : []
  )
  return (
    choices.find((choice) => choice.accent === accent) ??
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
