import { NextResponse } from "next/server"

import { connectDB } from "@/lib/db/mongodb"
import { RateLimitError, rateLimit } from "@/lib/rate-limit"
import { muxAssetFields, verifyMuxWebhook, type MuxAsset } from "@/lib/video/mux"
import VisionAsset from "@/models/VisionAsset"

export const runtime = "nodejs"

/**
 * Mux → Vision processing updates. Point a Mux webhook at
 * `${APP_URL}/api/mux/webhook` and put its signing secret in MUX_WEBHOOK_SECRET.
 * Mux retries for 24h and may send duplicates; every update here is idempotent.
 */
interface MuxEvent {
  type?: string
  data?: Record<string, unknown>
}

export async function POST(req: Request) {
  try {
    rateLimit({ identifier: "mux-webhook", limit: 120, windowMs: 60_000 })
  } catch (error) {
    if (error instanceof RateLimitError) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 })
    }
    throw error
  }

  const rawBody = await req.text()
  if (!verifyMuxWebhook(rawBody, req.headers.get("mux-signature"))) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 })
  }

  let event: MuxEvent
  try {
    event = JSON.parse(rawBody) as MuxEvent
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 })
  }
  const data = event.data ?? {}
  await connectDB()

  switch (event.type) {
    case "video.upload.asset_created": {
      // data is the upload: link our asset to the Mux asset it produced.
      if (typeof data.id === "string" && typeof data.asset_id === "string") {
        await VisionAsset.updateOne(
          { muxUploadId: data.id, status: { $in: ["uploading", "preparing"] } },
          { $set: { muxAssetId: data.asset_id, status: "preparing" } },
        )
      }
      break
    }
    case "video.upload.errored":
    case "video.upload.cancelled": {
      if (typeof data.id === "string") {
        const error = data.error as { message?: string } | undefined
        await VisionAsset.updateOne(
          { muxUploadId: data.id, status: { $ne: "ready" } },
          { $set: { status: "errored", errorMessage: error?.message || "The upload did not finish." } },
        )
      }
      break
    }
    case "video.asset.ready":
    case "video.asset.errored": {
      const asset = data as unknown as MuxAsset
      if (typeof asset.id !== "string") break
      // Match on the Mux asset id, or our externalId sent as passthrough.
      const or: Record<string, string>[] = [{ muxAssetId: asset.id }]
      if (asset.passthrough) or.push({ externalId: asset.passthrough })
      if (asset.upload_id) or.push({ muxUploadId: asset.upload_id })
      const doc = await VisionAsset.findOne({ provider: "mux", $or: or })
      if (doc) {
        doc.set(muxAssetFields(asset, doc.signed))
        await doc.save()
      }
      break
    }
    default:
      break
  }

  return NextResponse.json({ ok: true })
}
