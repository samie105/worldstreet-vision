import type { MetadataRoute } from "next"

import { VISION_PRODUCTION_ORIGIN, resolveVisionAppUrl } from "@/lib/site"

// Only the production build may be crawled; staging and local builds ask crawlers to stay out.
export default function robots(): MetadataRoute.Robots {
  if (resolveVisionAppUrl().replace(/\/+$/, "") !== VISION_PRODUCTION_ORIGIN) {
    return { rules: { userAgent: "*", disallow: "/" } }
  }
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api", "/watch", "/invite", "/settings"] },
    sitemap: `${VISION_PRODUCTION_ORIGIN}/sitemap.xml`,
  }
}
