"use client"

import * as React from "react"

import { Button } from "@/components/ui/button"
import { Field, Notice } from "@/components/marketplace/form"
import { uploadImage } from "@/lib/actions/images"
import { fitImage } from "@/lib/images/compress"
import { IMAGE_TYPES } from "@/lib/images/shared"

/** Pick an image, shrink it if it is over the limit, upload it, show it. */
export function ImageUpload({
  id,
  label,
  hint,
  shape,
  value,
  onChange,
  onBusyChange,
}: {
  id: string
  label: string
  hint: string
  shape: "poster" | "backdrop"
  value: string
  onChange: (url: string) => void
  onBusyChange?: (busy: boolean) => void
}) {
  const input = React.useRef<HTMLInputElement>(null)
  const [busy, setBusy] = React.useState(false)
  const [message, setMessage] = React.useState<{ tone: "error" | "success"; text: string } | null>(null)

  const pick = async (file: File | undefined) => {
    if (!file) return
    setMessage(null)
    setBusy(true)
    onBusyChange?.(true)
    try {
      const fitted = await fitImage(file)
      const form = new FormData()
      form.set("file", fitted.file)
      const res = await uploadImage(form)
      if (!res.success) throw new Error(res.error)
      onChange(res.data.url)
      setMessage({
        tone: "success",
        text: `${fitted.compressed ? "Uploaded. It was over 1 MB, so we made it smaller." : "Uploaded."} Save to keep it.`,
      })
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : "The upload failed. Try again." })
    } finally {
      setBusy(false)
      onBusyChange?.(false)
      if (input.current) input.current.value = ""
    }
  }

  return (
    <Field
      label={label}
      htmlFor={id}
      hint={`${hint} JPG, PNG or WebP. Should be less than 1 MB; larger images are compressed.`}
    >
      <div className="flex items-start gap-3">
        <div
          className={`shrink-0 overflow-hidden rounded-lg border border-border/60 bg-accent ${
            shape === "poster" ? "aspect-[2/3] w-20" : "aspect-video w-36"
          }`}
        >
          {value ? (
            // eslint-disable-next-line @next/next/no-img-element -- a small preview of any address
            <img src={value} alt={`${label} preview`} className="size-full object-cover" />
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            ref={input}
            id={id}
            type="file"
            accept={IMAGE_TYPES.join(",")}
            className="sr-only"
            disabled={busy}
            onChange={(e) => void pick(e.target.files?.[0])}
          />
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => input.current?.click()}>
            {busy ? "Uploading…" : value ? "Replace" : "Upload image"}
          </Button>
          {value && !busy ? (
            <Button type="button" variant="ghost" size="sm" onClick={() => onChange("")}>
              Remove
            </Button>
          ) : null}
        </div>
      </div>
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
    </Field>
  )
}
