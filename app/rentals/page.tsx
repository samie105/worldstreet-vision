import { redirect } from "next/navigation"

import { getAuthUser } from "@/lib/auth/clerk"
import { getEarningsSummary } from "@/lib/marketplace/ledger"
import { Money } from "@/components/marketplace/money"
import { listLicenses } from "@/lib/marketplace/studio-data"
import { Panel } from "@/components/marketplace/form"
import { LicenseTable } from "@/components/marketplace/license-table"
import { PayoutButton } from "@/components/marketplace/payout-button"

export const metadata = { title: "My rentals" }
export const dynamic = "force-dynamic"

/** Renter's view: every licence they bought, screening links, and regional earnings. */
export default async function MyRentalsPage() {
  const user = await getAuthUser()
  if (!user) redirect("/login?redirect_url=/rentals")
  const [rows, earnings] = await Promise.all([
    listLicenses({ renterUserId: user.userId }),
    getEarningsSummary(user.userId),
  ])
  const hasRegional = rows.some((r) => r.mode === "regional")

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 px-4 pt-6 pb-16 md:px-8">
      <header>
        <p className="text-xs uppercase tracking-[0.25em] text-muted-foreground">Account</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">My rentals</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Films you&apos;ve rented for a place and a period. They switch off by themselves when the dates end.
        </p>
      </header>
      <Panel>
        <LicenseTable rows={rows} perspective="renter" />
      </Panel>
      {hasRegional || earnings.lifetimeMinor > 0 ? (
        <Panel
          title="Regional earnings"
          description={<>What viewers in your areas paid you. <Money usdMinor={earnings.pendingMinor} /> is still in the refund hold.</>}
        >
          <PayoutButton availableMinor={earnings.availableMinor} />
        </Panel>
      ) : null}
    </div>
  )
}
