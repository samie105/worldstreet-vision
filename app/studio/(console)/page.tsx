import Link from "next/link"
import { redirect } from "next/navigation"

import { getAuthUser } from "@/lib/auth/clerk"
import { getEarningsSummary } from "@/lib/marketplace/ledger"
import { Money } from "@/components/marketplace/money"
import { getPayoutGate, getProducerForUser } from "@/lib/marketplace/producers"
import { getMarketplaceSettings } from "@/lib/marketplace/settings"
import { countPurchasesForTitles, dailyEarnings, listProducerTitles } from "@/lib/marketplace/studio-data"
import { Panel, Stat } from "@/components/marketplace/form"
import { PayoutProgress } from "@/components/studio/payout-progress"
import { EarningsChart } from "@/components/studio/earnings-chart"
import { buttonVariants } from "@/components/ui/button-variants"

export const dynamic = "force-dynamic"

export default async function StudioOverviewPage() {
  const user = await getAuthUser()
  const producer = user ? await getProducerForUser(user.userId) : null
  if (!user || !producer) redirect("/studio/apply")

  const producerId = String(producer._id)
  const [settings, earnings, series, titles, gate] = await Promise.all([
    getMarketplaceSettings(),
    getEarningsSummary(user.userId),
    dailyEarnings(user.userId, 30),
    listProducerTitles(producerId),
    getPayoutGate(user.userId),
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
        title={gate.unlocked ? "Cash-out unlocked" : "Unlock cash-out"}
        description={
          gate.unlocked
            ? `You keep ${100 - (producer.customCommissionPct ?? settings.commissionPct)}% of every sale, paid to your WorldStreet wallet.`
            : `You can charge for your films now. Cash out once you have ${gate.threshold.toLocaleString("en")} followers and ${gate.threshold.toLocaleString("en")} views.`
        }
      >
        {!gate.unlocked ? <PayoutProgress gate={gate} /> : null}
      </Panel>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Available to cash out" value={<Money usdMinor={earnings.availableMinor} />} sub={
            earnings.lockedMinor > 0 ? (
              <><Money usdMinor={earnings.lockedMinor} /> until you unlock cash-out</>
            ) : (
              <><Money usdMinor={earnings.pendingMinor} /> pending</>
            )
          } />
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
