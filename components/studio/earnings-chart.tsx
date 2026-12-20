"use client"

import * as React from "react"

import { Money, useFx } from "@/components/marketplace/money"

/**
 * Daily earnings as thin bars. One series → no legend; house gold for the
 * marks, text inks for every label. Hover/focus a day for its value; the
 * table toggle is the accessible equivalent.
 */
export function EarningsChart({ data }: { data: { date: string; amountMinor: number }[] }) {
  const [active, setActive] = React.useState<number | null>(null)
  const [showTable, setShowTable] = React.useState(false)
  const fx = useFx()
  const max = Math.max(...data.map((d) => d.amountMinor), 1)
  const total = data.reduce((s, d) => s + d.amountMinor, 0)
  const H = 140
  const label = (iso: string) =>
    new Date(`${iso}T00:00:00Z`).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" })
  const focus = active != null ? data[active] : null

  return (
    <div>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {focus ? (
            <>
              <span className="font-medium text-foreground">{label(focus.date)}</span> ·{" "}
              <Money usdMinor={focus.amountMinor} className="text-foreground" />
            </>
          ) : (
            <>
              Last {data.length} days · <Money usdMinor={total} className="text-foreground" />
            </>
          )}
        </p>
        <button
          type="button"
          onClick={() => setShowTable((v) => !v)}
          className="text-xs font-medium text-primary hover:underline"
        >
          {showTable ? "Show chart" : "View as table"}
        </button>
      </div>

      {showTable ? (
        <div className="max-h-64 overflow-auto rounded-lg border border-border/60">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-card text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">Day</th>
                <th className="px-3 py-2 text-right font-medium">Earned</th>
              </tr>
            </thead>
            <tbody>
              {data.map((d) => (
                <tr key={d.date} className="border-t border-border/40">
                  <td className="px-3 py-1.5">{label(d.date)}</td>
                  <td className="px-3 py-1.5 text-right"><Money usdMinor={d.amountMinor} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div role="img" aria-label={`Daily earnings, last ${data.length} days, ${fx.text(total)} in total`}>
          <div className="relative" style={{ height: H }} onMouseLeave={() => setActive(null)}>
            {/* Recessive baseline */}
            <div className="absolute inset-x-0 bottom-0 h-px bg-border" />
            <div className="absolute inset-0 flex items-end gap-[2px]">
              {data.map((d, i) => {
                const h = d.amountMinor > 0 ? Math.max(3, Math.round((d.amountMinor / max) * (H - 8))) : 0
                return (
                  <button
                    key={d.date}
                    type="button"
                    aria-label={`${label(d.date)}: ${fx.text(d.amountMinor)}`}
                    onMouseEnter={() => setActive(i)}
                    onFocus={() => setActive(i)}
                    onBlur={() => setActive(null)}
                    className="group relative flex h-full flex-1 items-end outline-none"
                  >
                    <span
                      className={`block w-full rounded-t-[4px] transition-opacity ${
                        active == null || active === i ? "opacity-100" : "opacity-40"
                      } bg-primary`}
                      style={{ height: h }}
                    />
                  </button>
                )
              })}
            </div>
          </div>
          <div className="mt-1.5 flex justify-between text-[11px] text-muted-foreground">
            <span>{label(data[0]?.date ?? "")}</span>
            <span>{label(data[data.length - 1]?.date ?? "")}</span>
          </div>
        </div>
      )}
    </div>
  )
}
