"use client"

import * as React from "react"
import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Field, Notice } from "@/components/marketplace/form"
import { updateMarketplaceSettings } from "@/lib/actions/payouts"
import type { MarketplaceSettings } from "@/lib/marketplace/settings"

const RATE_HINT = "Shown small beside dollar prices to viewers in that country. 0 hides it."

const FIELDS: { key: keyof MarketplaceSettings; label: string; hint: string; min: number; max: number; step?: string }[] = [
  { key: "commissionPct", label: "Vision fee (%)", hint: "Kept from every sale and rental. Producers get the rest.", min: 0, max: 100 },
  { key: "monetiseThreshold", label: "Qualify for ad earnings at", hint: "Followers AND views a producer needs. Sales and cash-out don't wait for this.", min: 0, max: 1_000_000 },
  { key: "defaultAccessHours", label: "Default watch window (hours)", hint: "Used when a producer doesn't set one.", min: 1, max: 720 },
  { key: "payoutHoldDays", label: "Payout hold (days)", hint: "How long a sale stays pending, so refunds stay possible.", min: 0, max: 90 },
  { key: "viewThresholdSeconds", label: "Seconds that count as a view", hint: "Or a quarter of the film, if that's shorter.", min: 1, max: 3600 },
  { key: "ngnPerUsd", label: "Backup naira (₦) per $1", hint: "Used only when the WorldStreet Prediction rate can't be read. 0 hides naira.", min: 0, max: 1_000_000, step: "any" },
  { key: "ghsPerUsd", label: "Ghana cedi (GH₵) per $1", hint: RATE_HINT, min: 0, max: 1_000_000, step: "any" },
  { key: "kesPerUsd", label: "Kenyan shilling (KES) per $1", hint: RATE_HINT, min: 0, max: 1_000_000, step: "any" },
  { key: "zarPerUsd", label: "South African rand (R) per $1", hint: RATE_HINT, min: 0, max: 1_000_000, step: "any" },
  { key: "gbpPerUsd", label: "British pound (£) per $1", hint: RATE_HINT, min: 0, max: 1_000_000, step: "any" },
  { key: "eurPerUsd", label: "Euro (€) per $1", hint: "Shown to viewers in euro countries. 0 hides it.", min: 0, max: 1_000_000, step: "any" },
]

export function MarketplaceSettingsForm({ settings }: { settings: MarketplaceSettings }) {
  const router = useRouter()
  const [values, setValues] = React.useState(() =>
    Object.fromEntries(FIELDS.map((f) => [f.key, String(settings[f.key])])) as Record<keyof MarketplaceSettings, string>,
  )
  const [pending, startTransition] = React.useTransition()
  const [message, setMessage] = React.useState<{ tone: "error" | "success"; text: string } | null>(null)

  const save = (event: React.FormEvent) => {
    event.preventDefault()
    setMessage(null)
    const parsed = Object.fromEntries(FIELDS.map((f) => [f.key, Number(values[f.key])])) as unknown as MarketplaceSettings
    startTransition(async () => {
      const res = await updateMarketplaceSettings(parsed)
      if (!res.success) return setMessage({ tone: "error", text: res.error })
      setMessage({ tone: "success", text: "Saved." })
      router.refresh()
    })
  }

  return (
    <form onSubmit={save} className="grid gap-4 sm:grid-cols-2" data-testid="marketplace-settings-form">
      {FIELDS.map((f) => (
        <Field key={f.key} label={f.label} hint={f.hint} htmlFor={`s-${f.key}`}>
          <Input
            id={`s-${f.key}`}
            type="number"
            min={f.min}
            max={f.max}
            step={f.step}
            value={values[f.key]}
            onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
          />
        </Field>
      ))}
      {message ? (
        <div className="sm:col-span-2">
          <Notice tone={message.tone}>{message.text}</Notice>
        </div>
      ) : null}
      <div className="sm:col-span-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save rules"}
        </Button>
      </div>
    </form>
  )
}
