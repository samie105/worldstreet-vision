import type { MetadataRoute } from "next"

import { VISION_PRODUCTION_ORIGIN } from "@/lib/site"

// Vsion is members only: signed-out visitors are sent to the WorldStreet sign-in, so only the front door is listed.
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: `${VISION_PRODUCTION_ORIGIN}/`, changeFrequency: "weekly", priority: 1 }]
}
