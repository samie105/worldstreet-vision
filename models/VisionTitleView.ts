import mongoose, { Schema, type Document, type Model } from "mongoose"

/** One counted view per account per title — the unique index de-duplicates. */
export interface IVisionTitleView extends Document {
  authUserId: string
  titleId: string
  producerId: string | null
  createdAt: Date
}

const VisionTitleViewSchema = new Schema<IVisionTitleView>(
  {
    authUserId: { type: String, required: true },
    titleId: { type: String, required: true, index: true },
    producerId: { type: String, default: null, index: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: "vision_title_views" },
)

VisionTitleViewSchema.index({ authUserId: 1, titleId: 1 }, { unique: true })

const VisionTitleView: Model<IVisionTitleView> =
  (mongoose.models.VisionTitleView as Model<IVisionTitleView>) ??
  mongoose.model<IVisionTitleView>("VisionTitleView", VisionTitleViewSchema)

export default VisionTitleView
