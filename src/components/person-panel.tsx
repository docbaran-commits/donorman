"use client"

import { useEffect, useLayoutEffect, useRef, useState } from "react"

import { FemaleIcon, MaleIcon } from "@/components/sex-icons"
import {
  MAX_WEIGHT_KG,
  MAX_WEIGHT_LB,
  MIN_WEIGHT_KG,
  MIN_WEIGHT_LB,
  cmToM,
  combineFeetInches,
  kgToLb,
  lbToKg,
  mToCm,
  mToTotalInches,
  splitFeetInches,
  type HeightUnit,
  type PersonMetrics,
  type WeightUnit,
} from "@/lib/phm"
import { cn } from "@/lib/cn"

export type PersonDraft = PersonMetrics & {
  heightUnit: HeightUnit
  weightUnit: WeightUnit
  /** Optional on-device label. Never sent off the phone. */
  label: string
}

const HEIGHT_UNITS: { id: HeightUnit; label: string }[] = [
  { id: "ftin", label: "ft/in" },
  { id: "cm", label: "cm" },
  { id: "m", label: "m" },
]

const WEIGHT_UNITS: { id: WeightUnit; label: string }[] = [
  { id: "lb", label: "lb" },
  { id: "kg", label: "kg" },
]

const FEET_OPTIONS = [4, 5, 6] as const

export function PersonPanel({
  title,
  accent,
  value,
  onChange,
  className,
}: {
  title: string
  accent: "recipient" | "donor"
  value: PersonDraft
  onChange: (next: PersonDraft) => void
  className?: string
}) {
  const totalIn = mToTotalInches(value.heightM)
  const split = splitFeetInches(totalIn)
  const feet = FEET_OPTIONS.includes(split.feet as (typeof FEET_OPTIONS)[number])
    ? (split.feet as (typeof FEET_OPTIONS)[number])
    : clamp(split.feet, 4, 6)
  const inches = Math.round(split.inches * 2) / 2
  const cm = Math.round(mToCm(value.heightM))
  const lb = Math.round(kgToLb(value.weightKg))
  const kg = Math.round(value.weightKg)
  const age = Math.round(value.ageYears)

  const bar = accent === "recipient" ? "bg-teal-700" : "bg-rose-700"
  const soft = accent === "recipient" ? "bg-teal-50/90" : "bg-rose-50/90"
  const ink = accent === "recipient" ? "text-teal-900" : "text-rose-950"
  const chipOn =
    accent === "recipient"
      ? "bg-teal-700 text-white border-transparent"
      : "bg-rose-700 text-white border-transparent"

  function patch(partial: Partial<PersonDraft>) {
    onChange({ ...value, ...partial })
  }

  function setHeightFromFeetInches(nextFeet: number, nextInches: number) {
    const feetSafe = clamp(Math.round(nextFeet), 4, 6)
    const inchesSafe = clamp(nextInches, 0, 11.5)
    patch({ heightM: totalInchesToSafe(combineFeetInches(feetSafe, inchesSafe)) })
  }

  return (
    <section
      data-panel={accent}
      className={cn(
        // h-full fills the equal 1fr grid cell from .panels (globals.css).
        "flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border border-stone-200/90 shadow-sm",
        soft,
        className
      )}
    >
      <div className={cn("h-1 w-full shrink-0", bar)} aria-hidden="true" />
      {/*
        Header fixed; Ht and Wt each take half of the remaining height so both
        panels fill their equal outer boxes the same way.
      */}
      <div className="panel-body flex min-h-0 flex-1 flex-col gap-2 px-2.5 py-2.5 landscape:gap-1.5 landscape:py-1.5">
        <div className="flex shrink-0 items-center gap-2">
          <h2 className={cn("min-w-0 flex-1 truncate text-[1.15rem] font-bold tracking-tight landscape:text-[1.05rem]", ink)}>
            {title}
          </h2>
          <label className="flex items-center gap-1 text-[1.08rem] font-semibold text-stone-600">
            Age
            <TinyNumber
              id={`${title}-age`}
              min={5}
              max={80}
              step={1}
              value={age}
              onChange={(ageYears) => patch({ ageYears: Math.round(ageYears) })}
              className="metric-entry-input h-9 w-12"
              selectOnFocus
            />
          </label>
          <div className="flex items-center gap-1" role="group" aria-label={`${title} sex`}>
            {(
              [
                { sex: "female" as const, label: "Female", short: "F", Icon: FemaleIcon },
                { sex: "male" as const, label: "Male", short: "M", Icon: MaleIcon },
              ] as const
            ).map(({ sex, label, short, Icon }) => (
              <button
                key={sex}
                type="button"
                aria-label={label}
                aria-pressed={value.sex === sex}
                title={label}
                onClick={() => patch({ sex })}
                className={cn(
                  "flex h-9 min-w-9 items-center justify-center gap-0.5 rounded-lg border px-1.5 transition-colors",
                  value.sex === sex ? chipOn : "border-stone-300 bg-white text-stone-700"
                )}
              >
                <Icon className="size-4 shrink-0" />
                <span className="text-[0.95rem] font-bold leading-none tracking-wide">{short}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="panel-metrics grid min-h-0 flex-1 grid-rows-2 gap-2 landscape:gap-1.5">
          <div className="panel-row-ht flex min-h-0 flex-col justify-center space-y-1 overflow-x-auto rounded-xl bg-white/80 p-2 ring-1 ring-stone-200/90 landscape:space-y-0.5 landscape:p-1.5">
            <div className="metric-entry-row flex h-9 shrink-0 flex-nowrap items-center gap-1 overflow-x-auto landscape:h-8">
              <p className="shrink-0 text-[1.08rem] font-bold text-stone-800">Ht</p>
              <UnitTabs
                options={HEIGHT_UNITS}
                value={value.heightUnit}
                onChange={(heightUnit) => patch({ heightUnit })}
              />
              {value.heightUnit === "ftin" && (
                <>
                  <div
                    className="flex shrink-0 gap-0.5"
                    role="radiogroup"
                    aria-label={`${title} feet`}
                  >
                    {FEET_OPTIONS.map((option) => (
                      <button
                        key={option}
                        type="button"
                        role="radio"
                        aria-checked={feet === option}
                        onClick={() => setHeightFromFeetInches(option, inches)}
                        className={cn(
                          "size-8 rounded-md border text-[0.98rem] font-bold tabular-nums transition-colors",
                          feet === option ? chipOn : "border-stone-300 bg-white text-stone-800"
                        )}
                      >
                        {option}
                      </button>
                    ))}
                  </div>
                  <span className="shrink-0 text-[0.88rem] font-semibold text-stone-500">ft</span>
                  <TinyNumber
                    id={`${title}-inches`}
                    min={0}
                    max={11.5}
                    step={0.5}
                    value={inches}
                    onChange={(nextInches) => setHeightFromFeetInches(feet, nextInches)}
                    className="metric-entry-input h-9 w-11"
                    selectOnFocus
                  />
                  <span className="shrink-0 text-[0.88rem] font-semibold text-stone-500">in</span>
                </>
              )}
              {value.heightUnit === "cm" && (
                <TinyNumber
                  id={`${title}-cm`}
                  min={140}
                  max={210}
                  step={1}
                  value={clamp(cm, 140, 210)}
                  onChange={(nextCm) => patch({ heightM: cmToM(Math.round(nextCm)) })}
                  className="metric-entry-input h-9 w-14"
                  selectOnFocus
                />
              )}
              {value.heightUnit === "m" && (
                <TinyNumber
                  id={`${title}-m`}
                  min={1.4}
                  max={2.1}
                  step={0.01}
                  value={Number(clamp(value.heightM, 1.4, 2.1).toFixed(2))}
                  onChange={(heightM) => patch({ heightM: Number(heightM.toFixed(2)) })}
                  className="metric-entry-input h-9 w-14"
                  selectOnFocus
                />
              )}
            </div>
            {value.heightUnit === "ftin" && (
              <RangeSlider
                aria-label={`${title} inches`}
                min={0}
                max={11.5}
                step={0.5}
                value={inches}
                onValueChange={(next) => setHeightFromFeetInches(feet, next)}
              />
            )}
            {value.heightUnit === "cm" && (
              <RangeSlider
                aria-label={`${title} cm`}
                min={140}
                max={210}
                step={1}
                value={clamp(cm, 140, 210)}
                onValueChange={(next) => patch({ heightM: cmToM(next) })}
              />
            )}
            {value.heightUnit === "m" && (
              <RangeSlider
                aria-label={`${title} m`}
                min={1.4}
                max={2.1}
                step={0.01}
                value={clamp(value.heightM, 1.4, 2.1)}
                onValueChange={(next) => patch({ heightM: next })}
              />
            )}
          </div>

          <div className="panel-row-wt flex min-h-0 flex-col justify-center space-y-1 overflow-x-auto rounded-xl bg-white/80 p-2 ring-1 ring-stone-200/90 landscape:space-y-0.5 landscape:p-1.5">
            <div className="metric-entry-row flex h-9 shrink-0 flex-nowrap items-center gap-1 overflow-x-auto landscape:h-8">
              <p className="shrink-0 text-[1.08rem] font-bold text-stone-800">Wt</p>
              <UnitTabs
                options={WEIGHT_UNITS}
                value={value.weightUnit}
                onChange={(weightUnit) => patch({ weightUnit })}
              />
              {value.weightUnit === "lb" ? (
                <TinyNumber
                  id={`${title}-lb`}
                  min={MIN_WEIGHT_LB}
                  max={MAX_WEIGHT_LB}
                  step={1}
                  value={clamp(lb, MIN_WEIGHT_LB, MAX_WEIGHT_LB)}
                  onChange={(nextLb) =>
                    patch({
                      weightKg: clamp(lbToKg(Math.round(nextLb)), MIN_WEIGHT_KG, MAX_WEIGHT_KG),
                    })
                  }
                  className="metric-entry-input h-9 w-16"
                  selectOnFocus
                />
              ) : (
                <TinyNumber
                  id={`${title}-kg`}
                  min={MIN_WEIGHT_KG}
                  max={MAX_WEIGHT_KG}
                  step={1}
                  value={clamp(kg, MIN_WEIGHT_KG, MAX_WEIGHT_KG)}
                  onChange={(weightKg) =>
                    patch({ weightKg: clamp(Math.round(weightKg), MIN_WEIGHT_KG, MAX_WEIGHT_KG) })
                  }
                  className="metric-entry-input h-9 w-16"
                  selectOnFocus
                />
              )}
            </div>
            {value.weightUnit === "lb" ? (
              <RangeSlider
                aria-label={`${title} lb`}
                min={MIN_WEIGHT_LB}
                max={MAX_WEIGHT_LB}
                step={1}
                value={clamp(lb, MIN_WEIGHT_LB, MAX_WEIGHT_LB)}
                onValueChange={(next) =>
                  patch({
                    weightKg: clamp(lbToKg(next), MIN_WEIGHT_KG, MAX_WEIGHT_KG),
                  })
                }
              />
            ) : (
              <RangeSlider
                aria-label={`${title} kg`}
                min={MIN_WEIGHT_KG}
                max={MAX_WEIGHT_KG}
                step={1}
                value={clamp(kg, MIN_WEIGHT_KG, MAX_WEIGHT_KG)}
                onValueChange={(next) =>
                  patch({ weightKg: clamp(next, MIN_WEIGHT_KG, MAX_WEIGHT_KG) })
                }
              />
            )}
          </div>
        </div>
      </div>
    </section>
  )
}

function totalInchesToSafe(totalInches: number) {
  return Math.min(2.3, Math.max(1.2, totalInches / 39.37007874))
}

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n))
}

/**
 * iOS WKWebView / Capacitor: parent overflow scroll steals drag, and controlled
 * React re-renders mid-gesture can cancel the native range interaction. Keep a
 * local value while dragging and claim the touch with touch-action: none.
 */
function RangeSlider({
  value,
  min,
  max,
  step,
  onValueChange,
  "aria-label": ariaLabel,
}: {
  value: number
  min: number
  max: number
  step: number
  onValueChange: (next: number) => void
  "aria-label": string
}) {
  const [dragging, setDragging] = useState(false)
  const [local, setLocal] = useState(value)

  useEffect(() => {
    if (!dragging) setLocal(value)
  }, [value, dragging])

  function endDrag() {
    setDragging(false)
  }

  function commit(next: number) {
    const clamped = clamp(next, min, max)
    setLocal(clamped)
    onValueChange(clamped)
  }

  return (
    <input
      type="range"
      aria-label={ariaLabel}
      min={min}
      max={max}
      step={step}
      value={dragging ? local : value}
      onPointerDown={(event) => {
        setDragging(true)
        // Keep this control as the gesture target inside scrollable panels.
        event.currentTarget.setPointerCapture?.(event.pointerId)
      }}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onLostPointerCapture={endDrag}
      onTouchStart={(event) => {
        setDragging(true)
        // Stop the panel's overflow-y scroll from taking the gesture on iOS.
        event.stopPropagation()
      }}
      onTouchEnd={endDrag}
      onTouchCancel={endDrag}
      onInput={(event) => commit(Number(event.currentTarget.value))}
      onChange={(event) => commit(Number(event.currentTarget.value))}
      className="metric-range block h-8 w-full shrink-0 cursor-pointer accent-stone-900 landscape:h-7"
    />
  )
}

function UnitTabs<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { id: T; label: string }[]
  value: T
  onChange: (next: T) => void
}) {
  return (
    <div className="inline-flex shrink-0 rounded-full bg-stone-100 p-0.5 ring-1 ring-stone-300">
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-pressed={value === option.id}
          onClick={() => onChange(option.id)}
          className={cn(
            "rounded-full px-2 py-0.5 text-[0.82rem] font-bold transition-colors",
            value === option.id ? "bg-stone-900 text-white" : "text-stone-600"
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

function formatFieldValue(value: number, step: number) {
  if (!Number.isFinite(value)) return ""
  if (Number.isInteger(step)) return String(Math.round(value))
  const rounded = Math.round(value / step) * step
  if (step >= 0.1) return Number(rounded.toFixed(1)).toString()
  return Number(rounded.toFixed(2)).toString()
}

function TinyNumber({
  id,
  min,
  max,
  step,
  value,
  onChange,
  className,
  selectOnFocus = false,
}: {
  id: string
  min: number
  max: number
  step: number
  value: number
  onChange: (next: number) => void
  className?: string
  selectOnFocus?: boolean
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const selectPending = useRef(false)
  const selectTimers = useRef<number[]>([])
  const userEdited = useRef(false)

  function commit(raw: number) {
    if (!Number.isFinite(raw)) return
    onChange(clamp(raw, min, max))
  }

  function parseDraft(text: string) {
    const trimmed = text.trim()
    if (trimmed === "" || trimmed === "-" || trimmed === ".") return null
    const next = Number(trimmed)
    return Number.isFinite(next) ? next : null
  }

  function cancelPendingSelect() {
    for (const id of selectTimers.current) window.clearTimeout(id)
    selectTimers.current = []
  }

  function selectWholeValue() {
    const input = inputRef.current
    if (!input || !selectOnFocus || userEdited.current) return
    const apply = () => {
      if (userEdited.current || document.activeElement !== input) return
      input.setSelectionRange(0, input.value.length)
    }
    apply()
    cancelPendingSelect()
    selectTimers.current.push(window.setTimeout(apply, 0))
    selectTimers.current.push(window.setTimeout(apply, 30))
  }

  useLayoutEffect(() => {
    if (!selectPending.current) return
    selectPending.current = false
    selectWholeValue()
  }, [draft])

  return (
    <input
      ref={inputRef}
      id={id}
      type="text"
      inputMode="decimal"
      enterKeyHint="done"
      autoComplete="off"
      value={draft ?? formatFieldValue(value, step)}
      onFocus={() => {
        userEdited.current = false
        setDraft(formatFieldValue(value, step))
        if (!selectOnFocus) return
        selectPending.current = true
        selectWholeValue()
      }}
      onMouseUp={(event) => {
        if (!selectOnFocus) return
        // Mouseup otherwise places the caret and clears the select-all.
        event.preventDefault()
        selectWholeValue()
      }}
      onChange={(event) => {
        userEdited.current = true
        cancelPendingSelect()
        const text = event.target.value.replace(/[^\d.-]/g, "")
        setDraft(text)
        const parsed = parseDraft(text)
        if (parsed !== null) commit(parsed)
      }}
      onBlur={() => {
        cancelPendingSelect()
        const parsed = parseDraft(draft ?? "")
        commit(parsed ?? value)
        setDraft(null)
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur()
      }}
      className={cn(
        "h-8 rounded-lg border border-stone-300 bg-white px-1.5 text-center text-[1.05rem] font-bold tabular-nums text-stone-900 outline-none focus:border-stone-800 focus:ring-2 focus:ring-stone-800/20",
        className
      )}
    />
  )
}

