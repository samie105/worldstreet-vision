"use client"

import * as React from "react"
import Link from "next/link"
import Image from "next/image"
import { usePathname } from "next/navigation"
import { useTheme } from "next-themes"
import { motion } from "motion/react"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  HomeIcon,
  Compass01Icon,
  Bookmark01Icon,
  UserMultipleIcon,
  Settings01Icon,
  Logout01Icon,
  Moon02Icon,
  Sun03Icon,
  Search01Icon,
  GridViewIcon,
} from "@hugeicons/core-free-icons"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { useAuth } from "@/components/auth-provider"
import { useProfile } from "@/components/profile-provider"
import { useViewerProfiles } from "@/lib/profiles/store"
import { ProfileSwitcher } from "@/components/profiles/profile-switcher"
import { NotificationBell } from "@/components/notifications/notification-bell"
import { SearchPalette } from "@/components/catalog/search-palette"
import { WsDock } from "@/ws/nav/dock"
import { PlatformSwitcher, PlatformSwitcherPanel } from "@/ws/nav/platform-switcher"
import { PlatformDots } from "@/components/layout/platform-dots"
import type { CatalogTitle } from "@/lib/catalog/types"

const NAV_LINKS = [
  { name: "Home", href: "/", icon: HomeIcon },
  { name: "Browse", href: "/browse", icon: Compass01Icon },
  { name: "My List", href: "/my-list", icon: Bookmark01Icon },
  { name: "Watch Together", href: "/watch-together", icon: UserMultipleIcon },
] as const

/** Ghost icon buttons on dark gradient nav (until page scroll). */
const NAV_ON_DARK_TRIGGER =
  "text-white hover:bg-white/10 hover:text-white [&_svg]:text-white"

interface TopNavProps {
  recommendations?: CatalogTitle[]
}

export function TopNav({ recommendations = [] }: TopNavProps) {
  const pathname = usePathname()
  const { user, signOut } = useAuth()
  const { profile } = useProfile()
  const { activeProfile } = useViewerProfiles()
  const [scrolled, setScrolled] = React.useState(false)
  const [menuOpen, setMenuOpen] = React.useState(false)
  const [switchOpen, setSwitchOpen] = React.useState(false)
  const avatarRef = React.useRef<HTMLButtonElement>(null)

  const navOnDark = !scrolled

  React.useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24)
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [])

  return (
    <>
      <header
        data-testid="top-nav"
        className={cn(
          "fixed inset-x-0 top-0 z-40 transition-all duration-300",
          scrolled
            ? "liquid-glass"
            : "bg-gradient-to-b from-black/72 via-black/38 to-transparent",
        )}
      >
      <div className="mx-auto flex h-14 max-w-[1600px] items-center gap-3 px-4 md:h-16 md:px-12">
        {/* The bar's logo, name and chevron are the platform switcher (Owen, 7 Dec 2026); Home is in its panel. */}
        <PlatformSwitcher
          current="vision"
          variant="bar"
          className={cn("-ml-2", navOnDark && "[--ws-text-primary:#fff] [--ws-text-muted:rgb(255_255_255/0.7)]")}
        />

        <nav
          className={cn(
            "ml-2 hidden items-center gap-0.5 rounded-full p-0.5 md:flex",
            // The track is the SUNKEN step; over artwork it needs its own
            // translucent base so the thumb still reads.
            navOnDark ? "bg-white/10 backdrop-blur-md" : "bg-surface-sunken",
          )}
        >
          {NAV_LINKS.map((link) => {
            const isActive =
              link.href === "/"
                ? pathname === "/"
                : pathname === link.href || pathname.startsWith(`${link.href}/`)
            return (
              <Link
                key={link.href}
                href={link.href}
                data-testid={`nav-${link.name.toLowerCase().replace(/\s+/g, "-")}`}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  // Segmented grammar: raised thumb on a sunken track. Active is
                  // never gold — gold stays for the brand mark and primary CTAs.
                  "relative rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition-colors",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                  isActive
                    ? navOnDark
                      ? "text-white"
                      : "text-foreground"
                    : navOnDark
                      ? "font-medium text-white/70 hover:text-white"
                      : "font-medium text-muted-foreground hover:text-foreground",
                )}
              >
                <span className="relative z-10">{link.name}</span>
                {isActive ? (
                  <motion.span
                    layoutId="nav-active-pill"
                    className={cn(
                      "absolute inset-0 -z-10 rounded-full",
                      navOnDark
                        ? "bg-white/20"
                        : "bg-card shadow-sm ring-1 ring-foreground/[0.08] dark:bg-accent",
                    )}
                    transition={{ type: "spring", stiffness: 320, damping: 32 }}
                  />
                ) : null}
              </Link>
            )
          })}
        </nav>

        <div className="ml-auto flex items-center gap-1.5 md:gap-2">
          <SearchPalette navOnDark={navOnDark} className="hidden sm:block" />
          <Link
            href="/search"
            aria-label="Search"
            className={cn(
              "inline-flex size-11 items-center justify-center rounded-full sm:hidden",
              navOnDark
                ? "text-white hover:bg-white/10"
                : "text-foreground/85 hover:bg-accent",
            )}
          >
            <HugeiconsIcon icon={Search01Icon} strokeWidth={2} className="size-4" />
          </Link>
          <ThemeToggle navOnDark={navOnDark} className="max-sm:hidden" />
          <NotificationBell recommendations={recommendations} triggerClassName={cn("max-sm:size-11", navOnDark && NAV_ON_DARK_TRIGGER)} />

          <PlatformDots current="vision" className={cn("max-sm:size-11", navOnDark ? "text-white" : "text-foreground")} />
          <Popover open={menuOpen} onOpenChange={setMenuOpen}>
            <PopoverTrigger
              render={
                <Button
                  ref={avatarRef}
                  aria-label="Account"
                  variant="ghost"
                  size="icon-sm"
                  className={cn("rounded-full max-sm:size-11", navOnDark && NAV_ON_DARK_TRIGGER)}
                />
              }
            >
              {activeProfile ? (
                <span
                  className="relative flex size-7 overflow-hidden rounded-md"
                  style={{ background: activeProfile.avatarColor }}
                  aria-hidden
                >
                  <Image
                    src={activeProfile.avatarImageUrl}
                    alt=""
                    fill
                    sizes="28px"
                    className="object-cover"
                  />
                </span>
              ) : (
                <span
                  className={cn(
                    "flex size-7 items-center justify-center rounded-full text-xs font-semibold",
                    navOnDark ? "bg-white/15 text-white" : "bg-muted",
                  )}
                >
                  {(profile?.displayName ?? user?.firstName ?? "U").slice(0, 1).toUpperCase()}
                </span>
              )}
            </PopoverTrigger>
            <PopoverContent
              align="end"
              className="w-72 max-md:max-h-[min(74dvh,26rem)] max-md:overflow-y-auto max-md:p-0 p-0"
            >
              <div className="flex items-center gap-2.5 px-3 pb-2 pt-3">
                <span
                  className="relative flex size-9 overflow-hidden rounded-md"
                  style={{ background: activeProfile?.avatarColor ?? "#404040" }}
                  aria-hidden
                >
                  {activeProfile?.avatarImageUrl ? (
                    <Image
                      src={activeProfile.avatarImageUrl}
                      alt=""
                      fill
                      sizes="36px"
                      className="object-cover"
                    />
                  ) : null}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {activeProfile?.name ?? profile?.displayName ?? user?.firstName ?? "Member"}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
                </div>
              </div>
              <ProfileSwitcher />
              <div className="px-1 py-1 pt-2">
                {/* The same panel as the bar's logo, hung under this picture (Owen, 7 Dec 2026). */}
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false)
                    setSwitchOpen(true)
                  }}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm text-foreground/80 hover:bg-accent hover:text-foreground"
                >
                  <HugeiconsIcon icon={GridViewIcon} strokeWidth={2} className="size-4" />
                  Switch platform
                </button>
                <PopoverNavLink href="/my-list" icon={Bookmark01Icon} label="My List" />
                <PopoverNavLink
                  href="/watch-together"
                  icon={UserMultipleIcon}
                  label="Watch Together"
                />
                <PopoverNavLink href="/settings" icon={Settings01Icon} label="Settings" />
                {/* On phones the bar keeps search, alerts, the dots and this picture; the theme switch lives here. */}
                <ThemeRow />
                <button
                  onClick={() => signOut()}
                  className="mt-1 flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm text-destructive hover:bg-destructive/10"
                >
                  <HugeiconsIcon icon={Logout01Icon} strokeWidth={2} className="size-4" />
                  Sign out
                </button>
              </div>
            </PopoverContent>
          </Popover>
          <PlatformSwitcherPanel open={switchOpen} onOpenChange={setSwitchOpen} anchor={avatarRef} current="vision" />
        </div>
      </div>
      </header>
      {/* Outside header so fixed bottom is viewport-relative (backdrop-filter on header creates containing block). */}
      <MobileNav pathname={pathname} />
    </>
  )
}

function ThemeToggle({ navOnDark, className }: { navOnDark?: boolean; className?: string }) {
  const { resolvedTheme, setTheme } = useTheme()
  const isDark = resolvedTheme !== "light"

  return (
    <Button
      variant="ghost"
      size="icon-sm"
      className={cn("rounded-full", navOnDark && NAV_ON_DARK_TRIGGER, className)}
      onClick={() => setTheme(isDark ? "light" : "dark")}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      data-testid="theme-toggle"
    >
      <HugeiconsIcon icon={isDark ? Sun03Icon : Moon02Icon} strokeWidth={2} />
    </Button>
  )
}

function ThemeRow() {
  const { resolvedTheme, setTheme } = useTheme()
  const isDark = resolvedTheme !== "light"
  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm text-foreground/80 hover:bg-accent hover:text-foreground sm:hidden"
    >
      <HugeiconsIcon icon={isDark ? Sun03Icon : Moon02Icon} strokeWidth={2} className="size-4" />
      {isDark ? "Light mode" : "Dark mode"}
    </button>
  )
}

function PopoverNavLink({
  href,
  icon,
  label,
}: {
  href: string
  icon: typeof HomeIcon
  label: string
}) {
  return (
    <Link
      href={href}
      className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm text-foreground/80 hover:bg-accent hover:text-foreground"
    >
      <HugeiconsIcon icon={icon} strokeWidth={2} className="size-4" />
      {label}
    </Link>
  )
}

function MobileNav({ pathname }: { pathname: string }) {
  return (
    <WsDock
      current="vision"
      homeHref="/"
      linkAs={Link}
      upTo="md"
      items={NAV_LINKS.map((link) => ({
        href: link.href,
        label: link.name === "Watch Together" ? "Together" : link.name === "My List" ? "List" : link.name,
        icon: <HugeiconsIcon icon={link.icon} strokeWidth={2} />,
        active: link.href === "/" ? pathname === "/" : pathname === link.href || pathname.startsWith(`${link.href}/`),
      }))}
    />
  )
}
