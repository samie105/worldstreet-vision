/** Pure money helpers — safe on client and server. All amounts are USD cents. */

export function formatUsd(minor: number): string {
  const dollars = (minor ?? 0) / 100
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: Number.isInteger(dollars) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(dollars)
}

/**
 * A dollar amount in naira at `ngnPerUsd`, for display only (charges are in
 * dollars). Whole naira: ₦3,000.
 */
export function formatNgn(usdMinor: number, ngnPerUsd: number): string {
  const naira = Math.round(((usdMinor ?? 0) / 100) * ngnPerUsd)
  return `₦${new Intl.NumberFormat("en-NG", { maximumFractionDigits: 0 }).format(naira)}`
}

/** Plain-text form for places that can't style, e.g. "₦3,000 ($2)". */
export function formatNgnUsd(usdMinor: number, ngnPerUsd: number): string {
  return `${formatNgn(usdMinor, ngnPerUsd)} (${formatUsd(usdMinor)})`
}

/**
 * Naira typed in a form ("3,000" or "₦3000") → the USD cents we charge and
 * store, at `ngnPerUsd`. Rejects junk with NaN. Rounds to the nearest cent, so
 * the naira shown back can differ from what was typed by under one cent's worth.
 */
export function ngnToUsdMinor(input: string | number, ngnPerUsd: number): number {
  const n = typeof input === "number" ? input : Number(String(input).replace(/[₦,\s]/g, ""))
  if (!Number.isFinite(n) || n < 0 || !(ngnPerUsd > 0)) return Number.NaN
  return Math.round((n / ngnPerUsd) * 100)
}

/** USD cents → whole naira as a plain string for an input; "" for nothing. */
export function usdMinorToNgnInput(minor: number | undefined | null, ngnPerUsd: number): string {
  return minor ? String(Math.round((minor / 100) * ngnPerUsd)) : ""
}

/** Dollars typed in a form ("2.5") → cents (250). Rejects junk with NaN. */
export function usdToMinor(input: string | number): number {
  const n = typeof input === "number" ? input : Number(String(input).replace(/[$,\s]/g, ""))
  if (!Number.isFinite(n) || n < 0) return Number.NaN
  return Math.round(n * 100)
}

/**
 * Split a charge between the earner and Vision. The platform share is
 * rounded down so the earner never loses a cent to rounding, and the two
 * parts always add back up to the gross.
 */
export function splitCharge(grossMinor: number, commissionPct: number) {
  const platformMinor = Math.floor((grossMinor * commissionPct) / 100)
  return { earnerMinor: grossMinor - platformMinor, platformMinor }
}
