import { notFound, redirect } from "next/navigation"

import { getAuthUser, getRealAuthUser } from "@/lib/auth/clerk"
import { getWatchPartyForParticipant } from "@/lib/actions/watch-party"
import { getAssetById, getTitleById, listRelatedTitles } from "@/lib/catalog/queries"
import { isKidSafeTitle } from "@/lib/catalog/maturity"
import {
  getActiveViewerProfile,
  watchProgressProfileFilter,
} from "@/lib/profiles/active-profile"
import type { CatalogTitle } from "@/lib/catalog/types"
import { getMockNextEpisode, getMockTitleById } from "@/lib/catalog/mock-data"
import { hasPlayableSource, signAssetPlayback } from "@/lib/video/playback"
import { connectDB } from "@/lib/db/mongodb"
import VisionWatchProgress from "@/models/VisionWatchProgress"
import { WatchExperience } from "@/components/player/watch-experience"
import { withPartyQueryOnWatchHref } from "@/lib/watch-party/watch-url"
import { canWatch } from "@/lib/marketplace/access"

interface WatchPageProps {
  params: Promise<{ assetId: string }>
  searchParams: Promise<{ t?: string; party?: string; token?: string }>
}

export const dynamic = "force-dynamic"

export default async function WatchPage({ params, searchParams }: WatchPageProps) {
  const [{ assetId }, query] = await Promise.all([params, searchParams])
  const viewer = await getAuthUser()
  if (!viewer) notFound()

  const asset = await getAssetById(assetId)
  if (!asset) notFound()

  const title = asset.titleId ? await getTitleById(asset.titleId) : null
  if (asset.status !== "ready" || !hasPlayableSource(asset)) {
    // Old links and history land on the film's page, which says it is coming soon.
    if (title) redirect(`/title/${title.slug}`)
    notFound()
  }

  // Kids enforcement (deep-link protection): a kids profile may only play
  // kid-safe titles — unknown/unrated content is refused too (fail closed).
  const activeProfile = await getActiveViewerProfile()
  if (activeProfile?.isKid && !isKidSafeTitle(title)) redirect("/")

  // Marketplace gate — no playback URL is built for a viewer without access.
  // Trailers stay free so a locked film can still be previewed.
  const access = asset.kind === "trailer" ? null : await canWatch(title, viewer)
  if (access && !access.allowed) {
    if (title) {
      // Someone invited to a paid film keeps their invite, so paying takes them into the party.
      const unlockHref = `/title/${title.slug}?unlock=1`
      redirect(
        query.party && query.party !== "new"
          ? withPartyQueryOnWatchHref(unlockHref, query.party, query.token)
          : unlockHref,
      )
    }
    notFound()
  }

  // Use a 6-hour TTL so the signed manifest URL stays valid for the full
  // length of any movie/episode and any watch-party session (max 6h).
  const PLAYBACK_TOKEN_TTL_SECONDS = 60 * 60 * 6
  const bundle = signAssetPlayback(asset, PLAYBACK_TOKEN_TTL_SECONDS, {
    allowCountries: access?.allowed ? access.allowCountries : undefined,
  })
  let resumeAt = 0
  let partyInitialIsPlaying: boolean | null = null
  let partyPlaybackResolved = false

  let partyGuestHint = false
  let partyHostHint = false

  const partyCode = query.party
  if (partyCode && partyCode !== "new") {
    const party = await getWatchPartyForParticipant(partyCode, query.token)
    if (party.success && party.data) {
      resumeAt = party.data.playback.positionSeconds
      partyInitialIsPlaying = party.data.playback.isPlaying
      partyPlaybackResolved = true
      // Hints must use the REAL identity: parties are keyed by Clerk ids, and
      // under DEV_AUTH_BYPASS getAuthUser() returns the shared dev user.
      const realViewer = (await getRealAuthUser()) ?? viewer
      const isHost = party.data.hostId === realViewer.userId
      partyGuestHint = !isHost
      partyHostHint = isHost
    }
  }

  if (!partyPlaybackResolved) {
    const tParam = Number(query.t ?? 0)
    if (!Number.isNaN(tParam) && tParam > 0) resumeAt = tParam
  }

  if (!partyPlaybackResolved && (!resumeAt || Number.isNaN(resumeAt)) && title) {
    try {
      await connectDB()
      const progress = await VisionWatchProgress.findOne({
        authUserId: viewer.userId,
        titleId: title._id,
        assetId: asset._id,
        // Resume from the active profile's own history (legacy rows count
        // for the primary profile only).
        ...watchProgressProfileFilter(activeProfile),
      }).sort({ lastWatchedAt: -1 })
      resumeAt = progress?.positionSeconds ?? 0
    } catch {
      resumeAt = 0
    }
  }

  let episodeLabel: string | null = null
  let nextUp: { label: string; href: string; thumbnailUrl?: string } | null = null
  if (title?.kind === "series") {
    const fullTitle = getMockTitleById(title._id) ?? title
    const seasons = fullTitle.seasons ?? []
    for (const season of seasons) {
      const episode = season.episodes.find((ep) => ep.assetId === asset._id)
      if (episode) {
        episodeLabel = `${title.title} · S${season.number} · E${episode.episodeNumber} — ${episode.title.replace(/^Episode \d+:\s*/, "")}`
        break
      }
    }
    const next = getMockNextEpisode(asset._id)
    if (next) {
      nextUp = {
        label: `S${next.episode.seasonNumber} · E${next.episode.episodeNumber} — ${next.episode.title.replace(/^Episode \d+:\s*/, "")}`,
        href: `/watch/${next.episode.assetId}`,
        thumbnailUrl: next.episode.thumbnailUrl,
      }
    }
  }

  if (nextUp && partyCode && partyCode !== "new") {
    nextUp = {
      ...nextUp,
      href: withPartyQueryOnWatchHref(nextUp.href, partyCode),
    }
  }

  let relatedTitles: CatalogTitle[] = []
  if (title) {
    relatedTitles = await listRelatedTitles(title.slug, title.genres, 18)
  }

  return (
    <WatchExperience
      asset={asset}
      title={title}
      playback={bundle}
      resumeAt={resumeAt}
      partyMode={query.party ?? null}
      partyToken={query.token ?? null}
      partyInitialIsPlaying={partyInitialIsPlaying}
      partyGuestHint={partyGuestHint}
      partyHostHint={partyHostHint}
      episodeLabel={episodeLabel}
      nextUp={nextUp}
      relatedTitles={relatedTitles}
    />
  )
}
