import Image from "next/image"
import Link from "next/link"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  ArrowRight01Icon,
  Film01Icon,
  PlayIcon,
  UserGroupIcon,
  Wallet01Icon,
} from "@hugeicons/core-free-icons"

import { buttonVariants } from "@/components/ui/button-variants"
import { connectDB } from "@/lib/db/mongodb"
import { resolveVisionAppUrl } from "@/lib/site"
import { markComingSoon } from "@/lib/catalog/availability"
import { COMING_SOON_SHORT } from "@/lib/catalog/coming-soon"
import { cn } from "@/lib/utils"
import VisionTitle from "@/models/VisionTitle"

/**
 * What signed-out visitors (and search engines) see at "/". Members never
 * see this: app/page.tsx renders the home feed for them.
 */

const isProduction = process.env.NODE_ENV === "production"

function signInHref(): string {
  if (!isProduction) return "/login"
  const url = new URL("https://www.worldstreetgold.com/login")
  url.searchParams.set("redirect", `${resolveVisionAppUrl()}/`)
  return url.toString()
}

function registerHref(): string {
  if (!isProduction) return "/register"
  const url = new URL("https://www.worldstreetgold.com/register")
  url.searchParams.set("redirect", `${resolveVisionAppUrl()}/`)
  return url.toString()
}

interface ShowcaseTitle {
  id: string
  title: string
  year: number | null
  posterUrl: string
  comingSoon: boolean
}

/**
 * Posters for the public page come only from films Vision may show: the free
 * public-domain / Creative Commons shelf and producers' own films. The demo
 * titles from TMDB never appear here.
 */
async function listShowcaseTitles(limit = 14): Promise<ShowcaseTitle[]> {
  try {
    await connectDB()
    const docs = await VisionTitle.find(
      {
        status: "published",
        posterUrl: { $nin: [null, ""] },
        $or: [
          { tags: "free-to-stream" },
          { licence: { $in: ["public-domain", "cc"] } },
          { producerId: { $ne: null } },
        ],
      },
      { title: 1, releaseYear: 1, posterUrl: 1, mainAssetId: 1 },
    )
      .sort({ publishAt: -1, createdAt: -1 })
      .limit(limit)
      .lean()
    const titles = await markComingSoon(
      docs.map((d) => ({
        _id: String(d._id),
        title: d.title,
        year: d.releaseYear ?? null,
        posterUrl: d.posterUrl,
        mainAssetId: d.mainAssetId ?? null,
      })),
    )
    return titles.map((t) => ({
      id: t._id,
      title: t.title,
      year: t.year,
      posterUrl: t.posterUrl,
      comingSoon: Boolean(t.comingSoon),
    }))
  } catch {
    return []
  }
}

const FEATURES = [
  {
    icon: PlayIcon,
    title: "Free films to start",
    body: "Classic and Creative Commons films, free with your WorldStreet account.",
  },
  {
    icon: Wallet01Icon,
    title: "Pay per film, no subscription",
    body: "Unlock a new release from your WorldStreet wallet and watch it for 48 hours.",
  },
  {
    icon: UserGroupIcon,
    title: "Watch together",
    body: "Start a watch party and stay in sync with friends wherever they are.",
  },
  {
    icon: Film01Icon,
    title: "For filmmakers",
    body: "Publish your films, set a price, and get paid into your wallet. You keep 70%.",
  },
] as const

export async function PublicLanding() {
  const titles = await listShowcaseTitles()
  const backdrop = titles.slice(0, 8)

  return (
    <div className="relative min-h-dvh overflow-x-clip bg-background text-foreground">
      <header className="absolute inset-x-0 top-0 z-20">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 md:px-8">
          <Link href="/" className="flex items-center gap-2" aria-label="WorldStreet Vision home">
            <Image
              src="/worldstreet-logo/WorldStreet1x.png"
              alt=""
              width={28}
              height={28}
              className="size-6 object-contain"
              priority
              unoptimized
            />
            <span className="font-display text-sm font-semibold tracking-tight md:text-base">
              WorldStreet <span className="text-gold">Vision</span>
            </span>
          </Link>
          <a href={signInHref()} className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}>
            Sign in
          </a>
        </div>
      </header>

      {/* Hero: dimmed poster wall behind the headline. */}
      <section className="relative isolate flex min-h-[86dvh] items-end md:min-h-[80dvh] md:items-center">
        {backdrop.length > 0 ? (
          <div aria-hidden className="absolute inset-0 -z-10 overflow-hidden">
            <div className="grid h-full grid-cols-4 gap-2 opacity-35 md:grid-cols-8 md:opacity-30">
              {backdrop.map((t) => (
                <div key={t.id} className="relative h-full min-h-48">
                  <Image src={t.posterUrl} alt="" fill sizes="25vw" className="object-cover" unoptimized />
                </div>
              ))}
            </div>
            <div className="absolute inset-0 bg-gradient-to-t from-background via-background/85 to-background/40" />
          </div>
        ) : null}

        <div className="mx-auto w-full max-w-6xl px-4 pb-14 pt-28 md:px-8 md:pb-0 md:pt-24">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gold">WorldStreet Vision</p>
          <h1 className="mt-3 max-w-2xl font-display text-4xl font-bold leading-[1.05] tracking-tight md:text-6xl">
            Films worth watching, on your WorldStreet account.
          </h1>
          <p className="mt-4 max-w-xl text-base text-muted-foreground md:text-lg">
            Watch free classics, unlock new films from independent producers, and host watch parties, all
            paid from the same wallet you already use.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <a href={signInHref()} className={cn(buttonVariants({ size: "xl" }), "no-underline")}>
              Sign in to watch
              <HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} data-icon="inline-end" />
            </a>
            <a
              href={registerHref()}
              className={cn(buttonVariants({ variant: "outline", size: "xl" }), "no-underline")}
            >
              Create a free account
            </a>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            One account for every WorldStreet app.
          </p>
        </div>
      </section>

      {titles.length > 0 ? (
        <section aria-labelledby="landing-films" className="mx-auto max-w-6xl px-4 py-12 md:px-8 md:py-16">
          <h2 id="landing-films" className="font-display text-xl font-semibold tracking-tight md:text-2xl">
            Free to watch when you sign in
          </h2>
          <ul className="-mx-4 mt-5 flex snap-x gap-3 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-7 md:overflow-visible md:px-0">
            {titles.map((t) => (
              <li key={t.id} className="w-32 shrink-0 snap-start md:w-auto">
                <div className="relative aspect-[2/3] overflow-hidden rounded-lg bg-muted">
                  <Image
                    src={t.posterUrl}
                    alt={`${t.title} poster`}
                    fill
                    sizes="(min-width: 768px) 14vw, 128px"
                    className="object-cover"
                    unoptimized
                  />
                </div>
                <p className="mt-2 truncate text-sm font-medium">{t.title}</p>
                {t.comingSoon ? (
                  <p className="text-xs text-white/55">{COMING_SOON_SHORT}</p>
                ) : t.year ? <p className="text-xs text-muted-foreground">{t.year}</p> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="landing-features" className="mx-auto max-w-6xl px-4 pb-16 md:px-8">
        <h2 id="landing-features" className="sr-only">
          What you get
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f) => (
            <li key={f.title} className="rounded-xl border border-border/60 bg-card p-5">
              <HugeiconsIcon icon={f.icon} strokeWidth={1.75} className="size-6 text-gold" />
              <h3 className="mt-3 text-base font-semibold">{f.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{f.body}</p>
            </li>
          ))}
        </ul>
      </section>

      <footer className="border-t border-border/40">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-8 text-xs text-muted-foreground md:flex-row md:items-center md:justify-between md:px-8">
          <p>© {new Date().getFullYear()} WorldStreet. All rights reserved.</p>
          <p>
            Make films?{" "}
            <a href={signInHref()} className="text-foreground underline-offset-2 hover:underline">
              Sign in
            </a>{" "}
            and open Producer Studio to start.
          </p>
        </div>
      </footer>
    </div>
  )
}
