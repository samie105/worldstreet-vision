import { ArchiveImport } from "@/components/admin/archive-import"
import { Panel } from "@/components/marketplace/form"

/** Admin only: the admin layout redirects others, and each action checks again. */
export default function AdminArchivePage() {
  return (
    <Panel
      title="Free films"
      description="Find films on the Internet Archive that are labelled free to use, and add them to the catalogue as drafts. Nothing goes live until an admin publishes it."
    >
      <ArchiveImport />
    </Panel>
  )
}
