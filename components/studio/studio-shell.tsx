"use client"

import {
  DashboardSquare01Icon,
  Edit02Icon,
  Film01Icon,
  MapsLocation01Icon,
  Money03Icon,
  UserGroupIcon,
} from "@hugeicons/core-free-icons"

import { ConsoleShell, type ConsoleNavGroup } from "@/components/console/console-shell"

export function StudioShell({
  user,
  channelSlug,
  children,
}: {
  user: { firstName: string; lastName: string; email: string }
  channelSlug: string
  children: React.ReactNode
}) {
  const nav: ConsoleNavGroup[] = [
    { group: "Studio", items: [{ label: "Overview", href: "/studio", icon: DashboardSquare01Icon }] },
    {
      group: "Your films",
      items: [
        { label: "Films", href: "/studio/titles", icon: Film01Icon },
        { label: "Rentals", href: "/studio/rentals", icon: MapsLocation01Icon },
      ],
    },
    {
      group: "Money",
      items: [{ label: "Earnings", href: "/studio/earnings", icon: Money03Icon }],
    },
    {
      group: "Audience",
      items: [
        { label: "Your channel", href: `/producer/${channelSlug}`, icon: UserGroupIcon },
        { label: "Edit channel", href: "/studio/channel", icon: Edit02Icon },
      ],
    },
  ]
  return (
    <ConsoleShell
      user={user}
      brand={{
        homeHref: "/studio",
        name: "Vision Studio",
        tagline: "Your films · earnings · rentals",
        navLabel: "Vision Studio navigation",
      }}
      navGroups={nav}
    >
      {children}
    </ConsoleShell>
  )
}
