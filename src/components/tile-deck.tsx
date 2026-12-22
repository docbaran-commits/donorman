"use client"

import { useEffect, useRef, useState, type PointerEvent } from "react"

import { PersonPanel, type PersonDraft } from "@/components/person-panel"
import { cn } from "@/lib/cn"

export const TILE_LETTERS = ["A", "B", "C"] as const

export function TileDeck({
  label,
  accent,
  tiles,
  index,
  onIndexChange,
  onTileChange,
}: {
  label: string
  accent: "recipient" | "donor"
  tiles: PersonDraft[]
  index: number
  onIndexChange: (index: number) => void
  onTileChange: (index: number, next: PersonDraft) => void
}) {
  const start = useRef<{ x: number; y: number; ignore: boolean } | null>(null)
  const indexRef = useRef(index)
  const viewportRef = useRef<HTMLDivElement>(null)
  const [dragX, setDragX] = useState(0)
  indexRef.current = index

  function go(next: number) {
    const clamped = Math.max(0, Math.min(tiles.length - 1, next))
    onIndexChange(clamped)
    setDragX(0)
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    const target = event.target
    const ignore =
      target instanceof Element &&
      Boolean(target.closest("input, button, [role='radio'], [role='radiogroup']"))
    start.current = { x: event.clientX, y: event.clientY, ignore }
    setDragX(0)
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!start.current || start.current.ignore) return
    const dx = event.clientX - start.current.x
    const dy = event.clientY - start.current.y
    if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return
    setDragX(dx)
  }

  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    if (!start.current || start.current.ignore) {
      start.current = null
      setDragX(0)
      return
    }
    const dx = event.clientX - start.current.x
    const dy = event.clientY - start.current.y
    start.current = null
    if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy)) {
      go(index + (dx < 0 ? 1 : -1))
      return
    }
    setDragX(0)
  }

  useEffect(() => {
    const node = viewportRef.current
    if (!node) return

    const blocked = (target: EventTarget | null) =>
      target instanceof Element &&
      Boolean(target.closest("input, button, [role='radio'], [role='radiogroup']"))

    const onTouchStart = (event: TouchEvent) => {
      const touch = event.touches[0]
      if (!touch) return
      start.current = {
        x: touch.clientX,
        y: touch.clientY,
        ignore: blocked(event.target),
      }
      setDragX(0)
    }

    const onTouchMove = (event: TouchEvent) => {
      if (!start.current || start.current.ignore) return
      const touch = event.touches[0]
      if (!touch) return
      const dx = touch.clientX - start.current.x
      const dy = touch.clientY - start.current.y
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return
      // Claim the horizontal gesture so iOS/Chrome does not cancel it or go back.
      event.preventDefault()
      setDragX(dx)
    }

    const onTouchEnd = (event: TouchEvent) => {
      if (!start.current || start.current.ignore) {
        start.current = null
        setDragX(0)
        return
      }
      const touch = event.changedTouches[0]
      const dx = touch ? touch.clientX - start.current.x : 0
      const dy = touch ? touch.clientY - start.current.y : 0
      start.current = null
      if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy)) {
        const next = Math.max(0, Math.min(tiles.length - 1, indexRef.current + (dx < 0 ? 1 : -1)))
        onIndexChange(next)
        setDragX(0)
        return
      }
      setDragX(0)
    }

    node.addEventListener("touchstart", onTouchStart, { passive: true })
    node.addEventListener("touchmove", onTouchMove, { passive: false })
    node.addEventListener("touchend", onTouchEnd)
    node.addEventListener("touchcancel", onTouchEnd)
    return () => {
      node.removeEventListener("touchstart", onTouchStart)
      node.removeEventListener("touchmove", onTouchMove)
      node.removeEventListener("touchend", onTouchEnd)
      node.removeEventListener("touchcancel", onTouchEnd)
    }
  }, [onIndexChange, tiles.length])

  const chipOn = accent === "recipient" ? "bg-teal-700 text-white" : "bg-rose-700 text-white"

  return (
    <div
      data-panel={accent}
      className="tile-deck flex min-h-0 flex-col overflow-hidden"
    >
      <div className="mb-1 flex shrink-0 items-center gap-1.5 px-0.5">
        <p className="shrink-0 text-[0.72rem] font-bold uppercase tracking-wide text-stone-500">
          {label} {TILE_LETTERS[index]}
        </p>
        <input
          id={`${label}-${TILE_LETTERS[index]}-label`}
          data-field="label"
          type="text"
          inputMode="text"
          enterKeyHint="done"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="sentences"
          spellCheck={false}
          maxLength={80}
          placeholder="Label"
          aria-label={`Label for ${label} ${TILE_LETTERS[index]}`}
          value={tiles[index]?.label ?? ""}
          onChange={(event) => {
            const current = tiles[index]
            if (!current) return
            onTileChange(index, { ...current, label: event.target.value })
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur()
          }}
          className="person-label-input h-7 min-w-0 flex-1 rounded-md border border-stone-300 bg-white px-1.5 text-[16px] font-semibold text-stone-800 outline-none placeholder:font-medium placeholder:text-stone-400 focus:border-stone-800 focus:ring-2 focus:ring-stone-800/20"
        />
        <div className="flex shrink-0 items-center gap-1" role="tablist" aria-label={`${label} tiles`}>
          {TILE_LETTERS.map((letter, tileIndex) => (
            <button
              key={letter}
              type="button"
              role="tab"
              aria-selected={tileIndex === index}
              aria-label={`${label} ${letter}`}
              onClick={() => go(tileIndex)}
              className={cn(
                "flex size-7 items-center justify-center rounded-md text-[0.85rem] font-bold",
                tileIndex === index ? chipOn : "bg-white text-stone-700 ring-1 ring-stone-300"
              )}
            >
              {letter}
            </button>
          ))}
        </div>
      </div>
      <div
        ref={viewportRef}
        className="relative min-h-0 flex-1 overflow-hidden"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          start.current = null
          setDragX(0)
        }}
      >
        <div
          data-tile-track="true"
          className="flex h-full"
          style={{
            width: `${tiles.length * 100}%`,
            transform: `translateX(calc(${(-index * 100) / tiles.length}% + ${dragX}px))`,
            transition: dragX === 0 ? "transform 180ms ease" : "none",
          }}
        >
          {tiles.map((tile, tileIndex) => (
            <div
              key={TILE_LETTERS[tileIndex]}
              data-tile={tileIndex === index ? "active" : "inactive"}
              className="h-full min-h-0 shrink-0"
              style={{ width: `${100 / tiles.length}%` }}
              aria-hidden={tileIndex !== index}
              data-share-hide={tileIndex !== index ? "true" : undefined}
            >
              <PersonPanel
                title={`${label} ${TILE_LETTERS[tileIndex]}`}
                accent={accent}
                value={tile}
                onChange={(next) => onTileChange(tileIndex, next)}
                className="h-full min-h-0 w-full overflow-y-auto overscroll-y-contain"
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
