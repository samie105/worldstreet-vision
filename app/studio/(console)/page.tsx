import Link from "next/link"
import { redirect } from "next/navigation"

import { getAuthUser } from "@/lib/auth/clerk"
import { getEarningsSummary } from "@/lib/marketplace/ledger"
import { Money } from "@/components/marketplace/money"
import { getProducerForUser, isMonetised } from "@/lib/marketplace/producers"
import { getMarketplaceSettings } from "@/lib/marketplace/settings"
import { countPurchasesForTitles, dailyEarnings, listProducerTitles } from "@/lib/marketplace/studio-data"
import { Panel, Stat } from "@/components/marketplace/form"
import { EarningsChart } from "@/components/studio/earnings-chart"
import { buttonVariants } from "@/components/ui/button-variants"

export const dynamic = "force-dynamic"

export default async function StudioOverviewPage() {
  const user = await getAuthUser()
  const producer = user ? await getProducerForUser(user.userId) : null
  if (!user || !producer) redirect("/studio/apply")

  const producerId = String(producer._id)
  const [settings, earnings, series, titles] = await Promise.all([
    getMarketplaceSettings(),
    getEarningsSummary(user.userId),
    dailyEarnings(user.userId, 30),
    listProducerTitles(producerId),
  ])
  const purchases = await countPurchasesForTitles(titles.map((t) => t._id))
  const totalPurchases = Object.values(purchases).reduce((a, b) => a + b, 0)
  const live = titles.filter((t) => t.status === "published").length
  const waiting = titles.filter((t) => t.status === "pending_review").length

  const monetised = isMonetised(producer)
  const threshold = settings.monetiseThreshold
  const best = Math.max(producer.followerCount, producer.totalViews)
  const progressPct = threshold > 0 ? Math.min(100, Math.round((best / threshold) * 100)) : 100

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
        title={monetised ? "Paid films unlocked" : "Unlock paid films"}
        description={
          monetised
            ? `You can set a price on any film. You keep ${100 - (producer.customCommissionPct ?? settings.commissionPct)}% of every sale.`
            : `Reach ${threshold.toLocaleString()} followers or ${threshold.toLocaleString()} views — whichever comes first — and you can start charging.`
        }
      >
        {!monetised ? (
          <div data-testid="unlock-progress">
            <div
              className="h-2 overflow-hidden rounded-full bg-accent"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={threshold}
              aria-valuenow={best}
              aria-label="Progress to paid films"
            >
              <div className="h-full rounded-full bg-primary" style={{ width: `${progressPct}%` }} />
            </div>
            <p className="mt-2 text-xs text-muted-foreground tabular-nums">
              {producer.followerCount.toLocaleString()} followers · {producer.totalViews.toLocaleString()} views
            </p>
          </div>
        ) : null}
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
