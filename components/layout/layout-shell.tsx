"use client"

import * as React from "react"
import { usePathname } from "next/navigation"

import { cn } from "@/lib/utils"
import { TopNav } from "@/components/layout/top-nav"
import { SiteFooter } from "@/components/layout/site-footer"
import type { CatalogTitle } from "@/lib/catalog/types"

const CINEMATIC_PREFIXES = ["/watch", "/screen"]
/** Routes that bring their own console shell (sidebar) instead of the top nav. */
const CONSOLE_PREFIXES = ["/admin", "/studio"]
/** Console-prefixed routes that still use the regular viewer chrome. */
const CONSOLE_EXCEPTIONS = ["/studio/apply"]
const HIDE_NAV_PREFIXES = ["/login", "/register", "/invite"]

interface LayoutShellProps {
  children: React.ReactNode
  recommendations?: CatalogTitle[]
  /** Worked out on the server. Signed-out visitors on "/" get the public landing page, which brings its own header. */
  signedIn?: boolean
}

export function LayoutShell({ children, recommendations = [], signedIn = true }: LayoutShellProps) {
  const pathname = usePathname()
  const matches = (prefix: string) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  const isAdmin = CONSOLE_PREFIXES.some(matches) && !CONSOLE_EXCEPTIONS.some(matches)
  const isCinematic = CINEMATIC_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  )
  const hideNav = HIDE_NAV_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  )

  if (hideNav || (!signedIn && pathname === "/")) {
    return <main className="min-h-dvh bg-background">{children}</main>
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
      <main className={cn("min-h-dvh pt-14 pb-20 md:pt-16 md:pb-0")}>{children}</main>
      <SiteFooter />
    </div>
  )
}
