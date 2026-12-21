"use client"

import * as React from "react"
import Link from "next/link"

import { Button, buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { COUNTRIES, Field, Notice, Panel, countryName, newAttemptId } from "@/components/marketplace/form"
import { CountrySelect } from "@/components/marketplace/country-select"
import { createRental, type RentalReceipt } from "@/lib/actions/rentals"
import { ngnToUsdMinor, splitCharge, usdMinorToNgnInput } from "@/lib/marketplace/money"
import { Money, NairaInput, useFx } from "@/components/marketplace/money"
import { RENTAL_MODE_LABELS, perDayRate, quoteRental, type RentalMode } from "@/lib/marketplace/rental-quote"
import type { IVisionTitleRentals } from "@/models/VisionTitle"

const todayIso = () => new Date().toISOString().slice(0, 10)

export function RentForm({
  titleId,
  rentals,
  defaultCountry,
  defaultName,
  walletBalanceMinor,
  regionalCommissionPct,
}: {
  titleId: string
  rentals: IVisionTitleRentals
  defaultCountry: string
  defaultName: string
  walletBalanceMinor: number | null
  regionalCommissionPct: number
}) {
  const modes = (Object.keys(RENTAL_MODE_LABELS) as RentalMode[]).filter((m) => perDayRate(rentals, m) > 0)
  const [mode, setMode] = React.useState<RentalMode>(modes[0] ?? "sponsored")
  const [country, setCountry] = React.useState(
    COUNTRIES.some((c) => c.code === defaultCountry) ? defaultCountry : "NG",
  )
  const [city, setCity] = React.useState("")
  const [startDate, setStartDate] = React.useState(todayIso())
  const [days, setDays] = React.useState("3")
  const fx = useFx()
  // Naira; a $1 starting point at today's rate.
  const [viewerPrice, setViewerPrice] = React.useState(() => usdMinorToNgnInput(100, fx.rate))
  const [venue, setVenue] = React.useState("")
  const [renterName, setRenterName] = React.useState(defaultName)
  const [pending, startTransition] = React.useTransition()
  const [error, setError] = React.useState<string | null>(null)
  const [receipt, setReceipt] = React.useState<RentalReceipt | null>(null)
  const attempt = React.useRef("")

  if (modes.length === 0) {
    return <Notice>The producer hasn&apos;t set any rental prices for this film yet.</Notice>
  }

  const nDays = Number(days)
  const quote = quoteRental(rentals, mode, nDays)
  const viewerPriceMinor = ngnToUsdMinor(viewerPrice || "0", fx.rate)
  const short = quote.available && walletBalanceMinor != null && walletBalanceMinor < quote.feeUsdMinor

  if (receipt) {
    return (
      <Panel title="You're booked" description="Your receipt is in My rentals.">
        <div className="flex flex-col gap-3 text-sm" data-testid="rental-receipt">
          <p>
            {RENTAL_MODE_LABELS[receipt.mode].label} · {city ? `${city}, ` : ""}
            {countryName(country)} · {new Date(receipt.startsAt).toUTCString().slice(0, 16)} –{" "}
            {new Date(receipt.endsAt).toUTCString().slice(0, 16)} · paid <Money usdMinor={receipt.feeUsdMinor} />
          </p>
          {receipt.screeningCode ? (
            <Notice tone="success">
              Your screening link: <span className="font-mono">/screen/{receipt.screeningCode}</span>. Open it on the
              venue&apos;s screen during your dates.
            </Notice>
          ) : null}
          <div className="flex gap-2">
            <Link href="/rentals" className={buttonVariants()}>
              My rentals
            </Link>
            {receipt.screeningCode ? (
              <Link href={`/screen/${receipt.screeningCode}`} className={buttonVariants({ variant: "outline" })}>
                Open screening
              </Link>
            ) : null}
          </div>
        </div>
      </Panel>
    )
  }

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    setError(null)
    if (mode === "regional" && !Number.isFinite(viewerPriceMinor)) return setError("Viewer price must be a number.")
    if (!attempt.current) attempt.current = newAttemptId()
    startTransition(async () => {
      const res = await createRental({
        titleId,
        mode,
        country,
        city: city.trim(),
        startDate,
        days: nDays,
        viewerPriceUsdMinor: mode === "regional" ? viewerPriceMinor : 0,
        venueName: venue,
        renterName,
        attemptId: attempt.current,
      })
      if (!res.success) {
        attempt.current = ""
        return setError(res.error)
      }
      setReceipt(res.data)
    })
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-6" data-testid="rent-form">
      <Panel title="How do you want to show it?">
        <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Rental type">
          {modes.map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              aria-label={`${RENTAL_MODE_LABELS[m].label}, ${fx.text(perDayRate(rentals, m))} per day`}
              onClick={() => setMode(m)}
              className={`flex flex-col gap-1 rounded-xl border p-3 text-left transition-colors ${
                mode === m ? "border-primary bg-primary/[0.06]" : "border-border/60 hover:bg-accent"
              }`}
            >
              <span className="text-sm font-semibold">{RENTAL_MODE_LABELS[m].label}</span>
              <span className="text-xs text-muted-foreground">{RENTAL_MODE_LABELS[m].blurb}</span>
              <span className="mt-1 text-xs font-medium"><Money usdMinor={perDayRate(rentals, m)} /> / day</span>
            </button>
          ))}
        </div>
      </Panel>

      <Panel title="Where and when">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Country" htmlFor="rent-country">
            <CountrySelect id="rent-country" value={country} onValueChange={setCountry} />
          </Field>
          <Field
            label={mode === "screening" ? "City of the venue" : "City (optional)"}
            htmlFor="rent-city"
            hint={mode === "screening" ? undefined : "Leave blank to cover the whole country."}
          >
            <Input id="rent-city" value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. Lagos" />
          </Field>
          <Field label="Start date" htmlFor="rent-start">
            <Input id="rent-start" type="date" min={todayIso()} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </Field>
          <Field label="Number of days" htmlFor="rent-days">
            <Input id="rent-days" type="number" min={1} max={90} value={days} onChange={(e) => setDays(e.target.value)} />
          </Field>
          {mode === "screening" ? (
            <Field label="Venue name" htmlFor="rent-venue" className="sm:col-span-2">
              <Input id="rent-venue" value={venue} onChange={(e) => setVenue(e.target.value)} placeholder="e.g. Freedom Park Lagos" />
            </Field>
          ) : null}
          {mode === "regional" ? (
            <Field
              label="What viewers pay you"
              htmlFor="rent-viewer-price"
              className="sm:col-span-2"
              hint={
                Number.isFinite(viewerPriceMinor) && viewerPriceMinor > 0 ? (
                  <>
                    You get <Money usdMinor={splitCharge(viewerPriceMinor, regionalCommissionPct).earnerMinor} /> of every
                    view (Vision keeps {regionalCommissionPct}%). 0 = free in your area.
                  </>
                ) : (
                  "0 makes it free in your area."
                )
              }
            >
              <NairaInput id="rent-viewer-price" value={viewerPrice} onChange={setViewerPrice} />
            </Field>
          ) : null}
          <Field
            label={mode === "sponsored" ? "Sponsor name shown to viewers" : "Your name or organisation"}
            htmlFor="rent-name"
            className="sm:col-span-2"
          >
            <Input id="rent-name" value={renterName} onChange={(e) => setRenterName(e.target.value)} maxLength={80} required />
          </Field>
        </div>
      </Panel>

      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm text-muted-foreground">Total</p>
            <p className="text-2xl font-semibold tabular-nums" data-testid="rent-quote">
              {quote.available ? <Money usdMinor={quote.feeUsdMinor} /> : "—"}
            </p>
            <p className="text-xs text-muted-foreground">
              {quote.available ? (
                <>
                  <Money usdMinor={quote.perDayUsdMinor} /> × {nDays} day{nDays === 1 ? "" : "s"}
                </>
              ) : (
                quote.reason
              )}
              {walletBalanceMinor != null ? (
                <>
                  {" "}
                  · wallet <Money usdMinor={walletBalanceMinor} />
                </>
              ) : null}
            </p>
          </div>
          <Button type="submit" disabled={pending || !quote.available || short} data-testid="rent-submit">
            {pending ? "Paying…" : quote.available ? <>Pay <Money usdMinor={quote.feeUsdMinor} /> from wallet</> : "Rent"}
          </Button>
        </div>
        {short ? (
          <div className="mt-3">
            <Notice tone="error">Not enough in your WorldStreet wallet. Top up your dollar balance first.</Notice>
          </div>
        ) : null}
        {error ? (
          <div className="mt-3">
            <Notice tone="error">{error}</Notice>
          </div>
        ) : null}
      </Panel>
    </form>
  )
}
