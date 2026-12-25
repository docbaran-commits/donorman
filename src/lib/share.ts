/**
 * Hands a picture to the phone's own share sheet: Messages, Mail, AirDrop, Photos
 * and so on. False when they closed it without sending.
 */
export async function sharePicture(picture: Blob): Promise<boolean> {
  if (sharing) return false
  const file = new File([picture], "donorman-phm.png", { type: picture.type })
  // A computer's browser may not have a share sheet. Save the picture instead.
  if (typeof navigator.share !== "function") {
    download(file)
    return true
  }
  sharing = true
  try {
    await navigator.share({ files: [file], title: "DonorMan PHM results" })
    return true
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return false
    throw error
  } finally {
    sharing = false
  }
}

/** The share sheet is open, so a second tap must not open another one. */
let sharing = false

function download(file: File) {
  const link = document.createElement("a")
  link.href = URL.createObjectURL(file)
  link.download = file.name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
