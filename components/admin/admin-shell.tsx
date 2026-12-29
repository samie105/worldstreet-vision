"use client"

import {
  CheckmarkCircle02Icon,
  CloudUploadIcon,
  Compass01Icon,
  DashboardSquare01Icon,
  FileSearchIcon,
  Money03Icon,
  Settings01Icon,
  UserGroupIcon,
  Video01Icon,
} from "@hugeicons/core-free-icons"

import type { VisionAuthUser } from "@/lib/auth/clerk"
import { ConsoleShell, type ConsoleNavGroup } from "@/components/console/console-shell"

/** Catalogue + rails, producers + review, uploads pipeline, settings — Vision admin IA */
const ADMIN_NAV_GROUPS: ConsoleNavGroup[] = [
  {
    group: "General",
    items: [{ label: "Overview", href: "/admin", icon: DashboardSquare01Icon }],
  },
  {
    group: "Catalogue",
    items: [
      { label: "Catalog", href: "/admin/catalog", icon: Video01Icon },
      { label: "Home rails", href: "/admin/rails", icon: Compass01Icon },
      { label: "Free films", href: "/admin/archive", icon: FileSearchIcon },
    ],
  },
  {
    group: "Marketplace",
    items: [
      { label: "Producers", href: "/admin/producers", icon: UserGroupIcon },
      { label: "Film review", href: "/admin/review", icon: CheckmarkCircle02Icon },
      { label: "Revenue", href: "/admin/revenue", icon: Money03Icon },
    ],
  },
  {
    group: "Media pipeline",
    items: [{ label: "Uploads", href: "/admin/uploads", icon: CloudUploadIcon }],
  },
  {
    group: "Workspace",
    items: [{ label: "Settings", href: "/admin/settings", icon: Settings01Icon }],
  },
]

const ADMIN_BRAND = {
  homeHref: "/admin",
  name: "Vision Admin",
  tagline: "Catalog · producers · storefront",
  navLabel: "Vision admin navigation",
}

export function AdminShell({ user, children }: { user: VisionAuthUser; children: React.ReactNode }) {
  return (
    <ConsoleShell user={user} brand={ADMIN_BRAND} navGroups={ADMIN_NAV_GROUPS}>
      {children}
    </ConsoleShell>
  )
}
