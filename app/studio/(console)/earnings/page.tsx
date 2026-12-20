import { redirect } from "next/navigation"

import { getAuthUser } from "@/lib/auth/clerk"
import { getEarningsSummary } from "@/lib/marketplace/ledger"
import { Money } from "@/components/marketplace/money"
import { getMarketplaceSettings } from "@/lib/marketplace/settings"
import { listLedgerRows } from "@/lib/marketplace/studio-data"
import { walletMode } from "@/lib/payments/wallet"
import { Notice, Panel, Stat } from "@/components/marketplace/form"
import { LedgerTable } from "@/components/marketplace/ledger-table"
import { PayoutButton } from "@/components/marketplace/payout-button"

export const dynamic = "force-dynamic"

export default async function StudioEarningsPage() {
  const user = await getAuthUser()
  if (!user) redirect("/studio/apply")
  const [summary, rows, settings] = await Promise.all([
    getEarningsSummary(user.userId),
    listLedgerRows(user.userId),
    getMarketplaceSettings(),
  ])
  const mode = walletMode()

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Stat label="Available" value={<Money usdMinor={summary.availableMinor} />} sub="Ready to cash out" />
        <Stat
          label="Pending"
          value={<Money usdMinor={summary.pendingMinor} />}
          sub={`Held ${settings.payoutHoldDays} day${settings.payoutHoldDays === 1 ? "" : "s"} for refunds`}
        />
        <Stat label="Paid out" value={<Money usdMinor={summary.paidOutMinor} />} sub="Sent to your wallet" />
      </div>

      <Panel
        title="Cash out"
        description="Earnings go to your WorldStreet wallet. From there you can withdraw to your bank in the WorldStreet app."
      >
        {mode === "dev" ? (
          <div className="mb-3">
            <Notice>Dev wallet in use — no real money moves until WALLET_SERVICE_TOKEN is set.</Notice>
          </div>
        ) : null}
        <PayoutButton availableMinor={summary.availableMinor} />
      </Panel>

      <Panel title="History">
        <LedgerTable rows={rows.filter((r) => r.type !== "platform_fee")} />
      </Panel>
    </div>
  )
}
