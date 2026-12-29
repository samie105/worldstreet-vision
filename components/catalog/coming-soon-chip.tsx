import { HugeiconsIcon } from "@hugeicons/react"
import { Clock01Icon } from "@hugeicons/core-free-icons"

import { COMING_SOON_LABEL } from "@/lib/catalog/coming-soon"
import { cn } from "@/lib/utils"

/** Small, quiet corner tag for a film that has no video yet. */
export function ComingSoonChip({ large = false }: { large?: boolean }) {
  return (
    <span
      data-testid="coming-soon"
      title={COMING_SOON_LABEL}
      className={cn(
        "pointer-events-none absolute z-[2] inline-flex items-center rounded-full bg-black/55 font-medium text-white/85 backdrop-blur-md",
        large ? "bottom-5 right-4 gap-1.5 px-3 py-1.5 text-xs" : "left-1.5 top-1.5 gap-1 px-1.5 py-0.5 text-[10px] leading-tight",
      )}
    >
      <HugeiconsIcon icon={Clock01Icon} strokeWidth={2} className={large ? "size-3.5" : "size-2.5"} aria-hidden />
      {large ? "Coming soon" : "Soon"}
    </span>
  )
}
