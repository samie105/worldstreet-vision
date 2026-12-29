import mongoose, { Schema, type Document, type Model } from "mongoose"

export type VisionProducerStatus = "applied" | "approved" | "rejected" | "suspended"

/**
 * A producer channel. One per Clerk account, open as soon as someone joins. An
 * admin approves each film, and can suspend a channel. Payouts go to the same Clerk
 * id's central WorldStreet wallet, so no bank details are stored here.
 */
export interface IVisionProducer extends Document {
  authUserId: string
  email: string
  slug: string
  channelName: string
  bio: string
  avatarUrl: string
  country: string
  status: VisionProducerStatus
  reviewNote: string
  reviewedBy: string
  reviewedAt: Date | null
  followerCount: number
  totalViews: number
  /** Set the first time followers AND views both reach the threshold. Never unset. */
  payoutsUnlockedAt: Date | null
  /** Overrides the platform commission (percent kept by Vision) for this producer. */
  customCommissionPct: number | null
  createdAt: Date
  updatedAt: Date
}

const VisionProducerSchema = new Schema<IVisionProducer>(
  {
    authUserId: { type: String, required: true, unique: true, index: true },
    email: { type: String, default: "", lowercase: true },
    slug: { type: String, required: true, unique: true, index: true, lowercase: true },
    channelName: { type: String, required: true },
    bio: { type: String, default: "" },
    avatarUrl: { type: String, default: "" },
    country: { type: String, default: "" },
    status: {
      type: String,
      enum: ["applied", "approved", "rejected", "suspended"],
      default: "applied",
      index: true,
    },
    reviewNote: { type: String, default: "" },
    reviewedBy: { type: String, default: "" },
    reviewedAt: { type: Date, default: null },
    followerCount: { type: Number, default: 0 },
    totalViews: { type: Number, default: 0 },
    payoutsUnlockedAt: { type: Date, default: null },
    customCommissionPct: { type: Number, default: null, min: 0, max: 100 },
  },
  { timestamps: true, collection: "vision_producers" },
)

const VisionProducer: Model<IVisionProducer> =
  (mongoose.models.VisionProducer as Model<IVisionProducer>) ??
  mongoose.model<IVisionProducer>("VisionProducer", VisionProducerSchema)

export default VisionProducer
