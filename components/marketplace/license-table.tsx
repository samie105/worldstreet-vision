import Link from "next/link"

import { Badge } from "@/components/ui/badge"
import { countryName } from "@/components/marketplace/form"
import { Money } from "@/components/marketplace/money"
import { RENTAL_MODE_LABELS } from "@/lib/marketplace/rental-quote"
import type { LicenseRow } from "@/lib/marketplace/studio-data"

const STATE: Record<LicenseRow["state"], React.ComponentProps<typeof Badge>["variant"]> = {
  upcoming: "outline",
  live: "new",
  ended: "muted",
  cancelled: "destructive",
}

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" })

export function LicenseTable({ rows, perspective }: { rows: LicenseRow[]; perspective: "producer" | "renter" }) {
  if (rows.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        {perspective === "producer" ? "Nobody has rented your films yet." : "You haven't rented any films yet."}
      </p>
    )
  }
  return (
    <ul className="divide-y divide-border/50" data-testid="license-list">
      {rows.map((l) => (
        <li key={l._id} className="flex flex-wrap items-start gap-3 py-3">
          <div className="min-w-0 flex-1">
            <p className="font-medium">
              {l.titleSlug ? <Link href={`/title/${l.titleSlug}`} className="hover:underline">{l.titleName}</Link> : l.titleName}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {RENTAL_MODE_LABELS[l.mode].label} · {l.city ? `${l.city}, ` : ""}
              {countryName(l.country)} · {day(l.startsAt)} – {day(l.endsAt)} ({l.days}d)
              {perspective === "producer" ? ` · by ${l.renterName}` : ""}
              {l.mode === "regional" ? <> · viewers pay {l.viewerPriceUsdMinor ? <Money usdMinor={l.viewerPriceUsdMinor} /> : "nothing"}</> : null}
              {l.mode === "screening" ? ` · ${l.venueName}` : ""}
            </p>
            {perspective === "renter" && l.mode === "screening" && l.screeningCode ? (
              <p className="mt-1.5 text-xs">
                Screening link:{" "}
                <Link href={`/screen/${l.screeningCode}`} className="font-mono text-primary hover:underline">
                  /screen/{l.screeningCode}
                </Link>
              </p>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <Money usdMinor={l.feeUsdMinor} className="text-sm" />
            <Badge variant={STATE[l.state]}>{l.state}</Badge>
          </div>
        </li>
      ))}
    </ul>
  )
}
