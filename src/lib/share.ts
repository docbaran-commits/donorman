import { toBlob } from "html-to-image"

/**
 * Share the current result as a picture.
 *
 * The picture is made from an off-screen copy laid out as one phone-width card,
 * so the screen never flickers and every device shares the same clean image:
 * answer, both people and the details, without buttons or the number pad.
 */
export async function shareResult(shell: HTMLElement) {
  const host = document.createElement("div")
  host.style.cssText = "position:fixed;top:0;left:-10000px"
  const card = shell.cloneNode(true) as HTMLElement
  card.dataset.sharing = "true"
  card.querySelectorAll("[data-share-hide]").forEach((el) => el.remove())

  // Typed text lives on the original inputs, not in the copied markup.
  const typed = shell.querySelectorAll<HTMLInputElement>("[data-label-input]")
  card.querySelectorAll("[data-label-input]").forEach((el, i) => {
    const text = document.createElement("span")
    text.className = "label-input"
    text.textContent = typed[i]?.value ?? ""
    el.replaceWith(text)
  })

  host.append(card)
  document.body.append(host)
  try {
    const blob = await toBlob(card, {
      backgroundColor: getComputedStyle(shell).backgroundColor,
      pixelRatio: 3,
      cacheBust: true,
    })
    if (blob) await deliver(blob)
  } catch (err) {
    // Closing the share sheet is not a failure.
    if (!(err instanceof DOMException && err.name === "AbortError")) {
      console.error("Could not share the result", err)
    }
  } finally {
    host.remove()
  }
}

async function deliver(blob: Blob) {
  const file = new File([blob], "donorman-phm.png", { type: "image/png" })
  const data: ShareData = { files: [file], title: "DonorMan PHM Result" }
  // Some web views accept files without canShare saying so.
  if (typeof navigator.share === "function") {
    try {
      await navigator.share(data)
      return
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return
    }
  }
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = file.name
  document.body.append(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
