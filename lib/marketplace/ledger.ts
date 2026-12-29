import "server-only"

import { connectDB } from "@/lib/db/mongodb"
import VisionLedgerEntry, { type VisionLedgerType } from "@/models/VisionLedgerEntry"

import { splitCharge } from "./money"
import { getPayoutGate, type PayoutGate } from "./producers"
import { getMarketplaceSettings } from "./settings"

export const PLATFORM_EARNER = "platform"

/** What a producer's own films earn. Cashing these out waits for the channel's reach. */
export const PRODUCER_EARNINGS: VisionLedgerType[] = ["sale", "rental_fee"]
/** What a renter earns from viewers in their area. They paid for that, so it is never locked. */
export const RENTER_EARNINGS: VisionLedgerType[] = ["region_sale"]

/** The kinds of earnings this user can cash out right now. */
export function cashableTypes(gate: PayoutGate): VisionLedgerType[] {
  return gate.unlocked ? [...PRODUCER_EARNINGS, ...RENTER_EARNINGS] : RENTER_EARNINGS
}

/**
 * Record a successful wallet charge as two ledger rows: the earner's share
 * (pending until the payout hold passes) and Vision's fee (settled at once).
 * Upserts on (chargeRef, type), so calling it twice for one charge is a no-op.
 */
export async function recordCharge(input: {
  type: Extract<VisionLedgerType, "sale" | "rental_fee" | "region_sale">
  chargeRef: string
  walletRef: string
  grossMinor: number
  commissionPct: number
  earnerUserId: string
  payerUserId: string
  producerId: string | null
  titleId: string | null
  licenseId?: string | null
  description: string
}) {
  await connectDB()
  const settings = await getMarketplaceSettings()
  const { earnerMinor, platformMinor } = splitCharge(input.grossMinor, input.commissionPct)
  const availableAt = new Date(Date.now() + settings.payoutHoldDays * 24 * 60 * 60 * 1000)
  const base = {
    chargeRef: input.chargeRef,
    walletRef: input.walletRef,
    grossMinor: input.grossMinor,
    commissionPct: input.commissionPct,
    payerUserId: input.payerUserId,
    producerId: input.producerId,
    titleId: input.titleId,
    licenseId: input.licenseId ?? null,
    description: input.description,
  }
  await VisionLedgerEntry.bulkWrite([
    {
      updateOne: {
        filter: { chargeRef: input.chargeRef, type: input.type },
        update: {
          $setOnInsert: {
            ...base,
            type: input.type,
            status: settings.payoutHoldDays > 0 ? "pending" : "available",
            earnerUserId: input.earnerUserId,
            amountMinor: earnerMinor,
            availableAt,
          },
        },
        upsert: true,
      },
    },
    {
      updateOne: {
        filter: { chargeRef: input.chargeRef, type: "platform_fee" },
        update: {
          $setOnInsert: {
            ...base,
            type: "platform_fee",
            status: "settled",
            earnerUserId: PLATFORM_EARNER,
            amountMinor: platformMinor,
            availableAt: new Date(),
          },
        },
        upsert: true,
      },
    },
  ])
  return { earnerMinor, platformMinor }
}

/** Flip pending rows whose hold period has passed to `available`. Cheap; call on read. */
export async function releaseMaturedEarnings(earnerUserId: string) {
  await connectDB()
  await VisionLedgerEntry.updateMany(
    { earnerUserId, status: "pending", availableAt: { $lte: new Date() } },
    { $set: { status: "available" } },
  )
}

export interface EarningsSummary {
  pendingMinor: number
  /** Can be cashed out now. */
  availableMinor: number
  /** Past the refund hold, but waiting for the channel to reach the cash-out threshold. */
  lockedMinor: number
  paidOutMinor: number
  lifetimeMinor: number
}

export async function getEarningsSummary(earnerUserId: string): Promise<EarningsSummary> {
  await releaseMaturedEarnings(earnerUserId)
  const gate = await getPayoutGate(earnerUserId)
  const rows = await VisionLedgerEntry.aggregate<{ _id: { status: string; type: VisionLedgerType }; total: number }>([
    {
      $match: {
        earnerUserId,
        type: { $in: [...PRODUCER_EARNINGS, ...RENTER_EARNINGS] },
      },
    },
    { $group: { _id: { status: "$status", type: "$type" }, total: { $sum: "$amountMinor" } } },
  ])
  const sum = (status: string, types?: VisionLedgerType[]) =>
    rows
      .filter((r) => r._id.status === status && (!types || types.includes(r._id.type)))
      .reduce((total, r) => total + r.total, 0)
  const pendingMinor = sum("pending")
  const availableMinor = sum("available", cashableTypes(gate))
  const lockedMinor = sum("available") - availableMinor
  const paidOutMinor = sum("paid_out")
  return {
    pendingMinor,
    availableMinor,
    lockedMinor,
    paidOutMinor,
    lifetimeMinor: pendingMinor + availableMinor + lockedMinor + paidOutMinor,
  }
}
