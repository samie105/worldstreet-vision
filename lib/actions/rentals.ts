"use server"

import { revalidatePath } from "next/cache"
import mongoose from "mongoose"
import { z } from "zod"

import { requireAuthUser } from "@/lib/auth/clerk"
import { getTitleById } from "@/lib/catalog/queries"
import { connectDB } from "@/lib/db/mongodb"
import { recordCharge } from "@/lib/marketplace/ledger"
import { commissionFor } from "@/lib/marketplace/producers"
import { quoteRental, type RentalMode } from "@/lib/marketplace/rental-quote"
import { actionError, fail, ok, type ActionResult } from "@/lib/marketplace/result"
import { formatNgnUsd } from "@/lib/marketplace/money"
import { getMarketplaceSettings } from "@/lib/marketplace/settings"
import { chargeWalletUsd, walletErrorMessage } from "@/lib/payments/wallet"
import VisionLocationLicense from "@/models/VisionLocationLicense"
import VisionProducer from "@/models/VisionProducer"

const schema = z
  .object({
    titleId: z.string().refine((v) => mongoose.isValidObjectId(v), "Bad id"),
    mode: z.enum(["regional", "sponsored", "screening"]),
    country: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{2}$/, "Pick a country"),
    city: z.string().trim().max(80).default(""),
    /** YYYY-MM-DD, interpreted as 00:00 UTC. */
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a start date"),
    days: z.number().int().min(1, "At least one day").max(90, "Up to 90 days at a time"),
    viewerPriceUsdMinor: z.number().int().min(0).max(1_000_000).default(0),
    venueName: z.string().trim().max(120).default(""),
    renterName: z.string().trim().min(2, "Add the name viewers will see").max(80),
    attemptId: z.string().regex(/^[a-zA-Z0-9-]{8,64}$/),
  })
  .superRefine((v, ctx) => {
    if (v.mode === "screening" && !v.venueName) {
      ctx.addIssue({ code: "custom", path: ["venueName"], message: "Add the venue name" })
    }
  })

export interface RentalReceipt {
  licenseId: string
  mode: RentalMode
  feeUsdMinor: number
  startsAt: string
  endsAt: string
  screeningCode: string
}

/**
 * Rent a film for a place and a period. The renter's wallet pays the full
 * fee up front; the producer earns it (minus Vision's commission). When the
 * window ends the licence simply stops matching — nothing to clean up.
 */
export async function createRental(
  input: z.input<typeof schema>,
): Promise<ActionResult<RentalReceipt>> {
  try {
    const user = await requireAuthUser()
    const r = schema.parse(input)
    if (r.mode === "regional" && r.viewerPriceUsdMinor > 0 && r.viewerPriceUsdMinor < 50) {
      const { ngnPerUsd } = await getMarketplaceSettings()
      return fail(`Viewers must pay at least ${formatNgnUsd(50, ngnPerUsd)}, or 0 to watch free.`)
    }
    const title = await getTitleById(r.titleId)
    if (!title || title.status !== "published" || !title.producerId) {
      return fail("This film can't be rented.")
    }
    await connectDB()
    const producer = await VisionProducer.findById(title.producerId)
    if (!producer || producer.status !== "approved") return fail("This film can't be rented.")
    if (producer.authUserId === user.userId) return fail("You can't rent your own film.")

    const quote = quoteRental(title.rentals, r.mode, r.days)
    if (!quote.available) return fail(quote.reason)

    const startsAt = new Date(`${r.startDate}T00:00:00.000Z`)
    const today = new Date()
    today.setUTCHours(0, 0, 0, 0)
    if (Number.isNaN(startsAt.getTime()) || startsAt < today) return fail("Start today or later.")
    const endsAt = new Date(startsAt.getTime() + r.days * 24 * 60 * 60 * 1000)

    // Only one licence may control an area at a time. "Exclusive" films widen
    // the area to the whole country. Screenings are venue-bound and never clash.
    if (r.mode !== "screening") {
      const overlap = await VisionLocationLicense.find({
        titleId: r.titleId,
        status: "active",
        mode: { $in: ["regional", "sponsored"] },
        country: r.country,
        startsAt: { $lt: endsAt },
        endsAt: { $gt: startsAt },
      }).lean()
      const clash = overlap.find(
        (l) =>
          title.rentals?.exclusive ||
          !l.city ||
          !r.city ||
          l.city.toLowerCase() === r.city.toLowerCase(),
      )
      if (clash) {
        const until = new Date(clash.endsAt).toISOString().slice(0, 10)
        return fail(`Someone already holds this area until ${until}. Pick other dates or another city.`)
      }
    }

    const chargeRef = `rent_${user.userId}_${r.titleId}_${r.attemptId}`
    const replay = await VisionLocationLicense.findOne({ chargeRef }).lean()
    if (replay) return ok(receipt(replay))

    const charge = await chargeWalletUsd({
      userId: user.userId,
      amountMinor: quote.feeUsdMinor,
      chargeRef,
      description: `Vision rental · ${title.title} · ${r.mode} · ${r.country}${r.city ? `/${r.city}` : ""} · ${r.days}d`,
      metadata: { titleId: r.titleId, mode: r.mode, country: r.country, city: r.city, days: r.days },
    })
    if (!charge.ok) return fail(walletErrorMessage(charge.code, charge.message))

    const licence = await VisionLocationLicense.findOneAndUpdate(
      { chargeRef },
      {
        $setOnInsert: {
          titleId: r.titleId,
          producerId: String(producer._id),
          renterUserId: user.userId,
          renterName: r.renterName,
          mode: r.mode,
          country: r.country,
          city: r.city,
          startsAt,
          endsAt,
          days: r.days,
          feeUsdMinor: quote.feeUsdMinor,
          viewerPriceUsdMinor: r.mode === "regional" ? r.viewerPriceUsdMinor : 0,
          venueName: r.mode === "screening" ? r.venueName : "",
          screeningCode: r.mode === "screening" ? screeningCode() : "",
          status: "active",
          chargeRef,
          walletRef: charge.walletRef,
        },
      },
      { upsert: true, returnDocument: "after" },
    ).lean()

    await recordCharge({
      type: "rental_fee",
      chargeRef,
      walletRef: charge.walletRef,
      grossMinor: quote.feeUsdMinor,
      commissionPct: await commissionFor(producer),
      earnerUserId: producer.authUserId,
      payerUserId: user.userId,
      producerId: String(producer._id),
      titleId: r.titleId,
      licenseId: String(licence!._id),
      description: `${r.mode} rental · ${title.title} · ${r.country}${r.city ? `/${r.city}` : ""} · ${r.days}d`,
    })

    revalidatePath(`/title/${title.slug}`)
    revalidatePath("/studio/rentals")
    return ok(receipt(licence!))
  } catch (error) {
    return actionError(error, "createRental")
  }
}

function receipt(l: {
  _id: unknown
  mode: RentalMode
  feeUsdMinor: number
  startsAt: Date
  endsAt: Date
  screeningCode: string
}): RentalReceipt {
  return {
    licenseId: String(l._id),
    mode: l.mode,
    feeUsdMinor: l.feeUsdMinor,
    startsAt: new Date(l.startsAt).toISOString(),
    endsAt: new Date(l.endsAt).toISOString(),
    screeningCode: l.screeningCode,
  }
}

/** 10 chars from an alphabet without look-alikes (no 0/O, 1/I/L). */
function screeningCode(): string {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
  const bytes = crypto.getRandomValues(new Uint8Array(10))
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("")
}
