import mongoose, { Schema, type Document, type Model } from "mongoose"

/**
 * Append-only money record. Every wallet charge writes one row for the
 * earner's share and one `platform_fee` row, so the two always sum to the
 * amount charged. Payouts move earner rows from `available` to `paid_out`
 * and add a `payout` row carrying the wallet reference.
 *
 *  sale          producer's share of a pay-to-watch purchase
 *  rental_fee    producer's share of a location licence (any mode)
 *  region_sale   renter's share of a view bought inside their regional licence
 *  platform_fee  Vision's commission on any of the above
 *  payout        credit of available earnings to the earner's wallet
 *  refund        reversal of a charge back to the viewer's wallet
 */
export type VisionLedgerType =
  | "sale"
  | "rental_fee"
  | "region_sale"
  | "platform_fee"
  | "payout"
  | "refund"

/** pending → available after the hold period → paid_out once credited. */
export type VisionLedgerStatus = "pending" | "available" | "paid_out" | "settled" | "refunded"

export interface IVisionLedgerEntry extends Document {
  type: VisionLedgerType
  status: VisionLedgerStatus
  /** Clerk user id of whoever earns this row ("platform" for fees). */
  earnerUserId: string
  producerId: string | null
  titleId: string | null
  licenseId: string | null
  /** Clerk id of the wallet that was charged. */
  payerUserId: string
  amountMinor: number
  /** Gross amount of the charge this row belongs to. */
  grossMinor: number
  commissionPct: number
  chargeRef: string
  walletRef: string
  payoutRef: string
  /** When a pending row becomes available for payout. */
  availableAt: Date
  description: string
  createdAt: Date
  updatedAt: Date
}

const VisionLedgerEntrySchema = new Schema<IVisionLedgerEntry>(
  {
    type: {
      type: String,
      enum: ["sale", "rental_fee", "region_sale", "platform_fee", "payout", "refund"],
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ["pending", "available", "paid_out", "settled", "refunded"],
      default: "pending",
      index: true,
    },
    earnerUserId: { type: String, required: true, index: true },
    producerId: { type: String, default: null, index: true },
    titleId: { type: String, default: null, index: true },
    licenseId: { type: String, default: null },
    payerUserId: { type: String, default: "" },
    amountMinor: { type: Number, required: true },
    grossMinor: { type: Number, default: 0 },
    commissionPct: { type: Number, default: 0 },
    chargeRef: { type: String, required: true, index: true },
    walletRef: { type: String, default: "" },
    payoutRef: { type: String, default: "" },
    availableAt: { type: Date, default: Date.now },
    description: { type: String, default: "" },
  },
  { timestamps: true, collection: "vision_ledger" },
)

// One row per (charge, type) — makes ledger writes idempotent on retries.
VisionLedgerEntrySchema.index({ chargeRef: 1, type: 1 }, { unique: true })

const VisionLedgerEntry: Model<IVisionLedgerEntry> =
  (mongoose.models.VisionLedgerEntry as Model<IVisionLedgerEntry>) ??
  mongoose.model<IVisionLedgerEntry>("VisionLedgerEntry", VisionLedgerEntrySchema)

export default VisionLedgerEntry
