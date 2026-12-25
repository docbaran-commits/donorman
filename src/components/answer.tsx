import { Term } from "@/components/guide"
import { CautionIcon } from "@/components/icons"
import { cn } from "@/lib/cn"
import { PHM_OVERSIZE_RATIO, PHM_UNDERSIZE_RATIO, type MatchResult } from "@/lib/phm"
import { describeDifference, ratioText, scalePercent, verdictFor } from "@/lib/verdict"

/** The bottom line: the PHM ratio, what it means, and where it sits on the scale. */
export function Answer({
  match,
  needed,
  pediatric,
}: {
  match: MatchResult | null
  needed: string | null
  pediatric: boolean
}) {
  const verdict = match ? verdictFor(match.phmRatio) : null
  return (
    <section className="area-answer" data-tone={verdict?.tone} aria-live="polite" aria-atomic="true">
      <div className="answer-top">
        <p className="answer-number">{match ? ratioText(match.phmRatio) : "–"}</p>
        {verdict ? (
          <div className="min-w-0">
            {verdict.tone !== "good" && (
              <p className="flex items-center gap-1 text-[0.85rem] font-bold uppercase tracking-wide text-caution">
                <CautionIcon className="size-4" />
                Caution
              </p>
            )}
            <p
              className={cn(
                "text-[1.45rem] font-bold leading-[1.15]",
                verdict.tone === "good" ? "text-good" : "text-caution"
              )}
            >
              {verdict.title}
            </p>
          </div>
        ) : (
          <p className="text-[1.1rem] leading-snug">{needed}</p>
        )}
      </div>
      <div className="answer-line">
        <p className="font-bold">
          <Term id="phm-ratio">PHM ratio</Term>
        </p>
        {match && <p>{describeDifference(match.phmPercentDifference)}</p>}
      </div>

      <div className="scale" aria-hidden="true">
        <div className="scale-track">
          <span className="scale-caution" style={{ width: `${scalePercent(PHM_UNDERSIZE_RATIO)}%` }} />
          <span className="scale-good" />
          <span
            className="scale-caution"
            style={{ width: `${100 - scalePercent(PHM_OVERSIZE_RATIO)}%` }}
          />
          {match && (
            <span className="scale-marker" style={{ left: `${scalePercent(match.phmRatio)}%` }} />
          )}
        </div>
        <div className="scale-labels">
          <span className="left-0">Undersized</span>
          <span className="scale-tick" style={{ left: `${scalePercent(PHM_UNDERSIZE_RATIO)}%` }}>
            {PHM_UNDERSIZE_RATIO.toFixed(2)}
          </span>
          <span className="scale-tick" style={{ left: `${scalePercent(PHM_OVERSIZE_RATIO)}%` }}>
            {PHM_OVERSIZE_RATIO.toFixed(2)}
          </span>
          <span className="right-0">Oversized</span>
        </div>
      </div>

      {pediatric && (
        <p role="status" className="mt-2 text-center text-[0.9rem] font-bold text-caution">
          Not validated for pediatric recipients
        </p>
      )}
    </section>
  )
}
