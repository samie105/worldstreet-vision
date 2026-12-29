"use server"

import { revalidatePath } from "next/cache"
import mongoose from "mongoose"
import { z } from "zod"

import { requireAuthUser } from "@/lib/auth/clerk"
import { getTitleById } from "@/lib/catalog/queries"
import { connectDB } from "@/lib/db/mongodb"
import { canWatch } from "@/lib/marketplace/access"
import { recordCharge } from "@/lib/marketplace/ledger"
import { commissionFor } from "@/lib/marketplace/producers"
import { actionError, fail, ok, type ActionResult } from "@/lib/marketplace/result"
import { getMarketplaceSettings } from "@/lib/marketplace/settings"
import { chargeWalletUsd, walletErrorMessage } from "@/lib/payments/wallet"
import VisionEntitlement from "@/models/VisionEntitlement"
import VisionLocationLicense from "@/models/VisionLocationLicense"
import VisionProducer from "@/models/VisionProducer"

const schema = z.object({
  titleId: z.string().refine((v) => mongoose.isValidObjectId(v), "Bad id"),
  /** Client-generated per click-session; makes double clicks charge once. */
  attemptId: z.string().regex(/^[a-zA-Z0-9-]{8,64}$/),
})

/**
 * Pay to watch. The server re-runs the access check and charges whatever
 * offer applies to this viewer right now (the producer's price, or a regional
 * rights holder's price inside their area) — the client never names a price.
 */
export async function purchaseAccess(
  input: z.input<typeof schema>,
): Promise<ActionResult<{ expiresAt: string; alreadyHadAccess: boolean }>> {
  try {
    const user = await requireAuthUser()
    const { titleId, attemptId } = schema.parse(input)
    const title = await getTitleById(titleId)
    if (!title || title.status !== "published") return fail("This film isn't available.")

    const decision = await canWatch(title, user)
    if (decision.allowed) {
      return ok({ expiresAt: decision.expiresAt ?? "", alreadyHadAccess: true })
    }
    if (decision.reason !== "payment-required") return fail(decision.message)

    const offer = decision.offer
    await connectDB()
    const chargeRef = `ppv_${user.userId}_${titleId}_${attemptId}`

    // A retry of the same attempt that already succeeded.
    const existing = await VisionEntitlement.findOne({ chargeRef }).lean()
    if (existing) return ok({ expiresAt: new Date(existing.expiresAt).toISOString(), alreadyHadAccess: true })

    if (title.comingSoon) return fail("This film is coming soon to Vision, so it can't be bought yet.")

    let earnerUserId: string
    let commissionPct: number
    let ledgerType: "sale" | "region_sale"
    const producer = title.producerId ? await VisionProducer.findById(title.producerId) : null
    if (offer.kind === "region") {
      const licence = await VisionLocationLicense.findById(offer.licenseId).lean()
      if (!licence) return fail("This regional offer has ended.")
      earnerUserId = licence.renterUserId
      commissionPct = (await getMarketplaceSettings()).commissionPct
      ledgerType = "region_sale"
    } else {
      if (!producer) return fail("This film isn't available.")
      earnerUserId = producer.authUserId
      commissionPct = await commissionFor(producer)
      ledgerType = "sale"
    }

    const charge = await chargeWalletUsd({
      userId: user.userId,
      amountMinor: offer.priceUsdMinor,
      chargeRef,
      description: `Vision · ${title.title} (${offer.accessHours}h)`,
      metadata: { titleId, kind: offer.kind, licenseId: offer.licenseId ?? null },
    })
    if (!charge.ok) return fail(walletErrorMessage(charge.code, charge.message))

    const expiresAt = new Date(Date.now() + offer.accessHours * 60 * 60 * 1000)
    await VisionEntitlement.updateOne(
      { chargeRef },
      {
        $setOnInsert: {
          authUserId: user.userId,
          titleId,
          source: offer.kind === "region" ? "region" : "purchase",
          licenseId: offer.licenseId ?? null,
          priceUsdMinor: offer.priceUsdMinor,
          chargeRef,
          walletRef: charge.walletRef,
          startsAt: new Date(),
          expiresAt,
        },
      },
      { upsert: true },
    )
    await recordCharge({
      type: ledgerType,
      chargeRef,
      walletRef: charge.walletRef,
      grossMinor: offer.priceUsdMinor,
      commissionPct,
      earnerUserId,
      payerUserId: user.userId,
      producerId: title.producerId ?? null,
      titleId,
      licenseId: offer.licenseId ?? null,
      description: `${offer.kind === "region" ? "Regional view" : "Pay-to-watch"} · ${title.title}`,
    })

    revalidatePath(`/title/${title.slug}`)
    return ok({ expiresAt: expiresAt.toISOString(), alreadyHadAccess: false })
  } catch (error) {
    return actionError(error, "purchaseAccess")
  }
}
