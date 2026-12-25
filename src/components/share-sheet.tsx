"use client"

import { useEffect, useState } from "react"

import { Sheet } from "@/components/sheet"
import type { Board } from "@/lib/board"
import { drawPicture, hasNames } from "@/lib/picture"
import { sharePicture } from "@/lib/share"

type Choice = { title: string; picture: Blob; url: string }

/** Choosing what to send. The picture on the button is exactly what they will get. */
export function ShareSheet({ board, onClose }: { board: Board; onClose: () => void }) {
  const [choices, setChoices] = useState<Choice[]>([])
  const [failed, setFailed] = useState(false)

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
    <Sheet open title="Tap a picture to send it" button="Cancel" onClose={onClose}>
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
    </Sheet>
  )
}
