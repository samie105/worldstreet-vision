import type { CatalogTitle } from "@/lib/catalog/types"
import { usableLicence } from "@/lib/archive/rules"

/** Where an imported film came from, so an admin can check it before publishing. */
export function TitleSourcePanel({ title }: { title: CatalogTitle }) {
  if (!title.sourceUrl) return null
  const licence = usableLicence(title.licenceUrl)
  return (
    <section
      data-testid="title-source-panel"
      className="flex flex-col gap-2 rounded-xl border border-border/60 bg-card p-5 text-sm"
    >
      <h3 className="font-semibold">Source and licence</h3>
      <p className="text-muted-foreground">
        The uploader labelled this film {licence ? `“${licence.label}”` : "free to use"}. That is not proof: check the
        rights before you publish.
        {licence?.kind === "cc" ? " The licence requires credit to the film's maker." : ""}
        {licence?.noDerivatives ? " It does not allow edited versions." : ""}
        {licence?.shareAlike ? " Edited versions must carry the same licence." : ""}
      </p>
      <p className="flex flex-wrap gap-4">
        <SourceLink href={title.sourceUrl}>View on archive.org</SourceLink>
        {title.licenceUrl ? <SourceLink href={title.licenceUrl}>Read the licence</SourceLink> : null}
        {title.mainAssetId ? <SourceLink href={`/watch/${title.mainAssetId}`}>Watch to check</SourceLink> : null}
      </p>
    </section>
  )
}

function SourceLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="font-medium text-primary hover:underline">
      {children}
    </a>
  )
}
