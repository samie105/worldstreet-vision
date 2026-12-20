import { connectDB } from "@/lib/db/mongodb"
import { Money } from "@/components/marketplace/money"
import VisionEntitlement from "@/models/VisionEntitlement"
import VisionLedgerEntry from "@/models/VisionLedgerEntry"
import VisionTitle from "@/models/VisionTitle"
import { Panel, Stat } from "@/components/marketplace/form"
import { PurchaseList, type PurchaseRow } from "@/components/admin/purchase-list"

export const dynamic = "force-dynamic"

export default async function AdminRevenuePage() {
  await connectDB()
  const totals = await VisionLedgerEntry.aggregate<{ _id: { type: string; status: string }; total: number }>([
    { $group: { _id: { type: "$type", status: "$status" }, total: { $sum: "$amountMinor" } } },
  ])
  const sum = (pred: (t: string, s: string) => boolean) =>
    totals.filter((r) => pred(r._id.type, r._id.status)).reduce((a, r) => a + r.total, 0)

  const platform = sum((t, s) => t === "platform_fee" && s !== "refunded")
  const earnerTypes = ["sale", "rental_fee", "region_sale"]
  const owed = sum((t, s) => earnerTypes.includes(t) && (s === "pending" || s === "available"))
  const paidOut = sum((t, s) => earnerTypes.includes(t) && s === "paid_out")
  const gmv = platform + owed + paidOut

  const ents = await VisionEntitlement.find({}).sort({ createdAt: -1 }).limit(50).lean()
  const titleIds = Array.from(new Set(ents.map((e) => e.titleId)))
  const titles = await VisionTitle.find({ _id: { $in: titleIds } }, { title: 1 }).lean()
  const titleName = new Map(titles.map((t) => [String(t._id), t.title]))
  const refunded = new Set(
    (
      await VisionLedgerEntry.find(
        { chargeRef: { $in: ents.map((e) => e.chargeRef) }, type: "refund" },
        { chargeRef: 1 },
      ).lean()
    ).map((r) => r.chargeRef),
  )
  const rows: PurchaseRow[] = ents.map((e) => ({
    _id: String(e._id),
    titleName: titleName.get(e.titleId) ?? "Unknown film",
    buyer: e.authUserId,
    priceUsdMinor: e.priceUsdMinor,
    source: e.source,
    createdAt: new Date(e.createdAt).toISOString(),
    refunded: refunded.has(e.chargeRef),
  }))

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Gross sales" value={<Money usdMinor={gmv} />} sub="Purchases + rentals, net of refunds" />
        <Stat label="Vision revenue" value={<Money usdMinor={platform} />} sub="Commission kept" />
        <Stat label="Owed to earners" value={<Money usdMinor={owed} />} sub="Pending + available" />
        <Stat label="Paid out" value={<Money usdMinor={paidOut} />} sub="Credited to wallets" />
      </div>
      <Panel title="Recent purchases" description="Refunds return the full price to the viewer's wallet and end their access.">
        <PurchaseList rows={rows} />
      </Panel>
    </div>
  )
}
