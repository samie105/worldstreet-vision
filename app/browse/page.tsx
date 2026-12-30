import { listTitles } from "@/lib/catalog/queries"
import { TitleCard } from "@/components/catalog/title-card"
import { COMING_SOON_HREF, COMING_SOON_LABEL, COMING_SOON_SHORT } from "@/lib/catalog/coming-soon"
import { browseCategoryHref, findShortFilmGroup, SHORT_FILM_GROUPS, shortFilmGroup } from "@/lib/catalog/film-length"
import { playableFirst } from "@/lib/catalog/header-mix"

interface BrowsePageProps {
  searchParams: Promise<{ genre?: string; category?: string }>
}

export const dynamic = "force-dynamic"

export default async function BrowsePage({ searchParams }: BrowsePageProps) {
  const { genre: requestedGenre, category } = await searchParams
  const soonOnly = category === "coming-soon"
  const group = findShortFilmGroup(category)
  const genre = soonOnly || group ? undefined : requestedGenre
  const found = await listTitles({ genre, show: soonOnly ? "coming-soon" : "watchable", limit: group ? 500 : 120 })
  const titles = soonOnly
    ? found
    : playableFirst(group ? found.filter((title) => shortFilmGroup(title) === group) : found)
  const genres = await collectGenres()

  return (
    <div className="mx-auto max-w-[1600px] px-4 pt-6 md:px-12" data-testid="browse-page">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.25em] text-muted-foreground">Browse</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight md:text-3xl">
            {soonOnly ? COMING_SOON_LABEL : group ? group.label : genre ? `${genre} titles` : "All titles"}
          </h1>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <a
            href="/browse"
            className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
              !genre && !soonOnly && !group ? "bg-foreground text-background" : "border border-border hover:bg-accent"
            }`}
          >
            All
          </a>
          {SHORT_FILM_GROUPS.map((g) => (
            <a
              key={g.slug}
              href={browseCategoryHref(g.slug)}
              data-testid={`browse-${g.slug}`}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                group === g ? "bg-foreground text-background" : "border border-border hover:bg-accent"
              }`}
            >
              {g.label}
            </a>
          ))}
          <a
            href={COMING_SOON_HREF}
            data-testid="browse-coming-soon"
            className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
              soonOnly ? "bg-foreground text-background" : "border border-border hover:bg-accent"
            }`}
          >
            {COMING_SOON_SHORT}
          </a>
          {genres.slice(0, 12).map((g) => (
            <a
              key={g}
              href={`/browse?genre=${encodeURIComponent(g)}`}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                genre === g ? "bg-foreground text-background" : "border border-border hover:bg-accent"
              }`}
            >
              {g}
            </a>
          ))}
        </div>
      </header>

      {titles.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border/60 bg-card/60 px-4 py-16 text-center text-sm text-muted-foreground">
          {soonOnly ? "Every film on Vision can be watched right now." : "Nothing here yet. Try another genre."}
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-x-2.5 gap-y-4 sm:grid-cols-4 sm:gap-x-3 sm:gap-y-5 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 2xl:grid-cols-8">
          {titles.map((title) => (
            <TitleCard key={title._id} title={title} hideComingSoon={soonOnly} />
          ))}
        </div>
      )}
    </div>
  )
}

async function collectGenres(): Promise<string[]> {
  const titles = await listTitles({ show: "watchable", limit: 120 })
  const set = new Set<string>()
  for (const title of titles) {
    for (const genre of title.genres) {
      if (genre) set.add(genre)
    }
  }
  return Array.from(set).sort()
}
