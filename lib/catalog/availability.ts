import "server-only"

import { isComingSoon, titleAssetIds } from "@/lib/catalog/coming-soon"
import { serializeAsset } from "@/lib/catalog/serializers"
import type { CatalogTitle } from "@/lib/catalog/types"
import { recheckLinksLater } from "@/lib/video/link-check"
import { hasPlayableSource } from "@/lib/video/playback"
import VisionAsset from "@/models/VisionAsset"

type Checkable = Pick<CatalogTitle, "_id" | "mainAssetId" | "seasons">

const isStored = (id: string) => /^[a-f0-9]{24}$/i.test(id)

/** Ids (and external ids) of the titles' videos that would really play. */
async function findWatchable(titles: Checkable[]): Promise<Set<string>> {
  const ids = [...new Set(titles.flatMap(titleAssetIds))]
  if (ids.length === 0) return new Set()
  const docs = await VisionAsset.find({
    $or: [{ _id: { $in: ids.filter(isStored) } }, { externalId: { $in: ids } }],
  })
  recheckLinksLater(docs)
  const playable = docs.map(serializeAsset).filter((asset) => asset.status === "ready" && hasPlayableSource(asset))
  return new Set(playable.flatMap((asset) => [asset._id, asset.externalId]))
}

/**
 * Sets `comingSoon` on titles with nothing to watch. Built-in demo titles are
 * left alone: they only show when the catalogue is empty. If the check fails,
 * titles come back unmarked rather than the whole shelf reading "coming soon".
 */
export async function markComingSoon<T extends Checkable>(titles: T[]): Promise<(T & { comingSoon?: boolean })[]> {
  const stored = titles.filter((title) => isStored(title._id))
  if (stored.length === 0) return titles
  try {
    const watchable = await findWatchable(stored)
    return titles.map((title) => {
      if (!isStored(title._id)) return title
      return {
        ...title,
        comingSoon: isComingSoon(title, watchable),
        seasons: title.seasons?.map((season) => ({
          ...season,
          episodes: season.episodes.map((episode) => ({ ...episode, comingSoon: !watchable.has(episode.assetId) })),
        })),
      }
    })
  } catch (error) {
    console.error("[vision/availability]", error)
    return titles
  }
}
