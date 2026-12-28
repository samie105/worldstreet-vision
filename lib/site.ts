/** Production origin for this app (Clerk satellite at vision.worldstreetgold.com). */
export const VISION_PRODUCTION_ORIGIN = "https://vision.worldstreetgold.com" as const

/**
 * Public site URL: env override, else production default, else local dev.
 *
 * A production build ignores a localhost override. The live site was once built
 * with one, so its sign-in buttons sent people to localhost:3000 after login.
 */
export function resolveVisionAppUrl(): string {
  const fromEnv = process.env.NEXT_PUBLIC_APP_URL?.trim()
  const isProduction = process.env.NODE_ENV === "production"
  const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/i.test(fromEnv ?? "")
  if (fromEnv && !(isProduction && isLocal)) return fromEnv.replace(/\/+$/, "")
  if (isProduction) return VISION_PRODUCTION_ORIGIN
  return "http://localhost:3000"
}
