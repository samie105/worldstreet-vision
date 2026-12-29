import "server-only"

import { getAuthUser, ForbiddenError, UnauthorizedError, type VisionAuthUser } from "@/lib/auth/clerk"
import { connectDB } from "@/lib/db/mongodb"
import VisionProducer, { type IVisionProducer } from "@/models/VisionProducer"

import { getMarketplaceSettings } from "./settings"

export interface ProducerSummary {
  _id: string
  authUserId: string
  slug: string
  channelName: string
  bio: string
  avatarUrl: string
  country: string
  status: IVisionProducer["status"]
  reviewNote: string
  followerCount: number
  totalViews: number
  payoutsUnlockedAt: string | null
  /** Set once an admin has made a decision on this channel. */
  reviewedAt: string | null
  customCommissionPct: number | null
  createdAt: string
}

export function serializeProducer(doc: IVisionProducer): ProducerSummary {
  return {
    _id: String(doc._id),
    authUserId: doc.authUserId,
    slug: doc.slug,
    channelName: doc.channelName,
    bio: doc.bio ?? "",
    avatarUrl: doc.avatarUrl ?? "",
    country: doc.country ?? "",
    status: doc.status,
    reviewNote: doc.reviewNote ?? "",
    followerCount: doc.followerCount ?? 0,
    totalViews: doc.totalViews ?? 0,
    payoutsUnlockedAt: doc.payoutsUnlockedAt ? new Date(doc.payoutsUnlockedAt).toISOString() : null,
    reviewedAt: doc.reviewedAt ? new Date(doc.reviewedAt).toISOString() : null,
    customCommissionPct: doc.customCommissionPct ?? null,
    createdAt: new Date(doc.createdAt ?? Date.now()).toISOString(),
  }
}

export async function getProducerForUser(userId: string): Promise<IVisionProducer | null> {
  await connectDB()
  return VisionProducer.findOne({ authUserId: userId })
}

/** Current user + their approved producer channel, or throws. */
export async function requireApprovedProducer(): Promise<{
  user: VisionAuthUser
  producer: IVisionProducer
}> {
  const user = await getAuthUser()
  if (!user) throw new UnauthorizedError()
  const producer = await getProducerForUser(user.userId)
  if (!producer || producer.status !== "approved") throw new ForbiddenError()
  return { user, producer }
}

/** Percent Vision keeps from this producer's sales and rentals. */
export async function commissionFor(producer: Pick<IVisionProducer, "customCommissionPct"> | null) {
  const settings = await getMarketplaceSettings()
  return producer?.customCommissionPct ?? settings.commissionPct
}

/**
 * Stamp `payoutsUnlockedAt` once followers AND views both reach the threshold.
 * It is never cleared: losing followers later doesn't lock earnings again.
 */
export async function refreshPayoutUnlock(producerId: string): Promise<boolean> {
  await connectDB()
  const settings = await getMarketplaceSettings()
  const res = await VisionProducer.updateOne(
    {
      _id: producerId,
      payoutsUnlockedAt: null,
      followerCount: { $gte: settings.monetiseThreshold },
      totalViews: { $gte: settings.monetiseThreshold },
    },
    { $set: { payoutsUnlockedAt: new Date() } },
  )
  return res.modifiedCount > 0
}

export interface PayoutGate {
  unlocked: boolean
  /** Followers and views each need to reach this. */
  threshold: number
  followers: number
  views: number
}

/**
 * Whether this user may cash out what their films earned. Anyone can charge
 * from day one; the money waits here until the channel has the reach.
 */
export async function getPayoutGate(userId: string): Promise<PayoutGate> {
  const [producer, settings] = await Promise.all([getProducerForUser(userId), getMarketplaceSettings()])
  const unlocked = producer
    ? Boolean(producer.payoutsUnlockedAt) || (await refreshPayoutUnlock(String(producer._id)))
    : false
  return {
    unlocked,
    threshold: settings.monetiseThreshold,
    followers: producer?.followerCount ?? 0,
    views: producer?.totalViews ?? 0,
  }
}
