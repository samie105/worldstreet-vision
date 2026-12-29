"use server"

import { revalidatePath } from "next/cache"
import mongoose from "mongoose"
import { z } from "zod"

import { requireAdminUser, requireAuthUser } from "@/lib/auth/clerk"
import { connectDB } from "@/lib/db/mongodb"
import { cashableTypes, PLATFORM_EARNER, PRODUCER_EARNINGS, releaseMaturedEarnings } from "@/lib/marketplace/ledger"
import { getPayoutGate } from "@/lib/marketplace/producers"
import { actionError, fail, newRef, ok, type ActionResult } from "@/lib/marketplace/result"
import { creditWalletUsd, walletErrorMessage } from "@/lib/payments/wallet"
import VisionEntitlement from "@/models/VisionEntitlement"
import VisionLedgerEntry from "@/models/VisionLedgerEntry"
import VisionSettings from "@/models/VisionSettings"

/**
 * Move everything available to the signed-in earner's WorldStreet wallet. Film
 * earnings stay put until the channel has the followers and views to cash out.
 * Rows are claimed with a payoutRef first, so two clicks can't pay twice;
 * if the wallet refuses, the claim is released and nothing changes.
 */
export async function requestPayout(): Promise<ActionResult<{ amountMinor: number; payoutRef: string }>> {
  try {
    const user = await requireAuthUser()
    await connectDB()
    await releaseMaturedEarnings(user.userId)
    const gate = await getPayoutGate(user.userId)

    const payoutRef = newRef("payout")
    await VisionLedgerEntry.updateMany(
      { earnerUserId: user.userId, status: "available", payoutRef: "", type: { $in: cashableTypes(gate) } },
      { $set: { payoutRef } },
    )
    const claimed = await VisionLedgerEntry.find({ payoutRef }, { amountMinor: 1 }).lean()
    const amountMinor = claimed.reduce((sum, r) => sum + r.amountMinor, 0)
    if (amountMinor <= 0) {
      await VisionLedgerEntry.updateMany({ payoutRef }, { $set: { payoutRef: "" } })
      const locked =
        !gate.unlocked &&
        (await VisionLedgerEntry.exists({
          earnerUserId: user.userId,
          status: "available",
          type: { $in: PRODUCER_EARNINGS },
        }))
      if (locked) {
        const n = gate.threshold.toLocaleString("en")
        return fail(`Cash-out unlocks at ${n} followers and ${n} views. Your earnings are kept for you until then.`)
      }
      return fail("Nothing is ready to pay out yet. Sales become available after the hold period.")
    }

    const credit = await creditWalletUsd({
      userId: user.userId,
      amountMinor,
      creditRef: payoutRef,
      description: `Vision earnings payout (${claimed.length} item${claimed.length === 1 ? "" : "s"})`,
      metadata: { rows: claimed.length },
    })
    if (!credit.ok) {
      await VisionLedgerEntry.updateMany({ payoutRef }, { $set: { payoutRef: "" } })
      return fail(walletErrorMessage(credit.code, credit.message))
    }

    await VisionLedgerEntry.updateMany({ payoutRef }, { $set: { status: "paid_out" } })
    await VisionLedgerEntry.create({
      type: "payout",
      status: "settled",
      earnerUserId: user.userId,
      amountMinor: -amountMinor,
      grossMinor: amountMinor,
      chargeRef: payoutRef,
      walletRef: credit.walletRef,
      payoutRef,
      description: "Paid out to WorldStreet wallet",
    })
    revalidatePath("/studio/earnings")
    return ok({ amountMinor, payoutRef })
  } catch (error) {
    return actionError(error, "requestPayout")
  }
}

const settingsSchema = z.object({
  commissionPct: z.number().min(0).max(100),
  monetiseThreshold: z.number().int().min(0).max(1_000_000),
  defaultAccessHours: z.number().int().min(1).max(24 * 30),
  payoutHoldDays: z.number().int().min(0).max(90),
  viewThresholdSeconds: z.number().int().min(1).max(60 * 60),
  ngnPerUsd: z.number().min(0).max(1_000_000),
  ghsPerUsd: z.number().min(0).max(1_000_000),
  kesPerUsd: z.number().min(0).max(1_000_000),
  zarPerUsd: z.number().min(0).max(1_000_000),
  gbpPerUsd: z.number().min(0).max(1_000_000),
  eurPerUsd: z.number().min(0).max(1_000_000),
})

export async function updateMarketplaceSettings(
  input: z.input<typeof settingsSchema>,
): Promise<ActionResult> {
  try {
    const admin = await requireAdminUser()
    const s = settingsSchema.parse(input)
    await connectDB()
    await VisionSettings.updateOne(
      { key: "global" },
      { $set: { ...s, updatedBy: admin.userId }, $setOnInsert: { key: "global" } },
      { upsert: true },
    )
    // Local-currency rates show on every page, so refresh them all.
    revalidatePath("/", "layout")
    return ok(true)
  } catch (error) {
    return actionError(error, "updateMarketplaceSettings")
  }
}

/**
 * Admin refund of a pay-to-watch purchase. Only while the earner's share has
 * not been paid out; the viewer gets the full price back and access ends.
 */
export async function refundPurchase(entitlementId: string): Promise<ActionResult<{ amountMinor: number }>> {
  try {
    await requireAdminUser()
    if (!mongoose.isValidObjectId(entitlementId)) return fail("Bad id")
    await connectDB()
    const ent = await VisionEntitlement.findById(entitlementId)
    if (!ent) return fail("Purchase not found")
    const rows = await VisionLedgerEntry.find({ chargeRef: ent.chargeRef })
    if (rows.some((r) => r.status === "refunded")) return fail("Already refunded.")
    if (rows.some((r) => r.status === "paid_out" || r.payoutRef)) {
      return fail("The producer has already been paid for this sale.")
    }
    const credit = await creditWalletUsd({
      userId: ent.authUserId,
      amountMinor: ent.priceUsdMinor,
      creditRef: `refund_${ent.chargeRef}`,
      description: "Vision refund",
      metadata: { titleId: ent.titleId },
    })
    if (!credit.ok) return fail(walletErrorMessage(credit.code, credit.message))
    await VisionLedgerEntry.updateMany({ chargeRef: ent.chargeRef }, { $set: { status: "refunded" } })
    await VisionLedgerEntry.updateOne(
      { chargeRef: ent.chargeRef, type: "refund" },
      {
        $setOnInsert: {
          type: "refund",
          status: "settled",
          earnerUserId: PLATFORM_EARNER,
          payerUserId: ent.authUserId,
          titleId: ent.titleId,
          amountMinor: -ent.priceUsdMinor,
          grossMinor: ent.priceUsdMinor,
          chargeRef: ent.chargeRef,
          walletRef: credit.walletRef,
          description: "Refund to viewer",
        },
      },
      { upsert: true },
    )
    ent.expiresAt = new Date()
    await ent.save()
    revalidatePath("/admin")
    return ok({ amountMinor: ent.priceUsdMinor })
  } catch (error) {
    return actionError(error, "refundPurchase")
  }
}
