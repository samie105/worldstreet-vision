import { Badge } from "@/components/ui/badge"
import { Money } from "@/components/marketplace/money"
import type { LedgerRow } from "@/lib/marketplace/studio-data"

const TYPE_LABEL: Record<LedgerRow["type"], string> = {
  sale: "Sale",
  rental_fee: "Rental",
  region_sale: "Regional view",
  platform_fee: "Vision fee",
  payout: "Cash out",
  refund: "Refund",
}

const STATUS: Record<LedgerRow["status"], { label: string; variant: React.ComponentProps<typeof Badge>["variant"] }> = {
  pending: { label: "Pending", variant: "muted" },
  available: { label: "Available", variant: "new" },
  paid_out: { label: "Paid out", variant: "outline" },
  settled: { label: "Done", variant: "outline" },
  refunded: { label: "Refunded", variant: "destructive" },
}

export function LedgerTable({ rows }: { rows: LedgerRow[] }) {
  if (rows.length === 0) {
    return <p className="py-8 text-center text-sm text-muted-foreground">No money has moved yet.</p>
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm" data-testid="ledger-table">
        <thead className="text-left text-xs text-muted-foreground">
          <tr>
            <th className="py-2 pr-3 font-medium">Date</th>
            <th className="py-2 pr-3 font-medium">What</th>
            <th className="py-2 pr-3 text-right font-medium">Charged</th>
            <th className="py-2 pr-3 text-right font-medium">You got</th>
            <th className="py-2 font-medium">Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r._id} className="border-t border-border/40 align-top">
              <td className="py-2 pr-3 whitespace-nowrap text-muted-foreground">
                {new Date(r.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
              </td>
              <td className="py-2 pr-3">
                <span className="font-medium">{TYPE_LABEL[r.type]}</span>
                <span className="block text-xs text-muted-foreground">{r.description}</span>
              </td>
              <td className="py-2 pr-3 text-right tabular-nums text-muted-foreground">
                {r.type === "payout" ? "—" : <Money usdMinor={r.grossMinor} />}
              </td>
              <td className="py-2 pr-3 text-right font-medium tabular-nums"><Money usdMinor={r.amountMinor} /></td>
              <td className="py-2">
                <Badge variant={STATUS[r.status].variant}>{STATUS[r.status].label}</Badge>
                {r.status === "pending" ? (
                  <span className="mt-0.5 block text-[11px] text-muted-foreground">
                    from {new Date(r.availableAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                  </span>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
