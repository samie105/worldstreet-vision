import { Suspense } from "react"
import type { Metadata } from "next"

import { getAuthUser } from "@/lib/auth/clerk"
import {
  buildHomeRails,
  listContinueWatching,
  listTitles,
} from "@/lib/catalog/queries"
import { Hero } from "@/components/catalog/hero"
import { TitleRail } from "@/components/catalog/title-rail"
import { Skeleton } from "@/components/ui/skeleton"
import { PublicLanding } from "@/components/landing/public-landing"

export const dynamic = "force-dynamic"

// What search engines show for vision.worldstreetgold.com.
export const metadata: Metadata = {
  title: { absolute: "WorldStreet Vision: watch films on your WorldStreet account" },
  description:
    "Watch free classic films, unlock new releases from independent producers with your WorldStreet wallet, and host watch parties with friends.",
  alternates: { canonical: "/" },
}

export default async function HomePage() {
  // Signed-out visitors (and search engines) get the public landing page.
  if (!(await getAuthUser().catch(() => null))) return <PublicLanding />
  return (
    <Suspense fallback={<HomeSkeleton />}>
      <Home />
    </Suspense>
  )
}

async function Home() {
  const user = await getAuthUser()
  const featured = await listTitles({ limit: 6 })
  const hero = featured[0] ?? null
  const [rails, continueItems] = await Promise.all([
    buildHomeRails(user?.userId ?? null),
    user?.userId ? listContinueWatching(user.userId) : Promise.resolve([]),
  ])

  const progressByTitleId: Record<string, number | undefined> = {}
  for (const item of continueItems) {
    if (item.durationSeconds > 0) {
      progressByTitleId[item.title._id] = item.positionSeconds / item.durationSeconds
    }
  }

  const heroResume = hero
    ? continueItems.find((item) => item.title._id === hero._id)?.positionSeconds ?? 0
    : 0

  // Resume positions for every film riding the hero carousel.
  const heroResumeByTitleId: Record<string, number | undefined> = {}
  for (const item of continueItems) {
    heroResumeByTitleId[item.title._id] = item.positionSeconds
  }

  return (
    <div className="flex flex-col gap-2 md:gap-3">
      {hero ? (
        <Hero
          title={hero}
          titles={featured}
          resumeByTitleId={heroResumeByTitleId}
          resumeSeconds={heroResume}
          variant="billboard"
        />
      ) : (
        <HomeEmptyState />
      )}

      {continueItems.length > 0 ? (
        <TitleRail
          label="Continue watching"
          titles={continueItems.map((c) => c.title)}
          progressByTitleId={progressByTitleId}
        />
      ) : null}

      {/* A rail with nothing in it is noise, not information — an editor can
          configure a rail before its titles exist, and the placeholder read as
          breakage on the live site. Empty rails simply don't render. */}
      {rails
        .filter(({ titles }) => titles.length > 0)
        .map(({ rail, titles }) => (
          <TitleRail
            key={rail._id}
            label={rail.label}
            titles={titles}
            ranked={rail.slug.startsWith("top-10")}
            href={rail.genreFilter ? `/browse?genre=${encodeURIComponent(rail.genreFilter)}` : undefined}
          />
        ))}
    </div>
  )
}

function HomeEmptyState() {
  return (
    <section className="vision-stage relative -mt-14 flex h-[60vh] min-h-[420px] flex-col items-center justify-center gap-3 px-6 text-center md:-mt-16">
      <p className="text-xs uppercase tracking-[0.3em] text-muted-foreground">
        WorldStreet Vision
      </p>
      <h1 className="max-w-2xl text-3xl font-semibold md:text-5xl">
        Your library is taking shape.
      </h1>
      <p className="max-w-xl text-sm text-muted-foreground md:text-base">
        Add titles in the admin catalog to bring this home page to life.
      </p>
    </section>
  )
}

function HomeSkeleton() {
  return (
    <div className="space-y-6 px-4 pt-20 md:px-12">
      <Skeleton className="h-[60vh] w-full rounded-2xl" />
      {Array.from({ length: 3 }).map((_, idx) => (
        <div key={idx} className="space-y-3">
          <Skeleton className="h-5 w-44" />
          <div className="flex gap-3">
            {Array.from({ length: 8 }).map((_, j) => (
              <Skeleton key={j} className="aspect-[2/3] w-[14%] shrink-0 rounded-lg" />
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
