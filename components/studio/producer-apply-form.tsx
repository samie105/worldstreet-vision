"use client"

import * as React from "react"
import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { COUNTRIES, Field, Notice, Panel, Select, Textarea } from "@/components/marketplace/form"
import { applyAsProducer } from "@/lib/actions/producers"
import type { ProducerSummary } from "@/lib/marketplace/producers"

export function ProducerApplyForm({ producer }: { producer: ProducerSummary | null }) {
  const router = useRouter()
  const [channelName, setChannelName] = React.useState(producer?.channelName ?? "")
  const [bio, setBio] = React.useState(producer?.bio ?? "")
  const [country, setCountry] = React.useState(producer?.country ?? "")
  const [accept, setAccept] = React.useState(false)
  const [pending, startTransition] = React.useTransition()
  const [error, setError] = React.useState<string | null>(null)
  const [editing, setEditing] = React.useState(!producer || producer.status === "rejected")

  if (producer && !editing) {
    return (
      <Panel title={producer.channelName} description="Your producer application">
        {producer.status === "applied" ? (
          <Notice>We&apos;re reviewing your application. You&apos;ll get Studio access as soon as it&apos;s approved.</Notice>
        ) : producer.status === "suspended" ? (
          <Notice tone="error">
            Your channel is suspended{producer.reviewNote ? `: ${producer.reviewNote}` : "."} Contact support to
            sort it out.
          </Notice>
        ) : null}
        {producer.status === "applied" ? (
          <Button variant="outline" className="mt-4" onClick={() => setEditing(true)}>
            Edit application
          </Button>
        ) : null}
      </Panel>
    )
  }

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    setError(null)
    startTransition(async () => {
      const res = await applyAsProducer({ channelName, bio, country, acceptTerms: accept as true })
      if (!res.success) return setError(res.error)
      setEditing(false)
      router.refresh()
    })
  }

  return (
    <Panel
      title={producer?.status === "rejected" ? "Apply again" : "Apply to become a producer"}
      description={
        producer?.status === "rejected" && producer.reviewNote
          ? `Last time we said: ${producer.reviewNote}`
          : "This is the name and description viewers see on your channel page."
      }
    >
      <form onSubmit={submit} className="flex flex-col gap-4" data-testid="producer-apply-form">
        <Field label="Channel name" htmlFor="channelName">
          <Input
            id="channelName"
            value={channelName}
            onChange={(e) => setChannelName(e.target.value)}
            placeholder="e.g. Lagos Light Pictures"
            required
            maxLength={80}
          />
        </Field>
        <Field label="About your channel" htmlFor="bio" hint="What kind of films do you make?">
          <Textarea id="bio" value={bio} onChange={(e) => setBio(e.target.value)} maxLength={1000} />
        </Field>
        <Field label="Where are you based?" htmlFor="country">
          <Select id="country" value={country} onChange={(e) => setCountry(e.target.value)}>
            <option value="">Choose a country</option>
            {COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <label className="flex items-start gap-2 text-sm text-muted-foreground">
          <input
            type="checkbox"
            checked={accept}
            onChange={(e) => setAccept(e.target.checked)}
            className="mt-0.5 size-4 accent-[var(--primary)]"
          />
          <span>
            I own or hold the rights to every film I upload, and I agree that Vision keeps its commission on each
            sale and rental.
          </span>
        </label>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <div className="flex gap-2">
          <Button type="submit" disabled={pending || !channelName.trim() || !accept}>
            {pending ? "Sending…" : "Send application"}
          </Button>
          {producer ? (
            <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          ) : null}
        </div>
      </form>
    </Panel>
  )
}
