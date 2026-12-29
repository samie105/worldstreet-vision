import "server-only"

import type { CatalogAsset } from "@/lib/catalog/types"
import { signCloudflarePlayback } from "@/lib/video/cloudflare-stream"
import { muxPlaybackUrls } from "@/lib/video/mux"

/**
 * What a player needs to play one asset, whichever host serves it. Assets
 * remember their host, so Mux and Cloudflare can run side by side: new
 * uploads go to the provider in VIDEO_UPLOAD_PROVIDER, old ones keep playing
 * from wherever they were uploaded.
 */
export interface PlaybackBundle {
  provider: "cloudflare" | "mux" | "direct"
  videoUid: string
  token: string
  signed: boolean
  expiresAt: number
  hlsUrl: string
  posterUrl: string
  iframeUrl: string
}

type PlayableAsset = Pick<
  CatalogAsset,
  "_id" | "provider" | "cloudflareVideoUid" | "muxPlaybackId" | "demoPlaybackUrl" | "demoPosterUrl" | "signed" | "unavailable"
>

export interface SignOptions {
  /**
   * Countries a location licence covers. Cloudflare enforces this inside the
   * token; Mux can't, so for Mux the server-side access check is the guard.
   */
  allowCountries?: string[]
}

/** True when the asset has the real film for a player to load. */
export function hasPlayableSource(asset: PlayableAsset): boolean {
  if (asset.unavailable) return false
  if (asset.demoPlaybackUrl) return true
  return asset.provider === "mux" ? Boolean(asset.muxPlaybackId) : Boolean(asset.cloudflareVideoUid)
}

/** Builds playback URLs (signed when the asset is). Throws if keys are missing. */
export function signAssetPlayback(
  asset: PlayableAsset,
  expiresInSeconds: number,
  options: SignOptions = {},
): PlaybackBundle {
  const expiresAt = Math.floor(Date.now() / 1000) + expiresInSeconds

  // Sample / public-domain files (dev sample feature, archive.org titles) need no signing.
  if (asset.demoPlaybackUrl) {
    const id = asset.cloudflareVideoUid ?? asset.muxPlaybackId ?? asset._id
    return {
      provider: "direct",
      videoUid: id,
      token: id,
      signed: false,
      expiresAt: 0,
      hlsUrl: asset.demoPlaybackUrl,
      posterUrl: asset.demoPosterUrl ?? "",
      iframeUrl: "",
    }
  }

  if (asset.provider === "mux") {
    if (!asset.muxPlaybackId) throw new Error("Mux asset has no playback id yet")
    const urls = muxPlaybackUrls(asset.muxPlaybackId, asset.signed, expiresInSeconds)
    return {
      provider: "mux",
      videoUid: asset.muxPlaybackId,
      signed: asset.signed,
      expiresAt,
      iframeUrl: "",
      ...urls,
    }
  }

  if (!asset.cloudflareVideoUid) throw new Error("Cloudflare asset has no video uid")
  return {
    provider: "cloudflare",
    ...signCloudflarePlayback(asset.cloudflareVideoUid, asset.signed, expiresInSeconds, {
      allowCountries: options.allowCountries,
    }),
  }
}
