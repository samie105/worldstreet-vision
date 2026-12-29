import mongoose, { Schema, type Document, type Model } from "mongoose"

/** A poster or backdrop a producer uploaded. Served by /api/images/[id]. */
export interface IVisionImage extends Document<string> {
  _id: string
  uploadedBy: string
  contentType: string
  data: Buffer
  createdAt: Date
}

const VisionImageSchema = new Schema<IVisionImage>(
  {
    // A random id: it is the image's public address.
    _id: { type: String, required: true },
    uploadedBy: { type: String, required: true },
    contentType: { type: String, required: true },
    data: { type: Buffer, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: "vision_images" },
)

VisionImageSchema.index({ uploadedBy: 1, createdAt: -1 })

const VisionImage: Model<IVisionImage> =
  (mongoose.models.VisionImage as Model<IVisionImage>) ??
  mongoose.model<IVisionImage>("VisionImage", VisionImageSchema)

export default VisionImage
