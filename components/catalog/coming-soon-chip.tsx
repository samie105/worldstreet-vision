import { COMING_SOON_LABEL } from "@/lib/catalog/coming-soon"

/** Label across the top of a poster for a film that has no video yet. */
export function ComingSoonChip() {
  return (
    <span
      data-testid="coming-soon"
      className="pointer-events-none absolute inset-x-1.5 top-1.5 z-[2] rounded bg-black/75 px-1.5 py-1 text-center text-[10px] font-semibold leading-tight text-white backdrop-blur"
    >
      {COMING_SOON_LABEL}
    </span>
  )
}
