import type { AdEligibility } from "@/lib/marketplace/producers"

/** How far a channel is from earning from ads. Followers and views both have to get there. */
export function AdProgress({ ads }: { ads: AdEligibility }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2" data-testid="ad-progress">
      <Bar label="Followers" value={ads.followers} target={ads.threshold} />
      <Bar label="Views" value={ads.views} target={ads.threshold} />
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
        aria-label={`${label} needed to earn from ads`}
      >
        <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-2 text-xs text-muted-foreground tabular-nums">
        {value.toLocaleString("en")} of {target.toLocaleString("en")} {label.toLowerCase()}
      </p>
    </div>
  )
}
