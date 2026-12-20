import mongoose, { Schema, type Document, type Model } from "mongoose"

export type VisionEntitlementSource = "purchase" | "region"

/**
 * The right to watch one title for a window of time, bought from the wallet.
 * `purchase` = the producer's own price; `region` = bought from a regional
 * rights holder's price inside their licensed area. Sponsored areas and
 * screenings are checked against the licence directly and need no row here.
 */
export interface IVisionEntitlement extends Document {
  authUserId: string
  titleId: string
  source: VisionEntitlementSource
  /** Set when `source` is `region`. */
  licenseId: string | null
  priceUsdMinor: number
  chargeRef: string
  walletRef: string
  startsAt: Date
  expiresAt: Date
  createdAt: Date
}

const VisionEntitlementSchema = new Schema<IVisionEntitlement>(
  {
    authUserId: { type: String, required: true, index: true },
    titleId: { type: String, required: true, index: true },
    source: { type: String, enum: ["purchase", "region"], default: "purchase" },
    licenseId: { type: String, default: null },
    priceUsdMinor: { type: Number, required: true, min: 0 },
    chargeRef: { type: String, required: true, unique: true },
    walletRef: { type: String, default: "" },
    startsAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true, index: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: "vision_entitlements" },
)

VisionEntitlementSchema.index({ authUserId: 1, titleId: 1, expiresAt: -1 })

const VisionEntitlement: Model<IVisionEntitlement> =
  (mongoose.models.VisionEntitlement as Model<IVisionEntitlement>) ??
  mongoose.model<IVisionEntitlement>("VisionEntitlement", VisionEntitlementSchema)

export default VisionEntitlement
