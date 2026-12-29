/**
 * Which films ride the big header on the home page, and which lead a row. Import-free, so unit tests
 * can use it.
 */

/** Films from this year on have modern artwork; older ones have vintage posters. */
export const MODERN_FROM_YEAR = 2000

/** An admin adds this tag to put any other free film in the header. */
export const HEADER_TAG = "home-header"

const MAX_FREE = 6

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

/** Alternates the top films with free ones that really play, never showing a film twice. */
export function mixHeaderFilms<T extends HeaderFilm>(top: T[], free: T[]): T[] {
  const shown = new Set(top.map(filmKey))
  const extra = free.filter((film) => {
    if (film.comingSoon || shown.has(filmKey(film))) return false
    shown.add(filmKey(film))
    return true
  }).slice(0, MAX_FREE)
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
