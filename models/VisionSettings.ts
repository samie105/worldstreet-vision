import mongoose, { Schema, type Document, type Model } from "mongoose"

/** Singleton (key "global") for marketplace rules admins can change without a deploy. */
export interface IVisionSettings extends Document {
  key: string
  /** Percent of every charge Vision keeps. The earner gets the rest. */
  commissionPct: number
  /** Followers AND views a producer needs before ads on their films can earn them money. */
  monetiseThreshold: number
  /** Default hours a pay-to-watch purchase stays open. */
  defaultAccessHours: number
  /** Days a sale stays pending before it can be paid out (refund window). */
  payoutHoldDays: number
  /** Seconds watched (or 25% of the film, whichever is less) that count as a view. */
  viewThresholdSeconds: number
  /**
   * Local currency per US dollar, shown small beside dollar prices to viewers
   * in that country. Payments stay in dollars. 0 = don't show that currency.
   */
  ngnPerUsd: number
  ghsPerUsd: number
  kesPerUsd: number
  zarPerUsd: number
  gbpPerUsd: number
  eurPerUsd: number
  updatedBy: string
  updatedAt: Date
}

const VisionSettingsSchema = new Schema<IVisionSettings>(
  {
    key: { type: String, required: true, unique: true, default: "global" },
    commissionPct: { type: Number, default: 30, min: 0, max: 100 },
    monetiseThreshold: { type: Number, default: 500, min: 0 },
    defaultAccessHours: { type: Number, default: 48, min: 1 },
    payoutHoldDays: { type: Number, default: 7, min: 0 },
    viewThresholdSeconds: { type: Number, default: 120, min: 1 },
    ngnPerUsd: { type: Number, default: 1500, min: 0 },
    ghsPerUsd: { type: Number, default: 0, min: 0 },
    kesPerUsd: { type: Number, default: 0, min: 0 },
    zarPerUsd: { type: Number, default: 0, min: 0 },
    gbpPerUsd: { type: Number, default: 0, min: 0 },
    eurPerUsd: { type: Number, default: 0, min: 0 },
    updatedBy: { type: String, default: "" },
  },
  { timestamps: true, collection: "vision_settings" },
)

const VisionSettings: Model<IVisionSettings> =
  (mongoose.models.VisionSettings as Model<IVisionSettings>) ??
  mongoose.model<IVisionSettings>("VisionSettings", VisionSettingsSchema)

export default VisionSettings
