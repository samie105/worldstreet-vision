import "server-only"

import { cookies, headers } from "next/headers"

export interface ViewerLocation {
  /** ISO-3166 alpha-2, upper case, or "" when unknown. */
  country: string
  city: string
  source: "cloudflare" | "vercel" | "dev-override" | "unknown"
}

export const DEV_GEO_COOKIE = "vision_dev_geo"

/**
 * Where is this viewer? Production reads Cloudflare's visitor-location
 * headers (cf-ipcountry is always on; cf-ipcity needs the "Add visitor
 * location headers" managed transform). Outside production a `vision_dev_geo`
 * cookie ("NG" or "NG:Lagos", set by /api/dev/geo) overrides it for testing.
 */
export async function getViewerLocation(): Promise<ViewerLocation> {
  if (process.env.NODE_ENV !== "production") {
    try {
      const raw = (await cookies()).get(DEV_GEO_COOKIE)?.value
      if (raw) {
        const [country, city] = decodeURIComponent(raw).split(":")
        return { country: normCountry(country), city: (city ?? "").trim(), source: "dev-override" }
      }
    } catch {
      // not in a request scope
    }
  }
  let h: Headers
  try {
    h = await headers()
  } catch {
    return { country: "", city: "", source: "unknown" }
  }
  const cf = h.get("cf-ipcountry")
  if (cf && cf !== "XX" && cf !== "T1") {
    return { country: normCountry(cf), city: decodeHeader(h.get("cf-ipcity")), source: "cloudflare" }
  }
  const vercel = h.get("x-vercel-ip-country")
  if (vercel) {
    return {
      country: normCountry(vercel),
      city: decodeHeader(h.get("x-vercel-ip-city")),
      source: "vercel",
    }
  }
  return { country: "", city: "", source: "unknown" }
}

function normCountry(v: string | null | undefined): string {
  const c = (v ?? "").trim().toUpperCase()
  return /^[A-Z]{2}$/.test(c) ? c : ""
}

function decodeHeader(v: string | null): string {
  if (!v) return ""
  try {
    return decodeURIComponent(v).trim()
  } catch {
    return v.trim()
  }
}

/** Does a licence for (country, city) cover this viewer? Empty city = whole country. */
export function locationMatches(
  viewer: Pick<ViewerLocation, "country" | "city">,
  license: { country: string; city: string },
): boolean {
  if (!viewer.country || viewer.country !== license.country.toUpperCase()) return false
  if (!license.city) return true
  return viewer.city.trim().toLowerCase() === license.city.trim().toLowerCase()
}
