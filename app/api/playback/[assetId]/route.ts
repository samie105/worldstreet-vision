import { NextResponse } from "next/server"

import { getAuthUser } from "@/lib/auth/clerk"
import { getAssetById, getTitleById } from "@/lib/catalog/queries"
import { isKidSafeTitle } from "@/lib/catalog/maturity"
import { getActiveViewerProfile } from "@/lib/profiles/active-profile"
import { signCloudflarePlayback } from "@/lib/video/cloudflare-stream"
import { canWatch } from "@/lib/marketplace/access"

interface Params {
  params: Promise<{ assetId: string }>
}

export async function GET(_req: Request, { params }: Params) {
  const user = await getAuthUser()
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { assetId } = await params
  const asset = await getAssetById(assetId)
  if (!asset) return NextResponse.json({ error: "Asset not found" }, { status: 404 })

  // Kids enforcement (deep-link protection): refuse to mint playback for
  // non-kid-safe (or unrated/unknown) titles while a kids profile is active.
  const activeProfile = await getActiveViewerProfile()
  if (activeProfile?.isKid) {
    const title = asset.titleId ? await getTitleById(asset.titleId) : null
    if (!isKidSafeTitle(title)) {
      return NextResponse.json(
        { error: "This title is not available on a kids profile" },
        { status: 403 },
      )
    }
  }

  // Marketplace gate: trailers are always free; features need access.
  const gatedTitle = asset.kind === "trailer" ? null : asset.titleId ? await getTitleById(asset.titleId) : null
  const access = await canWatch(gatedTitle, user)
  if (!access.allowed) {
    return access.reason === "payment-required"
      ? NextResponse.json({ error: "Payment required", offer: access.offer }, { status: 402 })
      : NextResponse.json({ error: access.message }, { status: 403 })
  }

  if (asset.status !== "ready" || (!asset.cloudflareVideoUid && !asset.demoPlaybackUrl)) {
    return NextResponse.json({ error: "Asset not ready" }, { status: 409 })
  }

  const meta = {
    assetId: asset._id,
    titleId: asset.titleId,
    kind: asset.kind,
    durationSeconds: asset.durationSeconds,
    aspectRatio: asset.aspectRatio,
    captions: asset.captions,
  }
  // Sample / public-domain files (dev sample feature, archive.org titles) need no signing.
  // Same shape the watch page builds for these.
  if (asset.demoPlaybackUrl) {
    return NextResponse.json({
      ...meta,
      videoUid: asset.cloudflareVideoUid ?? asset._id,
      token: asset.cloudflareVideoUid ?? asset._id,
      signed: false,
      expiresAt: 0,
      hlsUrl: asset.demoPlaybackUrl,
      posterUrl: asset.demoPosterUrl ?? "",
      iframeUrl: "",
    })
  }

  try {
    // Match the watch-page TTL so the refreshed token outlives a full playback session.
    const bundle = signCloudflarePlayback(asset.cloudflareVideoUid!, asset.signed, 60 * 60 * 6, {
      allowCountries: access.allowCountries,
    })
    return NextResponse.json({ ...meta, ...bundle })
  } catch (error) {
    console.error("[vision/playback]", error)
    return NextResponse.json({ error: "Failed to sign playback" }, { status: 500 })
  }
}
