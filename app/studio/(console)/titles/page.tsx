import Image from "next/image"
import Link from "next/link"
import { redirect } from "next/navigation"

import { getAuthUser } from "@/lib/auth/clerk"
import { Money } from "@/components/marketplace/money"
import { getProducerForUser } from "@/lib/marketplace/producers"
import { countPurchasesForTitles, listProducerTitles } from "@/lib/marketplace/studio-data"
import { Panel } from "@/components/marketplace/form"
import { TitleStatusBadge } from "@/components/studio/status-badge"
import { buttonVariants } from "@/components/ui/button-variants"

export const dynamic = "force-dynamic"

export default async function StudioTitlesPage() {
  const user = await getAuthUser()
  const producer = user ? await getProducerForUser(user.userId) : null
  if (!producer) redirect("/studio/apply")
  const titles = await listProducerTitles(String(producer._id))
  const purchases = await countPurchasesForTitles(titles.map((t) => t._id))

  return (
    <Panel
      title="Your films"
      description="Upload, price and submit your films. Each one is reviewed before it goes live."
      actions={
        <Link href="/studio/titles/new" className={buttonVariants({ size: "sm" })}>
          Add a film
        </Link>
      }
    >
      {titles.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">
          No films yet. Add your first one to get started.
        </p>
      ) : (
        <ul className="divide-y divide-border/50" data-testid="studio-titles">
          {titles.map((t) => (
            <li key={t._id}>
              <Link
                href={`/studio/titles/${t._id}`}
                className="flex items-center gap-4 rounded-lg px-2 py-3 transition-colors hover:bg-accent"
              >
                <div className="relative aspect-[2/3] w-12 shrink-0 overflow-hidden rounded-md bg-accent">
                  {t.posterUrl ? (
                    <Image src={t.posterUrl} alt="" fill sizes="48px" className="object-cover" unoptimized />
                  ) : null}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{t.title}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {t.pricing?.mode === "paid" ? <Money usdMinor={t.pricing.priceUsdMinor} /> : "Free"} ·{" "}
                    {(t.viewCount ?? 0).toLocaleString()} views · {(purchases[t._id] ?? 0).toLocaleString()} unlocks
                    {t.rentals?.enabled ? " · Rentable" : ""}
                  </p>
                </div>
                <TitleStatusBadge status={t.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}
