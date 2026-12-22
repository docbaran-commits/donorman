"use client"

import { useRef, useState } from "react"
import { toBlob } from "html-to-image"

import { type PersonDraft } from "@/components/person-panel"
import { TILE_LETTERS, TileDeck } from "@/components/tile-deck"
import {
  PHM_OVERSIZE_RATIO,
  PHM_UNDERSIZE_RATIO,
  formatBmi,
  formatBsa,
  formatGrams,
  formatPercent,
  formatRatio,
  isValidAdultMetrics,
  matchDonorRecipient,
  phmRatioBand,
  phmSizeCaution,
} from "@/lib/phm"
import { cn } from "@/lib/cn"

/** 5 ft 7 in — matches totalInchesToM(5 * 12 + 7). */
const DEFAULT_HEIGHT_M = 1.7018

const defaultRecipient: PersonDraft = {
  sex: "male",
  ageYears: 55,
  heightM: DEFAULT_HEIGHT_M,
  weightKg: 70,
  heightUnit: "ftin",
  weightUnit: "kg",
  label: "",
}

const defaultDonor: PersonDraft = {
  sex: "female",
  ageYears: 40,
  heightM: DEFAULT_HEIGHT_M,
  weightKg: 70,
  heightUnit: "ftin",
  weightUnit: "kg",
  label: "",
}

type Tab = "calculator" | "formulas"

function ShareIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
      <polyline points="16 6 12 2 8 6" />
      <line x1="12" y1="2" x2="12" y2="15" />
    </svg>
  )
}

function FormulaIcon({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center justify-center text-[0.95rem] font-bold italic leading-none tracking-tight text-stone-950",
        className
      )}
      aria-hidden="true"
    >
      f(x)
    </span>
  )
}

function BackIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M15 18l-6-6 6-6" />
    </svg>
  )
}

/**
 * Prepare the shell for html-to-image capture.
 *
 * Range inputs and overflow-x-auto rows (esp. Height) rasterize with blurry /
 * banded tracks in the shared PNG. Replace each slider with a crisp solid-color
 * track + thumb, and clear overflow on metric rows for the duration of capture.
 */
function prepareShareCapture(root: HTMLElement): () => void {
  const restores: Array<() => void> = []

  // Carousel tracks are 300% wide with a translate. Flattening that track to
  // 100% without expanding the visible tile squeezes A/B/C onto one screen
  // (or leaves the active tile at 1/3 width). Keep only the tile on screen.
  root.querySelectorAll<HTMLElement>("[data-tile-track]").forEach((track) => {
    const prevWidth = track.style.width
    const prevTransform = track.style.transform
    const prevTransition = track.style.transition
    track.style.width = "100%"
    track.style.transform = "none"
    track.style.transition = "none"

    const tileRestores: Array<() => void> = []
    track.querySelectorAll<HTMLElement>(":scope > [data-tile]").forEach((tile) => {
      const prevDisplay = tile.style.display
      const prevTileWidth = tile.style.width
      if (tile.dataset.tile === "active") {
        tile.style.width = "100%"
      } else {
        tile.style.display = "none"
      }
      tileRestores.push(() => {
        tile.style.display = prevDisplay
        tile.style.width = prevTileWidth
      })
    })

    restores.push(() => {
      for (let i = tileRestores.length - 1; i >= 0; i -= 1) tileRestores[i]()
      track.style.width = prevWidth
      track.style.transform = prevTransform
      track.style.transition = prevTransition
    })
  })

  // Layout must settle before slider overlays measure the visible tiles.
  void root.offsetHeight

  root.querySelectorAll<HTMLElement>(".panel-row-ht, .panel-row-wt").forEach((row) => {
    const prevOverflow = row.style.overflow
    const prevOverflowX = row.style.overflowX
    row.style.overflow = "visible"
    row.style.overflowX = "visible"
    restores.push(() => {
      row.style.overflow = prevOverflow
      row.style.overflowX = prevOverflowX
    })

    row.querySelectorAll<HTMLElement>(".overflow-x-auto, [class*='overflow-x-auto']").forEach((chipRow) => {
      const prev = chipRow.style.overflowX
      chipRow.style.overflowX = "visible"
      restores.push(() => {
        chipRow.style.overflowX = prev
      })
    })
  })

  root.querySelectorAll<HTMLInputElement>("input[type='range'], input.metric-range").forEach((el) => {
    const min = Number(el.min)
    const max = Number(el.max)
    const value = Number(el.value)
    const lo = Number.isFinite(min) ? min : 0
    const hi = Number.isFinite(max) && max > lo ? max : lo + 100
    const pct = Math.min(100, Math.max(0, ((value - lo) / (hi - lo)) * 100))

    const host = el.parentElement
    if (!host) return
    if (el.closest("[data-share-hide='true']")) return

    const prevHostPosition = host.style.position
    if (getComputedStyle(host).position === "static") {
      host.style.position = "relative"
    }

    // Anchor the overlay to this input’s box inside the Ht/Wt card (not the card center).
    const hostRect = host.getBoundingClientRect()
    const elRect = el.getBoundingClientRect()
    if (elRect.width < 1 || elRect.height < 1) return
    const top = elRect.top - hostRect.top
    const left = elRect.left - hostRect.left
    const width = elRect.width
    const height = elRect.height || 32

    const thumbPx = 22
    const trackH = 8
    const overlay = document.createElement("div")
    overlay.setAttribute("data-share-slider", "true")
    overlay.setAttribute("aria-hidden", "true")
    overlay.style.cssText = [
      "position:absolute",
      `left:${left}px`,
      `top:${top}px`,
      `width:${width}px`,
      `height:${height}px`,
      "pointer-events:none",
      "z-index:2",
    ].join(";")

    const track = document.createElement("div")
    track.style.cssText = [
      "position:absolute",
      "left:0",
      "right:0",
      "top:50%",
      `height:${trackH}px`,
      `margin-top:-${trackH / 2}px`,
      "border-radius:999px",
      "background:#d6d3d1",
    ].join(";")

    const fill = document.createElement("div")
    fill.style.cssText = [
      "position:absolute",
      "left:0",
      "top:0",
      "bottom:0",
      `width:${pct}%`,
      "border-radius:999px",
      "background:#a8a29e",
    ].join(";")
    track.appendChild(fill)

    const thumb = document.createElement("div")
    const thumbLeft = Math.max(0, Math.min(width - thumbPx, (pct / 100) * width - thumbPx / 2))
    thumb.style.cssText = [
      "position:absolute",
      `left:${thumbLeft}px`,
      "top:50%",
      `width:${thumbPx}px`,
      `height:${thumbPx}px`,
      `margin-top:-${thumbPx / 2}px`,
      "border-radius:999px",
      "background:#1c1917",
      "border:3px solid #fafaf9",
      "box-sizing:border-box",
    ].join(";")

    overlay.appendChild(track)
    overlay.appendChild(thumb)
    host.appendChild(overlay)

    const prevOpacity = el.style.opacity
    const prevPointer = el.style.pointerEvents
    el.style.opacity = "0"
    el.style.pointerEvents = "none"

    restores.push(() => {
      overlay.remove()
      el.style.opacity = prevOpacity
      el.style.pointerEvents = prevPointer
      host.style.position = prevHostPosition
    })
  })

  return () => {
    for (let i = restores.length - 1; i >= 0; i -= 1) restores[i]()
  }
}

export function MatchBoard() {
  const [recipients, setRecipients] = useState<PersonDraft[]>(() => [
    { ...defaultRecipient },
    { ...defaultRecipient },
    { ...defaultRecipient },
  ])
  const [donors, setDonors] = useState<PersonDraft[]>(() => [
    { ...defaultDonor },
    { ...defaultDonor },
    { ...defaultDonor },
  ])
  const [recipientIndex, setRecipientIndex] = useState(0)
  const [donorIndex, setDonorIndex] = useState(0)
  const recipient = recipients[recipientIndex]
  const donor = donors[donorIndex]
  const [tab, setTab] = useState<Tab>("calculator")
  const [sharing, setSharing] = useState(false)
  const shellRef = useRef<HTMLDivElement>(null)

  const ready = isValidAdultMetrics(recipient) && isValidAdultMetrics(donor)
  const match = ready ? matchDonorRecipient(recipient, donor) : null
  const band = match ? phmRatioBand(match.phmRatio) : null
  const sizeCaution = match ? phmSizeCaution(match.phmRatio) : null
  const ratioPct = match ? Math.min(140, Math.max(0, match.phmRatio * 100)) : 0
  const pediatricRecipient = recipient.ageYears < 18

  async function handleShare() {
    const node = shellRef.current
    if (!node || sharing) return
    setSharing(true)
    const restoreCapture = prepareShareCapture(node)
    try {
      // Let layout settle after slider overlays / overflow tweaks.
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
      // Capture a PNG of the calculator shell (screenshot), not a text summary.
      const blob = await toBlob(node, {
        backgroundColor: "#f3efe6",
        // Integer DPR — fractional ratios soft-blur thin Ht tracks in the PNG.
        pixelRatio: Math.max(2, Math.round(window.devicePixelRatio || 2)),
        cacheBust: true,
        // Fixed shell can confuse layout during clone — pin to its painted box.
        style: {
          position: "relative",
          top: "0",
          left: "0",
          right: "auto",
          margin: "0",
          transform: "none",
          height: `${node.offsetHeight}px`,
          maxHeight: `${node.offsetHeight}px`,
          width: `${node.offsetWidth}px`,
          maxWidth: `${node.offsetWidth}px`,
        },
        filter: (el) => {
          if (!(el instanceof HTMLElement)) return true
          // Omit the share control itself from the shot.
          return el.dataset.shareHide !== "true"
        },
      })
      if (!blob) throw new Error("screenshot failed")

      const file = new File([blob], "donorman-phm.png", { type: "image/png" })
      const shareData: ShareData = {
        files: [file],
        title: "DonorMan PHM Result",
      }

      if (typeof navigator.canShare === "function" && navigator.canShare(shareData)) {
        await navigator.share(shareData)
        return
      }
      if (navigator.share) {
        // Some WebViews accept files without canShare reporting true.
        try {
          await navigator.share(shareData)
          return
        } catch (err) {
          if (err instanceof DOMException && err.name === "AbortError") return
        }
      }

      // Desktop / no file-share: download the PNG.
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = "donorman-phm.png"
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return
      // silent failure — share cancelled or capture unsupported
    } finally {
      restoreCapture()
      setSharing(false)
    }
  }

  return (
    <div className="min-h-dvh w-full">
      <div
        ref={shellRef}
        className="phone-shell flex flex-col overflow-hidden bg-[#f3efe6] min-[500px]:border-r min-[500px]:border-stone-300/70 min-[500px]:bg-[#f3efe6]/80 min-[500px]:shadow-[8px_0_28px_rgba(28,25,23,0.06)] landscape:border-0 landscape:bg-[#f3efe6] landscape:shadow-none"
      >

        {/* ── HEADER (beige, shared by both tabs) ────────────────────────── */}
        <header className="phone-header shrink-0 border-b border-stone-200 pt-[max(0.25rem,env(safe-area-inset-top))] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">

          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-3 pt-2.5 pb-1 landscape:px-4 landscape:pt-1.5 landscape:pb-0.5">
            {/* Left: title or back button */}
            {tab === "calculator" ? (
              <h1 className="font-heading justify-self-start text-[1.4rem] text-stone-900 landscape:text-[1.25rem]">
                DonorMan
              </h1>
            ) : (
              <button
                type="button"
                aria-label="Back to calculator"
                onClick={() => setTab("calculator")}
                className="flex items-center gap-1 justify-self-start text-stone-700 hover:text-stone-900"
              >
                <BackIcon className="size-5" />
                <span className="text-[0.85rem] font-semibold">Back</span>
              </button>
            )}

            {/* Centre: PHM ratio (calculator tab only) */}
            {tab === "calculator" && match ? (
              <div className="flex flex-col items-center gap-0.5" aria-live="polite">
                <div className="flex items-baseline justify-center gap-1.5">
                  <p className="text-[1.6rem] font-bold leading-none tabular-nums text-stone-950">
                    {formatRatio(match.phmRatio)}
                  </p>
                  <p className="text-[0.78rem] font-bold tracking-wide text-stone-950 uppercase">
                    PHM ratio
                  </p>
                </div>
                {sizeCaution && (
                  <p className="text-[0.7rem] font-bold tracking-wide uppercase text-red-600">
                    Caution · {sizeCaution}
                  </p>
                )}
              </div>
            ) : tab === "formulas" ? (
              <p className="text-center text-[0.95rem] font-bold text-stone-800">Formulas</p>
            ) : (
              <div />
            )}

            {/* Right: share + formulas buttons */}
            <div className="flex items-center justify-end gap-2">
              {tab === "calculator" && (
                <button
                  type="button"
                  aria-label="View formulas"
                  onClick={() => setTab("formulas")}
                  className="formulas-nav-btn flex size-9 items-center justify-center rounded-lg text-stone-950 hover:bg-stone-900/8 transition-colors"
                >
                  <FormulaIcon className="h-5 px-0.5" />
                </button>
              )}
              <button
                type="button"
                aria-label="Share results"
                data-share-hide="true"
                disabled={sharing}
                onClick={handleShare}
                className="flex size-9 items-center justify-center rounded-lg text-stone-950 hover:bg-stone-900/8 transition-colors disabled:opacity-50"
              >
                <ShareIcon className="size-5" />
              </button>
            </div>
          </div>

          {/* Gold PHM scale bar (calculator tab only) */}
          {tab === "calculator" && match && (
            <div className="space-y-1 bg-white px-3 py-1.5 landscape:space-y-0.5 landscape:py-1">
              <div className="relative h-2 overflow-hidden rounded-full bg-stone-200 landscape:h-1.5">
                <div
                  className="absolute inset-y-0 left-0 rounded-full phm-scale-bar transition-[width] duration-150"
                  style={{ width: `${ratioPct}%` }}
                />
                <div
                  className="absolute inset-y-0 w-0.5 bg-stone-900/70"
                  style={{ left: `${PHM_UNDERSIZE_RATIO * 100}%` }}
                  aria-hidden="true"
                />
                <div
                  className="absolute inset-y-0 w-0.5 bg-stone-900/70"
                  style={{ left: `${Math.min(100, PHM_OVERSIZE_RATIO * 100)}%` }}
                  aria-hidden="true"
                />
              </div>
              <div className="flex items-center justify-between text-[0.88rem] font-bold text-stone-950">
                <span>{formatPercent(match.phmPercentDifference)}</span>
                <span
                  className={cn(
                    "font-bold",
                    band === "ok" && "text-emerald-700",
                    band === "caution" && "text-amber-600",
                    band === "severe" && "text-red-600"
                  )}
                >
                  {sizeCaution === "undersized"
                    ? `< ${PHM_UNDERSIZE_RATIO}`
                    : sizeCaution === "oversized"
                      ? `> ${PHM_OVERSIZE_RATIO}`
                      : `${PHM_UNDERSIZE_RATIO}–${PHM_OVERSIZE_RATIO}`}
                </span>
              </div>
            </div>
          )}

          {/* Teal/rose two-colour divider (recipient / donor) */}
          <div className="grid h-1 grid-cols-2" aria-hidden="true">
            <div className="bg-teal-700" />
            <div className="bg-rose-700" />
          </div>

          {tab === "calculator" && pediatricRecipient && (
            <p
              className="bg-amber-50 px-3 py-1.5 text-center text-[0.75rem] font-semibold leading-snug text-amber-900"
              role="status"
            >
              Not validated for pediatric recipients
            </p>
          )}
        </header>

        {/* ── CALCULATOR TAB ──────────────────────────────────────────────── */}
        {tab === "calculator" && (
          <>
            <main className="panels min-h-0 flex-1 gap-2 overflow-hidden px-3 pt-2 pb-1 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] landscape:gap-3 landscape:px-4 landscape:pt-2 landscape:pb-1">
              <TileDeck
                label="Recipient"
                accent="recipient"
                tiles={recipients}
                index={recipientIndex}
                onIndexChange={setRecipientIndex}
                onTileChange={(tileIndex, next) =>
                  setRecipients((current) => current.map((tile, i) => (i === tileIndex ? next : tile)))
                }
              />
              <TileDeck
                label="Donor"
                accent="donor"
                tiles={donors}
                index={donorIndex}
                onIndexChange={setDonorIndex}
                onTileChange={(tileIndex, next) =>
                  setDonors((current) => current.map((tile, i) => (i === tileIndex ? next : tile)))
                }
              />
            </main>

            {match && (
              <footer className="shrink-0 border-t border-stone-200 bg-white px-2.5 pt-1 pb-1.5 pl-[max(0.625rem,env(safe-area-inset-left))] pr-[max(0.625rem,env(safe-area-inset-right))] landscape:px-4 landscape:pt-1 landscape:pb-1">
                <div className="landscape:flex landscape:flex-wrap landscape:items-center landscape:justify-center landscape:gap-x-3 landscape:gap-y-1">
                  <div className="grid min-w-0 grid-cols-2 place-items-center gap-x-2 gap-y-0 landscape:flex landscape:flex-none landscape:justify-center landscape:gap-x-3">
                    <BmiBlock
                      label={`Recipient ${TILE_LETTERS[recipientIndex]}`}
                      bmi={match.recipient.bmi}
                      bsaM2={match.recipient.bsaM2}
                      tone="recipient"
                    />
                    <BmiBlock
                      label={`Donor ${TILE_LETTERS[donorIndex]}`}
                      bmi={match.donor.bmi}
                      bsaM2={match.donor.bsaM2}
                      tone="donor"
                    />
                  </div>

                  <div className="mt-0.5 grid min-w-0 grid-cols-[1fr_auto_1fr] items-center gap-x-1 border-t border-stone-200/90 pt-0.5 landscape:mt-0 landscape:flex landscape:flex-none landscape:justify-center landscape:gap-x-3 landscape:border-t-0 landscape:pt-0">
                    <HeartGrams
                      mass={match.recipient.predictedHeartMassG}
                      lv={match.recipient.leftVentricularMassG}
                      rv={match.recipient.rightVentricularMassG}
                      tone="recipient"
                    />
                    <p
                      className="px-1 text-center text-[0.72rem] font-bold tabular-nums text-stone-800"
                      aria-live="polite"
                    >
                      <span className="block font-semibold text-stone-500">D/R Ratio</span>
                      <span className="text-[0.95rem] text-stone-900">
                        {formatWeightPercent(donor.weightKg, recipient.weightKg)}
                      </span>
                    </p>
                    <HeartGrams
                      mass={match.donor.predictedHeartMassG}
                      lv={match.donor.leftVentricularMassG}
                      rv={match.donor.rightVentricularMassG}
                      tone="donor"
                    />
                  </div>
                </div>
              </footer>
            )}
          </>
        )}

        {/* ── FORMULAS TAB ────────────────────────────────────────────────── */}
        {tab === "formulas" && (
          <main className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-4 py-4 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            <FormulasPage />
          </main>
        )}

        {/* ── IPAD INLINE FORMULA STRIP (always visible below the data entry) */}
        {tab === "calculator" && (
          <div className="ipad-formula-strip hidden overflow-y-auto overscroll-y-contain border-t border-[#011752]/10 bg-white/60 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <p className="mb-2 text-[0.7rem] font-bold uppercase tracking-widest text-[#011752]/50">
              Formulas
            </p>
            <FormulasPage />
          </div>
        )}
      </div>
    </div>
  )
}

/* ─── Formula page content ──────────────────────────────────────────────── */

function Eq({ children }: { children: React.ReactNode }) {
  return (
    <div className="my-2 overflow-x-auto rounded-lg bg-[#011752]/8 px-3 py-2.5 font-mono text-[0.82rem] font-semibold text-stone-900 ring-1 ring-[#011752]/10">
      {children}
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-1">
      <h2 className="text-[0.75rem] font-bold uppercase tracking-widest text-[#011752]/60">{title}</h2>
      {children}
    </section>
  )
}

function Cite({ children }: { children: React.ReactNode }) {
  return (
    <p className="mt-1 text-[0.72rem] leading-relaxed text-stone-500 italic">{children}</p>
  )
}

function FormulasPage() {
  return (
    <div className="mx-auto max-w-lg space-y-5 text-stone-800">
      <p className="text-[0.8rem] leading-relaxed text-stone-500">
        Adult equations from MESA cohort studies used by UNOS / ISHLT PHM calculators.
        Height in metres (m), weight in kg, age in years.
      </p>

      <Section title="Left Ventricular Mass (LVM)">
        <Eq>
          LVM (g) = a × height^0.54 × weight^0.61
          <br />
          <span className="text-stone-500">  a = 6.82 (female)   a = 8.25 (male)</span>
        </Eq>
        <Cite>Bluemke DA et al. JAMA 2008; 299(22):2650–2659. MESA cohort.</Cite>
      </Section>

      <Section title="Right Ventricular Mass (RVM)">
        <Eq>
          RVM (g) = a × age^−0.32 × height^1.135 × weight^0.315
          <br />
          <span className="text-stone-500">  a = 10.59 (female)  a = 11.25 (male)</span>
        </Eq>
        <Cite>Kawut SM et al. Circulation 2012; 125(23):2847–2856. MESA-RV cohort.</Cite>
      </Section>

      <Section title="Predicted Heart Mass (PHM)">
        <Eq>PHM (g) = LVM + RVM</Eq>
        <Cite>Combined ventricular mass as used by UNOS / ISHLT sizing calculators.</Cite>
      </Section>

      <Section title="PHM Ratio &amp; % Difference">
        <Eq>
          ratio = donor PHM ÷ recipient PHM
          <br />
          % diff = (donor − recipient) ÷ recipient × 100
        </Eq>
        <Eq>
          <span className="text-emerald-700">0.86 – 1.20  →  acceptable (green)</span>
          <br />
          <span className="text-amber-600">{"< 0.86 or > 1.20  →  caution (amber)"}</span>
          <br />
          <span className="text-red-600">{"< 0.75  →  severe undersize (red)"}</span>
        </Eq>
        <Cite>Thresholds: ISHLT / UNOS PHM guidance, 2016 consensus.</Cite>
      </Section>

      <Section title="Body Mass Index (BMI)">
        <Eq>BMI (kg/m²) = weight ÷ height²</Eq>
      </Section>

      <Section title="Body Surface Area (BSA)">
        <Eq>
          BSA (m²) = 0.007184 × weight^0.425 × height_cm^0.725
        </Eq>
        <Cite>DuBois D &amp; DuBois EF. Archives of Internal Medicine 1916; 17(6):863–871.</Cite>
      </Section>

      <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-[0.78rem] leading-relaxed text-amber-900">
        <strong>Clinical disclaimer:</strong> DonorMan is a calculation aid. It is not a
        medical device, not validated for pediatric recipients, and does not replace
        institutional protocols or clinical judgment.
      </div>
    </div>
  )
}

/* ─── Helper components ─────────────────────────────────────────────────── */

function formatWeightPercent(donorKg: number, recipientKg: number) {
  if (!Number.isFinite(donorKg) || !Number.isFinite(recipientKg) || recipientKg <= 0) {
    return "—"
  }
  return `${((donorKg / recipientKg) * 100).toFixed(0)}%`
}

function BmiBlock({
  label,
  bmi,
  bsaM2,
  tone,
}: {
  label: string
  bmi: number
  bsaM2: number
  tone: "recipient" | "donor"
}) {
  return (
    <div className="min-w-0 text-center">
      <div className="flex items-center justify-center gap-1">
        <span
          className={cn(
            "size-1.5 shrink-0 rounded-full",
            tone === "recipient" ? "bg-teal-700" : "bg-rose-700"
          )}
        />
        <p
          className={cn(
            "text-[0.65rem] font-bold tracking-wide uppercase",
            tone === "recipient" ? "text-teal-800" : "text-rose-800"
          )}
        >
          {label}
        </p>
      </div>
      <p className="mt-0.5 flex flex-wrap items-baseline justify-center gap-x-1.5 gap-y-0">
        <span className="text-[0.65rem] font-bold tracking-wide text-stone-500 uppercase">
          BMI
        </span>
        <span className="text-[1.2rem] font-bold leading-none tabular-nums text-stone-900">
          {formatBmi(bmi)}
        </span>
        <span className="text-[0.7rem] font-semibold tabular-nums text-stone-600">
          · BSA {formatBsa(bsaM2)}
        </span>
      </p>
    </div>
  )
}

function HeartGrams({
  mass,
  lv,
  rv,
  tone,
}: {
  mass: number
  lv: number
  rv: number
  tone: "recipient" | "donor"
}) {
  return (
    <div className="min-w-0 text-center">
      <p
        className={cn(
          "text-[0.6rem] font-bold tracking-wide uppercase",
          tone === "recipient" ? "text-teal-800" : "text-rose-800"
        )}
      >
        Heart
      </p>
      <p className="text-[0.95rem] font-bold leading-none tabular-nums text-stone-800">
        {formatGrams(mass)}
      </p>
      <p className="mt-0.5 text-[0.65rem] font-medium tabular-nums text-stone-500">
        LV {formatGrams(lv)} · RV {formatGrams(rv)}
      </p>
    </div>
  )
}
