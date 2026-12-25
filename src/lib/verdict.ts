/** Plain-language reading of the PHM ratio. The cutoffs themselves live in phm.ts. */
import { phmRatioBand, phmSizeCaution } from "./phm.ts"

export type Verdict = {
  tone: "good" | "caution" | "severe"
  title: string
}

export function verdictFor(ratio: number): Verdict {
  if (phmRatioBand(ratio) === "severe") return { tone: "severe", title: "Severely undersized" }
  const caution = phmSizeCaution(ratio)
  if (caution === "undersized") return { tone: "caution", title: "Undersized" }
  if (caution === "oversized") return { tone: "caution", title: "Oversized" }
  return { tone: "good", title: "Acceptable size" }
}

/**
 * The ratio as shown: two decimals, or more when rounding would land on the
 * other side of a cutoff. 0.857 is undersized, so it must not read "0.86".
 */
export function ratioText(ratio: number) {
  const { title } = verdictFor(ratio)
  for (const digits of [2, 3, 4]) {
    const text = ratio.toFixed(digits)
    if (verdictFor(Number(text)).title === title) return text
  }
  return ratio.toFixed(5)
}

export function describeDifference(percentDifference: number) {
  const size = Math.abs(percentDifference).toFixed(1)
  if (size === "0.0") return "Same predicted heart size"
  return `Donor heart is ${size}% ${percentDifference < 0 ? "smaller" : "larger"}`
}

const SCALE_MIN = 0.5
const SCALE_MAX = 1.5

/** Position on the size scale, 0–100. An equal match (1.00) sits in the middle. */
export function scalePercent(ratio: number) {
  const pct = ((ratio - SCALE_MIN) / (SCALE_MAX - SCALE_MIN)) * 100
  return Math.min(100, Math.max(0, pct))
}
