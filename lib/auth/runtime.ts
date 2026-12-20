/**
 * Auth runtime helpers. When `DEV_AUTH_BYPASS=true` is set in the environment
 * we hand back a deterministic dev user instead of consulting Clerk. This lets
 * us iterate on the product UI and run Playwright end-to-end tests without
 * needing a sign-in flow. The bypass is automatically disabled in production
 * regardless of the env value.
 *
 * IMPORTANT: never enable this flag in a deployed production environment.
 */
import "server-only"

import { auth as clerkAuth, currentUser as clerkCurrentUser } from "@clerk/nextjs/server"

import { cookies } from "next/headers"

import {
  DEV_AS_COOKIE,
  isDevAuthBypassEnabled,
  resolveDevAuthUser,
  type DevAuthUser,
} from "@/lib/auth/dev-bypass"

interface AuthResult {
  userId: string | null
}

interface CurrentUserResult {
  id: string
  emailAddresses: { emailAddress: string }[]
  firstName: string | null
  lastName: string | null
  imageUrl: string | null
  publicMetadata: Record<string, unknown>
}

export function isDevAuthBypass(): boolean {
  return isDevAuthBypassEnabled()
}

/** The bypass identity for this request (honours the dev "act as" cookie). */
export async function getDevBypassUser(): Promise<DevAuthUser> {
  let alias: string | undefined
  try {
    alias = (await cookies()).get(DEV_AS_COOKIE)?.value
  } catch {
    alias = undefined // outside a request scope
  }
  return resolveDevAuthUser(alias)
}

/**
 * Server-side auth wrapper. Use this in server actions and route handlers
 * instead of importing `auth()` from `@clerk/nextjs/server` directly so we
 * always honour the dev bypass.
 */
export async function auth(): Promise<AuthResult> {
  if (isDevAuthBypass()) {
    return { userId: (await getDevBypassUser()).userId }
  }
  const result = await clerkAuth()
  return { userId: result.userId ?? null }
}

export async function currentUser(): Promise<CurrentUserResult | null> {
  if (isDevAuthBypass()) {
    const dev = await getDevBypassUser()
    return {
      id: dev.userId,
      emailAddresses: [{ emailAddress: dev.email }],
      firstName: dev.firstName,
      lastName: dev.lastName,
      imageUrl: dev.imageUrl,
      publicMetadata: { role: dev.role },
    }
  }
  const user = await clerkCurrentUser()
  if (!user) return null
  return {
    id: user.id,
    emailAddresses: user.emailAddresses.map((e) => ({ emailAddress: e.emailAddress })),
    firstName: user.firstName,
    lastName: user.lastName,
    imageUrl: user.imageUrl ?? null,
    publicMetadata: user.publicMetadata as Record<string, unknown>,
  }
}
