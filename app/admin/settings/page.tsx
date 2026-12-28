import { getLiveNgnRate } from "@/lib/marketplace/live-rate"
import { getMarketplaceSettings } from "@/lib/marketplace/settings"
import { walletMode } from "@/lib/payments/wallet"
import { MarketplaceSettingsForm } from "@/components/admin/marketplace-settings-form"
import { Notice, Panel } from "@/components/marketplace/form"
import { Money } from "@/components/marketplace/money"

export const dynamic = "force-dynamic"

export default async function AdminSettingsPage() {
  const [settings, liveRate] = await Promise.all([getMarketplaceSettings(), getLiveNgnRate()])
  const mode = walletMode()
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <Panel
        title="Marketplace rules"
        description="These apply to every producer unless you set a custom fee on their row in Producers."
      >
        <MarketplaceSettingsForm settings={settings} />
      </Panel>
      <Panel title="Naira rate" description="Shared with WorldStreet Prediction. Change it in Prediction's admin desk.">
        {settings.ngnPerUsd <= 0 ? (
          <Notice>Naira is hidden because the backup rate above is 0.</Notice>
        ) : liveRate ? (
          <Notice tone="success">
            ₦{liveRate.ngnPerUsd.toLocaleString("en")} per $1
            {liveRate.asOf
              ? `, set ${new Date(liveRate.asOf).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`
              : ""}
            .
          </Notice>
        ) : (
          <Notice>
            Can&apos;t read Prediction&apos;s rate right now, so prices use the backup: ₦
            {settings.ngnPerUsd.toLocaleString("en")} per $1.
          </Notice>
        )}
      </Panel>
      <Panel title="WorldStreet wallet">
        {mode === "live" ? (
          <Notice tone="success">Connected. Charges and payouts go through the central wallet.</Notice>
        ) : mode === "dev" ? (
          <Notice>
            Using the dev wallet (every test user starts with <Money usdMinor={50_00} />). Set WALLET_API_URL and WALLET_SERVICE_TOKEN to
            connect the real wallet.
          </Notice>
        ) : (
          <Notice tone="error">
            Not connected — purchases, rentals and payouts are switched off. Set WALLET_API_URL and
            WALLET_SERVICE_TOKEN.
          </Notice>
        )}
      </Panel>
    </div>
  )
}
