import { redirect } from "next/navigation"

import { getAuthUser } from "@/lib/auth/clerk"
import { getProducerForUser, serializeProducer } from "@/lib/marketplace/producers"
import { getMarketplaceSettings } from "@/lib/marketplace/settings"
import { ProducerApplyForm } from "@/components/studio/producer-apply-form"

export const metadata = { title: "Become a producer" }
export const dynamic = "force-dynamic"

export default async function ProducerApplyPage() {
  const user = await getAuthUser()
  if (!user) redirect("/login?redirect_url=/studio/apply")
  const [doc, settings] = await Promise.all([
    getProducerForUser(user.userId).catch(() => null),
    getMarketplaceSettings(),
  ])
  if (doc?.status === "approved") redirect("/studio")
  const producer = doc ? serializeProducer(doc) : null
  const earnerPct = 100 - settings.commissionPct

  return (
    <div className="mx-auto max-w-3xl px-4 pt-8 pb-16 md:px-8">
      <header className="mb-8">
        <p className="text-xs uppercase tracking-[0.25em] text-muted-foreground">Vision Studio</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">Sell your films on Vision</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Upload your films, set a price, and get paid into your WorldStreet wallet every time someone
          watches. You keep {earnerPct}% of every sale and rental.
        </p>
      </header>

      <ol className="mb-8 grid gap-3 sm:grid-cols-3">
        {[
          ["1. Open a channel", "Pick a name and say what you make. You can start straight away."],
          [
            "2. Upload and price",
            "Add your films, set a price on each, or rent them out by location. We check each film before it goes live.",
          ],
          [
            "3. Get paid",
            `Cash out what your films earn, from your first sale. At ${settings.monetiseThreshold.toLocaleString("en")} followers and ${settings.monetiseThreshold.toLocaleString("en")} views you also qualify to earn from ads, once they start running on Vision.`,
          ],
        ].map(([title, body]) => (
          <li key={title} className="rounded-xl border border-border/60 bg-card p-4">
            <p className="text-sm font-semibold">{title}</p>
            <p className="mt-1 text-xs text-muted-foreground">{body}</p>
          </li>
        ))}
      </ol>

      <ProducerApplyForm producer={producer} />
    </div>
  )
}
