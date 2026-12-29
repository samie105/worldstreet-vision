import { redirect } from "next/navigation"

import { getAuthUser } from "@/lib/auth/clerk"
import { getProducerForUser } from "@/lib/marketplace/producers"
import { Panel } from "@/components/marketplace/form"
import { ChannelForm } from "@/components/studio/channel-form"

export const dynamic = "force-dynamic"

export default async function StudioChannelPage() {
  const user = await getAuthUser()
  const producer = user ? await getProducerForUser(user.userId) : null
  if (!producer) redirect("/studio/apply")
  return (
    <Panel title="Edit channel" description="What viewers see on your channel page." className="max-w-3xl">
      <ChannelForm channelName={producer.channelName} bio={producer.bio ?? ""} slug={producer.slug} />
    </Panel>
  )
}
