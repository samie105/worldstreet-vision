import mongoose, { Schema, type Document, type Model } from "mongoose"

export type VisionAssetKind = "trailer" | "feature" | "preview" | "extra"
export type VisionAssetStatus = "uploading" | "preparing" | "ready" | "errored"
export type VisionVideoProvider = "cloudflare" | "mux"

export interface IVisionAssetCaption {
  language: string
  label: string
  url: string
}

export interface IVisionAsset extends Document {
  /** Internal id used by the catalog. */
  externalId: string
  titleId: string | null
  kind: VisionAssetKind
  status: VisionAssetStatus
  errorMessage: string
  /** Which video host holds this asset. Older docs have none: they are Cloudflare. */
  provider?: VisionVideoProvider
  /** Cloudflare Stream video UID. Direct uploads return this before the file is uploaded. */
  cloudflareVideoUid: string | null
  /** Mux direct-upload id (known at once), then the asset and its signed playback id. */
  muxUploadId?: string | null
  muxAssetId?: string | null
  muxPlaybackId?: string | null
  /** Whether this asset uses signed/private playback. */
  signed: boolean
  durationSeconds: number
  aspectRatio: string
  posterTimeSeconds: number
  captions: IVisionAssetCaption[]
  uploadedBy: string
  /** Direct MP4/HLS URL for free-to-stream sources (public domain, CC). Unsigned. */
  demoPlaybackUrl?: string
  demoPosterUrl?: string
  /** The direct URL, once it was found missing. Ignored after the URL is corrected. */
  deadPlaybackUrl?: string
  linkCheckedAt?: Date
  createdAt: Date
  updatedAt: Date
}

const VisionAssetSchema = new Schema<IVisionAsset>(
  {
    externalId: { type: String, required: true, unique: true, index: true },
    titleId: { type: String, default: null, index: true },
    kind: {
      type: String,
      enum: ["trailer", "feature", "preview", "extra"],
      default: "feature",
    },
    status: {
      type: String,
      enum: ["uploading", "preparing", "ready", "errored"],
      default: "uploading",
      index: true,
    },
    errorMessage: { type: String, default: "" },
    provider: { type: String, enum: ["cloudflare", "mux"] },
    cloudflareVideoUid: { type: String, default: null, index: true, sparse: true },
    muxUploadId: { type: String, default: null, index: true, sparse: true },
    muxAssetId: { type: String, default: null, index: true, sparse: true },
    muxPlaybackId: { type: String, default: null },
    signed: { type: Boolean, default: true },
    durationSeconds: { type: Number, default: 0 },
    aspectRatio: { type: String, default: "16:9" },
    posterTimeSeconds: { type: Number, default: 5 },
    captions: {
      type: [
        {
          language: { type: String, required: true },
          label: { type: String, required: true },
          url: { type: String, required: true },
        },
      ],
      default: [],
    },
    uploadedBy: { type: String, default: "" },
    // No defaults: older seeded docs carry these via the raw driver.
    demoPlaybackUrl: { type: String },
    demoPosterUrl: { type: String },
    deadPlaybackUrl: { type: String },
    linkCheckedAt: { type: Date },
  },
  { timestamps: true, collection: "vision_assets" },
)

const VisionAsset: Model<IVisionAsset> =
  (mongoose.models.VisionAsset as Model<IVisionAsset>) ??
  mongoose.model<IVisionAsset>("VisionAsset", VisionAssetSchema)

export default VisionAsset
