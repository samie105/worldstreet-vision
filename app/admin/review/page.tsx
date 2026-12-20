import { serializeTitle } from "@/lib/catalog/serializers"
import { connectDB } from "@/lib/db/mongodb"
import VisionAsset from "@/models/VisionAsset"
import VisionProducer from "@/models/VisionProducer"
import VisionTitle from "@/models/VisionTitle"
import { Panel } from "@/components/marketplace/form"
import { TitleReviewList, type ReviewItem } from "@/components/admin/title-review-list"

export const dynamic = "force-dynamic"

export default async function AdminReviewPage() {
  await connectDB()
  const docs = await VisionTitle.find({ status: "pending_review" }).sort({ updatedAt: 1 }).limit(200)
  const titles = docs.map(serializeTitle)
  const producerIds = Array.from(new Set(titles.map((t) => t.producerId).filter(Boolean))) as string[]
  const assetIds = titles.map((t) => t.mainAssetId).filter(Boolean) as string[]
  const [producers, assets] = await Promise.all([
    VisionProducer.find({ _id: { $in: producerIds } }, { channelName: 1, slug: 1 }).lean(),
    VisionAsset.find({ _id: { $in: assetIds } }, { status: 1 }).lean(),
  ])
  const producerById = new Map(producers.map((p) => [String(p._id), p]))
  const assetById = new Map(assets.map((a) => [String(a._id), a]))

  const items: ReviewItem[] = titles.map((t) => ({
    title: t,
    producerName: (t.producerId && producerById.get(t.producerId)?.channelName) || "House",
    assetStatus: (t.mainAssetId && assetById.get(t.mainAssetId)?.status) || "missing",
  }))

  return (
    <Panel
      title="Film review"
      description="Check each film before it goes live: the rights, the content rating, and that the video plays."
    >
      <TitleReviewList items={items} />
    </Panel>
  )
}
