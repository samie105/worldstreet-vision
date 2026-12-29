import { z } from "zod"

/**
 * Largest image we accept, in bytes. Bigger files are compressed in the
 * browser first. Stays under nginx's default 1 MB request limit.
 */
export const MAX_IMAGE_BYTES = 1_000_000

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const

/** An uploaded image ("/api/images/<id>"), a full https address, or empty. */
export const imageUrlSchema = z.union([
  z.literal(""),
  z.string().regex(/^\/api\/images\/[0-9a-f-]{36}$/, "Upload the image again"),
  z.string().url("Upload the image again"),
])
