"use server"

import { randomUUID } from "node:crypto"

import { ForbiddenError, requireAuthUser } from "@/lib/auth/clerk"
import { connectDB } from "@/lib/db/mongodb"
import { MAX_IMAGE_BYTES } from "@/lib/images/shared"
import { getProducerForUser } from "@/lib/marketplace/producers"
import { actionError, fail, ok, type ActionResult } from "@/lib/marketplace/result"
import VisionImage from "@/models/VisionImage"

const MAX_PER_DAY = 100

/** What the bytes really are, whatever the browser called them. */
function sniffImage(b: Buffer): string | null {
  if (b.length < 12) return null
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg"
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png"
  if (b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") return "image/webp"
  return null
}

/** Store a producer's poster or backdrop. Returns the address to save on the film. */
export async function uploadImage(form: FormData): Promise<ActionResult<{ url: string }>> {
  try {
    const user = await requireAuthUser()
    if (user.role !== "admin" && (await getProducerForUser(user.userId))?.status !== "approved") {
      throw new ForbiddenError()
    }
    const file = form.get("file")
    if (!(file instanceof File) || file.size === 0) return fail("Pick an image to upload.")
    if (file.size > MAX_IMAGE_BYTES) return fail("That image is too large. Use one under 1 MB.")
    const data = Buffer.from(await file.arrayBuffer())
    const contentType = sniffImage(data)
    if (!contentType) return fail("Use a JPG, PNG or WebP image.")

    await connectDB()
    const today = await VisionImage.countDocuments({
      uploadedBy: user.userId,
      createdAt: { $gt: new Date(Date.now() - 24 * 60 * 60 * 1000) },
    })
    if (today >= MAX_PER_DAY) return fail("That's a lot of images for one day. Try again tomorrow.")

    const id = randomUUID()
    await VisionImage.create({ _id: id, uploadedBy: user.userId, contentType, data })
    return ok({ url: `/api/images/${id}` })
  } catch (error) {
    return actionError(error, "uploadImage")
  }
}
