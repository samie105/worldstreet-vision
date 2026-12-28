import "server-only"

import { cache } from "react"

import { connectDB } from "@/lib/db/mongodb"
import { getLiveNgnRate } from "@/lib/marketplace/live-rate"
import type { FxRates } from "@/lib/marketplace/money"
import VisionSettings from "@/models/VisionSettings"

export interface MarketplaceSettings {
  commissionPct: number
  monetiseThreshold: number
  defaultAccessHours: number
  payoutHoldDays: number
  viewThresholdSeconds: number
  /**
   * Local currency per US dollar, shown small beside dollar prices. Display
   * only; charges are always in dollars. 0 = not shown. Naira is the backup
   * for the live rate: read it through getFxRates().
   */
  ngnPerUsd: number
  ghsPerUsd: number
  kesPerUsd: number
  zarPerUsd: number
  gbpPerUsd: number
  eurPerUsd: number
}

/**
 * The rates prices are shown at. Naira follows WorldStreet Prediction's rate,
 * with the one in Admin → Settings as the backup (0 there still hides naira);
 * the other currencies are admin-set.
 */
export async function getFxRates(): Promise<FxRates> {
  const [s, live] = await Promise.all([getMarketplaceSettings(), getLiveNgnRate()])
  return {
    NGN: s.ngnPerUsd > 0 ? (live?.ngnPerUsd ?? s.ngnPerUsd) : 0,
    GHS: s.ghsPerUsd,
    KES: s.kesPerUsd,
    ZAR: s.zarPerUsd,
    GBP: s.gbpPerUsd,
    EUR: s.eurPerUsd,
  }
}

export const DEFAULT_SETTINGS: MarketplaceSettings = {
  commissionPct: 30,
  monetiseThreshold: 500,
  defaultAccessHours: 48,
  payoutHoldDays: 7,
  viewThresholdSeconds: 120,
  // Placeholder until an admin sets the day's rate in Admin → Settings.
  ngnPerUsd: 1500,
  ghsPerUsd: 0,
  kesPerUsd: 0,
  zarPerUsd: 0,
  gbpPerUsd: 0,
  eurPerUsd: 0,
}

/** Reads the singleton, falling back to defaults if the DB is unavailable. */
export const getMarketplaceSettings = cache(readMarketplaceSettings)

async function readMarketplaceSettings(): Promise<MarketplaceSettings> {
  try {
    await connectDB()
    const doc = await VisionSettings.findOne({ key: "global" }).lean()
    if (!doc) return { ...DEFAULT_SETTINGS }
    return {
      commissionPct: doc.commissionPct ?? DEFAULT_SETTINGS.commissionPct,
      monetiseThreshold: doc.monetiseThreshold ?? DEFAULT_SETTINGS.monetiseThreshold,
      defaultAccessHours: doc.defaultAccessHours ?? DEFAULT_SETTINGS.defaultAccessHours,
      payoutHoldDays: doc.payoutHoldDays ?? DEFAULT_SETTINGS.payoutHoldDays,
      viewThresholdSeconds: doc.viewThresholdSeconds ?? DEFAULT_SETTINGS.viewThresholdSeconds,
      ngnPerUsd: doc.ngnPerUsd ?? DEFAULT_SETTINGS.ngnPerUsd,
      ghsPerUsd: doc.ghsPerUsd ?? 0,
      kesPerUsd: doc.kesPerUsd ?? 0,
      zarPerUsd: doc.zarPerUsd ?? 0,
      gbpPerUsd: doc.gbpPerUsd ?? 0,
      eurPerUsd: doc.eurPerUsd ?? 0,
    }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}
