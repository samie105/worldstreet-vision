import "server-only"

import mongoose from "mongoose"

import type { VisionAuthUser } from "@/lib/auth/clerk"
import type { CatalogTitle } from "@/lib/catalog/types"
import { connectDB } from "@/lib/db/mongodb"
import VisionEntitlement from "@/models/VisionEntitlement"
import VisionLocationLicense, { type IVisionLocationLicense } from "@/models/VisionLocationLicense"
import VisionProducer from "@/models/VisionProducer"

import { getViewerLocation, locationMatches, type ViewerLocation } from "./geo"
import { getMarketplaceSettings } from "./settings"

export type AccessGrant =
  | "house"
  | "free"
  | "owner"
  | "admin"
  | "purchase"
  | "region-purchase"
  | "sponsored"

export interface PurchaseOffer {
  kind: "purchase" | "region"
  priceUsdMinor: number
  accessHours: number
  /** Regional offers only. */
  licenseId?: string
  sellerName?: string
}

export type AccessDecision =
  | {
      allowed: true
      grant: AccessGrant
      expiresAt?: string
      sponsorName?: string
      /** Lock the stream token to these countries (sponsored / regional plays). */
      allowCountries?: string[]
    }
  | { allowed: false; reason: "payment-required"; offer: PurchaseOffer }
  | { allowed: false; reason: "not-available"; message: string }

/** Active licences for a title at this moment. */
export async function activeLicensesFor(titleId: string, at = new Date()) {
  await connectDB()
  return VisionLocationLicense.find({
    titleId,
    status: "active",
    startsAt: { $lte: at },
    endsAt: { $gt: at },
  }).lean<IVisionLocationLicense[]>()
}

/**
 * The single answer to "may this viewer watch this title right now?". Both
 * the watch page and the playback API call it; if it says no, no playback
 * token is minted.
 *
 * Order: house titles → owner/admin → location licences covering the viewer
 * → the producer's own price → free.
 */
export async function canWatch(
  title: CatalogTitle | null,
  viewer: VisionAuthUser,
  location?: ViewerLocation,
): Promise<AccessDecision> {
  // Assets without a title, and mock/demo titles, keep today's behaviour.
  if (!title || !mongoose.isValidObjectId(title._id)) return { allowed: true, grant: "house" }

  const producerId = title.producerId ?? null
  const pricing = title.pricing ?? { mode: "free" as const, priceUsdMinor: 0, accessHours: 0 }

  if (viewer.role === "admin") return { allowed: true, grant: "admin" }

  // Vision's own films stop playing once they are taken down.
  if (!producerId && title.status !== "published") {
    return { allowed: false, reason: "not-available", message: "This film isn't available right now." }
  }

  await connectDB()
  const producer =
    producerId && mongoose.isValidObjectId(producerId)
      ? await VisionProducer.findById(producerId, { authUserId: 1, status: 1 }).lean()
      : null
  if (producer && producer.authUserId === viewer.userId) return { allowed: true, grant: "owner" }
  if (producerId && (!producer || producer.status !== "approved")) {
    return { allowed: false, reason: "not-available", message: "This film isn't available right now." }
  }

  const now = new Date()
  const settings = await getMarketplaceSettings()
  const loc = location ?? (await getViewerLocation())

  // Location licences take precedence inside their area.
  if (producerId) {
    const licences = (await activeLicensesFor(title._id, now)).filter(
      (l) => l.mode !== "screening" && locationMatches(loc, l),
    )
    const sponsored = licences.find((l) => l.mode === "sponsored")
    if (sponsored) {
      return {
        allowed: true,
        grant: "sponsored",
        expiresAt: new Date(sponsored.endsAt).toISOString(),
        sponsorName: sponsored.renterName || "a sponsor",
        allowCountries: [sponsored.country],
      }
    }
    const regional = licences.find((l) => l.mode === "regional")
    if (regional) {
      if (regional.renterUserId === viewer.userId) {
        return { allowed: true, grant: "owner", allowCountries: [regional.country] }
      }
      const ent = await VisionEntitlement.findOne({
        authUserId: viewer.userId,
        titleId: title._id,
        licenseId: String(regional._id),
        expiresAt: { $gt: now },
      }).lean()
      if (ent) {
        return {
          allowed: true,
          grant: "region-purchase",
          expiresAt: new Date(ent.expiresAt).toISOString(),
          allowCountries: [regional.country],
        }
      }
      if (regional.viewerPriceUsdMinor <= 0) {
        return { allowed: true, grant: "free", allowCountries: [regional.country] }
      }
      return {
        allowed: false,
        reason: "payment-required",
        offer: {
          kind: "region",
          priceUsdMinor: regional.viewerPriceUsdMinor,
          accessHours: pricing.accessHours || settings.defaultAccessHours,
          licenseId: String(regional._id),
          sellerName: regional.renterName,
        },
      }
    }
  }

  // The producer's own price.
  const paid = Boolean(producer) && pricing.mode === "paid" && pricing.priceUsdMinor > 0
  if (!paid) return { allowed: true, grant: producerId ? "free" : "house" }

  const ent = await VisionEntitlement.findOne({
    authUserId: viewer.userId,
    titleId: title._id,
    source: "purchase",
    expiresAt: { $gt: now },
  })
    .sort({ expiresAt: -1 })
    .lean()
  if (ent) {
    return { allowed: true, grant: "purchase", expiresAt: new Date(ent.expiresAt).toISOString() }
  }
  return {
    allowed: false,
    reason: "payment-required",
    offer: {
      kind: "purchase",
      priceUsdMinor: pricing.priceUsdMinor,
      accessHours: pricing.accessHours || settings.defaultAccessHours,
    },
  }
}
