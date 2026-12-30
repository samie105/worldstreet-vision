/**
 * Sorts films by how long they run. Import-free, so unit tests can use it.
 */

interface Timed {
  kind?: string
  durationSeconds: number
}

/** Films this long are full movies: they fill the home header. */
const FULL_MOVIE_MINUTES = 60

/** Each has its own home row and Browse category. `from` is included, `to` is not. */
export const SHORT_FILM_GROUPS = [
  { slug: "short-films", label: "Short films", from: 10, to: 32 },
  { slug: "under-10-minutes", label: "Under 10 minutes", from: 0, to: 10 },
] as const

export type ShortFilmGroup = (typeof SHORT_FILM_GROUPS)[number]

/** A series runs for many episodes, and a film with no length yet can't be sorted. */
const minutesOf = (title: Timed) => (title.kind === "series" || !(title.durationSeconds > 0) ? null : title.durationSeconds / 60)

export function isFullMovie(title: Timed): boolean {
  const minutes = minutesOf(title)
  return minutes !== null && minutes >= FULL_MOVIE_MINUTES
}

/** The short-film group a title belongs to, if any. */
export function shortFilmGroup(title: Timed): ShortFilmGroup | null {
  const minutes = minutesOf(title)
  if (minutes === null) return null
  return SHORT_FILM_GROUPS.find((group) => minutes >= group.from && minutes < group.to) ?? null
}

export function findShortFilmGroup(slug: string | undefined): ShortFilmGroup | null {
  return SHORT_FILM_GROUPS.find((group) => group.slug === slug) ?? null
}

export const browseCategoryHref = (slug: string) => `/browse?category=${slug}`
