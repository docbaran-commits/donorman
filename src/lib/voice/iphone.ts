/**
 * The iPhone's own ears and voice. Speech is turned into text on the phone by
 * Apple's on-device recognizer, so neither the sound nor the words leave it.
 */
import { Capacitor, registerPlugin } from "@capacitor/core"

import { Assistant, PhoneError, type Hearing, type Phone, type Trouble } from "./assistant"
import { forVoice } from "./phrases"
import { chosenVoice, saveVoice, savedVoice, type PhoneVoice, type VoiceChoice } from "./voices"

type VoiceStatus = {
  /** "update" when this iPhone only needs a newer iOS. */
  support: "yes" | "update" | "no"
  voices: PhoneVoice[]
  /** The phone's own language, such as "en-GB". */
  language: string
}

type DonorVoicePlugin = {
  getStatus(): Promise<VoiceStatus>
  prepare(): Promise<void>
  listen(options: { turn: number; words: string[] }): Promise<void>
  finish(): Promise<{ text: string }>
  cancel(): Promise<void>
  speak(options: { text: string; voice: string }): Promise<void>
  hush(): Promise<void>
  rest(): Promise<void>
  openSettings(): Promise<void>
  addListener<E extends keyof Events>(event: E, listener: (data: Events[E]) => void): Promise<Handle>
}

type Events = {
  heard: { turn: number; text: string }
  level: { decibels: number }
  progress: { done: number }
  /** The recognizer gave up in the middle of a turn. */
  lost: { turn: number; trouble: string }
  /** A phone call, another app, or the app going to the background. */
  interrupted: object
  /** A voice was downloaded or deleted. */
  voices: object
}

type Handle = { remove: () => Promise<void> }

const plugin = registerPlugin<DonorVoicePlugin>("DonorVoice")

/** The web version has no voice: browsers would send the sound to a server. */
const isIphone = () => Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("DonorVoice")

export async function voiceStatus(): Promise<VoiceStatus & { voice: VoiceChoice | null }> {
  if (!isIphone()) return { support: "no", voices: [], language: "", voice: null }
  const status = await plugin.getStatus()
  speaker = chosenVoice(status.voices, savedVoice(), status.language)
  return { ...status, voice: speaker }
}

export function chooseVoice(voice: VoiceChoice) {
  speaker = voice
  saveVoice(voice)
}

let speaker: VoiceChoice | null = null
let turn = 0
let ears: Hearing | null = null
let onProgress: ((done: number) => void) | null = null

const TROUBLES: Trouble[] = ["microphone", "unsupported", "download"]
const troubleOf = (code?: string) => TROUBLES.find((trouble) => trouble === code) ?? "failed"

async function attempt<T>(work: Promise<T>): Promise<T> {
  try {
    return await work
  } catch (error) {
    const { code, message } = error as { code?: string; message?: string }
    throw new PhoneError(troubleOf(code), message)
  }
}

const iphone: Phone = {
  async prepare(progress) {
    onProgress = progress
    await attempt(plugin.prepare())
    onProgress = null
  },
  async listen(words, handlers) {
    turn += 1
    ears = handlers
    await attempt(plugin.listen({ turn, words: words.slice(0, 100) }))
  },
  async finish() {
    ears = null
    return (await attempt(plugin.finish())).text
  },
  async cancel() {
    ears = null
    await attempt(plugin.cancel())
  },
  async speak(text) {
    if (speaker?.id) await attempt(plugin.speak({ text: forVoice(text), voice: speaker.id }))
  },
  hush: () => attempt(plugin.hush()),
  async rest() {
    ears = null
    await attempt(plugin.rest())
  },
}

/** The one conversation this app can have. */
export const assistant = new Assistant(iphone)

/** Passes on what the phone hears, for as long as the calculator is open. */
export function connectVoice(onVoices: () => void): () => void {
  if (!isIphone()) return () => {}
  const handles = [
    plugin.addListener("heard", (event) => {
      if (event.turn === turn) ears?.text(event.text)
    }),
    plugin.addListener("level", ({ decibels }) => ears?.level(decibels)),
    plugin.addListener("progress", ({ done }) => onProgress?.(done)),
    plugin.addListener("lost", (event) => {
      if (event.turn === turn) ears?.lost(troubleOf(event.trouble))
    }),
    plugin.addListener("interrupted", () => void assistant.pause()),
    plugin.addListener("voices", onVoices),
  ]
  return () => {
    void assistant.rest()
    for (const handle of handles) void handle.then(({ remove }) => remove())
  }
}

export const openPhoneSettings = () => plugin.openSettings()

export const SAMPLE = "Thank you. How much does the donor weigh?"

/** Lets someone hear a voice before choosing it. */
export async function playSample({ id }: VoiceChoice) {
  if (!id) return
  await plugin.hush().catch(() => {})
  await plugin.speak({ text: SAMPLE, voice: id }).catch(() => {})
}
