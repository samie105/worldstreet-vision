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
 * Local currencies a price can also be shown in, beside the dollar price.
 * Charges are always in dollars; these are conversions at the rates an admin
 * sets in Admin → Settings (a rate of 0 hides that currency).
 */
export const LOCAL_CURRENCIES = [
  { code: "NGN", label: "Naira", countries: ["NG"], decimals: 0 },
  { code: "GHS", label: "Ghana cedi", countries: ["GH"], decimals: 0 },
  { code: "KES", label: "Kenyan shilling", countries: ["KE"], decimals: 0 },
  { code: "ZAR", label: "South African rand", countries: ["ZA"], decimals: 0 },
  { code: "GBP", label: "British pound", countries: ["GB"], decimals: 2 },
  {
    code: "EUR",
    label: "Euro",
    countries: ["AT", "BE", "CY", "DE", "EE", "ES", "FI", "FR", "GR", "HR", "IE", "IT", "LT", "LU", "LV", "MT", "NL", "PT", "SI", "SK"],
    decimals: 2,
  },
] as const

export type LocalCurrencyCode = (typeof LOCAL_CURRENCIES)[number]["code"]

/** Units of each local currency per US dollar. 0 = don't show it. */
export type FxRates = Record<LocalCurrencyCode, number>

/** The local currency shown beside dollars for a viewer, or null for dollars only. */
export interface LocalCurrency {
  code: LocalCurrencyCode
  perUsd: number
}

/**
 * Which local currency a viewer sees. Unknown country → naira, Vision's main
 * market. A country with no listed currency, or one whose rate is unset,
 * sees dollars only.
 */
export function localCurrencyFor(country: string, rates: FxRates): LocalCurrency | null {
  const c = (country || "").toUpperCase()
  const match = c ? LOCAL_CURRENCIES.find((x) => (x.countries as readonly string[]).includes(c)) : LOCAL_CURRENCIES[0]
  if (!match) return null
  const perUsd = rates[match.code]
  return perUsd > 0 ? { code: match.code, perUsd } : null
}

/** A dollar amount in a local currency, for display only: ₦3,000, GH₵30, £1.58. */
export function formatLocal(usdMinor: number, local: LocalCurrency): string {
  const decimals = LOCAL_CURRENCIES.find((x) => x.code === local.code)?.decimals ?? 0
  const amount = ((usdMinor ?? 0) / 100) * local.perUsd
  return new Intl.NumberFormat("en", {
    style: "currency",
    currency: local.code,
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  }).format(decimals === 0 ? Math.round(amount) : amount)
}

/** Plain-text form for places that can't style: "$2 (₦3,000)", or "$2". */
export function formatPriceText(usdMinor: number, local: LocalCurrency | null): string {
  return local ? `${formatUsd(usdMinor)} (${formatLocal(usdMinor, local)})` : formatUsd(usdMinor)
}

/** USD cents → dollars as a plain string for an input ("2.5"); "" for nothing. */
export function usdMinorToInput(minor: number | undefined | null): string {
  return minor ? String(minor / 100) : ""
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
