"use client"

import { useEffect, useId, useRef, type ReactNode } from "react"

import { cn } from "@/lib/cn"

/**
 * A card over the page: at the bottom of a phone held upright, in the middle
 * everywhere else. Its button stays in sight, however much there is above it.
 */
export function Sheet({
  open,
  title,
  above,
  button = "Done",
  onClose,
  children,
}: {
  open: boolean
  title: string
  /** Sits above the title. */
  above?: ReactNode
  button?: "Done" | "Cancel"
  onClose: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const id = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
      body.current?.scrollTo(0, 0)
    }
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby={id}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div ref={body} className="sheet-body">
        {above}
        <h2 id={id} className="sheet-title">
          {title}
        </h2>
        {children}
      </div>
      <div className="sheet-end">
        <button
          type="button"
          onClick={onClose}
          className={cn("action-button w-full", button === "Cancel" && "action-quiet")}
        >
          {button}
        </button>
      </div>
    </dialog>
  )
}
