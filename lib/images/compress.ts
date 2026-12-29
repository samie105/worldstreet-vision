import { IMAGE_TYPES, MAX_IMAGE_BYTES } from "./shared"

/**
 * Browser only. Returns the file as it is when it is small enough, otherwise
 * a JPEG under the limit, giving up quality first and then size.
 */
export async function fitImage(file: File): Promise<{ file: File; compressed: boolean }> {
  if (!(IMAGE_TYPES as readonly string[]).includes(file.type)) {
    throw new Error("Use a JPG, PNG or WebP image.")
  }
  if (file.size <= MAX_IMAGE_BYTES) return { file, compressed: false }

  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" })
  } catch {
    throw new Error("That image couldn't be opened. Try another one.")
  }
  try {
    for (const maxSide of [2400, 1920, 1440, 1080]) {
      const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
      const canvas = document.createElement("canvas")
      canvas.width = Math.max(1, Math.round(bitmap.width * scale))
      canvas.height = Math.max(1, Math.round(bitmap.height * scale))
      const ctx = canvas.getContext("2d")
      if (!ctx) break
      // JPEG has no transparency; without this, see-through areas turn black.
      ctx.fillStyle = "#fff"
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      for (const quality of [0.88, 0.78, 0.68]) {
        const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality))
        if (blob && blob.size <= MAX_IMAGE_BYTES) {
          return { file: new File([blob], "image.jpg", { type: "image/jpeg" }), compressed: true }
        }
      }
    }
  } finally {
    bitmap.close()
  }
  throw new Error("That image couldn't be made small enough. Use one under 1 MB.")
}
