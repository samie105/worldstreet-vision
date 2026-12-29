import "server-only"

import mongoose from "mongoose"

import { connectDB } from "@/lib/db/mongodb"
import VisionProducer from "@/models/VisionProducer"
import VisionTitle from "@/models/VisionTitle"
import VisionTitleView from "@/models/VisionTitleView"

import { refreshAdEligibility } from "./producers"
import { getMarketplaceSettings } from "./settings"

/**
 * Count a view once per account per title, as soon as the viewer has watched
 * the view threshold (2 minutes by default) or a quarter of the film,
 * whichever comes first. Bumps the title's and producer's view counters and
 * may qualify the channel for ad earnings. Never throws — progress saving must not fail on it.
 */
export async function maybeCountView(input: {
  userId: string
  titleId: string
  positionSeconds: number
  durationSeconds: number
}): Promise<void> {
  try {
    if (!mongoose.isValidObjectId(input.titleId)) return
    const settings = await getMarketplaceSettings()
    const quarter = input.durationSeconds > 0 ? input.durationSeconds * 0.25 : Infinity
    const needed = Math.min(settings.viewThresholdSeconds, quarter)
    if (input.positionSeconds < needed) return

    await connectDB()
    const title = await VisionTitle.findById(input.titleId, { producerId: 1 }).lean()
    if (!title) return
    const producerId = title.producerId ?? null

    try {
      await VisionTitleView.create({ authUserId: input.userId, titleId: input.titleId, producerId })
    } catch (error) {
      if ((error as { code?: number }).code === 11000) return // already counted
      throw error
    }

    await VisionTitle.updateOne({ _id: input.titleId }, { $inc: { viewCount: 1 } })
    if (producerId && mongoose.isValidObjectId(producerId)) {
      await VisionProducer.updateOne({ _id: producerId }, { $inc: { totalViews: 1 } })
      await refreshAdEligibility(producerId)
    }
  } catch (error) {
    console.error("[vision/maybeCountView]", error)
  }
}
