import { notFound, redirect } from "next/navigation"

import { getAuthUser } from "@/lib/auth/clerk"
import { getAssetsForTitle, getTitleBySlug, listRelatedTitles } from "@/lib/catalog/queries"
import { isKidSafeTitle } from "@/lib/catalog/maturity"
import { getMockTitleBySlug } from "@/lib/catalog/mock-data"
import {
  getActiveViewerProfile,
  watchProgressProfileFilter,
} from "@/lib/profiles/active-profile"
import { TitleDetailHero } from "@/components/catalog/title-detail-hero"
import { SeriesEpisodes } from "@/components/catalog/series-episodes"
import { connectDB } from "@/lib/db/mongodb"
import VisionWatchProgress from "@/models/VisionWatchProgress"
import VisionProducer from "@/models/VisionProducer"
import { withPartyQueryOnWatchHref } from "@/lib/watch-party/watch-url"
import { canWatch } from "@/lib/marketplace/access"
import { getWalletUsdBalanceMinor } from "@/lib/payments/wallet"
import { countryName } from "@/components/marketplace/form"
import { hasPlayableSource } from "@/lib/video/playback"
import type { TitleAccessUi } from "@/components/marketplace/unlock-button"

interface PageProps {
  params: Promise<{ slug: string }>
}

export const dynamic = "force-dynamic"

export async function generateMetadata({ params }: PageProps) {
  const { slug } = await params
  const title = await getTitleBySlug(slug)
  if (!title) return { title: "Not found" }
  return {
    title: title.title,
    description: title.tagline || title.synopsis.slice(0, 160),
    openGraph: {
      title: title.title,
      description: title.tagline || title.synopsis.slice(0, 160),
      images: title.backdropUrl ? [{ url: title.backdropUrl }] : undefined,
    },
  }
}

export default async function TitlePage({
  params,
  searchParams,
}: PageProps & { searchParams: Promise<{ party?: string; token?: string }> }) {
  const [{ slug }, invite] = await Promise.all([params, searchParams])
  const baseTitle = await getTitleBySlug(slug)
  if (!baseTitle) notFound()
  const mockTitle = getMockTitleBySlug(slug)
  const isDemoCatalogTitle = baseTitle._id.startsWith("demo-title-")
  const title =
    baseTitle.kind === "series" && mockTitle && isDemoCatalogTitle ? mockTitle : baseTitle

  const [assets, viewer, related, activeProfile] = await Promise.all([
    getAssetsForTitle(title._id),
    getAuthUser(),
    listRelatedTitles(title.slug, title.genres, 18),
    getActiveViewerProfile(),
  ])

  // Kids enforcement (deep-link protection): kid profiles can't open detail
  // pages for non-kid-safe titles.
  if (activeProfile?.isKid && !isKidSafeTitle(title)) redirect("/")

  // Marketplace: unpublished producer films are only visible to their
  // producer and admins; everyone else gets a 404.
  let producer: { name: string; slug: string; authUserId: string; status: string } | null = null
  if (title.producerId) {
    try {
      await connectDB()
      const p = await VisionProducer.findById(title.producerId, {
        channelName: 1,
        slug: 1,
        authUserId: 1,
        status: 1,
      }).lean()
      if (p) producer = { name: p.channelName, slug: p.slug, authUserId: p.authUserId, status: p.status }
    } catch {
      producer = null
    }
  }
  const isOwnerOrAdmin = viewer?.role === "admin" || (producer && viewer?.userId === producer.authUserId)
  if (title.status !== "published" && title.producerId && !isOwnerOrAdmin) notFound()

  let progressSeconds = 0
  // Per-episode progress for series \u2014 lets the episode list render Continue
  // pills, watched checks, and a Netflix-style red progress bar overlay.
  const episodeProgress: Record<string, { positionSeconds: number; updatedAt: string }> = {}
  if (viewer && title.mainAssetId) {
    try {
      await connectDB()
      const progress = await VisionWatchProgress.findOne({
        authUserId: viewer.userId,
        titleId: title._id,
        assetId: title.mainAssetId,
        ...watchProgressProfileFilter(activeProfile),
      }).sort({ lastWatchedAt: -1 })
      progressSeconds = progress?.positionSeconds ?? 0
    } catch {
      progressSeconds = 0
    }
  }
  if (viewer && title.kind === "series") {
    try {
      await connectDB()
      const rows = await VisionWatchProgress.find({
        authUserId: viewer.userId,
        titleId: title._id,
        ...watchProgressProfileFilter(activeProfile),
      })
        .sort({ lastWatchedAt: -1 })
        .lean<{ assetId: string; positionSeconds: number; updatedAt: Date }[]>()
        .exec()
      for (const row of rows ?? []) {
        // Newest-first sort: keep the most recent row when a profile row and
        // a legacy row both exist for the same episode.
        if (!row?.assetId || episodeProgress[row.assetId]) continue
        episodeProgress[row.assetId] = {
          positionSeconds: Number(row.positionSeconds) || 0,
          updatedAt: row.updatedAt instanceof Date
            ? row.updatedAt.toISOString()
            : new Date().toISOString(),
        }
      }
    } catch {
      // Non-fatal \u2014 series renders without progress overlays.
    }
  }

  const trailer = assets.find((a) => a._id === title.trailerAssetId && a.status === "ready" && hasPlayableSource(a))
  const main = assets.find((a) => a._id === title.mainAssetId && a.status === "ready" && hasPlayableSource(a))

  const resumeQS = progressSeconds > 5 ? `?t=${Math.floor(progressSeconds)}` : ""
  const partyCode = typeof invite.party === "string" ? invite.party : null
  const mainHref = !main
    ? null
    : partyCode
      ? withPartyQueryOnWatchHref(`/watch/${main._id}`, partyCode, typeof invite.token === "string" ? invite.token : null)
      : `/watch/${main._id}${resumeQS}`
  const trailerHref = trailer ? `/watch/${trailer._id}` : null

  // Marketplace access: decides Play vs "Watch for $X" and the note under the tagline.
  let access: TitleAccessUi | null = null
  // Nothing to unlock or rent while a film is coming soon.
  if (viewer && title.producerId && !title.comingSoon) {
    const decision = await canWatch(title, viewer)
    if (!decision.allowed && decision.reason === "payment-required") {
      access = {
        locked: true,
        offer: decision.offer,
        titleId: title._id,
        playHref: mainHref,
        walletBalanceMinor: await getWalletUsdBalanceMinor(viewer.userId).catch(() => null),
        note: partyCode
          ? "You're invited to watch this together. Unlock it to join."
          : decision.offer.kind === "region" && decision.offer.sellerName
              ? `Showing in your area through ${decision.offer.sellerName}`
            : undefined,
      }
    } else if (decision.allowed) {
      const hoursLeft = decision.expiresAt ? hoursUntil(decision.expiresAt) : null
      const note =
        decision.grant === "sponsored"
          ? `Free to watch${decision.allowCountries?.[0] ? ` in ${countryName(decision.allowCountries[0])}` : ""} · presented by ${decision.sponsorName}`
          : decision.grant === "purchase" || decision.grant === "region-purchase"
            ? `Unlocked · ${hoursLeft}h left to watch`
            : undefined
      access = { locked: false, titleId: title._id, playHref: mainHref, note }
    } else {
      access = { locked: false, titleId: title._id, playHref: null, note: decision.message }
    }
  }
  const locked = access?.locked ?? false
  // A locked film can't be started as a watch party until the host has access.
  const watchTogetherHref = main && !locked ? `/watch/${main._id}?party=new` : null
  const rentHref =
    title.producerId && !title.comingSoon && title.status === "published" && title.rentals?.enabled && viewer?.userId !== producer?.authUserId
      ? `/title/${title.slug}/rent`
      : null

  // Straight to the plot, cast and image fields from the page they appear on.
  const editHref = isDemoCatalogTitle
    ? null
    : producer && viewer?.userId === producer.authUserId
      ? `/studio/titles/${title._id}?tab=details`
      : viewer?.role === "admin"
        ? `/admin/catalog/${title._id}`
        : null

  return (
    <div
      className={`flex flex-col${title.kind === "movie" ? " max-md:h-[calc(100dvh-3.5rem-5rem)] max-md:min-h-0" : ""}`}
    >
      <TitleDetailHero
        title={{ ...title, durationSeconds: title.durationSeconds || main?.durationSeconds || 0 }}
        related={related}
        resumeProgressSeconds={progressSeconds}
        mainHref={mainHref}
        trailerHref={trailerHref}
        watchTogetherHref={watchTogetherHref}
        access={access}
        producer={producer && producer.status === "approved" ? { name: producer.name, slug: producer.slug } : null}
        rentHref={rentHref}
        editHref={editHref}
      />

      {title.kind === "series" ? (
        <div className="border-t border-border/40 bg-background px-4 py-12 md:px-12">
          <SeriesEpisodes title={title} progressMap={episodeProgress} />
        </div>
      ) : null}
    </div>
  )
}

/** Whole hours (at least 1) until an ISO time — used for "41h left to watch". */
function hoursUntil(iso: string): number {
  return Math.max(1, Math.round((new Date(iso).getTime() - Date.now()) / 3_600_000))
}
