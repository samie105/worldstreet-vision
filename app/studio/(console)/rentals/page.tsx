import { redirect } from "next/navigation"

import { getAuthUser } from "@/lib/auth/clerk"
import { getProducerForUser } from "@/lib/marketplace/producers"
import { listLicenses } from "@/lib/marketplace/studio-data"
import { Panel } from "@/components/marketplace/form"
import { LicenseTable } from "@/components/marketplace/license-table"

export const dynamic = "force-dynamic"

export default async function StudioRentalsPage() {
  const user = await getAuthUser()
  const producer = user ? await getProducerForUser(user.userId) : null
  if (!producer) redirect("/studio/apply")
  const rows = await listLicenses({ producerId: String(producer._id) })
  return (
    <Panel
      title="Location rentals"
      description="Who has rented your films, where, and for how long. Turn rentals on per film under Films → Pricing."
    >
      <LicenseTable rows={rows} perspective="producer" />
    </Panel>
  )
}
