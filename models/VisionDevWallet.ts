import mongoose, { Schema, type Document, type Model } from "mongoose"

/**
 * DEV ONLY. Stand-in for the central WorldStreet wallet when WALLET_API_URL /
 * WALLET_SERVICE_TOKEN are not configured and NODE_ENV is not production.
 * `lib/payments/wallet.ts` refuses to use it in production.
 */
export interface IVisionDevWallet extends Document {
  userId: string
  usdMinor: number
  /** Idempotency keys already applied, newest last (capped). */
  appliedKeys: string[]
  updatedAt: Date
}

const VisionDevWalletSchema = new Schema<IVisionDevWallet>(
  {
    userId: { type: String, required: true, unique: true },
    usdMinor: { type: Number, default: 0 },
    appliedKeys: { type: [String], default: [] },
  },
  { timestamps: true, collection: "vision_dev_wallets" },
)

const VisionDevWallet: Model<IVisionDevWallet> =
  (mongoose.models.VisionDevWallet as Model<IVisionDevWallet>) ??
  mongoose.model<IVisionDevWallet>("VisionDevWallet", VisionDevWalletSchema)

export default VisionDevWallet
