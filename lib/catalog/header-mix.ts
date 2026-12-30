/**
 * Which films ride the big header on the home page, which lead a row, and which rows show. Import-free, so unit tests
 * can use it.
 */

/** Films from this year on have modern artwork; older ones have vintage posters. */
export const MODERN_FROM_YEAR = 2000

/** An admin adds this tag to let an older film into the header. */
export const HEADER_TAG = "home-header"

const HEADER_SIZE = 12

interface HeaderFilm {
  _id: string
  title: string
  releaseYear: number
  comingSoon?: boolean
}

/** Whether a film's poster suits the header: recent, or picked by an admin. */
export function looksModern(film: { releaseYear: number; posterUrl: string; tags: string[] }): boolean {
  return Boolean(film.posterUrl) && (film.releaseYear >= MODERN_FROM_YEAR || film.tags.includes(HEADER_TAG))
}

const filmKey = (film: HeaderFilm) => `${film.title.trim().toLowerCase()}|${film.releaseYear}`

/** Alternates the top films with free ones that really play, which also fill any space left. No film shows twice. */
export function mixHeaderFilms<T extends HeaderFilm>(top: T[], free: T[]): T[] {
  const shown = new Set(top.map(filmKey))
  const extra = free.filter((film) => {
    if (film.comingSoon || shown.has(filmKey(film))) return false
    shown.add(filmKey(film))
    return true
  }).slice(0, Math.max(0, HEADER_SIZE - top.length))
  const mixed: T[] = []
  for (let i = 0; i < Math.max(top.length, extra.length); i++) {
    if (top[i]) mixed.push(top[i])
    if (extra[i]) mixed.push(extra[i])
  }
  return mixed
}

/**
 * Modern films that can be watched now come first; the order is otherwise kept,
 * so vintage films don't push recent ones down the page.
 */
export function playableFirst<T extends { comingSoon?: boolean; releaseYear: number }>(films: T[]): T[] {
  const leads = (film: T) => !film.comingSoon && film.releaseYear >= MODERN_FROM_YEAR
  return [...films.filter(leads), ...films.filter((film) => !leads(film))]
}

const MIN_NEW_FILMS = 3

/**
 * Drops rows that add fewer than three films to the rows above them, so a small
 * catalogue doesn't show the same films row after row. Ranked rows always stay
 * and don't count, since the films in them belong in ordinary rows too. Rows in
 * `alwaysShow` stay with any number of films.
 */
export function distinctRows<R extends { titles: { _id: string }[] }>(
  rows: R[],
  isRanked: (row: R) => boolean,
  alwaysShow: (row: R) => boolean = () => false,
): R[] {
  const seen = new Set<string>()
  return rows.filter((row) => {
    if (isRanked(row)) return row.titles.length > 0
    const newFilmsNeeded = alwaysShow(row) ? 1 : MIN_NEW_FILMS
    if (row.titles.filter((title) => !seen.has(title._id)).length < newFilmsNeeded) return false
    for (const title of row.titles) seen.add(title._id)
    return true
  })
}
