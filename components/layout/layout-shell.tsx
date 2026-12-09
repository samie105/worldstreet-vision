"use client"

import * as React from "react"
import { usePathname } from "next/navigation"

import { cn } from "@/lib/utils"
import { TopNav } from "@/components/layout/top-nav"
import { SiteFooter } from "@/components/layout/site-footer"
import { PlatformDots } from "@/components/layout/platform-dots"
import type { CatalogTitle } from "@/lib/catalog/types"

const CINEMATIC_PREFIXES = ["/watch"]
const ADMIN_PREFIX = "/admin"
const HIDE_NAV_PREFIXES = ["/login", "/register", "/invite"]

interface LayoutShellProps {
  children: React.ReactNode
  recommendations?: CatalogTitle[]
}

export function LayoutShell({ children, recommendations = [] }: LayoutShellProps) {
  const pathname = usePathname()
  const isAdmin = pathname === ADMIN_PREFIX || pathname.startsWith(`${ADMIN_PREFIX}/`)
  const isCinematic = CINEMATIC_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  )
  const hideNav = HIDE_NAV_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  )

  if (hideNav) {
    // Sign-in, sign-up and invite pages have no top bar: the nine dots still sit top right (the stage is always dark).
    return (
      <main className="relative min-h-dvh bg-background">
        <div className="absolute right-3 top-3 z-10 md:right-6 md:top-4">
          <PlatformDots current="vision" className="text-white" />
        </div>
        {children}
      </main>
    )
  }

  if (isAdmin) {
    return <div className="min-h-dvh bg-background text-foreground">{children}</div>
  }

  if (isCinematic) {
    return (
      <div className="flex h-dvh flex-col bg-vision-stage text-vision-stage-foreground">
        <main className="flex-1 min-h-0 overflow-hidden">{children}</main>
      </div>
    )
  }

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <TopNav recommendations={recommendations} />
      <main className={cn("min-h-dvh pt-14 pb-24 md:pt-16 md:pb-0")}>{children}</main>
      <SiteFooter />
    </div>
  )
}
