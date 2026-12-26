"use client"

import { createContext, useContext, useState, type ReactNode } from "react"

import { Sheet } from "@/components/sheet"
import { cn } from "@/lib/cn"
import { GUIDE_SECTIONS, TERMS, type Term as TermEntry, type TermId } from "@/lib/glossary"

const ExplainContext = createContext<(term: TermId) => void>(() => {})

/** Wraps the calculator so any label can open its own explanation. */
export function ExplainProvider({
  children,
  onOpenGuide,
}: {
  children: ReactNode
  onOpenGuide: () => void
}) {
  const [term, setTerm] = useState<TermId | null>(null)
  return (
    <ExplainContext.Provider value={setTerm}>
      {children}
      <ExplainSheet
        term={term}
        onClose={() => setTerm(null)}
        onOpenGuide={() => {
          setTerm(null)
          onOpenGuide()
        }}
      />
    </ExplainContext.Provider>
  )
}

/** A label that explains itself when tapped. The dotted line is the cue. */
export function Term({ id, children }: { id: TermId; children: ReactNode }) {
  const explain = useContext(ExplainContext)
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={() => explain(id)}
      className="term"
    >
      {children}
      <span className="sr-only">: what does this mean?</span>
    </button>
  )
}

function ExplainSheet({
  term,
  onClose,
  onOpenGuide,
}: {
  term: TermId | null
  onClose: () => void
  onOpenGuide: () => void
}) {
  const entry = term ? TERMS[term] : null
  const title = entry?.title ?? ""
  return (
    <Sheet
      open={entry !== null}
      title={title}
      above={<Breadcrumbs trail={[{ label: "Guide", onSelect: onOpenGuide }, { label: title }]} />}
      onClose={onClose}
    >
      {entry && <TermBody entry={entry} />}
    </Sheet>
  )
}

function TermBody({ entry }: { entry: TermEntry }) {
  return (
    <>
      <p className="mt-2 text-[1.02rem] leading-relaxed">{entry.plain}</p>
      {entry.read && (
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[0.98rem]">
          {entry.read.map(({ value, meaning, tone }) => (
            <div key={value} className="contents">
              <dt className="font-bold tabular-nums">{value}</dt>
              <dd
                className={cn(
                  "font-semibold",
                  tone === "good" && "text-good",
                  tone === "caution" && "text-caution"
                )}
              >
                {meaning}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {entry.formula && (
        <div className="mt-3 space-y-1 overflow-x-auto rounded-xl bg-key px-3 py-2.5 font-mono text-[0.8rem] leading-relaxed">
          {entry.formula.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      )}
      {entry.source?.map(({ text, url }) => (
        <p key={text} className="mt-2 text-[0.8rem] leading-relaxed text-muted">
          {url ? (
            <a href={url} target="_blank" rel="noreferrer" className="underline underline-offset-2">
              {text}
            </a>
          ) : (
            text
          )}
        </p>
      ))}
    </>
  )
}

export function Breadcrumbs({
  trail,
}: {
  trail: { label: string; onSelect?: () => void }[]
}) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex flex-wrap items-center gap-x-1.5 text-[0.98rem] font-semibold">
        {trail.map(({ label, onSelect }, i) => (
          <li key={label} className="flex items-center gap-x-1.5">
            {i > 0 && (
              <span aria-hidden="true" className="text-muted">
                ›
              </span>
            )}
            {onSelect ? (
              <button type="button" onClick={onSelect} className="crumb">
                {label}
              </button>
            ) : (
              <span aria-current="page">{label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  )
}

export function GuideContent({
  onPrivacy,
  license,
}: {
  onPrivacy: () => void
  /** Only in the App Store app. */
  license: { status: string; onOpen: () => void } | null
}) {
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <p className="text-[1.02rem] leading-relaxed">
        DonorMan estimates how big each heart should be, then compares the two. On the
        calculator, tap any label with a dotted line to see what it means.
      </p>
      {license && (
        <button
          type="button"
          onClick={license.onOpen}
          className="flex min-h-12 w-full flex-wrap items-center justify-between gap-x-3 rounded-2xl bg-card px-4 py-2 text-left text-[0.9375rem]"
        >
          <strong>License &amp; Access</strong>
          <span className="text-muted">{license.status} ›</span>
        </button>
      )}
      {/* The phone opens it in the browser, so the case on the calculator stays as it is. */}
      <a
        href="https://baransoftware.app"
        target="_blank"
        rel="noreferrer"
        className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 rounded-2xl bg-(--recipient-soft) px-4 py-2 text-[0.9375rem] text-recipient"
      >
        <span>More from Baran Software</span>
        <strong>baransoftware.app</strong>
      </a>
      {GUIDE_SECTIONS.map((section) => (
        <section key={section.title} className="space-y-3">
          <h2 className="text-[1.15rem] font-bold">{section.title}</h2>
          {section.terms.map((id) => (
            <article key={id} className="rounded-2xl bg-card p-4">
              <h3 className="text-[1.05rem] font-bold">{TERMS[id].title}</h3>
              <TermBody entry={TERMS[id]} />
            </article>
          ))}
        </section>
      ))}
      <p className="rounded-2xl bg-caution-soft p-4 text-[0.95rem] leading-relaxed">
        <strong>Clinical disclaimer:</strong> DonorMan is a calculation aid. It is not a
        medical device, not validated for pediatric recipients, and does not replace
        institutional protocols or clinical judgment.
      </p>
      <p className="text-[0.95rem] leading-relaxed">
        Nothing you type or say leaves this device, unless you send a picture of the results
        yourself.{" "}
        <button type="button" onClick={onPrivacy} className="crumb font-semibold">
          Privacy policy
        </button>
      </p>
    </div>
  )
}
