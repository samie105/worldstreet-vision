"use client"

import * as React from "react"
import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Notice } from "@/components/marketplace/form"
import { reviewStudioTitle } from "@/lib/actions/studio"
import type { CatalogTitle } from "@/lib/catalog/types"
import { Money } from "@/components/marketplace/money"

export interface ReviewItem {
  title: CatalogTitle
  producerName: string
  assetStatus: string
}

export function TitleReviewList({ items }: { items: ReviewItem[] }) {
  if (items.length === 0) {
    return <p className="py-8 text-center text-sm text-muted-foreground">Nothing waiting for review.</p>
  }
  return (
    <ul className="divide-y divide-border/50" data-testid="title-review-list">
      {items.map((item) => (
        <ReviewRow key={item.title._id} item={item} />
      ))}
    </ul>
  )
}

function ReviewRow({ item }: { item: ReviewItem }) {
  const { title } = item
  const router = useRouter()
  const [note, setNote] = React.useState("")
  const [pending, startTransition] = React.useTransition()
  const [error, setError] = React.useState<string | null>(null)
  const act = (decision: "approve" | "reject") => {
    setError(null)
    startTransition(async () => {
      const res = await reviewStudioTitle({ titleId: title._id, decision, note })
      if (!res.success) return setError(res.error)
      router.refresh()
    })
  }
  return (
    <li className="flex flex-col gap-3 py-4">
      <div className="flex gap-4">
        <div className="relative aspect-[2/3] w-16 shrink-0 overflow-hidden rounded-md bg-accent">
          {title.posterUrl ? <Image src={title.posterUrl} alt="" fill sizes="64px" className="object-cover" unoptimized /> : null}
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-medium">{title.title}</p>
          <p className="text-xs text-muted-foreground">
            {item.producerName} · {title.releaseYear} · {title.maturityRating.toUpperCase()} ·{" "}
            {title.pricing?.mode === "paid" ? <Money usdMinor={title.pricing.priceUsdMinor} /> : "Free"}
          </p>
          {title.synopsis ? <p className="mt-1 line-clamp-3 text-sm text-foreground/80">{title.synopsis}</p> : null}
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Badge variant={item.assetStatus === "ready" ? "new" : "muted"}>video: {item.assetStatus}</Badge>
            {title.mainAssetId ? (
              <Link href={`/watch/${title.mainAssetId}`} className="text-xs font-medium text-primary hover:underline">
                Watch to check
              </Link>
            ) : null}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          aria-label="Note to the producer"
          placeholder="Note to the producer (needed to send back)"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className="min-w-56 flex-1"
        />
        <Button size="sm" disabled={pending || item.assetStatus !== "ready"} onClick={() => act("approve")}>
          Approve &amp; publish
        </Button>
        <Button size="sm" variant="outline" disabled={pending || !note.trim()} onClick={() => act("reject")}>
          Send back
        </Button>
      </div>
      {error ? <Notice tone="error">{error}</Notice> : null}
    </li>
  )
}
