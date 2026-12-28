"use client"

import * as React from "react"

import { formatLocal, formatPriceText, formatUsd, usdToMinor, type LocalCurrency } from "@/lib/marketplace/money"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

const FxContext = React.createContext<LocalCurrency | null>(null)

/**
 * Carries the viewer's local currency (picked on the server from their
 * country and the rates in Admin → Settings) to every price on the page.
 * null = dollars only.
 */
export function FxProvider({ local, children }: { local: LocalCurrency | null; children: React.ReactNode }) {
  return <FxContext.Provider value={local}>{children}</FxContext.Provider>
}

/** Plain-text helpers for labels, hints and aria-labels: "$2 (₦3,000)". */
export function useFx() {
  const local = React.useContext(FxContext)
  return React.useMemo(
    () => ({
      local,
      text: (usdMinor: number) => formatPriceText(usdMinor, local),
    }),
    [local],
  )
}

/**
 * A price in dollars, with the viewer's local currency smaller beside it:
 * $2 ₦3,000. Payments are in dollars; the local figure is a conversion at the
 * admin rate.
 */
export function Money({ usdMinor, className }: { usdMinor: number; className?: string }) {
  const local = React.useContext(FxContext)
  return (
    <span className={cn("inline-flex items-baseline gap-1 tabular-nums", className)}>
      <span>{formatUsd(usdMinor)}</span>
      {local ? (
        // Read aloud as "$2 (₦3,000)"; the brackets are for screen readers only.
        <span className="text-[0.72em] font-normal opacity-65">
          <span className="sr-only"> (</span>
          {formatLocal(usdMinor, local)}
          <span className="sr-only">)</span>
        </span>
      ) : null}
    </span>
  )
}

/**
 * A price field in dollars: "$" before the number and, small at the end, what
 * it comes to in the viewer's local currency. The value stays the dollar
 * string the user typed ("2.50").
 */
export function UsdInput({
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
  const local = React.useContext(FxContext)
  const minor = value.trim() ? usdToMinor(value) : Number.NaN
  return (
    <div className={cn("relative", className)}>
      <span aria-hidden className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground">
        $
      </span>
      <Input
        id={id}
        inputMode="decimal"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={cn("pl-7 tabular-nums", local ? "pr-24" : "")}
      />
      {local && Number.isFinite(minor) ? (
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[11px] tabular-nums text-muted-foreground">
          ≈ {formatLocal(minor, local)}
        </span>
      ) : null}
    </div>
  )
}
