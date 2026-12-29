"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Notice, countryName } from "@/components/marketplace/form"
import { reviewProducer } from "@/lib/actions/producers"
import type { ProducerSummary } from "@/lib/marketplace/producers"

const STATUS_VARIANT = {
  applied: "premium",
  approved: "new",
  rejected: "muted",
  suspended: "destructive",
} as const

export function ProducerReviewList({
  producers,
  defaultCommissionPct,
}: {
  producers: ProducerSummary[]
  defaultCommissionPct: number
}) {
  if (producers.length === 0) {
    return <p className="py-8 text-center text-sm text-muted-foreground">No producer applications yet.</p>
  }
  return (
    <ul className="divide-y divide-border/50" data-testid="producer-review-list">
      {producers.map((p) => (
        <ProducerRow key={p._id} producer={p} defaultCommissionPct={defaultCommissionPct} />
      ))}
    </ul>
  )
}

function ProducerRow({ producer, defaultCommissionPct }: { producer: ProducerSummary; defaultCommissionPct: number }) {
  const router = useRouter()
  const [note, setNote] = React.useState("")
  const [commission, setCommission] = React.useState(
    producer.customCommissionPct != null ? String(producer.customCommissionPct) : "",
  )
  const [pending, startTransition] = React.useTransition()
  const [error, setError] = React.useState<string | null>(null)

  const act = (decision: "approve" | "reject" | "suspend" | "reinstate") => {
    setError(null)
    startTransition(async () => {
      const pct = commission.trim() === "" ? null : Number(commission)
      if (pct != null && (!Number.isFinite(pct) || pct < 0 || pct > 100)) {
        return setError("Commission must be between 0 and 100.")
      }
      const res = await reviewProducer({ producerId: producer._id, decision, note, customCommissionPct: pct })
      if (!res.success) return setError(res.error)
      setNote("")
      router.refresh()
    })
  }

  return (
    <li className="flex flex-col gap-3 py-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-medium">
            {producer.status === "approved" ? (
              <Link href={`/producer/${producer.slug}`} className="hover:underline">
                {producer.channelName}
              </Link>
            ) : (
              producer.channelName
            )}
          </p>
          <p className="text-xs text-muted-foreground">
            {producer.country ? `${countryName(producer.country)} · ` : ""}
            {producer.followerCount.toLocaleString()} followers · {producer.totalViews.toLocaleString()} views ·{" "}
            {producer.adsEligibleAt ? "qualifies for ads" : "not yet eligible for ads"}
          </p>
          {producer.bio ? <p className="mt-1 text-sm text-foreground/80">{producer.bio}</p> : null}
        </div>
        <Badge variant={STATUS_VARIANT[producer.status]}>{producer.status}</Badge>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          aria-label="Note to the producer"
          placeholder="Note to the producer (needed to reject or suspend)"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className="min-w-56 flex-1"
        />
        <Input
          aria-label="Custom commission percent"
          placeholder={`Fee ${defaultCommissionPct}%`}
          value={commission}
          onChange={(e) => setCommission(e.target.value)}
          className="w-28"
          inputMode="numeric"
        />
        {producer.status === "applied" || producer.status === "rejected" ? (
          <Button size="sm" disabled={pending} onClick={() => act("approve")}>
            Approve
          </Button>
        ) : null}
        {producer.status === "applied" ? (
          <Button size="sm" variant="outline" disabled={pending || !note.trim()} onClick={() => act("reject")}>
            Reject
          </Button>
        ) : null}
        {producer.status === "approved" ? (
          <>
            <Button size="sm" variant="outline" disabled={pending} onClick={() => act("approve")}>
              Save fee
            </Button>
            <Button size="sm" variant="destructive" disabled={pending || !note.trim()} onClick={() => act("suspend")}>
              Suspend
            </Button>
          </>
        ) : null}
        {producer.status === "suspended" ? (
          <Button size="sm" disabled={pending} onClick={() => act("reinstate")}>
            Reinstate
          </Button>
        ) : null}
      </div>
      {error ? <Notice tone="error">{error}</Notice> : null}
    </li>
  )
}
