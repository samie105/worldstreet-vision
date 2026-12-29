import type {
  IVisionTitlePricing,
  IVisionTitleRentals,
  VisionMaturityRating,
  VisionTitleLicence,
  VisionTitleStatus,
} from "@/models/VisionTitle"

export type TitleKind = "movie" | "series"

export interface SeriesEpisode {
  _id: string
  seasonNumber: number
  episodeNumber: number
  title: string
  synopsis: string
  durationSeconds: number
  posterUrl: string
  thumbnailUrl: string
  /** Asset id used by the watch route (`/watch/[assetId]`). */
  assetId: string
  cloudflareVideoUid: string | null
  demoPlaybackUrl?: string
  /** Set by markComingSoon: this episode has no video to watch. */
  comingSoon?: boolean
}

export interface SeriesSeason {
  number: number
  label: string
  episodes: SeriesEpisode[]
}

export interface CatalogTitle {
  _id: string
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
  publishAt: string | null
  posterUrl: string
  backdropUrl: string
  trailerAssetId: string | null
  mainAssetId: string | null
  collectionSlug: string | null
  episodeNumber: number | null
  seasonNumber: number | null
  weight: number
  createdAt: string
  updatedAt: string
  /** TMDB movie id when the title has been enriched. Optional — mock data omits it. */
  tmdbId?: number | null
  /** IMDb id when the title has been enriched from OMDb. Optional — mock data omits it. */
  imdbId?: string | null
  /** Movie or multi-episode series. Defaults to "movie". */
  kind: TitleKind
  /** Short URL (HLS) used for hover-to-preview cards. */
  previewClipUrl: string | null
  /** Surface label rendered as a "New", "Recently Added", etc. badge. */
  badge: TitleBadge | null
  /** Marketing logo treatment used in heros and series cards. */
  logoText: string
  /** Populated on series detail responses only. */
  seasons?: SeriesSeason[]
  /** Marketplace fields. Optional so mock/demo titles stay valid; read via lib/marketplace/pricing.ts. */
  producerId?: string | null
  reviewNote?: string
  licence?: VisionTitleLicence
  /** Imported films only: where an admin can check the film and its licence. */
  sourceUrl?: string
  licenceUrl?: string
  /** Who made a free film, shown to viewers with its licence. */
  credit?: string
  pricing?: IVisionTitlePricing
  rentals?: IVisionTitleRentals
  viewCount?: number
  /** Set by markComingSoon: there is nothing to watch yet. */
  comingSoon?: boolean
}

export type TitleBadge =
  | "new-release"
  | "new-season"
  | "recently-added"
  | "leaving-soon"
  | "top10"
  | "exclusive"

export interface CatalogAsset {
  _id: string
  externalId: string
  titleId: string | null
  kind: "trailer" | "feature" | "preview" | "extra"
  status: "uploading" | "preparing" | "ready" | "errored"
  errorMessage: string
  /** Optional on mock/seed data; serializeAsset always sets them. */
  provider?: "cloudflare" | "mux"
  cloudflareVideoUid: string | null
  muxPlaybackId?: string | null
  demoPlaybackUrl?: string
  demoPosterUrl?: string
  /** The direct URL is a stand-in clip or a dead link, so there is no real film. */
  unavailable?: boolean
  signed: boolean
  durationSeconds: number
  aspectRatio: string
  posterTimeSeconds: number
  captions: { language: string; label: string; url: string }[]
  uploadedBy: string
  createdAt: string
  updatedAt: string
}

export interface CatalogRail {
  _id: string
  slug: string
  label: string
  kind: "manual" | "trending" | "newest" | "continue" | "genre"
  position: number
  isActive: boolean
  manualSlugs: string[]
  genreFilter: string | null
}

export interface RailWithTitles {
  rail: CatalogRail
  titles: CatalogTitle[]
}

export interface ContinueWatchingItem {
  title: CatalogTitle
  asset: CatalogAsset | null
  positionSeconds: number
  durationSeconds: number
  completed: boolean
  lastWatchedAt: string
}
