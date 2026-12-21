/**
 * Dev-only auth bypass. The flag is shared between client and server so we
 * also expose a public version. We never honour it when `NODE_ENV` is
 * production, which prevents accidental "open by default" deploys.
 */
export const DEV_AUTH_USER = {
  userId: "dev-user-001",
  email: "tester@worldstreet.dev",
  firstName: "Vision",
  lastName: "Tester",
  imageUrl: "/worldstreet-logo/WorldStreet1x.png",
  role: "admin" as const,
}

export function isDevAuthBypassEnabled(): boolean {
  if (process.env.NODE_ENV === "production") return false
  const server = process.env.DEV_AUTH_BYPASS
  const client = process.env.NEXT_PUBLIC_DEV_AUTH_BYPASS
  return server === "true" || client === "true"
}

/** Cookie that lets a local tester act as a second, non-admin user. */
export const DEV_AS_COOKIE = "vision_dev_as"

/**
 * `?u=signed-out` on /api/dev/as: server pages treat you as a visitor with no
 * session (getAuthUser returns null), so the public landing page can be tested.
 */
export const DEV_SIGNED_OUT_ALIAS = "signed-out"

export type DevAuthUser = Omit<typeof DEV_AUTH_USER, "role"> & { role: "user" | "admin" }

/**
 * Dev-only identity switch. With no alias you are the shared admin tester;
 * `?u=viewer2` on /api/dev/as becomes `dev-user-viewer2`, a plain user, so
 * buying another producer's film or following a channel can be tested.
 */
export function resolveDevAuthUser(alias: string | undefined | null): DevAuthUser {
  const clean = (alias ?? "").toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 24)
  if (!clean) return { ...DEV_AUTH_USER }
  return {
    ...DEV_AUTH_USER,
    userId: `dev-user-${clean}`,
    email: `${clean}@worldstreet.dev`,
    firstName: clean.charAt(0).toUpperCase() + clean.slice(1),
    lastName: "Tester",
    role: "user",
  }
}
