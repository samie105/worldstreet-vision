import "server-only"

import { serializeTitle } from "@/lib/catalog/serializers"
import type { CatalogTitle } from "@/lib/catalog/types"
import { connectDB } from "@/lib/db/mongodb"
import VisionEntitlement from "@/models/VisionEntitlement"
import VisionLedgerEntry, { type IVisionLedgerEntry } from "@/models/VisionLedgerEntry"
import VisionLocationLicense, { type IVisionLocationLicense } from "@/models/VisionLocationLicense"
import VisionTitle from "@/models/VisionTitle"

export interface LedgerRow {
  _id: string
  type: IVisionLedgerEntry["type"]
  status: IVisionLedgerEntry["status"]
  amountMinor: number
  grossMinor: number
  commissionPct: number
  description: string
  availableAt: string
  createdAt: string
}

export interface LicenseRow {
  _id: string
  titleId: string
  titleName: string
  titleSlug: string
  mode: IVisionLocationLicense["mode"]
  country: string
  city: string
  renterName: string
  renterUserId: string
  startsAt: string
  endsAt: string
  days: number
  feeUsdMinor: number
  viewerPriceUsdMinor: number
  venueName: string
  screeningCode: string
  state: "upcoming" | "live" | "ended" | "cancelled"
}

export async function listProducerTitles(producerId: string): Promise<CatalogTitle[]> {
  await connectDB()
  const docs = await VisionTitle.find({ producerId }).sort({ updatedAt: -1 })
  return docs.map(serializeTitle)
}

export async function listLedgerRows(earnerUserId: string, limit = 100): Promise<LedgerRow[]> {
  await connectDB()
  const docs = await VisionLedgerEntry.find({ earnerUserId }).sort({ createdAt: -1 }).limit(limit).lean()
  return docs.map((d) => ({
    _id: String(d._id),
    type: d.type,
    status: d.status,
    amountMinor: d.amountMinor,
    grossMinor: d.grossMinor,
    commissionPct: d.commissionPct,
    description: d.description,
    availableAt: new Date(d.availableAt).toISOString(),
    createdAt: new Date(d.createdAt).toISOString(),
  }))
}

/** Daily earnings (earner's share, refunds excluded) for the last `days` days, oldest first. */
export async function dailyEarnings(
  earnerUserId: string,
  days = 30,
): Promise<{ date: string; amountMinor: number }[]> {
  await connectDB()
  const since = new Date()
  since.setUTCHours(0, 0, 0, 0)
  since.setUTCDate(since.getUTCDate() - (days - 1))
  const rows = await VisionLedgerEntry.aggregate<{ _id: string; total: number }>([
    {
      $match: {
        earnerUserId,
        type: { $in: ["sale", "rental_fee", "region_sale"] },
        status: { $ne: "refunded" },
        createdAt: { $gte: since },
      },
    },
    {
      $group: {
        _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
        total: { $sum: "$amountMinor" },
      },
    },
  ])
  const byDay = new Map(rows.map((r) => [r._id, r.total]))
  return Array.from({ length: days }, (_, i) => {
    const d = new Date(since)
    d.setUTCDate(since.getUTCDate() + i)
    const key = d.toISOString().slice(0, 10)
    return { date: key, amountMinor: byDay.get(key) ?? 0 }
  })
}

export async function countPurchasesForTitles(titleIds: string[]): Promise<Record<string, number>> {
  if (titleIds.length === 0) return {}
  await connectDB()
  const rows = await VisionEntitlement.aggregate<{ _id: string; n: number }>([
    { $match: { titleId: { $in: titleIds } } },
    { $group: { _id: "$titleId", n: { $sum: 1 } } },
  ])
  return Object.fromEntries(rows.map((r) => [r._id, r.n]))
}

export async function listLicenses(filter: { producerId?: string; renterUserId?: string }): Promise<LicenseRow[]> {
  await connectDB()
  const docs = await VisionLocationLicense.find(filter).sort({ startsAt: -1 }).limit(200).lean()
  const titleIds = Array.from(new Set(docs.map((d) => d.titleId)))
  const titles = await VisionTitle.find({ _id: { $in: titleIds } }, { title: 1, slug: 1 }).lean()
  const byId = new Map(titles.map((t) => [String(t._id), t]))
  const now = Date.now()
  return docs.map((d) => {
    const start = new Date(d.startsAt).getTime()
    const end = new Date(d.endsAt).getTime()
    const state: LicenseRow["state"] =
      d.status === "cancelled" ? "cancelled" : now < start ? "upcoming" : now < end ? "live" : "ended"
    return {
      _id: String(d._id),
      titleId: d.titleId,
      titleName: byId.get(d.titleId)?.title ?? "Untitled",
      titleSlug: byId.get(d.titleId)?.slug ?? "",
      mode: d.mode,
      country: d.country,
      city: d.city,
      renterName: d.renterName,
      renterUserId: d.renterUserId,
      startsAt: new Date(d.startsAt).toISOString(),
      endsAt: new Date(d.endsAt).toISOString(),
      days: d.days,
      feeUsdMinor: d.feeUsdMinor,
      viewerPriceUsdMinor: d.viewerPriceUsdMinor,
      venueName: d.venueName,
      screeningCode: d.screeningCode,
      state,
    }
  })
}
