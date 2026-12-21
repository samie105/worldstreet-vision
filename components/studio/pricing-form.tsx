"use client"

import * as React from "react"
import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Field, Notice, Panel } from "@/components/marketplace/form"
import { updateStudioTitle } from "@/lib/actions/studio"
import type { CatalogTitle } from "@/lib/catalog/types"
import { ngnToUsdMinor, splitCharge, usdMinorToNgnInput } from "@/lib/marketplace/money"
import { Money, NairaInput, useFx } from "@/components/marketplace/money"

export function StudioPricingForm({
  title,
  monetised,
  threshold,
  commissionPct,
  defaultAccessHours,
}: {
  title: CatalogTitle
  monetised: boolean
  threshold: number
  commissionPct: number
  defaultAccessHours: number
}) {
  const router = useRouter()
  const fx = useFx()
  const [mode, setMode] = React.useState<"free" | "paid">(monetised ? (title.pricing?.mode ?? "free") : "free")
  // Fields hold naira; amounts are stored and charged in USD cents.
  const toNaira = (minor: number | undefined) => usdMinorToNgnInput(minor, fx.rate)
  const [price, setPrice] = React.useState(() => toNaira(title.pricing?.priceUsdMinor))
  const [hours, setHours] = React.useState(String(title.pricing?.accessHours || defaultAccessHours))
  const r = title.rentals
  const [rentEnabled, setRentEnabled] = React.useState(r?.enabled ?? false)
  const [regional, setRegional] = React.useState(() => toNaira(r?.regionalPerDayUsdMinor))
  const [sponsored, setSponsored] = React.useState(() => toNaira(r?.sponsoredPerDayUsdMinor))
  const [screening, setScreening] = React.useState(() => toNaira(r?.screeningPerDayUsdMinor))
  const [exclusive, setExclusive] = React.useState(r?.exclusive ?? false)
  const [pending, startTransition] = React.useTransition()
  const [message, setMessage] = React.useState<{ tone: "error" | "success"; text: string } | null>(null)

  const priceMinor = ngnToUsdMinor(price || "0", fx.rate)
  const yourShare = Number.isFinite(priceMinor) ? splitCharge(priceMinor, commissionPct).earnerMinor : 0

  const save = (event: React.FormEvent) => {
    event.preventDefault()
    setMessage(null)
    const toMinor = (v: string) => (v.trim() ? ngnToUsdMinor(v, fx.rate) : 0)
    const values = [priceMinor, toMinor(regional), toMinor(sponsored), toMinor(screening)]
    if (values.some((v) => !Number.isFinite(v))) {
      return setMessage({ tone: "error", text: "Prices must be whole naira, like 3000." })
    }
    startTransition(async () => {
      const res = await updateStudioTitle(title._id, {
        pricing: { mode, priceUsdMinor: mode === "paid" ? priceMinor : 0, accessHours: Number(hours) || 0 },
        rentals: {
          enabled: rentEnabled,
          regionalPerDayUsdMinor: toMinor(regional),
          sponsoredPerDayUsdMinor: toMinor(sponsored),
          screeningPerDayUsdMinor: toMinor(screening),
          exclusive,
        },
      })
      if (!res.success) return setMessage({ tone: "error", text: res.error })
      setMessage({ tone: "success", text: "Pricing saved." })
      router.refresh()
    })
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-6" data-testid="studio-pricing-form">
      <Panel
        title="Price to watch"
        description={`Viewers pay from their WorldStreet wallet. You keep ${100 - commissionPct}%, Vision keeps ${commissionPct}%.`}
      >
        {!monetised ? (
          <div className="mb-4">
            <Notice>
              Paid pricing unlocks when your channel reaches {threshold.toLocaleString()} followers or{" "}
              {threshold.toLocaleString()} views. Until then this film is free to watch, which helps you grow.
            </Notice>
          </div>
        ) : null}
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Pricing">
          {(["free", "paid"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              disabled={m === "paid" && !monetised}
              onClick={() => setMode(m)}
              className={`rounded-full px-4 py-1.5 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                mode === m ? "bg-foreground text-background" : "bg-accent text-foreground/80"
              }`}
            >
              {m === "free" ? "Free" : "Paid"}
            </button>
          ))}
        </div>
        {mode === "paid" ? (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field
              label="Price"
              htmlFor="p-price"
              hint={
                Number.isFinite(priceMinor) && priceMinor > 0 ? (
                  <>
                    You get <Money usdMinor={yourShare} /> per unlock.
                  </>
                ) : (
                  <>
                    At least <Money usdMinor={50} />.
                  </>
                )
              }
            >
              <NairaInput id="p-price" value={price} onChange={setPrice} placeholder={toNaira(2_00)} />
            </Field>
            <Field label="Watch window (hours)" htmlFor="p-hours" hint="How long a viewer can watch after paying.">
              <Input id="p-hours" type="number" min={1} max={720} value={hours} onChange={(e) => setHours(e.target.value)} />
            </Field>
          </div>
        ) : null}
      </Panel>

      <Panel
        title="Rent by location"
        description="Let people and organisations rent this film for a country or city, for a number of days."
      >
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={rentEnabled}
            onChange={(e) => setRentEnabled(e.target.checked)}
            className="size-4 accent-[var(--primary)]"
          />
          Allow location rentals
        </label>
        {rentEnabled ? (
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <Field label="Regional rights, per day" htmlFor="r-regional" hint="Renter sells views in their area. Blank = not offered.">
              <NairaInput id="r-regional" value={regional} onChange={setRegional} placeholder={toNaira(25_00)} />
            </Field>
            <Field label="Sponsored free viewing, per day" htmlFor="r-sponsored" hint="Everyone in the area watches free.">
              <NairaInput id="r-sponsored" value={sponsored} onChange={setSponsored} placeholder={toNaira(40_00)} />
            </Field>
            <Field label="Venue screening, per day" htmlFor="r-screening" hint="Shown at one venue on the booked dates.">
              <NairaInput id="r-screening" value={screening} onChange={setScreening} placeholder={toNaira(15_00)} />
            </Field>
            <label className="flex items-start gap-2 text-sm text-muted-foreground sm:col-span-3">
              <input
                type="checkbox"
                checked={exclusive}
                onChange={(e) => setExclusive(e.target.checked)}
                className="mt-0.5 size-4 accent-[var(--primary)]"
              />
              Exclusive: only one renter may hold a country at a time (otherwise different cities can rent at once).
            </label>
          </div>
        ) : null}
      </Panel>

      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save pricing"}
        </Button>
      </div>
    </form>
  )
}
