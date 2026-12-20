import { NextResponse, type NextRequest } from "next/server"

import { DEV_GEO_COOKIE } from "@/lib/marketplace/geo"
import { safeReturnPath } from "@/lib/auth/safe-return-path"

/**
 * DEV ONLY. Pretend to be somewhere: `/api/dev/geo?c=NG&city=Lagos&to=/title/x`.
 * `?c=` with no value clears it. Production reads Cloudflare's headers instead.
 */
export function GET(req: NextRequest) {
  if (process.env.NODE_ENV === "production") return new NextResponse("Not found", { status: 404 })
  const country = (req.nextUrl.searchParams.get("c") ?? "").toUpperCase()
  const city = (req.nextUrl.searchParams.get("city") ?? "").replace(/[:;]/g, "").slice(0, 60)
  const res = NextResponse.redirect(new URL(safeReturnPath(req.nextUrl.searchParams.get("to")) ?? "/", req.url))
  if (/^[A-Z]{2}$/.test(country)) {
    res.cookies.set(DEV_GEO_COOKIE, encodeURIComponent(city ? `${country}:${city}` : country), {
      path: "/",
      sameSite: "lax",
      httpOnly: true,
    })
  } else {
    res.cookies.delete(DEV_GEO_COOKIE)
  }
  return res
}
