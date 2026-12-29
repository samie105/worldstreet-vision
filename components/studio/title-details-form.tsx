"use client"

import * as React from "react"
import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Field, Notice, Select, Textarea } from "@/components/marketplace/form"
import { CastEditor } from "@/components/studio/cast-editor"
import { ImageUpload } from "@/components/studio/image-upload"
import { createStudioTitle, updateStudioTitle } from "@/lib/actions/studio"
import { formatCastMember, parseCastMember } from "@/lib/catalog/cast"
import type { CatalogTitle } from "@/lib/catalog/types"

const GENRES = [
  "Action", "Adventure", "Animation", "Comedy", "Crime", "Documentary", "Drama", "Family",
  "Fantasy", "History", "Horror", "Music", "Mystery", "Romance", "Sci-Fi", "Thriller", "Faith", "Short",
]

export function StudioTitleDetailsForm({ title }: { title?: CatalogTitle }) {
  const router = useRouter()
  const [form, setForm] = React.useState({
    title: title?.title ?? "",
    tagline: title?.tagline ?? "",
    synopsis: title?.synopsis ?? "",
    genres: title?.genres ?? ([] as string[]),
    cast: (title?.cast ?? []).map(parseCastMember),
    director: title?.director ?? "",
    releaseYear: String(title?.releaseYear ?? new Date().getFullYear()),
    maturityRating: title?.maturityRating ?? "pg13",
    posterUrl: title?.posterUrl ?? "",
    backdropUrl: title?.backdropUrl ?? "",
  })
  const [pending, startTransition] = React.useTransition()
  const [uploading, setUploading] = React.useState(0)
  const onBusyChange = (busy: boolean) => setUploading((n) => n + (busy ? 1 : -1))
  const [message, setMessage] = React.useState<{ tone: "error" | "success"; text: string } | null>(null)
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }))

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    setMessage(null)
    const details = {
      title: form.title,
      tagline: form.tagline,
      synopsis: form.synopsis,
      genres: form.genres,
      cast: form.cast.filter((c) => c.name.trim()).map(formatCastMember),
      director: form.director,
      releaseYear: Number(form.releaseYear),
      maturityRating: form.maturityRating,
      posterUrl: form.posterUrl.trim(),
      backdropUrl: form.backdropUrl.trim(),
    }
    startTransition(async () => {
      if (!title) {
        const res = await createStudioTitle(details)
        if (!res.success) return setMessage({ tone: "error", text: res.error })
        router.push(`/studio/titles/${res.data._id}`)
        return
      }
      const res = await updateStudioTitle(title._id, { details })
      if (!res.success) return setMessage({ tone: "error", text: res.error })
      setMessage({
        tone: "success",
        text:
          title.status === "published" && res.data.status === "pending_review"
            ? "Saved. Because the film is live, these changes go back to review."
            : "Saved.",
      })
      router.refresh()
    })
  }

  return (
    <form onSubmit={submit} className="grid gap-4 md:grid-cols-2" data-testid="studio-title-form">
      <Field label="Title" htmlFor="t-title" className="md:col-span-2">
        <Input id="t-title" value={form.title} onChange={(e) => set("title", e.target.value)} required maxLength={200} />
      </Field>
      <Field label="Tagline" htmlFor="t-tagline" className="md:col-span-2" hint="One line that sells it.">
        <Input id="t-tagline" value={form.tagline} onChange={(e) => set("tagline", e.target.value)} maxLength={280} />
      </Field>
      <Field label="Plot" htmlFor="t-synopsis" className="md:col-span-2" hint="What the film is about, without giving away the ending.">
        <Textarea id="t-synopsis" value={form.synopsis} onChange={(e) => set("synopsis", e.target.value)} maxLength={4000} />
      </Field>
      <Field label="Genres" className="md:col-span-2" hint="Pick up to 8.">
        <div className="flex flex-wrap gap-1.5">
          {GENRES.map((g) => {
            const on = form.genres.includes(g)
            return (
              <button
                key={g}
                type="button"
                aria-pressed={on}
                onClick={() =>
                  set("genres", on ? form.genres.filter((x) => x !== g) : [...form.genres, g].slice(0, 8))
                }
                className={`rounded-full px-3 py-1 text-xs transition-colors ${
                  on ? "bg-foreground text-background" : "bg-accent text-foreground/80 hover:text-foreground"
                }`}
              >
                {g}
              </button>
            )
          })}
        </div>
      </Field>
      <Field label="Director" htmlFor="t-director">
        <Input id="t-director" value={form.director} onChange={(e) => set("director", e.target.value)} />
      </Field>
      <Field label="Cast" className="md:col-span-2" hint="Add everyone, or paste a list of names and we'll split it up.">
        <CastEditor value={form.cast} onChange={(cast) => set("cast", cast)} />
      </Field>
      <Field label="Release year" htmlFor="t-year">
        <Input
          id="t-year"
          type="number"
          min={1888}
          max={2100}
          value={form.releaseYear}
          onChange={(e) => set("releaseYear", e.target.value)}
        />
      </Field>
      <Field label="Age rating" htmlFor="t-rating">
        <Select
          id="t-rating"
          value={form.maturityRating}
          onChange={(e) => set("maturityRating", e.target.value as typeof form.maturityRating)}
        >
          <option value="g">G — all ages</option>
          <option value="pg">PG</option>
          <option value="pg13">PG-13</option>
          <option value="r">R — adults</option>
        </Select>
      </Field>
      <ImageUpload
        id="t-poster"
        label="Poster"
        hint="Portrait, 2:3. Required before you submit."
        shape="poster"
        value={form.posterUrl}
        onChange={(url) => set("posterUrl", url)}
        onBusyChange={onBusyChange}
      />
      <ImageUpload
        id="t-backdrop"
        label="Backdrop"
        hint="Wide, 16:9. Optional."
        shape="backdrop"
        value={form.backdropUrl}
        onChange={(url) => set("backdropUrl", url)}
        onBusyChange={onBusyChange}
      />
      {title?.status === "published" ? (
        <div className="md:col-span-2">
          <Notice>This film is live. Saving changes here takes it off Vision until an admin approves it again.</Notice>
        </div>
      ) : null}
      {message ? (
        <div className="md:col-span-2">
          <Notice tone={message.tone}>{message.text}</Notice>
        </div>
      ) : null}
      <div className="md:col-span-2">
        <Button type="submit" disabled={pending || uploading > 0 || !form.title.trim()}>
          {pending ? "Saving…" : title ? "Save details" : "Create film"}
        </Button>
      </div>
    </form>
  )
}
