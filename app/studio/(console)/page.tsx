import Link from "next/link"
import { redirect } from "next/navigation"

import { getAuthUser } from "@/lib/auth/clerk"
import { getEarningsSummary } from "@/lib/marketplace/ledger"
import { Money } from "@/components/marketplace/money"
import { getAdEligibility, getProducerForUser } from "@/lib/marketplace/producers"
import { countPurchasesForTitles, dailyEarnings, listProducerTitles } from "@/lib/marketplace/studio-data"
import { Panel, Stat } from "@/components/marketplace/form"
import { AdProgress } from "@/components/studio/ad-progress"
import { EarningsChart } from "@/components/studio/earnings-chart"
import { buttonVariants } from "@/components/ui/button-variants"

export const dynamic = "force-dynamic"

export default async function StudioOverviewPage() {
  const user = await getAuthUser()
  const producer = user ? await getProducerForUser(user.userId) : null
  if (!user || !producer) redirect("/studio/apply")

  const producerId = String(producer._id)
  const [earnings, series, titles, ads] = await Promise.all([
    getEarningsSummary(user.userId),
    dailyEarnings(user.userId, 30),
    listProducerTitles(producerId),
    getAdEligibility(user.userId),
  ])
  const purchases = await countPurchasesForTitles(titles.map((t) => t._id))
  const totalPurchases = Object.values(purchases).reduce((a, b) => a + b, 0)
  const live = titles.filter((t) => t.status === "published").length
  const waiting = titles.filter((t) => t.status === "pending_review").length

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">Welcome back,</p>
          <h2 className="text-2xl font-semibold tracking-tight">{producer.channelName}</h2>
        </div>
        <Link href="/studio/titles/new" className={buttonVariants()}>
          Add a film
        </Link>
      </div>

      <Panel
        title={ads.eligible ? "Your channel qualifies for ad earnings" : "Earn from ads"}
        description={
          ads.eligible
            ? "When ads start running on Vision, the ones on your films can earn you money."
            : `At ${ads.threshold.toLocaleString("en")} followers and ${ads.threshold.toLocaleString("en")} views, your films qualify to earn from ads once they start running on Vision. You can sell your films and cash out now.`
        }
      >
        {!ads.eligible ? <AdProgress ads={ads} /> : null}
      </Panel>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Available to cash out" value={<Money usdMinor={earnings.availableMinor} />} sub={<><Money usdMinor={earnings.pendingMinor} /> pending</>} />
        <Stat label="Lifetime earnings" value={<Money usdMinor={earnings.lifetimeMinor} />} sub={<><Money usdMinor={earnings.paidOutMinor} /> paid out</>} />
        <Stat label="Views" value={producer.totalViews.toLocaleString()} sub={`${totalPurchases.toLocaleString()} paid unlocks`} />
        <Stat label="Followers" value={producer.followerCount.toLocaleString()} sub={`${live} live · ${waiting} in review`} />
      </div>

      <Panel
        title="Earnings"
        description="Your share of sales and rentals, by day."
        actions={
          <Link href="/studio/earnings" className={buttonVariants({ variant: "outline", size: "sm" })}>
            Cash out
          </Link>
        }
      >
        <EarningsChart data={series} />
      </Panel>
    </div>
  )
}
