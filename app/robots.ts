import type { MetadataRoute } from "next"

import { resolveVisionAppUrl } from "@/lib/site"

/** Crawlers may read the public homepage only; everything else needs an account. */
export default function robots(): MetadataRoute.Robots {
  const base = resolveVisionAppUrl()
  return {
    rules: {
      userAgent: "*",
      // Longest match wins: "/$" (the homepage) beats "/". The rest of the
      // site redirects signed-out visitors to the WorldStreet login, so keep
      // crawlers off it. /_next and the logo are what the homepage renders with.
      allow: ["/$", "/_next/", "/worldstreet-logo/"],
      disallow: "/",
    },
    sitemap: `${base}/sitemap.xml`,
  }
}
