"use client"

import * as React from "react"
import Image from "next/image"
import Link from "next/link"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Notice } from "@/components/marketplace/form"
import {
  addArchiveDraft,
  searchArchiveFilms,
  type ArchiveDraft,
  type ArchiveResult,
  type ArchiveSearchPage,
} from "@/lib/actions/archive-import"
import { formatDuration } from "@/lib/utils"

/** Under this, an item is a cartoon, trailer or clip more often than a film. */
const SHORT_FILM_SECONDS = 40 * 60

export function ArchiveImport() {
  const [query, setQuery] = React.useState("")
  /** The words behind the results on screen, so paging ignores later typing. */
  const [searched, setSearched] = React.useState("")
  const [data, setData] = React.useState<ArchiveSearchPage | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [pending, startTransition] = React.useTransition()

  const search = (words: string, page: number) => {
    setError(null)
    startTransition(async () => {
      const res = await searchArchiveFilms({ query: words, page })
      if (!res.success) return setError(res.error)
      setSearched(words)
      setData(res.data)
    })
  }

  return (
    <div className="flex flex-col gap-4">
      <Notice>
        Licence labels are typed in by whoever uploaded the film. They are not proof that it is free to use, so check
        the rights yourself before you publish. Well-known newer films here are often pirated copies with a false licence. Films marked NonCommercial are left out because Vision sells films.
      </Notice>

      <form
        className="flex flex-wrap gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          search(query, 1)
        }}
      >
        <Input
          aria-label="Film title"
          placeholder="Film title, or leave empty for the most popular"
          value={query}
          maxLength={200}
          onChange={(event) => setQuery(event.target.value)}
          className="min-w-56 flex-1"
        />
        <Button type="submit" disabled={pending}>
          {pending ? "Searching…" : "Search"}
        </Button>
      </form>

      {error ? <Notice tone="error">{error}</Notice> : null}

      {data ? (
        <>
          <p className="text-sm text-muted-foreground" role="status">
            {data.total === 0
              ? "No films found. Try fewer words."
              : `About ${data.total.toLocaleString("en")} found, most watched first.`}
          </p>
          <ul className="divide-y divide-border/50" data-testid="archive-results" aria-busy={pending}>
            {data.results.map((result) => (
              <ResultRow key={result.identifier} result={result} />
            ))}
          </ul>
          {data.page > 1 || data.hasMore ? (
            <div className="flex items-center justify-between gap-3">
              <Button
                size="sm"
                variant="outline"
                disabled={pending || data.page === 1}
                onClick={() => search(searched, data.page - 1)}
              >
                Previous
              </Button>
              <span className="text-xs text-muted-foreground">Page {data.page}</span>
              <Button
                size="sm"
                variant="outline"
                disabled={pending || !data.hasMore}
                onClick={() => search(searched, data.page + 1)}
              >
                Next
              </Button>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  )
}

function ResultRow({ result }: { result: ArchiveResult }) {
  const { licence, video } = result
  const [pending, startTransition] = React.useTransition()
  const [error, setError] = React.useState<string | null>(null)
  const [draft, setDraft] = React.useState<ArchiveDraft | null>(null)
  const [existingId, setExistingId] = React.useState(result.existingTitleId)
  const titleId = draft?.titleId ?? existingId

  const add = () => {
    setError(null)
    startTransition(async () => {
      const res = await addArchiveDraft(result.identifier)
      if (res.success) return setDraft(res.data)
      setError(res.error)
      if (res.existingTitleId) setExistingId(res.existingTitleId)
    })
  }

  return (
    <li className="flex flex-col gap-3 py-4" data-testid={`archive-result-${result.identifier}`}>
      <div className="flex flex-wrap items-start gap-4">
        <div className="relative aspect-video w-28 shrink-0 overflow-hidden rounded-md bg-accent">
          <Image
            src={`https://archive.org/services/img/${encodeURIComponent(result.identifier)}`}
            alt=""
            fill
            sizes="112px"
            className="object-cover"
            unoptimized
          />
        </div>
        <div className="min-w-48 flex-1">
          <p className="break-words font-medium">
            {result.title}
            {result.year ? <span className="font-normal text-muted-foreground"> ({result.year})</span> : null}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">{describeVideo(result)}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Badge variant={licence.kind === "public-domain" ? "new" : "outline"}>{licence.label}</Badge>
            {licence.noDerivatives ? <Badge variant="premium">No edits allowed</Badge> : null}
            {licence.shareAlike ? <Badge variant="premium">Share alike</Badge> : null}
            {licence.kind === "cc" ? <Badge variant="muted">Credit required</Badge> : null}
            {video && video.durationSeconds > 0 && video.durationSeconds < SHORT_FILM_SECONDS ? (
              <Badge variant="muted">Short</Badge>
            ) : null}
            <a
              href={result.itemUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-medium text-primary hover:underline"
            >
              View on archive.org
            </a>
          </div>
        </div>
        {titleId ? (
          <Link href={`/admin/catalog/${titleId}`} className="text-sm font-medium text-primary hover:underline">
            {draft ? "Open draft" : "In catalogue"}
          </Link>
        ) : (
          <Button size="sm" disabled={pending || (!video && !result.detailsFailed)} onClick={add}>
            {pending ? "Checking video…" : "Add as draft"}
          </Button>
        )}
      </div>
      {draft ? <Notice tone="success">{["Added as a draft.", ...draft.notes].join(" ")}</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
    </li>
  )
}

function describeVideo({ video, videoCount, detailsFailed }: ArchiveResult): string {
  if (detailsFailed) return "Length and quality could not be read"
  if (!video) return "No MP4 video, so it can't be added"
  return [
    video.durationSeconds > 0 ? formatDuration(video.durationSeconds) : "Length unknown",
    video.height > 0 ? `${video.height}p` : "Quality unknown",
    video.sizeBytes > 0 ? `${Math.max(1, Math.round(video.sizeBytes / 1_000_000)).toLocaleString("en")} MB` : "",
    videoCount > 1 ? `${videoCount} videos in this item` : "",
  ]
    .filter(Boolean)
    .join(" · ")
}
