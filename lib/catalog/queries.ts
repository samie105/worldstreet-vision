import "server-only"

import { cache } from "react"

import { connectDB } from "@/lib/db/mongodb"
import {
  getActiveViewerProfile,
  watchProgressProfileFilter,
} from "@/lib/profiles/active-profile"
import VisionAsset from "@/models/VisionAsset"
import VisionRail from "@/models/VisionRail"
import VisionTitle from "@/models/VisionTitle"
import VisionWatchProgress from "@/models/VisionWatchProgress"

import { markComingSoon } from "./availability"
import { isFullMovie, SHORT_FILM_GROUPS, shortFilmGroup } from "./film-length"
import { looksModern, mixHeaderFilms } from "./header-mix"
import { isKidSafeTitle, KID_SAFE_RATING_VALUES } from "./maturity"
import {
  serializeAsset,
  serializeRail,
  serializeTitle,
} from "./serializers"
import type {
  CatalogAsset,
  CatalogRail,
  CatalogTitle,
  ContinueWatchingItem,
  RailWithTitles,
} from "./types"
import {
  buildMockRails,
  filterMockTitles,
  getMockAssetById,
  getMockAssetsForTitle,
  getMockTitleById,
  getMockTitleBySlug,
  MOCK_TITLES,
} from "./mock-data"

interface ListTitlesOptions {
  status?: CatalogTitle["status"] | CatalogTitle["status"][]
  genre?: string
  search?: string
  limit?: number
  skip?: number
  /** "watchable" for every ordinary shelf; "coming-soon" for the Coming soon category. Published films only. */
  show?: "watchable" | "coming-soon"
}

/** Most published films a page looks through when it builds its shelves. */
const SHELF_SIZE = 500

/**
 * Every published film, best first, marked with whether it can be watched.
 * Cached per request, so the header, rows and Coming soon share one look-up.
 */
const publishedShelf = cache(async (): Promise<CatalogTitle[]> => {
  await connectDB()
  const docs = await VisionTitle.find({ status: "published" })
    .sort({ weight: -1, publishAt: -1, createdAt: -1 })
    .limit(SHELF_SIZE)
  return markComingSoon(docs.map(serializeTitle))
})

/**
 * True once the catalogue holds anything at all. Distinguishes "this query
 * matched nothing" (answer honestly with an empty shelf) from "nothing has
 * ever been seeded" (the demo content is genuinely useful). Cheap — counts
 * with a limit of 1 — and the result is stable for the life of a request.
 */
async function hasCatalogue(): Promise<boolean> {
  try {
    return (await VisionTitle.countDocuments({}, { limit: 1 })) > 0
  } catch {
    return false
  }
}

export async function listTitles(options: ListTitlesOptions = {}): Promise<CatalogTitle[]> {
  const kidProfile = await isKidProfileActive()
  try {
    await connectDB()
  } catch {
    return applyKidFilter(filterMockTitles(options), kidProfile)
  }
  if (options.show) {
    const soon = options.show === "coming-soon"
    const shelf = await publishedShelf()
    // Nothing published: demo titles stand in only when nothing was ever added.
    if (shelf.length === 0) {
      return applyKidFilter(soon || (await hasCatalogue()) ? [] : filterMockTitles(options), kidProfile)
    }
    const skip = options.skip ?? 0
    return applyKidFilter(shelf, kidProfile)
      .filter((title) => Boolean(title.comingSoon) === soon && (!options.genre || title.genres.includes(options.genre)))
      .slice(skip, skip + (options.limit ?? 60))
  }
  const filter: Record<string, unknown> = {}
  if (options.status) {
    filter.status = Array.isArray(options.status)
      ? { $in: options.status }
      : options.status
  } else {
    filter.status = "published"
  }
  if (options.genre) filter.genres = options.genre
  if (options.search) {
    const safe = options.search.trim().slice(0, 80)
    if (safe.length > 0) {
      filter.$text = { $search: safe }
    }
  }
  if (kidProfile) filter.maturityRating = { $in: KID_SAFE_RATING_VALUES }

  const docs = await VisionTitle.find(filter)
    .sort({ weight: -1, publishAt: -1, createdAt: -1 })
    .skip(options.skip ?? 0)
    .limit(Math.min(options.limit ?? 60, 120))
  const titles = await markComingSoon(docs.map(serializeTitle))
  // The post-filter also covers the mock fallback and any rows that slipped
  // past the `$in` (e.g. non-lowercase legacy ratings) — fail closed.
  if (titles.length > 0) return applyKidFilter(titles, kidProfile)
  // "No matches" is a legitimate answer once a real catalogue exists, and
  // standing in demo titles here actively lies: a genre rail pointed at a
  // genre nothing carries used to fill itself with invented films and stock
  // photography. Only substitute when the collection itself is empty — a
  // fresh clone with no seed — which is the case the fallback was for.
  return applyKidFilter(await hasCatalogue() ? [] : filterMockTitles(options), kidProfile)
}

/**
 * The home header: modern-looking full movies that can be watched now, free ones
 * mixed in with the rest. Shorter films stand in only when there is no full movie.
 */
export async function listHeaderTitles(): Promise<CatalogTitle[]> {
  const modern = (await listTitles({ show: "watchable", limit: SHELF_SIZE })).filter(looksModern)
  const full = modern.filter(isFullMovie)
  const films = full.length > 0 ? full : modern
  const isFree = (film: CatalogTitle) => film.tags.includes("free-to-stream")
  return mixHeaderFilms(films.filter((film) => !isFree(film)).slice(0, 6), films.filter(isFree))
}

/** Titles that share genres with the current title, excluding it, for detail rails. */
export async function listRelatedTitles(
  excludeSlug: string,
  genres: string[],
  limit = 14,
): Promise<CatalogTitle[]> {
  const pool = await listTitles({ show: "watchable", limit: SHELF_SIZE })
  const ex = excludeSlug.trim().toLowerCase()
  const genreSet = new Set(genres)
  const scored = pool
    .filter((t) => t.slug.toLowerCase() !== ex)
    .map((t) => ({
      t,
      score: t.genres.reduce((n, g) => n + (genreSet.has(g) ? 1 : 0), 0),
    }))
  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score
    return b.t.weight - a.t.weight
  })
  return scored.slice(0, limit).map((s) => s.t)
}

export async function getTitleBySlug(slug: string): Promise<CatalogTitle | null> {
  const mock = getMockTitleBySlug(slug)
  try {
    await connectDB()
  } catch {
    return mock
  }
  const doc = await VisionTitle.findOne({ slug: slug.toLowerCase() })
  return doc ? (await markComingSoon([serializeTitle(doc)]))[0] : mock
}

export async function getTitleById(id: string): Promise<CatalogTitle | null> {
  const mock = getMockTitleById(id)
  // Mock IDs ("demo-title-01") aren't ObjectIds — short-circuit before Mongoose
  // throws a cast error.
  if (!safeObjectId(id)) return mock
  try {
    await connectDB()
  } catch {
    return mock
  }
  const doc = await VisionTitle.findById(id)
  return doc ? (await markComingSoon([serializeTitle(doc)]))[0] : mock
}

export async function getAssetById(id: string): Promise<CatalogAsset | null> {
  const mock = getMockAssetById(id)
  if (mock) return mock
  try {
    await connectDB()
  } catch {
    return null
  }
  const objectId = safeObjectId(id)
  const clauses: Record<string, unknown>[] = [{ externalId: id }]
  if (objectId) clauses.push({ _id: objectId })
  const doc = await VisionAsset.findOne({ $or: clauses })
  return doc ? serializeAsset(doc) : null
}

export async function getAssetsForTitle(titleId: string): Promise<CatalogAsset[]> {
  const mock = getMockAssetsForTitle(titleId)
  if (mock.length > 0) return mock
  try {
    await connectDB()
  } catch {
    return []
  }
  const docs = await VisionAsset.find({ titleId }).sort({ kind: 1, createdAt: 1 })
  return docs.map(serializeAsset)
}

export async function listActiveRails(): Promise<CatalogRail[]> {
  try {
    await connectDB()
  } catch {
    return buildMockRails().map(({ rail }) => rail)
  }
  const docs = await VisionRail.find({ isActive: true }).sort({ position: 1 })
  const rails = docs.map(serializeRail)
  return rails.length > 0 ? rails : buildMockRails().map(({ rail }) => rail)
}

export async function buildHomeRails(authUserId: string | null): Promise<RailWithTitles[]> {
  const kidProfile = await isKidProfileActive()
  try {
    await connectDB()
  } catch {
    return applyKidFilterToRails(buildMockRails(), kidProfile)
  }
  const rails = await listActiveRails()
  // `[].every()` is vacuously true, so an empty rail set used to fall through
  // to the demo home page. Require at least one rail before deciding they are
  // all demo ones.
  if (rails.length > 0 && rails.every((rail) => rail._id.startsWith("demo-rail-"))) {
    return applyKidFilterToRails(buildMockRails(), kidProfile)
  }

  // Every row holds films that can be watched now; the rest wait in Coming soon.
  const pool = await listTitles({ show: "watchable", limit: SHELF_SIZE })
  const added = (title: CatalogTitle) => Date.parse(title.publishAt ?? title.createdAt) || 0

  const built = await Promise.all(
    rails.map(async (rail) => {
      let titles: CatalogTitle[] = []
      switch (rail.kind) {
        case "manual": {
          const bySlug = new Map(pool.map((title) => [title.slug, title]))
          titles = rail.manualSlugs.flatMap((slug) => bySlug.get(slug.toLowerCase()) ?? [])
          // This row promises full films; the short ones have rows of their own.
          if (rail.slug === FULL_FILMS_RAIL) titles = titles.filter((title) => !shortFilmGroup(title))
          break
        }
        case "trending":
          titles = pool.slice(0, 18)
          break
        case "newest":
          titles = [...pool].sort((a, b) => added(b) - added(a)).slice(0, 18)
          break
        case "genre":
          if (rail.genreFilter) {
            const genre = rail.genreFilter
            titles = pool.filter((title) => title.genres.includes(genre)).slice(0, 18)
          }
          break
        case "continue":
          if (authUserId) {
            const items = await listContinueWatching(authUserId, 18)
            titles = items.map((i) => i.title)
          }
          break
      }
      return { rail, titles }
    }),
  )
  // The two Top 10 rails lead the shelf order (right after the page's own
  // Continue-watching rail), then the full films and the short ones, ahead of
  // every other genre/collection rail.
  const isFullFilms = ({ rail }: RailWithTitles) => rail.slug === FULL_FILMS_RAIL
  const shortFilms = SHORT_FILM_GROUPS.map((group) => ({
    rail: derivedRail(`derived-${group.slug}`, group.slug, group.label),
    titles: pool.filter((title) => shortFilmGroup(title) === group),
  }))
  return applyKidFilterToRails(
    [...buildTop10Rails(pool), ...built.filter(isFullFilms), ...shortFilms, ...built.filter((row) => !isFullFilms(row))],
    kidProfile,
  )
}

/** The stored "Free to watch — full films" row. */
const FULL_FILMS_RAIL = "free-to-watch"

// ── Top 10 rails (derived, not stored) ──────────────────────────────────────

/**
 * Signals that read as "made in / made for Nigeria" in title metadata. Used by
 * the editorially derived "Top 10 in Nigeria" rail below.
 */
const NIGERIA_MARKERS = /\b(nigeria|nigerian|nollywood|naija|lagos|yoruba|igbo)\b/i

/**
 * Shape a derived rail like a stored one so `RailWithTitles` consumers need no
 * new fields. `kind: "trending"` is the honest fit in `VisionRailKind` — both
 * rails are weight-driven, so no enum migration is required.
 */
function derivedRail(id: string, slug: string, label: string): CatalogRail {
  return {
    _id: id,
    slug,
    label,
    kind: "trending",
    position: 0,
    isActive: true,
    manualSlugs: [],
    genreFilter: null,
  }
}

/**
 * Builds "Top 10 on Vision today" and "Top 10 in Nigeria".
 *
 * Rank source — `weight` first, `publishAt` as the tiebreak: `weight` is the
 * platform's curated engagement proxy and the primary key of every catalogue
 * sort in this file (`listTitles`), so the Top 10 is simply the first ten of
 * the canonical order. Newer arrivals win ties, which keeps the row fresh as
 * titles are seeded at overlapping weights.
 *
 * "Top 10 in Nigeria" is EDITORIALLY DERIVED, not geo-IP: Nigeria is the
 * platform's home market, so titles carrying Nigerian markers (tags such as
 * "nollywood"/"nigeria", or Nigerian signals in the metadata) lead in weight
 * order, topped up with the wider catalogue rotated deterministically by day
 * so the rail doesn't mirror the global Top 10. It waits until at least one
 * Nigerian film can be watched.
 */
function buildTop10Rails(pool: CatalogTitle[]): RailWithTitles[] {
  // Nothing seeded yet — the mock/demo home path handles that world.
  if (pool.length === 0) return []

  const rails: RailWithTitles[] = [
    {
      rail: derivedRail("derived-top10-vision", "top-10-on-vision-today", "Top 10 on Vision today"),
      titles: pool.slice(0, 10),
    },
  ]

  const isNigerian = (t: CatalogTitle) =>
    t.tags.some((tag) => NIGERIA_MARKERS.test(tag)) ||
    NIGERIA_MARKERS.test(`${t.title} ${t.synopsis} ${t.genres.join(" ")} ${t.director}`)
  const nigerian = pool.filter(isNigerian)
  const rest = pool.filter((t) => !isNigerian(t))
  // Day-seeded rotation: deterministic within a day, different across days.
  const dayIndex = Math.floor(Date.now() / 86_400_000)
  const offset = rest.length > 0 ? dayIndex % rest.length : 0
  const nigeriaTitles = [...nigerian, ...rest.slice(offset), ...rest.slice(0, offset)].slice(0, 10)
  if (nigerian.length > 0 && nigeriaTitles.length >= 4) {
    rails.push({
      rail: derivedRail("derived-top10-nigeria", "top-10-in-nigeria", "Top 10 in Nigeria"),
      titles: nigeriaTitles,
    })
  }

  return rails
}

export async function listContinueWatching(
  authUserId: string,
  limit = 12,
): Promise<ContinueWatchingItem[]> {
  const activeProfile = await getActiveViewerProfile()
  const kidProfile = activeProfile?.isKid ?? false
  try {
    await connectDB()
  } catch {
    return applyKidFilterToContinue(mockContinueWatching(limit), kidProfile)
  }
  const rows = await VisionWatchProgress.find({
    authUserId,
    completed: false,
    positionSeconds: { $gt: 5 },
    // Per-profile history: only this profile's rows (+ legacy rows on the
    // primary profile).
    ...watchProgressProfileFilter(activeProfile),
  })
    .sort({ lastWatchedAt: -1 })
    .limit(limit)

  // The primary profile can match both its own row and a legacy row for the
  // same title/asset — keep only the most recent of each pair.
  const seen = new Set<string>()
  const progress = rows.filter((p) => {
    const key = `${p.titleId}:${p.assetId}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })

  if (progress.length === 0) {
    // A viewer who hasn't started anything has an empty Continue watching —
    // that is the truth, and inventing rows put stock photography back on the
    // home page long after the catalogue became real. Demo rows only when the
    // catalogue itself was never seeded.
    if (await hasCatalogue()) return []
    return applyKidFilterToContinue(mockContinueWatching(limit), kidProfile)
  }

  const titleIds = [...new Set(progress.map((p) => p.titleId))]
  const assetIds = [...new Set(progress.map((p) => p.assetId))]
  const mongoTitleIds = titleIds.filter((id) => safeObjectId(id))
  const mongoAssetIds = assetIds.filter((id) => safeObjectId(id))

  const [titleDocs, assetDocs] = await Promise.all([
    // Vision's own films drop out once taken down; a producer's film stays for people who bought it.
    mongoTitleIds.length > 0
      ? VisionTitle.find({
          _id: { $in: mongoTitleIds },
          $or: [{ status: "published" }, { producerId: { $nin: [null, ""] } }],
        })
      : [],
    mongoAssetIds.length > 0 ? VisionAsset.find({ _id: { $in: mongoAssetIds } }) : [],
  ])

  const titleMap = new Map<string, CatalogTitle>()
  for (const title of await markComingSoon(titleDocs.map(serializeTitle))) {
    titleMap.set(title._id, title)
  }
  for (const id of titleIds) {
    if (!titleMap.has(id)) {
      const mock = getMockTitleById(id)
      if (mock) titleMap.set(id, mock)
    }
  }

  const assetMap = new Map<string, CatalogAsset>()
  for (const doc of assetDocs) {
    assetMap.set(String(doc._id), serializeAsset(doc))
  }
  for (const id of assetIds) {
    if (!assetMap.has(id)) {
      const mock = getMockAssetById(id)
      if (mock) assetMap.set(id, mock)
    }
  }

  const items = progress
    .map((p) => {
      const title = titleMap.get(p.titleId)
      if (!title || title.comingSoon) return null
      return {
        title,
        asset: assetMap.get(p.assetId) ?? null,
        positionSeconds: p.positionSeconds,
        durationSeconds: p.durationSeconds,
        completed: p.completed,
        lastWatchedAt: p.lastWatchedAt.toISOString(),
      } satisfies ContinueWatchingItem
    })
    .filter((value): value is ContinueWatchingItem => value !== null)
  return applyKidFilterToContinue(items, kidProfile)
}

/** True when the device's active viewer profile is a kids profile. */
async function isKidProfileActive(): Promise<boolean> {
  const profile = await getActiveViewerProfile()
  return profile?.isKid ?? false
}

function applyKidFilter(titles: CatalogTitle[], kidProfile: boolean): CatalogTitle[] {
  return kidProfile ? titles.filter((title) => isKidSafeTitle(title)) : titles
}

function applyKidFilterToRails(
  rails: RailWithTitles[],
  kidProfile: boolean,
): RailWithTitles[] {
  if (!kidProfile) return rails
  return rails.map(({ rail, titles }) => ({ rail, titles: applyKidFilter(titles, true) }))
}

function applyKidFilterToContinue(
  items: ContinueWatchingItem[],
  kidProfile: boolean,
): ContinueWatchingItem[] {
  return kidProfile ? items.filter((item) => isKidSafeTitle(item.title)) : items
}

function mockContinueWatching(limit: number): ContinueWatchingItem[] {
  return MOCK_TITLES.slice(2, 5).slice(0, limit).map((title, index) => ({
    title,
    asset: getMockAssetById(title.mainAssetId ?? "") ?? null,
    positionSeconds: [1180, 2440, 680][index] ?? 900,
    durationSeconds: title.durationSeconds,
    completed: false,
    lastWatchedAt: new Date(Date.now() - index * 3_600_000).toISOString(),
  }))
}

function safeObjectId(value: string): string | null {
  return /^[a-f0-9]{24}$/i.test(value) ? value : null
}
