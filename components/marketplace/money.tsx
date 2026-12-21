"use client"

import * as React from "react"

import { formatNgn, formatNgnUsd, formatUsd, ngnToUsdMinor } from "@/lib/marketplace/money"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

const FxContext = React.createContext<number>(1500)

/** Carries the admin-set naira rate (Admin → Settings) to every price on the page. */
export function FxProvider({ ngnPerUsd, children }: { ngnPerUsd: number; children: React.ReactNode }) {
  return <FxContext.Provider value={ngnPerUsd}>{children}</FxContext.Provider>
}

/** Plain-text helpers for labels, hints and aria-labels: "₦3,000 ($2)". */
export function useFx() {
  const rate = React.useContext(FxContext)
  return React.useMemo(
    () => ({
      rate,
      ngn: (usdMinor: number) => formatNgn(usdMinor, rate),
      text: (usdMinor: number) => formatNgnUsd(usdMinor, rate),
    }),
    [rate],
  )
}

/**
 * A price in naira, with the dollar amount smaller beside it: ₦3,000 $2.
 * Payments are in dollars; the naira figure is a conversion at the admin rate.
 */
export function Money({ usdMinor, className }: { usdMinor: number; className?: string }) {
  const rate = React.useContext(FxContext)
  return (
    <span className={cn("inline-flex items-baseline gap-1 tabular-nums", className)}>
      <span>{formatNgn(usdMinor, rate)}</span>
      {/* Read aloud as "₦3,000 ($2)"; the brackets are for screen readers only. */}
      <span className="text-[0.72em] font-normal opacity-65">
        <span className="sr-only"> (</span>
        {formatUsd(usdMinor)}
        <span className="sr-only">)</span>
      </span>
    </span>
  )
}

/**
 * A price field in naira: "₦" before the number and the dollar amount it will
 * charge, small, at the end. The value stays the naira string the user typed.
 */
export function NairaInput({
  id,
  value,
  onChange,
  placeholder,
  className,
}: {
  id: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  className?: string
}) {
  const rate = React.useContext(FxContext)
  const minor = value.trim() ? ngnToUsdMinor(value, rate) : Number.NaN
  return (
    <div className={cn("relative", className)}>
      <span aria-hidden className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground">
        ₦
      </span>
      <Input
        id={id}
        inputMode="numeric"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="pl-7 pr-16 tabular-nums"
      />
      {Number.isFinite(minor) ? (
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[11px] tabular-nums text-muted-foreground">
          ≈ {formatUsd(minor)}
        </span>
      ) : null}
    </div>
  )
}
