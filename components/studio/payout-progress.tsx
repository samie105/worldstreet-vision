import type { PayoutGate } from "@/lib/marketplace/producers"

/** How far a channel is from cashing out. Followers and views both have to get there. */
export function PayoutProgress({ gate }: { gate: PayoutGate }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2" data-testid="payout-progress">
      <Bar label="Followers" value={gate.followers} target={gate.threshold} />
      <Bar label="Views" value={gate.views} target={gate.threshold} />
    </div>
  )
}

function Bar({ label, value, target }: { label: string; value: number; target: number }) {
  const pct = target > 0 ? Math.min(100, Math.floor((value / target) * 100)) : 100
  return (
    <div>
      <div
        className="h-2 overflow-hidden rounded-full bg-accent"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={target}
        aria-valuenow={Math.min(value, target)}
        aria-label={`${label} needed to cash out`}
      >
        <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-2 text-xs text-muted-foreground tabular-nums">
        {value.toLocaleString("en")} of {target.toLocaleString("en")} {label.toLowerCase()}
      </p>
    </div>
  )
}
