"use client"

import * as React from "react"
import { useRouter } from "next/navigation"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Notice } from "@/components/marketplace/form"
import { refundPurchase } from "@/lib/actions/payouts"
import { Money, useFx } from "@/components/marketplace/money"

export interface PurchaseRow {
  _id: string
  titleName: string
  buyer: string
  priceUsdMinor: number
  source: "purchase" | "region"
  createdAt: string
  refunded: boolean
}

export function PurchaseList({ rows }: { rows: PurchaseRow[] }) {
  const router = useRouter()
  const fx = useFx()
  const [pendingId, setPendingId] = React.useState<string | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  if (rows.length === 0) return <p className="py-8 text-center text-sm text-muted-foreground">No purchases yet.</p>
  return (
    <div className="flex flex-col gap-3">
      {error ? <Notice tone="error">{error}</Notice> : null}
      <ul className="divide-y divide-border/50">
        {rows.map((r) => (
          <li key={r._id} className="flex flex-wrap items-center gap-3 py-2.5 text-sm">
            <div className="min-w-0 flex-1">
              <p className="font-medium">{r.titleName}</p>
              <p className="truncate text-xs text-muted-foreground">
                {new Date(r.createdAt).toLocaleString()} · {r.buyer} · {r.source === "region" ? "regional" : "direct"}
              </p>
            </div>
            <Money usdMinor={r.priceUsdMinor} />
            {r.refunded ? (
              <Badge variant="destructive">Refunded</Badge>
            ) : (
              <Button
                size="xs"
                variant="outline"
                disabled={pendingId === r._id}
                onClick={async () => {
                  if (!window.confirm(`Refund ${fx.text(r.priceUsdMinor)} for "${r.titleName}"? The viewer loses access.`)) return
                  setError(null)
                  setPendingId(r._id)
                  const res = await refundPurchase(r._id)
                  setPendingId(null)
                  if (!res.success) return setError(res.error)
                  router.refresh()
                }}
              >
                Refund
              </Button>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
