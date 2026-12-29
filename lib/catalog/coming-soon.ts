/**
 * When a film can't really be watched. Import-free, so client components and
 * unit tests can use it.
 */

export const COMING_SOON_LABEL = "Coming soon to Vision"

/** For lists, where the full label on every row would be too much. */
export const COMING_SOON_SHORT = "Coming soon"

/** The category page that holds every film without a video yet. */
export const COMING_SOON_HREF = "/browse?category=coming-soon"

/**
 * Stand-in clips that scripts/attach-demo-streams.mjs and migration 001 attach
 * to films that have no video yet. They play, but they are not the film.
 */
const SAMPLE_VIDEO_URLS: ReadonlySet<string> = new Set([
  "https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8",
  "https://stream.mux.com/maMTVpEJoljJBFAlTMYoOJB1Z8c2aWqAh7tzWgi9202FU.m3u8",
  "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
])

export function isSampleVideo(url: string | null | undefined): boolean {
  return Boolean(url && SAMPLE_VIDEO_URLS.has(url))
}

/** What a direct link's HTTP answer says about it. Only "gone" is proof. */
export function linkVerdict(httpStatus: number): "works" | "gone" | "unknown" {
  if (httpStatus >= 200 && httpStatus < 300) return "works"
  return httpStatus === 404 || httpStatus === 410 ? "gone" : "unknown"
}

interface PlayableParts {
  mainAssetId: string | null
  seasons?: { episodes: { assetId: string }[] }[]
}

/** Every video a title could start from: its film, or any episode. */
export function titleAssetIds(title: PlayableParts): string[] {
  const episodes = (title.seasons ?? []).flatMap((season) => season.episodes.map((episode) => episode.assetId))
  return [title.mainAssetId, ...episodes].filter((id): id is string => Boolean(id))
}

/** True when none of the title's videos is in `watchable`. */
export function isComingSoon(title: PlayableParts, watchable: ReadonlySet<string>): boolean {
  return !titleAssetIds(title).some((id) => watchable.has(id))
}

/** Films that can be watched, then the ones still on their way; the order is otherwise kept. */
export function watchableFirst<T extends { comingSoon?: boolean }>(films: T[]): T[] {
  return [...films.filter((film) => !film.comingSoon), ...films.filter((film) => film.comingSoon)]
}
