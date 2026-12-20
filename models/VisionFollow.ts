import mongoose, { Schema, type Document, type Model } from "mongoose"

export interface IVisionFollow extends Document {
  followerUserId: string
  producerId: string
  createdAt: Date
}

const VisionFollowSchema = new Schema<IVisionFollow>(
  {
    followerUserId: { type: String, required: true, index: true },
    producerId: { type: String, required: true, index: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: "vision_follows" },
)

VisionFollowSchema.index({ followerUserId: 1, producerId: 1 }, { unique: true })

const VisionFollow: Model<IVisionFollow> =
  (mongoose.models.VisionFollow as Model<IVisionFollow>) ??
  mongoose.model<IVisionFollow>("VisionFollow", VisionFollowSchema)

export default VisionFollow
