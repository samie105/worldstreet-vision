import Link from "next/link"
import { notFound, redirect } from "next/navigation"

import { getAuthUser } from "@/lib/auth/clerk"
import { getTitleBySlug } from "@/lib/catalog/queries"
import { connectDB } from "@/lib/db/mongodb"
import { getViewerLocation } from "@/lib/marketplace/geo"
import { getMarketplaceSettings } from "@/lib/marketplace/settings"
import { getWalletUsdBalanceMinor } from "@/lib/payments/wallet"
import VisionProducer from "@/models/VisionProducer"
import { RentForm } from "@/components/marketplace/rent-form"

export const metadata = { title: "Rent for a location" }
export const dynamic = "force-dynamic"

export default async function RentTitlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const user = await getAuthUser()
  if (!user) redirect(`/login?redirect_url=/title/${slug}/rent`)
  const title = await getTitleBySlug(slug)
  if (!title || title.status !== "published" || !title.producerId || !title.rentals?.enabled) notFound()
  await connectDB()
  const producer = await VisionProducer.findById(title.producerId, { channelName: 1, authUserId: 1, status: 1 }).lean()
  if (!producer || producer.status !== "approved") notFound()
  if (producer.authUserId === user.userId) redirect(`/studio/titles/${title._id}`)

  const [location, balance, settings] = await Promise.all([
    getViewerLocation(),
    getWalletUsdBalanceMinor(user.userId).catch(() => null),
    getMarketplaceSettings(),
  ])

  return (
    <div className="mx-auto max-w-3xl px-4 pt-6 pb-16 md:px-8">
      <Link href={`/title/${title.slug}`} className="text-sm text-muted-foreground hover:text-foreground">
        ← {title.title}
      </Link>
      <header className="mt-3 mb-6">
        <p className="text-xs uppercase tracking-[0.25em] text-muted-foreground">Rent for a location</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">{title.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          From {producer.channelName}. Pay once from your WorldStreet wallet; the film switches off in your area
          by itself when your dates end.
        </p>
      </header>
      <RentForm
        titleId={title._id}
        rentals={title.rentals}
        defaultCountry={location.country}
        defaultName={`${user.firstName} ${user.lastName}`.trim()}
        walletBalanceMinor={balance}
        regionalCommissionPct={settings.commissionPct}
      />
    </div>
  )
}
