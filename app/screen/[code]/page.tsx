import Link from "next/link"
import { notFound } from "next/navigation"

import { getAssetById, getTitleById } from "@/lib/catalog/queries"
import { connectDB } from "@/lib/db/mongodb"
import { signCloudflarePlayback } from "@/lib/video/cloudflare-stream"
import VisionLocationLicense from "@/models/VisionLocationLicense"
import { ScreeningPlayer } from "@/components/marketplace/screening-player"

export const metadata = { title: "Screening", robots: { index: false } }
export const dynamic = "force-dynamic"

const fmt = (d: Date) =>
  d.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }) + " UTC"

/**
 * Venue screening player. The code is the credential: it only plays while
 * the licence window is open, and the stream token never outlives it.
 */
export default async function ScreeningPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  if (!/^[A-Z0-9]{6,16}$/.test(code)) notFound()
  await connectDB()
  const licence = await VisionLocationLicense.findOne({ screeningCode: code, mode: "screening" }).lean()
  if (!licence || licence.status !== "active") notFound()

  const title = await getTitleById(licence.titleId)
  if (!title) notFound()
  const now = currentTime()
  const startsAt = new Date(licence.startsAt)
  const endsAt = new Date(licence.endsAt)

  if (now < startsAt.getTime() || now >= endsAt.getTime()) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
        <p className="text-xs uppercase tracking-[0.25em] text-white/50">{licence.venueName}</p>
        <h1 className="text-2xl font-semibold">{title.title}</h1>
        <p className="text-sm text-white/70">
          {now < startsAt.getTime()
            ? `This screening opens ${fmt(startsAt)}.`
            : `This screening ended ${fmt(endsAt)}.`}
        </p>
        <Link href={`/title/${title.slug}`} className="text-sm text-primary hover:underline">
          About the film
        </Link>
      </div>
    )
  }

  const asset = title.mainAssetId ? await getAssetById(title.mainAssetId) : null
  if (!asset || asset.status !== "ready") notFound()
  const remaining = Math.max(60, Math.floor((endsAt.getTime() - now) / 1000))
  const ttl = Math.min(remaining, 60 * 60 * 6)
  const src = asset.demoPlaybackUrl
    ? asset.demoPlaybackUrl
    : signCloudflarePlayback(asset.cloudflareVideoUid!, asset.signed, ttl, {
        allowCountries: [licence.country],
      }).hlsUrl

  return (
    <ScreeningPlayer
      src={src}
      poster={title.backdropUrl || title.posterUrl}
      title={title.title}
      subtitle={`${licence.venueName} · until ${fmt(endsAt)}`}
    />
  )
}

function currentTime(): number {
  return Date.now()
}
