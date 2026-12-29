"use server"

import { revalidatePath } from "next/cache"
import { headers } from "next/headers"
import { z } from "zod"

import { imageUrlSchema } from "@/lib/images/shared"
import { ForbiddenError, requireAdminUser, requireAuthUser, type VisionAuthUser } from "@/lib/auth/clerk"
import VisionProducer from "@/models/VisionProducer"
import { connectDB } from "@/lib/db/mongodb"
import VisionAsset from "@/models/VisionAsset"
import VisionRail from "@/models/VisionRail"
import VisionTitle from "@/models/VisionTitle"
import { createCloudflareDirectUpload } from "@/lib/video/cloudflare-stream"
import { createMuxDirectUpload, getMuxAsset, getMuxUpload, muxAssetFields } from "@/lib/video/mux"
import { env } from "@/lib/env"
import { slugify } from "@/lib/utils"
import { serializeRail, serializeTitle } from "@/lib/catalog/serializers"
import type { CatalogRail, CatalogTitle } from "@/lib/catalog/types"

const titleInputSchema = z.object({
  title: z.string().min(1).max(200),
  tagline: z.string().max(280).optional(),
  synopsis: z.string().max(4_000).optional(),
  slug: z.string().max(120).optional(),
  genres: z.array(z.string()).default([]),
  tags: z.array(z.string()).default([]),
  cast: z.array(z.string()).default([]),
  director: z.string().max(160).optional(),
  releaseYear: z.number().int().min(1900).max(2100).optional(),
  durationSeconds: z.number().int().min(0).max(60 * 60 * 24).optional(),
  maturityRating: z.enum(["g", "pg", "pg13", "r"]).optional(),
  status: z.enum(["draft", "scheduled", "published", "archived", "pending_review", "rejected"]).optional(),
  publishAt: z.string().nullable().optional(),
  posterUrl: imageUrlSchema.optional(),
  backdropUrl: imageUrlSchema.optional(),
  collectionSlug: z.string().nullable().optional(),
  weight: z.number().int().optional(),
})

export type TitleInput = z.infer<typeof titleInputSchema>

export interface CatalogResult<T> {
  success: boolean
  data?: T
  error?: string
}

export async function createTitle(
  input: TitleInput,
): Promise<CatalogResult<CatalogTitle>> {
  try {
    await requireAdminUser()
    const parsed = titleInputSchema.parse(input)
    await connectDB()

    const slugSeed = parsed.slug?.trim() || parsed.title
    const slug = slugify(slugSeed)
    if (!slug) return { success: false, error: "Invalid slug" }

    const exists = await VisionTitle.findOne({ slug })
    if (exists) return { success: false, error: "Slug already exists" }

    const title = await VisionTitle.create({
      slug,
      title: parsed.title,
      tagline: parsed.tagline ?? "",
      synopsis: parsed.synopsis ?? "",
      genres: parsed.genres,
      tags: parsed.tags,
      cast: parsed.cast,
      director: parsed.director ?? "",
      releaseYear: parsed.releaseYear ?? new Date().getFullYear(),
      durationSeconds: parsed.durationSeconds ?? 0,
      maturityRating: parsed.maturityRating ?? "pg13",
      status: parsed.status ?? "draft",
      publishAt: parsed.publishAt ? new Date(parsed.publishAt) : null,
      posterUrl: parsed.posterUrl ?? "",
      backdropUrl: parsed.backdropUrl ?? "",
      collectionSlug: parsed.collectionSlug ?? null,
      weight: parsed.weight ?? 0,
      searchTerms: buildSearchTerms(parsed),
    })

    revalidatePath("/admin/catalog")
    revalidatePath("/")
    return { success: true, data: serializeTitle(title) }
  } catch (error) {
    return errorResult(error)
  }
}

export async function updateTitle(
  id: string,
  input: Partial<TitleInput>,
): Promise<CatalogResult<CatalogTitle>> {
  try {
    await requireAdminUser()
    const parsed = titleInputSchema.partial().parse(input)
    await connectDB()

    const update: Record<string, unknown> = { ...parsed }
    if (parsed.publishAt !== undefined) {
      update.publishAt = parsed.publishAt ? new Date(parsed.publishAt) : null
    }
    if (parsed.title || parsed.tagline || parsed.synopsis || parsed.genres || parsed.tags) {
      update.searchTerms = buildSearchTerms(parsed)
    }

    const doc = await VisionTitle.findByIdAndUpdate(id, { $set: update }, { new: true })
    if (!doc) return { success: false, error: "Title not found" }

    revalidatePath("/admin/catalog")
    revalidatePath(`/title/${doc.slug}`)
    revalidatePath("/")
    return { success: true, data: serializeTitle(doc) }
  } catch (error) {
    return errorResult(error)
  }
}

export async function deleteTitle(id: string): Promise<CatalogResult<true>> {
  try {
    await requireAdminUser()
    await connectDB()
    await VisionTitle.findByIdAndDelete(id)
    await VisionAsset.updateMany({ titleId: id }, { $set: { titleId: null } })
    revalidatePath("/admin/catalog")
    revalidatePath("/")
    return { success: true, data: true }
  } catch (error) {
    return errorResult(error)
  }
}

interface CreateUploadInput {
  titleId: string | null
  kind: "trailer" | "feature" | "preview" | "extra"
  signed?: boolean
}

/**
 * Starts a direct upload with the configured video host (VIDEO_UPLOAD_PROVIDER,
 * Mux by default) and records the asset. The browser then sends the file to
 * `uploadUrl` with `uploadMethod`: Mux takes a raw PUT, Cloudflare a form POST.
 */
export async function createVideoDirectUpload(
  input: CreateUploadInput,
): Promise<CatalogResult<{ uploadUrl: string; uploadMethod: "PUT" | "POST"; assetId: string }>> {
  try {
    const admin = input.titleId ? await requireTitleEditor(input.titleId) : await requireAdminUser()
    await connectDB()

    const title = input.titleId ? await VisionTitle.findById(input.titleId) : null
    const signed = input.signed !== false
    const externalId = `vision_${Date.now().toString(36)}_${Math.random()
      .toString(36)
      .slice(2, 8)}`

    if (env.video.uploadProvider === "mux") {
      // The upload URL only answers CORS for this origin, so use the page's own.
      const origin = (await headers()).get("origin") || env.appUrl
      const upload = await createMuxDirectUpload({ passthrough: externalId, corsOrigin: origin, signed })
      const asset = await VisionAsset.create({
        externalId,
        titleId: input.titleId,
        kind: input.kind,
        status: "uploading",
        provider: "mux",
        muxUploadId: upload.id,
        signed,
        uploadedBy: admin.userId,
      })
      return { success: true, data: { uploadUrl: upload.url, uploadMethod: "PUT", assetId: String(asset._id) } }
    }

    const upload = await createCloudflareDirectUpload({
      title: title?.title ?? "WorldStreet Vision upload",
      requireSignedUrls: signed,
    })
    const asset = await VisionAsset.create({
      externalId,
      titleId: input.titleId,
      kind: input.kind,
      status: "uploading",
      provider: "cloudflare",
      cloudflareVideoUid: upload.videoUid,
      signed,
      uploadedBy: admin.userId,
    })

    return {
      success: true,
      data: { uploadUrl: upload.uploadUrl, uploadMethod: "POST", assetId: String(asset._id) },
    }
  } catch (error) {
    return errorResult(error)
  }
}

/**
 * Lightweight poll target used by the admin upload UI to wait for Cloudflare
 * to finish transcoding (uploading → preparing → ready). Returns the live
 * status so the slot can show "Processing…" and refresh once ready.
 */
export async function getAssetProcessingStatus(
  assetId: string,
): Promise<
  CatalogResult<{
    status: "uploading" | "preparing" | "ready" | "errored"
    durationSeconds: number
    aspectRatio: string
    errorMessage: string
  }>
> {
  try {
    await connectDB()
    const asset = await VisionAsset.findById(assetId)
    if (!asset) return { success: false, error: "Asset not found" }
    if (asset.titleId) await requireTitleEditor(asset.titleId)
    else await requireAdminUser()
    // Webhooks can't reach a laptop, and may lag in production: ask Mux directly.
    if (asset.provider === "mux" && asset.status !== "ready" && asset.status !== "errored") {
      await syncMuxAsset(asset).catch((error) => console.error("[vision/mux-sync]", error))
    }
    return {
      success: true,
      data: {
        status: asset.status,
        durationSeconds: asset.durationSeconds,
        aspectRatio: asset.aspectRatio,
        errorMessage: asset.errorMessage ?? "",
      },
    }
  } catch (error) {
    return errorResult(error)
  }
}

async function syncMuxAsset(asset: InstanceType<typeof VisionAsset>) {
  let muxAssetId = asset.muxAssetId
  if (!muxAssetId && asset.muxUploadId) {
    const upload = await getMuxUpload(asset.muxUploadId)
    if (upload.status === "errored" || upload.status === "cancelled" || upload.status === "timed_out") {
      asset.status = "errored"
      asset.errorMessage = upload.error?.message || `Upload ${upload.status.replace("_", " ")}.`
      await asset.save()
      return
    }
    muxAssetId = upload.asset_id ?? null
  }
  if (!muxAssetId) return
  asset.set(muxAssetFields(await getMuxAsset(muxAssetId), asset.signed))
  await asset.save()
}

export async function attachAssetToTitle(
  titleId: string,
  assetId: string,
  role: "trailer" | "feature",
): Promise<CatalogResult<CatalogTitle>> {
  try {
    await requireTitleEditor(titleId)
    await connectDB()
    const asset = await VisionAsset.findById(assetId, { titleId: 1 })
    if (!asset || (asset.titleId && asset.titleId !== titleId)) {
      return { success: false, error: "Asset not found" }
    }
    const update =
      role === "trailer"
        ? { trailerAssetId: assetId }
        : { mainAssetId: assetId }
    const title = await VisionTitle.findByIdAndUpdate(titleId, { $set: update }, { new: true })
    if (!title) return { success: false, error: "Title not found" }
    await VisionAsset.findByIdAndUpdate(assetId, { $set: { titleId: titleId } })
    revalidatePath("/admin/catalog")
    revalidatePath(`/title/${title.slug}`)
    return { success: true, data: serializeTitle(title) }
  } catch (error) {
    return errorResult(error)
  }
}

export async function upsertRail(
  rail: Partial<CatalogRail> & { label: string; slug?: string },
): Promise<CatalogResult<CatalogRail>> {
  try {
    await requireAdminUser()
    await connectDB()

    const slug = slugify(rail.slug ?? rail.label)
    if (!slug) return { success: false, error: "Invalid slug" }

    const doc = await VisionRail.findOneAndUpdate(
      { slug },
      {
        $set: {
          label: rail.label,
          kind: rail.kind ?? "manual",
          manualSlugs: rail.manualSlugs ?? [],
          genreFilter: rail.genreFilter ?? null,
          position: rail.position ?? 100,
          isActive: rail.isActive ?? true,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    )
    revalidatePath("/")
    revalidatePath("/admin/rails")
    return { success: true, data: serializeRail(doc) }
  } catch (error) {
    return errorResult(error)
  }
}

function buildSearchTerms(input: Partial<TitleInput>): string[] {
  const parts = [
    input.title,
    input.tagline,
    input.synopsis,
    ...(input.genres ?? []),
    ...(input.tags ?? []),
    ...(input.cast ?? []),
    input.director,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase()
  return Array.from(new Set(parts.split(/[^a-z0-9]+/g).filter((s) => s.length > 2))).slice(0, 64)
}

/**
 * Admins can edit any title; an approved producer can edit media on titles
 * they own (used by the Studio uploader, which reuses these actions).
 */
async function requireTitleEditor(titleId: string): Promise<VisionAuthUser> {
  const user = await requireAuthUser()
  if (user.role === "admin") return user
  await connectDB()
  const title = await VisionTitle.findById(titleId, { producerId: 1, status: 1 })
  if (!title?.producerId) throw new ForbiddenError()
  const producer = await VisionProducer.findById(title.producerId, { authUserId: 1, status: 1 })
  if (!producer || producer.authUserId !== user.userId || producer.status !== "approved") {
    throw new ForbiddenError()
  }
  return user
}

function errorResult<T>(error: unknown): CatalogResult<T> {
  if (error instanceof z.ZodError) {
    return { success: false, error: error.errors.map((e) => e.message).join(", ") }
  }
  if (error instanceof Error) {
    if (error.name === "UnauthorizedError") return { success: false, error: "Unauthorized" }
    if (error.name === "ForbiddenError") return { success: false, error: "Forbidden" }
    console.error("[vision/catalog]", error)
    return { success: false, error: error.message }
  }
  return { success: false, error: "Unknown error" }
}
