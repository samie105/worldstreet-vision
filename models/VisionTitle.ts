import mongoose, { Schema, type Document, type Model } from "mongoose"

export type VisionTitleStatus =
  | "draft"
  | "scheduled"
  | "published"
  | "archived"
  /** Producer submitted it; waiting on an admin. */
  | "pending_review"
  /** Admin sent it back with a `reviewNote`. */
  | "rejected"

/** owned = a producer's own film; the rest are free-to-stream sources. */
export type VisionTitleLicence = "owned" | "public-domain" | "cc" | "demo"

export interface IVisionTitlePricing {
  mode: "free" | "paid"
  /** USD cents a viewer pays to unlock the film. */
  priceUsdMinor: number
  /** Hours a purchase stays open. 0 = use the platform default. */
  accessHours: number
}

export interface IVisionTitleRentals {
  enabled: boolean
  regionalPerDayUsdMinor: number
  sponsoredPerDayUsdMinor: number
  screeningPerDayUsdMinor: number
  /** When true, only one licence may cover a given country at a time. */
  exclusive: boolean
}
export type VisionMaturityRating = "g" | "pg" | "pg13" | "r"

export interface IVisionTitle extends Document {
  slug: string
  title: string
  tagline: string
  synopsis: string
  genres: string[]
  tags: string[]
  cast: string[]
  director: string
  releaseYear: number
  durationSeconds: number
  maturityRating: VisionMaturityRating
  status: VisionTitleStatus
  publishAt: Date | null
  posterUrl: string
  backdropUrl: string
  trailerAssetId: string | null
  mainAssetId: string | null
  /** Optional collection or season. */
  collectionSlug: string | null
  episodeNumber: number | null
  seasonNumber: number | null
  /** Search keywords pre-computed for fuzzy matching. */
  searchTerms: string[]
  /** Sort weight used by curated rails. Higher comes first. */
  weight: number
  /** TMDB movie id once metadata enrichment has been applied. */
  tmdbId?: number | null
  /** IMDb id ("tt3896198") once OMDb metadata enrichment has been applied. */
  imdbId?: string | null
  /** Owning producer (VisionProducer._id). Null for house/admin titles. */
  producerId: string | null
  reviewNote: string
  licence: VisionTitleLicence
  /** archive.org item this film was imported from. One title per item. */
  archiveItemId?: string | null
  /** Where the film and its licence claim can be checked by an admin. */
  sourceUrl?: string
  licenceUrl?: string
  /** Who made the film. Creative Commons licences ask for this to be shown. */
  credit?: string
  pricing: IVisionTitlePricing
  rentals: IVisionTitleRentals
  /** Counted views (one per account), see lib/marketplace/views.ts. */
  viewCount: number
  createdAt: Date
  updatedAt: Date
}

const VisionTitleSchema = new Schema<IVisionTitle>(
  {
    slug: { type: String, required: true, unique: true, index: true, lowercase: true },
    title: { type: String, required: true },
    tagline: { type: String, default: "" },
    synopsis: { type: String, default: "" },
    genres: { type: [String], default: [], index: true },
    tags: { type: [String], default: [] },
    cast: { type: [String], default: [] },
    director: { type: String, default: "" },
    releaseYear: { type: Number, default: new Date().getFullYear() },
    durationSeconds: { type: Number, default: 0 },
    maturityRating: {
      type: String,
      enum: ["g", "pg", "pg13", "r"],
      default: "pg13",
    },
    status: {
      type: String,
      enum: ["draft", "scheduled", "published", "archived", "pending_review", "rejected"],
      default: "draft",
      index: true,
    },
    publishAt: { type: Date, default: null },
    posterUrl: { type: String, default: "" },
    backdropUrl: { type: String, default: "" },
    trailerAssetId: { type: String, default: null },
    mainAssetId: { type: String, default: null },
    collectionSlug: { type: String, default: null, index: true },
    episodeNumber: { type: Number, default: null },
    seasonNumber: { type: Number, default: null },
    searchTerms: { type: [String], default: [] },
    weight: { type: Number, default: 0 },
    // No default on purpose: unenriched docs must lack the path entirely so the
    // sparse unique index below skips them (a `null` default would collide).
    tmdbId: { type: Number },
    // Same deal for the OMDb/IMDb link — no default, sparse unique index.
    imdbId: { type: String },
    producerId: { type: String, default: null, index: true },
    reviewNote: { type: String, default: "" },
    licence: {
      type: String,
      enum: ["owned", "public-domain", "cc", "demo"],
      default: "owned",
    },
    // No default, for the sparse unique index below (see tmdbId).
    archiveItemId: { type: String },
    sourceUrl: { type: String, default: "" },
    licenceUrl: { type: String, default: "" },
    credit: { type: String, default: "" },
    pricing: {
      mode: { type: String, enum: ["free", "paid"], default: "free" },
      priceUsdMinor: { type: Number, default: 0, min: 0 },
      accessHours: { type: Number, default: 0, min: 0 },
    },
    rentals: {
      enabled: { type: Boolean, default: false },
      regionalPerDayUsdMinor: { type: Number, default: 0, min: 0 },
      sponsoredPerDayUsdMinor: { type: Number, default: 0, min: 0 },
      screeningPerDayUsdMinor: { type: Number, default: 0, min: 0 },
      exclusive: { type: Boolean, default: false },
    },
    viewCount: { type: Number, default: 0 },
  },
  { timestamps: true, collection: "vision_titles" },
)

VisionTitleSchema.index({ title: "text", synopsis: "text", searchTerms: "text" })
VisionTitleSchema.index({ status: 1, publishAt: 1 })
VisionTitleSchema.index({ tmdbId: 1 }, { unique: true, sparse: true })
VisionTitleSchema.index({ imdbId: 1 }, { unique: true, sparse: true })
VisionTitleSchema.index({ archiveItemId: 1 }, { unique: true, sparse: true })

const VisionTitle: Model<IVisionTitle> =
  (mongoose.models.VisionTitle as Model<IVisionTitle>) ??
  mongoose.model<IVisionTitle>("VisionTitle", VisionTitleSchema)

export default VisionTitle
