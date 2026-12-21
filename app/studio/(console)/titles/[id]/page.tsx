import { notFound, redirect } from "next/navigation"
import mongoose from "mongoose"

import { getAuthUser } from "@/lib/auth/clerk"
import { getAssetsForTitle, getTitleById } from "@/lib/catalog/queries"
import { commissionFor, getProducerForUser, isMonetised } from "@/lib/marketplace/producers"
import { getMarketplaceSettings } from "@/lib/marketplace/settings"
import { Panel } from "@/components/marketplace/form"
import { TitleAssetsManager } from "@/components/admin/title-assets-manager"
import { StudioPricingForm } from "@/components/studio/pricing-form"
import { StudioTitleDetailsForm } from "@/components/studio/title-details-form"
import { StudioTitleSubmitBar } from "@/components/studio/title-submit-bar"
import { TitleEditorTabs } from "@/components/studio/title-editor-tabs"
import { formatNgn } from "@/lib/marketplace/money"

export const dynamic = "force-dynamic"

export default async function StudioTitlePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!mongoose.isValidObjectId(id)) notFound()
  const user = await getAuthUser()
  const producer = user ? await getProducerForUser(user.userId) : null
  if (!producer) redirect("/studio/apply")

  const title = await getTitleById(id)
  if (!title || title.producerId !== String(producer._id)) notFound()

  const [assets, settings, commissionPct] = await Promise.all([
    getAssetsForTitle(title._id),
    getMarketplaceSettings(),
    commissionFor(producer),
  ])
  const feature = assets.find((a) => a._id === title.mainAssetId)
  const trailer = assets.find((a) => a._id === title.trailerAssetId)

  const videoStatus = !feature
    ? "Film missing"
    : feature.status === "errored"
      ? "Upload failed"
      : feature.status !== "ready"
        ? "Processing"
        : trailer
          ? "Film + trailer"
          : "Film ready"
  const paid = title.pricing?.mode === "paid" && isMonetised(producer)
  const pricingStatus = [
    paid ? formatNgn(title.pricing?.priceUsdMinor ?? 0, settings.ngnPerUsd) : "Free",
    title.rentals?.enabled ? "rentals on" : null,
  ]
    .filter(Boolean)
    .join(" · ")
  const detailsStatus = !title.posterUrl ? "Poster missing" : !title.synopsis ? "Add a synopsis" : "Complete"
  // Open where the producer has work left; otherwise on pricing.
  const defaultTab = !feature || feature.status === "errored" ? "video" : !title.posterUrl ? "details" : "pricing"

  return (
    <div className="flex max-w-4xl flex-col gap-4">
      <div>
        <p className="text-sm text-muted-foreground">Film</p>
        <h2 className="text-2xl font-semibold tracking-tight">{title.title}</h2>
      </div>

      <StudioTitleSubmitBar
        title={title}
        hasFeature={Boolean(feature)}
        devSampleAvailable={process.env.NODE_ENV !== "production"}
      />

      <TitleEditorTabs
        defaultTab={defaultTab}
        tabs={[
          {
            id: "video",
            label: "Video",
            status: videoStatus,
            needsAttention: !feature || feature.status === "errored",
            content: <TitleAssetsManager title={title} assets={assets} showAssetList={false} />,
          },
          {
            id: "pricing",
            label: "Pricing",
            status: pricingStatus,
            content: (
              <StudioPricingForm
                title={title}
                monetised={isMonetised(producer)}
                threshold={settings.monetiseThreshold}
                commissionPct={commissionPct}
                defaultAccessHours={settings.defaultAccessHours}
              />
            ),
          },
          {
            id: "details",
            label: "Details",
            status: detailsStatus,
            needsAttention: !title.posterUrl,
            content: (
              <Panel title="Details" description="What viewers see on the film's page.">
                <StudioTitleDetailsForm title={title} />
              </Panel>
            ),
          },
        ]}
      />
    </div>
  )
}
