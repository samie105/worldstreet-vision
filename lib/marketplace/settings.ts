import "server-only"

import { cache } from "react"

import { connectDB } from "@/lib/db/mongodb"
import VisionSettings from "@/models/VisionSettings"

export interface MarketplaceSettings {
  commissionPct: number
  monetiseThreshold: number
  defaultAccessHours: number
  payoutHoldDays: number
  viewThresholdSeconds: number
  /** Naira per US dollar, for display only; charges are always in dollars. */
  ngnPerUsd: number
}

export const DEFAULT_SETTINGS: MarketplaceSettings = {
  commissionPct: 30,
  monetiseThreshold: 500,
  defaultAccessHours: 48,
  payoutHoldDays: 7,
  viewThresholdSeconds: 120,
  // Placeholder until an admin sets the day's rate in Admin → Settings.
  ngnPerUsd: 1500,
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
    }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}
