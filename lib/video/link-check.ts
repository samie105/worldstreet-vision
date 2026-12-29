import "server-only"

import type { Types } from "mongoose"
import { after } from "next/server"

import { isSampleVideo, linkVerdict } from "@/lib/catalog/coming-soon"
import VisionAsset from "@/models/VisionAsset"

const RECHECK_MS = 6 * 60 * 60 * 1000
const TIMEOUT_MS = 20_000
const MAX_PER_RUN = 30
const BATCH = 6

interface DirectLink {
  _id: Types.ObjectId
  demoPlaybackUrl?: string
  linkCheckedAt?: Date
}

/**
 * Direct links (archive.org films) can go dead without telling us. After the
 * page has been sent, re-check the ones not looked at for six hours, and note
 * a missing file on the asset so the film shows as coming soon.
 */
export function recheckLinksLater(assets: DirectLink[]): void {
  if (process.env.NEXT_PHASE === "phase-production-build") return
  const cutoff = Date.now() - RECHECK_MS
  const due = assets
    .filter(
      ({ demoPlaybackUrl: url, linkCheckedAt }) =>
        url?.startsWith("https://") && !isSampleVideo(url) && !(linkCheckedAt && linkCheckedAt.getTime() > cutoff),
    )
    .slice(0, MAX_PER_RUN)
  if (due.length === 0) return
  after(async () => {
    for (let i = 0; i < due.length; i += BATCH) {
      await Promise.all(
        due.slice(i, i + BATCH).map((asset) =>
          checkLink(asset).catch((error) => console.warn("[vision/link-check]", asset.demoPlaybackUrl, error)),
        ),
      )
    }
  })
}

async function checkLink({ _id, demoPlaybackUrl: url }: DirectLink): Promise<void> {
  // Claim it first, so visitors arriving together don't all check the same film.
  const claimed = await VisionAsset.findOneAndUpdate(
    {
      _id,
      demoPlaybackUrl: url,
      $or: [{ linkCheckedAt: { $exists: false } }, { linkCheckedAt: { $lte: new Date(Date.now() - RECHECK_MS) } }],
    },
    { $set: { linkCheckedAt: new Date() } },
    { timestamps: false },
  )
  if (!claimed || !url) return

  const response = await fetch(url, {
    headers: { range: "bytes=0-1" },
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  await response.body?.cancel()

  const verdict = linkVerdict(response.status)
  if (verdict === "unknown") return
  // The dead address itself is stored, so correcting the link clears it at once.
  await VisionAsset.updateOne(
    { _id, demoPlaybackUrl: url },
    verdict === "gone" ? { $set: { deadPlaybackUrl: url } } : { $unset: { deadPlaybackUrl: 1 } },
    { timestamps: false },
  )
}
