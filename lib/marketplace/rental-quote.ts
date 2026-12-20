/** Pure rental pricing — shared by the rent form (live quote) and the server action. */
import type { IVisionTitleRentals } from "@/models/VisionTitle"

export type RentalMode = "regional" | "sponsored" | "screening"

export const RENTAL_MODE_LABELS: Record<RentalMode, { label: string; blurb: string }> = {
  regional: {
    label: "Regional rights",
    blurb: "Hold the film in a country or city. Viewers there pay your price, and you earn from every view.",
  },
  sponsored: {
    label: "Sponsor free viewing",
    blurb: "Everyone in the area watches free, with your name on the screen.",
  },
  screening: {
    label: "Venue screening",
    blurb: "Show it at a cinema, church, school or event. You get a private screening link for those dates.",
  },
}

export function perDayRate(rentals: IVisionTitleRentals | undefined, mode: RentalMode): number {
  if (!rentals) return 0
  if (mode === "regional") return rentals.regionalPerDayUsdMinor
  if (mode === "sponsored") return rentals.sponsoredPerDayUsdMinor
  return rentals.screeningPerDayUsdMinor
}

export function quoteRental(
  rentals: IVisionTitleRentals | undefined,
  mode: RentalMode,
  days: number,
): { available: true; perDayUsdMinor: number; feeUsdMinor: number } | { available: false; reason: string } {
  if (!rentals?.enabled) return { available: false, reason: "The producer isn't renting this film out." }
  const rate = perDayRate(rentals, mode)
  if (rate <= 0) return { available: false, reason: "This kind of rental isn't offered for this film." }
  if (!Number.isInteger(days) || days < 1) return { available: false, reason: "Pick how many days." }
  return { available: true, perDayUsdMinor: rate, feeUsdMinor: rate * days }
}
