import "server-only"

import { env } from "@/lib/env"

/** Naira per dollar as WorldStreet Prediction's admin set it. */
export interface LiveNgnRate {
  ngnPerUsd: number
  /** When that rate was set (ISO). */
  asOf: string
}

const FRESH_MS = 5 * 60_000
/** After a failed read, wait this long before asking again. */
const RETRY_MS = 60_000
/** Pages wait on this, so a hanging API must not hold them up. */
const TIMEOUT_MS = 1_500

let last: LiveNgnRate | null = null
let nextReadAt = 0
let reading: Promise<LiveNgnRate | null> | null = null

/**
 * The shared naira rate, from prediction's public `GET /v1/fx`, kept for five
 * minutes. If the API can't be reached the last good rate stays in use; null
 * when there has never been one (callers then use Admin → Settings).
 */
export function getLiveNgnRate(): Promise<LiveNgnRate | null> {
  if (Date.now() < nextReadAt) return Promise.resolve(last)
  reading ??= read().finally(() => {
    reading = null
  })
  // Once there is a rate, refresh behind the page rather than in front of it.
  return last ? Promise.resolve(last) : reading
}

async function read(): Promise<LiveNgnRate | null> {
  const rate = await fetchRate()
  // Unreachable or no rate set there: keep what we have and retry sooner.
  nextReadAt = Date.now() + (rate ? FRESH_MS : RETRY_MS)
  if (rate) last = rate
  return last
}

async function fetchRate(): Promise<LiveNgnRate | null> {
  try {
    const res = await fetch(`${env.predictionApiUrl}/v1/fx`, {
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (!res.ok) return null
    const body = (await res.json()) as { data?: { usdToNgn?: unknown; asOf?: unknown } }
    const ngnPerUsd = body.data?.usdToNgn
    // Same bounds prediction's admin desk accepts.
    if (typeof ngnPerUsd !== "number" || !(ngnPerUsd >= 1 && ngnPerUsd <= 1_000_000)) return null
    return { ngnPerUsd, asOf: typeof body.data?.asOf === "string" ? body.data.asOf : "" }
  } catch {
    return null
  }
}
