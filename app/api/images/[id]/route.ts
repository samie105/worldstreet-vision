import { connectDB } from "@/lib/db/mongodb"
import VisionImage from "@/models/VisionImage"

export const runtime = "nodejs"

/**
 * Posters and backdrops producers uploaded. Public, because the homepage shows
 * them to signed-out visitors. An image never changes, so it caches for good.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("Not found", { status: 404 })
  await connectDB()
  const image = await VisionImage.findById(id)
  if (!image) return new Response("Not found", { status: 404 })
  return new Response(new Uint8Array(image.data), {
    headers: {
      "Content-Type": image.contentType,
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  })
}
