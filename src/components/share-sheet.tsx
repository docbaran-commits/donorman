"use client"

import { useEffect, useRef, useState } from "react"

import type { Board } from "@/lib/board"
import { drawPicture, hasNames } from "@/lib/picture"
import { sharePicture } from "@/lib/share"

type Choice = { title: string; picture: Blob; url: string }

/** Choosing what to send. The picture on the button is exactly what they will get. */
export function ShareSheet({ board, onClose }: { board: Board; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [choices, setChoices] = useState<Choice[]>([])
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  // Drawn before the tap, because the phone only opens its share sheet right after one.
  useEffect(() => {
    let open = true
    const urls: string[] = []
    const draw = async (withNames: boolean, title: string): Promise<Choice> => {
      const picture = await drawPicture(board, withNames)
      const url = URL.createObjectURL(picture)
      urls.push(url)
      return { title, picture, url }
    }
    const drawing = hasNames(board)
      ? [draw(true, "With names"), draw(false, "Without names")]
      : [draw(true, "Send")]
    Promise.all(drawing).then(
      (drawn) => {
        if (open) setChoices(drawn)
      },
      () => {
        if (open) setFailed(true)
      }
    )
    return () => {
      open = false
      urls.forEach((url) => URL.revokeObjectURL(url))
    }
  }, [board])

  async function send({ picture }: Choice) {
    try {
      if (await sharePicture(picture)) onClose()
    } catch {
      setFailed(true)
    }
  }

  return (
    <dialog
      ref={ref}
      className="explain-sheet"
      aria-labelledby="share-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <h2 id="share-title" className="text-[1.35rem] font-bold leading-tight">
          Tap a picture to send it
        </h2>
        {failed && (
          <p role="alert" className="mt-2 font-semibold text-caution">
            That didn’t work. You can take a screenshot instead.
          </p>
        )}
        <div className="share-choices" data-count={choices.length}>
          {choices.map((choice) => (
            <button
              key={choice.title}
              type="button"
              onClick={() => void send(choice)}
              className="share-choice"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- drawn on this phone */}
              <img src={choice.url} alt="" />
              {choice.title}
            </button>
          ))}
        </div>
        <button type="button" onClick={onClose} className="action-button action-quiet w-full">
          Cancel
        </button>
      </div>
    </dialog>
  )
}
