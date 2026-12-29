import Link from "next/link"
import { notFound } from "next/navigation"

import { getAuthUser } from "@/lib/auth/clerk"
import { markComingSoon } from "@/lib/catalog/availability"
import { serializeTitle } from "@/lib/catalog/serializers"
import { connectDB } from "@/lib/db/mongodb"
import { Money } from "@/components/marketplace/money"
import { countryName } from "@/components/marketplace/form"
import VisionFollow from "@/models/VisionFollow"
import VisionProducer from "@/models/VisionProducer"
import VisionTitle from "@/models/VisionTitle"
import { buttonVariants } from "@/components/ui/button-variants"
import { TitleCard } from "@/components/catalog/title-card"
import { FollowButton } from "@/components/marketplace/follow-button"

export const dynamic = "force-dynamic"

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  await connectDB()
  const p = await VisionProducer.findOne({ slug, status: "approved" }, { channelName: 1, bio: 1 }).lean()
  return p ? { title: p.channelName, description: p.bio?.slice(0, 160) } : { title: "Not found" }
}

export default async function ProducerChannelPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  await connectDB()
  const producer = await VisionProducer.findOne({ slug: slug.toLowerCase(), status: "approved" })
  if (!producer) notFound()
  const viewer = await getAuthUser()
  const producerId = String(producer._id)
  const [docs, following] = await Promise.all([
    VisionTitle.find({ producerId, status: "published" }).sort({ publishAt: -1, createdAt: -1 }),
    viewer ? VisionFollow.exists({ followerUserId: viewer.userId, producerId }) : null,
  ])
  const titles = await markComingSoon(docs.map(serializeTitle))
  const isSelf = viewer?.userId === producer.authUserId

  return (
    <div className="mx-auto max-w-6xl px-4 pt-8 pb-16 md:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border/50 pb-6">
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-[0.25em] text-muted-foreground">Producer</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight" data-testid="producer-name">
            {producer.channelName}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground tabular-nums">
            {producer.country ? `${countryName(producer.country)} · ` : ""}
            {titles.length} film{titles.length === 1 ? "" : "s"} · {producer.totalViews.toLocaleString()} views
          </p>
          {producer.bio ? <p className="mt-3 max-w-2xl text-sm text-foreground/80">{producer.bio}</p> : null}
        </div>
        {!isSelf && viewer ? (
          <FollowButton producerId={producerId} initialFollowing={Boolean(following)} initialCount={producer.followerCount} />
        ) : (
          <div className="flex items-center gap-3">
            <p className="text-sm text-muted-foreground tabular-nums">
              {producer.followerCount.toLocaleString()} follower{producer.followerCount === 1 ? "" : "s"}
            </p>
            {isSelf ? (
              <Link href="/studio/channel" className={buttonVariants({ variant: "outline", size: "sm" })}>
                Edit channel
              </Link>
            ) : null}
          </div>
        )}
      </header>

      {titles.length === 0 ? (
        <p className="py-16 text-center text-sm text-muted-foreground">No films published yet.</p>
      ) : (
        <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5" data-testid="producer-titles">
          {titles.map((t) => (
            <li key={t._id} className="flex flex-col gap-1.5">
              <TitleCard title={t} />
              <p className="px-0.5 text-xs text-muted-foreground">
                {t.pricing?.mode === "paid" ? <Money usdMinor={t.pricing.priceUsdMinor} /> : "Free"}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
