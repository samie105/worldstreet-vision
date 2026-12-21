import type { MetadataRoute } from "next"

import { resolveVisionAppUrl } from "@/lib/site"

/** Only the homepage is public for now; other pages need a WorldStreet account. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: `${resolveVisionAppUrl()}/`, changeFrequency: "weekly", priority: 1 }]
}
