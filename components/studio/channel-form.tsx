"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import { buttonVariants } from "@/components/ui/button-variants"
import { Input } from "@/components/ui/input"
import { Field, Notice, Textarea } from "@/components/marketplace/form"
import { updateChannel } from "@/lib/actions/producers"

export function ChannelForm({ channelName, bio, slug }: { channelName: string; bio: string; slug: string }) {
  const router = useRouter()
  const [name, setName] = React.useState(channelName)
  const [about, setAbout] = React.useState(bio)
  const [pending, startTransition] = React.useTransition()
  const [message, setMessage] = React.useState<{ tone: "error" | "success"; text: string } | null>(null)

  const save = (event: React.FormEvent) => {
    event.preventDefault()
    setMessage(null)
    startTransition(async () => {
      const res = await updateChannel({ channelName: name, bio: about })
      if (!res.success) return setMessage({ tone: "error", text: res.error })
      setMessage({ tone: "success", text: "Saved." })
      router.refresh()
    })
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-4" data-testid="channel-form">
      <Field label="Channel name" htmlFor="c-name" hint="Your channel's link stays the same.">
        <Input id="c-name" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={80} />
      </Field>
      <Field label="Description" htmlFor="c-bio" hint="What kind of films do you make?">
        <Textarea id="c-bio" value={about} onChange={(e) => setAbout(e.target.value)} maxLength={1000} />
      </Field>
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      <div className="flex gap-2">
        <Button type="submit" disabled={pending || name.trim().length < 2}>
          {pending ? "Saving…" : "Save channel"}
        </Button>
        <Link href={`/producer/${slug}`} className={buttonVariants({ variant: "ghost" })}>
          View channel
        </Link>
      </div>
    </form>
  )
}
