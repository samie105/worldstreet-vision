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
  /** Followers and views both reached the threshold, so the films can earn from ads. */
  adsEligibleAt: string | null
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
    adsEligibleAt: doc.adsEligibleAt ? new Date(doc.adsEligibleAt).toISOString() : null,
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
 * Stamp `adsEligibleAt` once followers AND views both reach the threshold.
 * It is never cleared: losing followers later doesn't take ad earnings away.
 */
export async function refreshAdEligibility(producerId: string): Promise<boolean> {
  await connectDB()
  const settings = await getMarketplaceSettings()
  const res = await VisionProducer.updateOne(
    {
      _id: producerId,
      adsEligibleAt: null,
      followerCount: { $gte: settings.monetiseThreshold },
      totalViews: { $gte: settings.monetiseThreshold },
    },
    { $set: { adsEligibleAt: new Date() } },
  )
  return res.modifiedCount > 0
}

export interface AdEligibility {
  eligible: boolean
  /** Followers and views each need to reach this. */
  threshold: number
  followers: number
  views: number
}

/**
 * Whether ads on this user's films may earn them money. Only ad earnings wait
 * for this: selling and renting films, and cashing that out, never do. Vision
 * doesn't run ads yet, so nothing is paid from it today.
 */
export async function getAdEligibility(userId: string): Promise<AdEligibility> {
  const [producer, settings] = await Promise.all([getProducerForUser(userId), getMarketplaceSettings()])
  const eligible = producer
    ? Boolean(producer.adsEligibleAt) || (await refreshAdEligibility(String(producer._id)))
    : false
  return {
    eligible,
    threshold: settings.monetiseThreshold,
    followers: producer?.followerCount ?? 0,
    views: producer?.totalViews ?? 0,
  }
}
