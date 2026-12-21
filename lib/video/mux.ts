import "server-only"

import crypto from "node:crypto"

import { env } from "@/lib/env"

/**
 * Mux Video client (https://www.mux.com/docs). Server-only: the API token and
 * the signing key never reach the browser.
 *
 * - Uploads: we create a direct upload; the browser PUTs the raw file to the
 *   returned URL. `passthrough` carries our asset's externalId so webhooks can
 *   find it.
 * - Playback: assets use a *signed* playback id. Each view gets a short-lived
 *   RS256 JWT (aud "v" for video, "t" for the poster). Mux tokens cannot be
 *   limited by country, so location licences rely on the server-side
 *   `canWatch` check that runs before a token is minted.
 */

const MUX_API_BASE = "https://api.mux.com"

export interface MuxUpload {
  id: string
  url: string
  status: "waiting" | "asset_created" | "errored" | "cancelled" | "timed_out"
  asset_id?: string
  error?: { type?: string; message?: string }
}

export interface MuxAsset {
  id: string
  status: "preparing" | "ready" | "errored"
  duration?: number
  aspect_ratio?: string
  passthrough?: string
  upload_id?: string
  playback_ids?: { id: string; policy: "public" | "signed" | "drm" }[]
  errors?: { type?: string; messages?: string[] }
}

export async function createMuxDirectUpload(input: {
  passthrough: string
  corsOrigin: string
  signed?: boolean
}): Promise<MuxUpload> {
  return muxFetch<MuxUpload>("/video/v1/uploads", {
    method: "POST",
    body: JSON.stringify({
      cors_origin: input.corsOrigin,
      timeout: 60 * 60 * 6,
      new_asset_settings: {
        playback_policies: [input.signed === false ? "public" : "signed"],
        video_quality: "basic",
        passthrough: input.passthrough,
      },
    }),
  })
}

export function getMuxUpload(uploadId: string): Promise<MuxUpload> {
  return muxFetch<MuxUpload>(`/video/v1/uploads/${encodeURIComponent(uploadId)}`)
}

export function getMuxAsset(assetId: string): Promise<MuxAsset> {
  return muxFetch<MuxAsset>(`/video/v1/assets/${encodeURIComponent(assetId)}`)
}

/** The playback id our players should use: the signed one for signed assets. */
export function pickMuxPlaybackId(asset: MuxAsset, signed: boolean): string | null {
  const ids = asset.playback_ids ?? []
  const wanted = signed ? "signed" : "public"
  return ids.find((p) => p.policy === wanted)?.id ?? ids[0]?.id ?? null
}

/** Turn a Mux asset into the fields we store on VisionAsset. */
export function muxAssetFields(asset: MuxAsset, signed: boolean) {
  const status = asset.status === "ready" ? "ready" : asset.status === "errored" ? "errored" : "preparing"
  return {
    muxAssetId: asset.id,
    muxPlaybackId: pickMuxPlaybackId(asset, signed),
    status,
    durationSeconds: Math.round(asset.duration ?? 0),
    aspectRatio: asset.aspect_ratio || "16:9",
    errorMessage: status === "errored" ? (asset.errors?.messages ?? []).join("; ") || "Mux could not process this video." : "",
  } as const
}

export function createMuxToken(
  playbackId: string,
  audience: "v" | "t",
  expiresInSeconds: number,
): string {
  const keyId = env.mux.signingKeyId
  const keySecret = env.mux.signingPrivateKey
  if (!keyId || !keySecret) throw new Error("Mux signing keys are not configured")

  const header = { alg: "RS256", typ: "JWT", kid: keyId }
  const payload = {
    sub: playbackId,
    aud: audience,
    exp: Math.floor(Date.now() / 1000) + expiresInSeconds,
    kid: keyId,
  }
  const signingInput = `${base64url(JSON.stringify(header))}.${base64url(JSON.stringify(payload))}`
  // Mux hands out the private key base64-encoded; accept a raw PEM as well.
  const privateKey = keySecret.includes("BEGIN") ? keySecret : Buffer.from(keySecret, "base64").toString("utf-8")
  const signature = crypto.createSign("RSA-SHA256").update(signingInput).sign(privateKey)
  return `${signingInput}.${base64urlBuffer(signature)}`
}

export function muxPlaybackUrls(playbackId: string, signed: boolean, expiresInSeconds: number) {
  if (!signed) {
    return {
      hlsUrl: `https://stream.mux.com/${playbackId}.m3u8`,
      posterUrl: `https://image.mux.com/${playbackId}/thumbnail.jpg`,
      token: playbackId,
    }
  }
  const token = createMuxToken(playbackId, "v", expiresInSeconds)
  const thumbToken = createMuxToken(playbackId, "t", expiresInSeconds)
  return {
    // Only `token` may be in the query: other params break the signature.
    hlsUrl: `https://stream.mux.com/${playbackId}.m3u8?token=${token}`,
    posterUrl: `https://image.mux.com/${playbackId}/thumbnail.jpg?token=${thumbToken}`,
    token,
  }
}

/**
 * Checks the `mux-signature` header (`t=<unix>,v1=<hex hmac>`): HMAC-SHA256 of
 * `${t}.${rawBody}` with the endpoint's signing secret, within 5 minutes.
 */
export function verifyMuxWebhook(rawBody: string, signatureHeader: string | null, nowMs = Date.now()): boolean {
  const secret = env.mux.webhookSecret
  if (!secret || !signatureHeader) return false
  const parts = new Map(
    signatureHeader.split(",").map((kv) => {
      const i = kv.indexOf("=")
      return [kv.slice(0, i).trim(), kv.slice(i + 1).trim()] as const
    }),
  )
  const t = parts.get("t")
  const v1 = parts.get("v1")
  if (!t || !v1 || !/^\d+$/.test(t)) return false
  if (Math.abs(nowMs / 1000 - Number(t)) > 300) return false

  const expected = crypto.createHmac("sha256", secret).update(`${t}.${rawBody}`).digest("hex")
  const a = Buffer.from(expected)
  const b = Buffer.from(v1)
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

async function muxFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const auth = Buffer.from(`${env.mux.tokenId}:${env.mux.tokenSecret}`).toString("base64")
  const res = await fetch(`${MUX_API_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/json",
      ...init.headers,
    },
    signal: AbortSignal.timeout(15_000),
  })
  const body = (await res.json().catch(() => ({}))) as {
    data?: T
    error?: { type?: string; messages?: string[] }
  }
  if (!res.ok || !body.data) {
    const message = body.error?.messages?.join("; ") || body.error?.type || res.statusText
    throw new Error(`Mux API error ${res.status}: ${message}`)
  }
  return body.data
}

function base64url(input: string): string {
  return base64urlBuffer(Buffer.from(input, "utf-8"))
}

function base64urlBuffer(buf: Buffer): string {
  return buf.toString("base64").replace(/=+$/g, "").replace(/\+/g, "-").replace(/\//g, "_")
}
