import { connectDB } from "@/lib/db/mongodb"
import { serializeProducer } from "@/lib/marketplace/producers"
import { getMarketplaceSettings } from "@/lib/marketplace/settings"
import VisionProducer from "@/models/VisionProducer"
import { Panel } from "@/components/marketplace/form"
import { ProducerReviewList } from "@/components/admin/producer-review-list"

export const dynamic = "force-dynamic"

export default async function AdminProducersPage() {
  await connectDB()
  const [docs, settings] = await Promise.all([
    VisionProducer.find({}).sort({ status: 1, createdAt: -1 }).limit(500),
    getMarketplaceSettings(),
  ])
  const producers = docs.map(serializeProducer)
  const order = { applied: 0, approved: 1, suspended: 2, rejected: 3 } as const
  producers.sort((a, b) => order[a.status] - order[b.status])

  return (
    <Panel
      title="Producers"
      description={`Anyone can open a channel, upload, charge and cash out straight away. At ${settings.monetiseThreshold} followers and ${settings.monetiseThreshold} views they qualify to earn from ads. People you turned down come back here to be approved.`}
    >
      <ProducerReviewList producers={producers} defaultCommissionPct={settings.commissionPct} />
    </Panel>
  )
}
