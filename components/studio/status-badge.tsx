import { Badge } from "@/components/ui/badge"
import type { CatalogTitle } from "@/lib/catalog/types"

const LABELS: Record<CatalogTitle["status"], { label: string; variant: React.ComponentProps<typeof Badge>["variant"] }> = {
  draft: { label: "Draft", variant: "muted" },
  pending_review: { label: "In review", variant: "premium" },
  rejected: { label: "Changes needed", variant: "destructive" },
  published: { label: "Live", variant: "new" },
  scheduled: { label: "Scheduled", variant: "outline" },
  archived: { label: "Taken down", variant: "muted" },
}

export function TitleStatusBadge({ status }: { status: CatalogTitle["status"] }) {
  const s = LABELS[status] ?? LABELS.draft
  return <Badge variant={s.variant}>{s.label}</Badge>
}
