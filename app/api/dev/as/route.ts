import { NextResponse, type NextRequest } from "next/server"

import { DEV_AS_COOKIE, isDevAuthBypassEnabled } from "@/lib/auth/dev-bypass"
import { safeReturnPath } from "@/lib/auth/safe-return-path"

/**
 * DEV ONLY (bypass mode). `/api/dev/as?u=viewer2&to=/browse` acts as a second
 * test user; `?u=` with no value goes back to the admin tester.
 */
export function GET(req: NextRequest) {
  if (process.env.NODE_ENV === "production" || !isDevAuthBypassEnabled()) {
    return new NextResponse("Not found", { status: 404 })
  }
  const alias = (req.nextUrl.searchParams.get("u") ?? "").toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 24)
  const res = NextResponse.redirect(new URL(safeReturnPath(req.nextUrl.searchParams.get("to")) ?? "/", req.url))
  if (alias) res.cookies.set(DEV_AS_COOKIE, alias, { path: "/", sameSite: "lax", httpOnly: true })
  else res.cookies.delete(DEV_AS_COOKIE)
  return res
}
