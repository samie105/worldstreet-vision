"use server"

import { revalidatePath } from "next/cache"
import mongoose from "mongoose"
import { z } from "zod"

import { ForbiddenError, requireAdminUser } from "@/lib/auth/clerk"
import { serializeTitle } from "@/lib/catalog/serializers"
import type { CatalogTitle } from "@/lib/catalog/types"
import { connectDB } from "@/lib/db/mongodb"
import { isMonetised, requireApprovedProducer } from "@/lib/marketplace/producers"
import { formatNgnUsd } from "@/lib/marketplace/money"
import { getMarketplaceSettings } from "@/lib/marketplace/settings"
import { actionError, fail, ok, type ActionResult } from "@/lib/marketplace/result"
import { slugify } from "@/lib/utils"
import VisionAsset from "@/models/VisionAsset"
import VisionTitle from "@/models/VisionTitle"

const idSchema = z.string().refine((v) => mongoose.isValidObjectId(v), "Bad id")

const detailsSchema = z.object({
  title: z.string().trim().min(1, "Give the film a title").max(200),
  tagline: z.string().trim().max(280).default(""),
  synopsis: z.string().trim().max(4_000).default(""),
  genres: z.array(z.string().trim().min(1).max(40)).max(8).default([]),
  cast: z.array(z.string().trim().min(1).max(120)).max(40).default([]),
  director: z.string().trim().max(160).default(""),
  releaseYear: z.number().int().min(1888).max(2100),
  maturityRating: z.enum(["g", "pg", "pg13", "r"]),
  posterUrl: z.string().url().or(z.literal("")).default(""),
  backdropUrl: z.string().url().or(z.literal("")).default(""),
})

const pricingSchema = z.object({
  mode: z.enum(["free", "paid"]),
  priceUsdMinor: z.number().int().min(0).max(1_000_000),
  accessHours: z.number().int().min(0).max(24 * 30),
})

const rentalsSchema = z.object({
  enabled: z.boolean(),
  regionalPerDayUsdMinor: z.number().int().min(0).max(100_000_000),
  sponsoredPerDayUsdMinor: z.number().int().min(0).max(100_000_000),
  screeningPerDayUsdMinor: z.number().int().min(0).max(100_000_000),
  exclusive: z.boolean(),
})

async function ownTitle(id: string) {
  const { producer } = await requireApprovedProducer()
  await connectDB()
  const title = await VisionTitle.findById(idSchema.parse(id))
  if (!title || title.producerId !== String(producer._id)) throw new ForbiddenError()
  return { producer, title }
}

function searchTerms(d: { title: string; tagline: string; genres: string[]; cast: string[]; director: string }) {
  return Array.from(
    new Set(
      [d.title, d.tagline, d.director, ...d.genres, ...d.cast]
        .join(" ")
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length > 1),
    ),
  )
}

export async function createStudioTitle(
  input: z.input<typeof detailsSchema>,
): Promise<ActionResult<CatalogTitle>> {
  try {
    const { producer } = await requireApprovedProducer()
    const d = detailsSchema.parse(input)
    await connectDB()
    const base = slugify(`${d.title}-${producer.slug}`) || `film-${producer.slug}`
    let slug = base
    for (let i = 2; await VisionTitle.exists({ slug }); i++) slug = `${base}-${i}`
    const doc = await VisionTitle.create({
      ...d,
      slug,
      status: "draft",
      producerId: String(producer._id),
      licence: "owned",
      pricing: { mode: "free", priceUsdMinor: 0, accessHours: 0 },
      rentals: {
        enabled: false,
        regionalPerDayUsdMinor: 0,
        sponsoredPerDayUsdMinor: 0,
        screeningPerDayUsdMinor: 0,
        exclusive: false,
      },
      searchTerms: searchTerms(d),
    })
    revalidatePath("/studio/titles")
    return ok(serializeTitle(doc))
  } catch (error) {
    return actionError(error, "createStudioTitle")
  }
}

export async function updateStudioTitle(
  id: string,
  input: {
    details?: z.input<typeof detailsSchema>
    pricing?: z.input<typeof pricingSchema>
    rentals?: z.input<typeof rentalsSchema>
  },
): Promise<ActionResult<CatalogTitle>> {
  try {
    const { producer, title } = await ownTitle(id)
    const set: Record<string, unknown> = {}
    let needsReview = false

    if (input.details) {
      const d = detailsSchema.parse(input.details)
      Object.assign(set, d, { searchTerms: searchTerms(d) })
      needsReview = true
    }
    if (input.pricing) {
      const p = pricingSchema.parse(input.pricing)
      if (p.mode === "paid") {
        if (!isMonetised(producer)) {
          return fail("Paid pricing unlocks at 500 followers or 500 views. Until then your films are free.")
        }
        if (p.priceUsdMinor < 50) {
          const { ngnPerUsd } = await getMarketplaceSettings()
          return fail(`The lowest price is ${formatNgnUsd(50, ngnPerUsd)}.`)
        }
      }
      set.pricing = p.mode === "free" ? { ...p, priceUsdMinor: 0 } : p
    }
    if (input.rentals) set.rentals = rentalsSchema.parse(input.rentals)

    // Editing what viewers see on a live film sends it back for a re-check;
    // price and rental changes don't.
    if (needsReview && title.status === "published") set.status = "pending_review"

    const doc = await VisionTitle.findByIdAndUpdate(title._id, { $set: set }, { returnDocument: "after" })
    if (!doc) return fail("Film not found")
    revalidatePath(`/studio/titles/${id}`)
    revalidatePath(`/title/${doc.slug}`)
    return ok(serializeTitle(doc))
  } catch (error) {
    return actionError(error, "updateStudioTitle")
  }
}

export async function submitStudioTitle(id: string): Promise<ActionResult<CatalogTitle>> {
  try {
    const { title } = await ownTitle(id)
    if (title.status === "published") return fail("This film is already live.")
    if (title.status === "pending_review") return fail("This film is already waiting for review.")
    if (!title.mainAssetId) return fail("Upload the film before submitting it.")
    const asset = await VisionAsset.findById(title.mainAssetId, { status: 1 })
    if (!asset) return fail("Upload the film before submitting it.")
    if (asset.status === "errored") return fail("The upload failed to process. Upload it again.")
    if (!title.posterUrl) return fail("Add a poster image before submitting.")
    const doc = await VisionTitle.findByIdAndUpdate(
      title._id,
      { $set: { status: "pending_review", reviewNote: "" } },
      { returnDocument: "after" },
    )
    revalidatePath("/studio/titles")
    revalidatePath("/admin/review")
    return ok(serializeTitle(doc!))
  } catch (error) {
    return actionError(error, "submitStudioTitle")
  }
}

/** Producer takes a live film down (or puts it back up for review). */
export async function archiveStudioTitle(id: string): Promise<ActionResult<CatalogTitle>> {
  try {
    const { title } = await ownTitle(id)
    const doc = await VisionTitle.findByIdAndUpdate(title._id, { $set: { status: "archived" } }, { returnDocument: "after" })
    revalidatePath("/studio/titles")
    revalidatePath(`/title/${title.slug}`)
    return ok(serializeTitle(doc!))
  } catch (error) {
    return actionError(error, "archiveStudioTitle")
  }
}

/**
 * DEV ONLY: attach a Creative Commons sample film as the feature so the
 * submit → review → buy flow can be tested without video-host credentials.
 */
export async function attachSampleFeature(id: string): Promise<ActionResult<CatalogTitle>> {
  try {
    if (process.env.NODE_ENV === "production") return fail("Not available in production.")
    const { producer, title } = await ownTitle(id)
    const asset = await VisionAsset.create({
      externalId: `vision_sample_${Date.now().toString(36)}`,
      titleId: String(title._id),
      kind: "feature",
      status: "ready",
      signed: false,
      durationSeconds: 888,
      demoPlaybackUrl: "https://archive.org/download/Sintel/sintel-2048-stereo.mp4",
      uploadedBy: producer.authUserId,
    })
    const doc = await VisionTitle.findByIdAndUpdate(
      title._id,
      { $set: { mainAssetId: String(asset._id), durationSeconds: 888 } },
      { returnDocument: "after" },
    )
    revalidatePath(`/studio/titles/${id}`)
    return ok(serializeTitle(doc!))
  } catch (error) {
    return actionError(error, "attachSampleFeature")
  }
}

const reviewSchema = z.object({
  titleId: idSchema,
  decision: z.enum(["approve", "reject"]),
  note: z.string().trim().max(1_000).default(""),
})

export async function reviewStudioTitle(
  input: z.input<typeof reviewSchema>,
): Promise<ActionResult<CatalogTitle>> {
  try {
    await requireAdminUser()
    const r = reviewSchema.parse(input)
    await connectDB()
    if (r.decision === "reject" && !r.note) return fail("Tell the producer what to fix.")
    const doc = await VisionTitle.findOneAndUpdate(
      { _id: r.titleId, status: "pending_review" },
      {
        $set:
          r.decision === "approve"
            ? { status: "published", publishAt: new Date(), reviewNote: r.note }
            : { status: "rejected", reviewNote: r.note },
      },
      { returnDocument: "after" },
    )
    if (!doc) return fail("That film isn't waiting for review any more.")
    revalidatePath("/admin/review")
    revalidatePath("/")
    revalidatePath(`/title/${doc.slug}`)
    return ok(serializeTitle(doc))
  } catch (error) {
    return actionError(error, "reviewStudioTitle")
  }
}
