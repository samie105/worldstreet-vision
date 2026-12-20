import { redirect } from "next/navigation"

import { getAuthUser } from "@/lib/auth/clerk"
import { getProducerForUser } from "@/lib/marketplace/producers"
import { StudioShell } from "@/components/studio/studio-shell"

export const metadata = { title: "Studio" }
export const dynamic = "force-dynamic"

/** The producer console. Anyone without an approved channel goes to /studio/apply. */
export default async function StudioConsoleLayout({ children }: { children: React.ReactNode }) {
  const user = await getAuthUser()
  if (!user) redirect("/login?redirect_url=/studio")
  const producer = await getProducerForUser(user.userId).catch(() => null)
  if (!producer || producer.status !== "approved") redirect("/studio/apply")
  return (
    <StudioShell
      user={{ firstName: user.firstName, lastName: user.lastName, email: user.email }}
      channelSlug={producer.slug}
    >
      {children}
    </StudioShell>
  )
}
