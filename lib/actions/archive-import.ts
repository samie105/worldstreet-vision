"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"

import { applyEnrichment, searchMetadataForTitle, type EnrichSource } from "@/lib/actions/catalog-enrich"
import { getArchiveItem, isPlayableInBrowsers, searchArchive } from "@/lib/archive/client"
import {
  archiveFileUrl,
  archiveItemUrl,
  cleanTitle,
  rankVideos,
  usableLicence,
  type ArchiveLicence,
  type ArchiveVideo,
} from "@/lib/archive/rules"
import { requireAdminUser } from "@/lib/auth/clerk"
import { connectDB } from "@/lib/db/mongodb"
import { ENRICHABLE_FIELDS } from "@/lib/tmdb/match"
import { slugify } from "@/lib/utils"
import VisionAsset from "@/models/VisionAsset"
import VisionTitle from "@/models/VisionTitle"

export interface ArchiveResult {
  identifier: string
  title: string
  year: number | null
  licence: ArchiveLicence
  itemUrl: string
  /** Best MP4 in the item's listing; null when it has none Vision can play. */
  video: ArchiveVideo | null
  /** Set when the item's details could not be read, so `video` is unknown. */
  detailsFailed: boolean
  videoCount: number
  /** Catalogue title already made from this item. */
  existingTitleId: string | null
}

export interface ArchiveSearchPage {
  results: ArchiveResult[]
  total: number
  page: number
  hasMore: boolean
}

export interface ArchiveDraft {
  titleId: string
  title: string
  /** Things the admin should look at before approving. */
  notes: string[]
}

type ActionResult<T> = { success: true; data: T } | { success: false; error: string; existingTitleId?: string }

const PAGE_SIZE = 12
/** The Archive's search stops answering past 10,000 results. */
const MAX_PAGE = 800
const MAX_FILE_CHECKS = 4

const searchSchema = z.object({
  query: z.string().max(200),
  page: z.number().int().min(1).max(MAX_PAGE),
})
const identifierSchema = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$/, "That is not an archive.org item")

export async function searchArchiveFilms(input: {
  query: string
  page: number
}): Promise<ActionResult<ArchiveSearchPage>> {
  try {
    await requireAdminUser()
    const { query, page } = searchSchema.parse(input)
    const { total, docs } = await searchArchive(query, page, PAGE_SIZE)

    // The Archive's own NonCommercial filter lets some through, so check again here.
    const usable = docs.flatMap((doc) => {
      const licence = usableLicence(doc.licenseurl)
      return licence ? [{ doc, licence }] : []
    })
    const [existing, items] = await Promise.all([
      findExistingTitles(usable.map(({ doc }) => doc.identifier)),
      Promise.all(usable.map(({ doc }) => getArchiveItem(doc.identifier).catch(() => "failed" as const))),
    ])

    const results = usable.map(({ doc, licence }, index): ArchiveResult => {
      const item = items[index]
      const { videos, videoCount } = rankVideos(item && item !== "failed" ? item.files : [])
      const rawTitle = Array.isArray(doc.title) ? doc.title[0] : doc.title
      return {
        identifier: doc.identifier,
        ...cleanTitle(rawTitle || doc.identifier, doc.year),
        licence,
        itemUrl: archiveItemUrl(doc.identifier),
        video: videos[0] ?? null,
        detailsFailed: item === "failed",
        videoCount,
        existingTitleId: existing.get(doc.identifier) ?? null,
      }
    })
    return {
      success: true,
      data: { results, total, page, hasMore: page * PAGE_SIZE < total && page < MAX_PAGE },
    }
  } catch (error) {
    return failure(error)
  }
}

/**
 * Creates a draft title and its video from one Archive item. Never publishes:
 * an admin has to check the rights and change the status themselves.
 */
export async function addArchiveDraft(input: string): Promise<ActionResult<ArchiveDraft>> {
  try {
    const admin = await requireAdminUser()
    const identifier = identifierSchema.parse(input)
    await connectDB()

    const existingTitleId = (await findExistingTitles([identifier])).get(identifier)
    if (existingTitleId) return alreadyAdded(existingTitleId)

    const item = await getArchiveItem(identifier)
    if (!item) return { success: false, error: "This item is no longer available on archive.org." }
    const licence = usableLicence(item.licenceUrl)
    if (!licence) {
      return { success: false, error: "This item's licence does not allow commercial use, so Vision can't add it." }
    }

    const { videos, videoCount } = rankVideos(item.files)
    if (videos.length === 0) return { success: false, error: "This item has no MP4 video to play." }
    const video = await firstPlayable(identifier, videos)
    if (!video) {
      return { success: false, error: "None of this item's MP4 files would play in a browser, so it was not added." }
    }

    const { title, year } = cleanTitle(item.title, item.year)
    const tags = ["free-to-stream", licence.kind === "cc" ? "creative-commons" : "public-domain"]
    const baseSlug = slugify(year ? `${title} ${year}` : title)
    const slugTaken = !baseSlug || (await VisionTitle.exists({ slug: baseSlug }))

    let doc
    try {
      doc = await VisionTitle.create({
        slug: slugTaken ? slugify(`${baseSlug.slice(0, 40)} ${identifier}`) : baseSlug,
        title: title.slice(0, 200),
        tags,
        // 0 rather than this year's date: the editor won't save until it is filled in.
        releaseYear: year ?? 0,
        durationSeconds: video.durationSeconds,
        status: "draft",
        licence: licence.kind,
        archiveItemId: identifier,
        sourceUrl: archiveItemUrl(identifier),
        licenceUrl: licence.url,
        searchTerms: slugify(title).split("-").filter((word) => word.length > 2),
      })
    } catch (error) {
      // Two clicks at once: the unique index on archiveItemId lets only one in.
      if ((error as { code?: number }).code !== 11000) throw error
      const winner = (await findExistingTitles([identifier])).get(identifier)
      if (winner) return alreadyAdded(winner)
      return { success: false, error: "Another title already uses this address. Try again." }
    }

    const titleId = String(doc._id)
    try {
      // Upsert: deleting a title leaves its asset behind, and this reuses it.
      const asset = await VisionAsset.findOneAndUpdate(
        { externalId: `archive-${identifier}` },
        {
          $set: {
            titleId,
            kind: "feature",
            status: "ready",
            errorMessage: "",
            signed: false,
            durationSeconds: video.durationSeconds,
            uploadedBy: admin.userId,
            demoPlaybackUrl: archiveFileUrl(identifier, video.name),
          },
        },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      )
      await VisionTitle.updateOne({ _id: titleId }, { $set: { mainAssetId: String(asset._id) } })
    } catch (error) {
      // A draft with no video would block adding the item again.
      await VisionTitle.deleteOne({ _id: titleId })
      throw error
    }

    const notes = [await fillDetails(titleId)]
    if (videoCount > 1) notes.push(`The item holds ${videoCount} videos. Check that the right one was used.`)
    if (!year) notes.push("No release year was given.")

    revalidatePath("/admin/catalog")
    return { success: true, data: { titleId, title, notes: notes.filter((note) => note !== "") } }
  } catch (error) {
    return failure(error)
  }
}

// ── Internals ────────────────────────────────────────────────────────────────

function alreadyAdded(existingTitleId: string) {
  return { success: false as const, error: "This item is already in the catalogue.", existingTitleId }
}

async function firstPlayable(identifier: string, videos: ArchiveVideo[]): Promise<ArchiveVideo | null> {
  for (const video of videos.slice(0, MAX_FILE_CHECKS)) {
    if (await isPlayableInBrowsers(identifier, video.name)) return video
  }
  return null
}

/**
 * Fills plot, cast, director and poster with the catalogue's own TMDB/OMDb
 * matching. Only a "high" match (same title and year) is used without a person
 * choosing it. Returns a note for the admin, or "" when all went well.
 */
async function fillDetails(titleId: string): Promise<string> {
  const byHand = "Add the plot, cast and poster by hand."
  const first = await searchMetadataForTitle(titleId)
  if (!first.success || !first.data) return `Film details were not filled in: ${first.error}. ${byHand}`

  const tried = first.data.source
  const other = first.data.availableSources.find((source: EnrichSource) => source !== tried)
  const isSure = (candidate: { confidence: string; mediaType: string }) =>
    candidate.confidence === "high" && candidate.mediaType === "movie"
  let match = first.data.candidates.find(isSure)
  if (!match && other) {
    match = (await searchMetadataForTitle(titleId, { source: other })).data?.candidates.find(isSure)
  }
  if (!match) return `No sure match was found in the film databases. ${byHand}`

  const applied = await applyEnrichment(
    titleId,
    match.source === "tmdb"
      ? { source: "tmdb", tmdbId: match.tmdbId }
      : { source: "omdb", imdbId: match.imdbId },
    // Keep the length of the real file, not of the version in the database.
    ENRICHABLE_FIELDS.filter((field) => field !== "durationSeconds"),
  )
  return applied.success ? "" : `Film details were not filled in: ${applied.error}. ${byHand}`
}

/** Archive item id → catalogue title id, for items already in the catalogue. */
async function findExistingTitles(identifiers: string[]): Promise<Map<string, string>> {
  const found = new Map<string, string>()
  if (identifiers.length === 0) return found
  await connectDB()

  const added = await VisionTitle.find({ archiveItemId: { $in: identifiers } }, { archiveItemId: 1 }).lean()
  for (const title of added) if (title.archiveItemId) found.set(title.archiveItemId, String(title._id))

  // Films from scripts/seed-public-domain.mjs only carry the item in their video address.
  const missing = identifiers.filter((identifier) => !found.has(identifier))
  if (missing.length === 0) return found
  const prefixes = missing.map((identifier) => ({
    demoPlaybackUrl: { $regex: `^https://archive\\.org/download/${identifier.replace(/\./g, "\\.")}/` },
  }))
  const assets = await VisionAsset.find(
    { titleId: { $ne: null }, $or: prefixes },
    { titleId: 1, demoPlaybackUrl: 1 },
  ).lean()
  // A producer's test upload can borrow an Archive file; that is not this film.
  const house = await VisionTitle.find(
    { _id: { $in: assets.map((asset) => asset.titleId) }, producerId: null },
    { _id: 1 },
  ).lean()
  const houseIds = new Set(house.map((title) => String(title._id)))
  for (const asset of assets) {
    const identifier = asset.demoPlaybackUrl?.split("/")[4]
    if (identifier && asset.titleId && houseIds.has(asset.titleId)) found.set(identifier, asset.titleId)
  }
  return found
}

function failure(error: unknown): { success: false; error: string } {
  if (error instanceof z.ZodError) {
    return { success: false, error: error.errors.map((e) => e.message).join(", ") }
  }
  if (error instanceof Error) {
    if (error.name === "UnauthorizedError") return { success: false, error: "Unauthorized" }
    if (error.name === "ForbiddenError") return { success: false, error: "Forbidden" }
    if (error.name === "TimeoutError") {
      return { success: false, error: "The Internet Archive took too long to answer. Try again." }
    }
    console.error("[vision/archive-import]", error)
    return { success: false, error: error.message }
  }
  return { success: false, error: "Unknown error" }
}
