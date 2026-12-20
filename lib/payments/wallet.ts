import "server-only"

import { env } from "@/lib/env"
import { connectDB } from "@/lib/db/mongodb"
import VisionDevWallet from "@/models/VisionDevWallet"

/**
 * Server-side client for the central WorldStreet wallet.
 *
 * Charges use the wallet's hold → capture flow (the same one worldshop-server
 * uses in services/payment/providers/wallet.provider.ts): nothing is spent
 * until capture, and an uncaptured hold expires on its own, so a crash in
 * between never strands a viewer's money. Every call carries an
 * Idempotency-Key derived from our chargeRef, so a double click or a retry
 * charges once.
 *
 * The wallet spends in USD only, so every amount here is USD cents.
 *
 * When WALLET_API_URL / WALLET_SERVICE_TOKEN are unset and NODE_ENV is not
 * production, calls go to a Mongo-backed dev wallet instead so the whole
 * flow can be exercised locally. Production never falls back.
 */

export type WalletErrorCode =
  | "INSUFFICIENT_BALANCE"
  | "NOT_CONFIGURED"
  | "UNREACHABLE"
  | "OTHER"

export type WalletResult<T> =
  | ({ ok: true } & T)
  | { ok: false; code: WalletErrorCode; message: string }

const DEV_STARTING_BALANCE_MINOR = 50_00 // $50 so local testing can buy things

export function walletMode(): "live" | "dev" | "off" {
  if (env.wallet.apiUrl && env.wallet.serviceToken) return "live"
  if (process.env.NODE_ENV !== "production") return "dev"
  return "off"
}

// ── Live wallet service ────────────────────────────────────────────────────

interface WalletHold {
  id: string
  status: "held" | "captured" | "released" | "expired"
  amountMinor: number
  capturedMinor: number
}

const WALLET_TIMEOUT_MS = 15_000

async function walletCall<T>(
  method: "GET" | "POST",
  path: string,
  opts: { body?: unknown; idempotencyKey?: string } = {},
): Promise<WalletResult<T>> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Wallet-Service-Token": env.wallet.serviceToken ?? "",
  }
  if (opts.idempotencyKey) headers["Idempotency-Key"] = opts.idempotencyKey
  let json: (Record<string, unknown> & { ok?: boolean; code?: string; error?: string }) | null
  try {
    const res = await fetch(`${env.wallet.apiUrl}${path}`, {
      method,
      headers,
      body: opts.body != null ? JSON.stringify(opts.body) : undefined,
      cache: "no-store",
      // A wallet that hangs would leave the Pay button spinning forever.
      signal: AbortSignal.timeout(WALLET_TIMEOUT_MS),
    })
    json = (await res.json().catch(() => null)) as typeof json
  } catch (error) {
    return { ok: false, code: "UNREACHABLE", message: (error as Error).message }
  }
  if (!json || json.ok !== true) {
    const code = json?.code === "INSUFFICIENT_BALANCE" ? "INSUFFICIENT_BALANCE" : "OTHER"
    return { ok: false, code, message: json?.error || "Wallet service request failed" }
  }
  return json as { ok: true } & T
}

const userPath = (userId: string) => `/v1/wallet/${encodeURIComponent(userId)}`

// ── Dev wallet ─────────────────────────────────────────────────────────────

async function devWallet(userId: string) {
  await connectDB()
  return VisionDevWallet.findOneAndUpdate(
    { userId },
    { $setOnInsert: { userId, usdMinor: DEV_STARTING_BALANCE_MINOR, appliedKeys: [] } },
    { upsert: true, returnDocument: "after" },
  )
}

/** Apply a signed delta once per idempotency key. Debits fail without funds. */
async function devApply(
  userId: string,
  deltaMinor: number,
  key: string,
): Promise<WalletResult<{ walletRef: string }>> {
  await devWallet(userId)
  const walletRef = `devwallet:${key}`
  const already = await VisionDevWallet.exists({ userId, appliedKeys: key })
  if (already) return { ok: true, walletRef }
  const filter: Record<string, unknown> = { userId, appliedKeys: { $ne: key } }
  if (deltaMinor < 0) filter.usdMinor = { $gte: -deltaMinor }
  const updated = await VisionDevWallet.findOneAndUpdate(
    filter,
    { $inc: { usdMinor: deltaMinor }, $push: { appliedKeys: { $each: [key], $slice: -500 } } },
    { returnDocument: "after" },
  )
  if (!updated) {
    // Lost a race to the same key, or not enough money.
    if (await VisionDevWallet.exists({ userId, appliedKeys: key })) return { ok: true, walletRef }
    return { ok: false, code: "INSUFFICIENT_BALANCE", message: "Not enough in the wallet" }
  }
  return { ok: true, walletRef }
}

// ── Public API ─────────────────────────────────────────────────────────────

export async function getWalletUsdBalanceMinor(userId: string): Promise<number | null> {
  const mode = walletMode()
  if (mode === "dev") return (await devWallet(userId))?.usdMinor ?? 0
  if (mode === "off") return null
  const res = await walletCall<{
    balances: { USD: { availableMinor: number } }
  }>("GET", `${userPath(userId)}/balances`)
  return res.ok ? res.balances.USD.availableMinor : null
}

/**
 * Take `amountMinor` from the user's wallet. Safe to retry with the same
 * chargeRef: a replayed, already-captured hold is reported as success.
 */
export async function chargeWalletUsd(opts: {
  userId: string
  amountMinor: number
  chargeRef: string
  description: string
  metadata?: Record<string, unknown>
}): Promise<WalletResult<{ walletRef: string }>> {
  if (opts.amountMinor <= 0) return { ok: true, walletRef: "free" }
  const mode = walletMode()
  const key = `vision:${opts.chargeRef}`
  if (mode === "off") {
    return { ok: false, code: "NOT_CONFIGURED", message: "Wallet payments are not configured" }
  }
  if (mode === "dev") return devApply(opts.userId, -opts.amountMinor, key)

  const held = await walletCall<{ hold: WalletHold }>("POST", `${userPath(opts.userId)}/holds`, {
    idempotencyKey: key,
    body: {
      amountMinor: opts.amountMinor,
      currency: "USD",
      expiresInMinutes: 5,
      description: opts.description,
      metadata: { ...opts.metadata, platform: "vision", chargeRef: opts.chargeRef },
    },
  })
  if (!held.ok) return held
  const hold = held.hold
  const walletRef = `wallet:${opts.userId}:${hold.id}`
  if (hold.status === "captured") return { ok: true, walletRef }

  const captured = await walletCall<{ hold: WalletHold }>(
    "POST",
    `${userPath(opts.userId)}/holds/${encodeURIComponent(hold.id)}/capture`,
    { body: { captureMinor: hold.amountMinor } },
  )
  // On failure the hold just expires in 5 minutes and the money returns.
  if (!captured.ok) return captured
  return { ok: true, walletRef }
}

/**
 * Put `amountMinor` into an earner's wallet (producer payout, renter payout,
 * refunds). POST /v1/wallet/{userId}/credits, the same call worldstreet-prediction
 * uses for winnings; WALLET_CREDIT_PATH can override the path.
 */
export async function creditWalletUsd(opts: {
  userId: string
  amountMinor: number
  creditRef: string
  description: string
  metadata?: Record<string, unknown>
}): Promise<WalletResult<{ walletRef: string }>> {
  if (opts.amountMinor <= 0) return { ok: true, walletRef: "nothing" }
  const mode = walletMode()
  const key = `vision:${opts.creditRef}`
  if (mode === "off") {
    return { ok: false, code: "NOT_CONFIGURED", message: "Wallet payouts are not configured" }
  }
  if (mode === "dev") return devApply(opts.userId, opts.amountMinor, key)

  const path = env.wallet.creditPath.replace("{userId}", encodeURIComponent(opts.userId))
  const res = await walletCall<{ credit?: { id?: string } }>("POST", path, {
    idempotencyKey: key,
    body: {
      amountMinor: opts.amountMinor,
      currency: "USD",
      // The wallet requires a reference on platform credits and dedupes on it
      // (same as worldstreet-prediction's creditWallet).
      reference: key,
      description: opts.description,
      metadata: { ...opts.metadata, platform: "vision", creditRef: opts.creditRef },
    },
  })
  if (!res.ok) return res
  return { ok: true, walletRef: `wallet:${opts.userId}:${res.credit?.id ?? opts.creditRef}` }
}

export function walletErrorMessage(code: WalletErrorCode, fallback: string): string {
  switch (code) {
    case "INSUFFICIENT_BALANCE":
      return "Not enough in your WorldStreet wallet. Top up your dollar balance and try again."
    case "NOT_CONFIGURED":
      return "Wallet payments aren't switched on yet."
    case "UNREACHABLE":
      return "Couldn't reach the WorldStreet wallet. Try again in a moment."
    default:
      return fallback || "The wallet couldn't complete this payment."
  }
}
