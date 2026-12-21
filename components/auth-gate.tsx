"use client"

import * as React from "react"
import { usePathname } from "next/navigation"
import { RedirectToSignIn } from "@clerk/nextjs"

import { isDevAuthBypassEnabled } from "@/lib/auth/dev-bypass"
import { useAuth } from "@/components/auth-provider"

const PUBLIC_ROUTES = ["/login", "/register", "/invite", "/profiles"]

export function AuthGate({ children }: { children: React.ReactNode }) {
  if (isDevAuthBypassEnabled()) {
    return <>{children}</>
  }
  return <ClerkAuthGate>{children}</ClerkAuthGate>
}

function ClerkAuthGate({ children }: { children: React.ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth()
  const pathname = usePathname()
  // "/" is exact: the server renders the public landing page there for
  // signed-out visitors, so it must not bounce them to sign-in.
  const isPublic = pathname === "/" || PUBLIC_ROUTES.some((r) => pathname.startsWith(r))

  if (isPublic) {
    return <>{children}</>
  }

  if (!isLoaded) {
    return <AuthLoadingState label="Verifying identity…" />
  }

  if (!isSignedIn) {
    /** Uses Clerk satellite / primary sign-in URL + correct return path (not a bare www redirect). */
    return <RedirectToSignIn />
  }

  return <>{children}</>
}

function AuthLoadingState({ label }: { label: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <div className="text-center animate-in fade-in">
        <div className="mx-auto mb-4 size-10 animate-spin rounded-full border-2 border-primary/20 border-t-primary" />
        <p className="text-sm text-muted-foreground">{label}</p>
      </div>
    </div>
  )
}
