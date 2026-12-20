"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"

import { Button, buttonVariants } from "@/components/ui/button"
import { Notice } from "@/components/marketplace/form"
import { TitleStatusBadge } from "@/components/studio/status-badge"
import { archiveStudioTitle, attachSampleFeature, submitStudioTitle } from "@/lib/actions/studio"
import type { CatalogTitle } from "@/lib/catalog/types"

export function StudioTitleSubmitBar({
  title,
  hasFeature,
  devSampleAvailable,
}: {
  title: CatalogTitle
  hasFeature: boolean
  devSampleAvailable: boolean
}) {
  const router = useRouter()
  const [pending, startTransition] = React.useTransition()
  const [error, setError] = React.useState<string | null>(null)
  const run = (fn: () => Promise<{ success: boolean; error?: string }>) => {
    setError(null)
    startTransition(async () => {
      const res = await fn()
      if (!res.success) return setError(res.error ?? "Something went wrong.")
      router.refresh()
    })
  }

  const canSubmit = title.status === "draft" || title.status === "rejected" || title.status === "archived"

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border/60 bg-card p-4">
      <div className="flex flex-wrap items-center gap-3">
        <TitleStatusBadge status={title.status} />
        <p className="min-w-0 flex-1 text-sm text-muted-foreground">
          {title.status === "draft" && "Upload the film and add a poster, then submit it for review."}
          {title.status === "pending_review" && "WorldStreet is reviewing this film. We'll publish it once it's approved."}
          {title.status === "rejected" && "This film needs changes before it can go live."}
          {title.status === "published" && "This film is live on Vision."}
          {title.status === "archived" && "This film is taken down. Submit it again to bring it back."}
        </p>
        {title.status === "published" ? (
          <>
            <Link href={`/title/${title.slug}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
              View on Vision
            </Link>
            <Button variant="ghost" size="sm" disabled={pending} onClick={() => run(() => archiveStudioTitle(title._id))}>
              Take down
            </Button>
          </>
        ) : null}
        {canSubmit ? (
          <Button size="sm" disabled={pending} onClick={() => run(() => submitStudioTitle(title._id))} data-testid="studio-submit">
            {pending ? "Working…" : "Submit for review"}
          </Button>
        ) : null}
      </div>
      {title.status === "rejected" && title.reviewNote ? (
        <Notice tone="error">Reviewer note: {title.reviewNote}</Notice>
      ) : null}
      {devSampleAvailable && !hasFeature ? (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-border px-3 py-2 text-xs text-muted-foreground">
          <span className="flex-1">Dev only: no Cloudflare keys here, so attach a Creative Commons sample as this film&apos;s video.</span>
          <Button variant="outline" size="xs" disabled={pending} onClick={() => run(() => attachSampleFeature(title._id))}>
            Use sample video
          </Button>
        </div>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
    </div>
  )
}
