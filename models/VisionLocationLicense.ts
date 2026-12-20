import mongoose, { Schema, type Document, type Model } from "mongoose"

/**
 * - `regional`  — renter holds the title for an area; viewers there pay the
 *                 renter's price and the renter earns from each view.
 * - `sponsored` — renter pays so everyone in the area watches free.
 * - `screening` — renter shows the film at a venue through a code-gated player.
 */
export type VisionLicenseMode = "regional" | "sponsored" | "screening"
export type VisionLicenseStatus = "active" | "cancelled"

export interface IVisionLocationLicense extends Document {
  titleId: string
  producerId: string
  renterUserId: string
  renterName: string
  mode: VisionLicenseMode
  /** ISO-3166 alpha-2, upper case. Screenings also record where the venue is. */
  country: string
  /** Optional city narrowing ("Lagos"). Empty = the whole country. */
  city: string
  startsAt: Date
  endsAt: Date
  days: number
  feeUsdMinor: number
  /** Regional only: what each viewer in the area pays the renter. */
  viewerPriceUsdMinor: number
  /** Screening only. */
  venueName: string
  screeningCode: string
  status: VisionLicenseStatus
  chargeRef: string
  walletRef: string
  createdAt: Date
  updatedAt: Date
}

const VisionLocationLicenseSchema = new Schema<IVisionLocationLicense>(
  {
    titleId: { type: String, required: true, index: true },
    producerId: { type: String, required: true, index: true },
    renterUserId: { type: String, required: true, index: true },
    renterName: { type: String, default: "" },
    mode: { type: String, enum: ["regional", "sponsored", "screening"], required: true },
    country: { type: String, required: true, uppercase: true },
    city: { type: String, default: "" },
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, required: true },
    days: { type: Number, required: true, min: 1 },
    feeUsdMinor: { type: Number, required: true, min: 0 },
    viewerPriceUsdMinor: { type: Number, default: 0, min: 0 },
    venueName: { type: String, default: "" },
    screeningCode: { type: String, default: "", index: true },
    status: { type: String, enum: ["active", "cancelled"], default: "active" },
    chargeRef: { type: String, required: true, unique: true },
    walletRef: { type: String, default: "" },
  },
  { timestamps: true, collection: "vision_location_licenses" },
)

VisionLocationLicenseSchema.index({ titleId: 1, country: 1, startsAt: 1, endsAt: 1 })

const VisionLocationLicense: Model<IVisionLocationLicense> =
  (mongoose.models.VisionLocationLicense as Model<IVisionLocationLicense>) ??
  mongoose.model<IVisionLocationLicense>("VisionLocationLicense", VisionLocationLicenseSchema)

export default VisionLocationLicense
