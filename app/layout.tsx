import type { Metadata, Viewport } from "next"
import localFont from "next/font/local"
import { ClerkProvider } from "@clerk/nextjs"
import { NuqsAdapter } from "nuqs/adapters/next/app"

import "./fonts/extra.css"
import "./globals.css"

import { ThemeProvider } from "@/components/theme-provider"
import { ProfileProvider } from "@/components/profile-provider"
import { AuthProvider } from "@/components/auth-provider"
import { AuthGate } from "@/components/auth-gate"
import { LayoutShell } from "@/components/layout/layout-shell"
import { TooltipProvider } from "@/components/ui/tooltip"
import { ProfilePickerGate } from "@/components/profiles/profile-picker-gate"
import { isDevAuthBypassEnabled } from "@/lib/auth/dev-bypass"
import { listTitles } from "@/lib/catalog/queries"
import { resolveVisionAppUrl } from "@/lib/site"
import { cn } from "@/lib/utils"
import { FxProvider } from "@/components/marketplace/money"
import { getFxRates } from "@/lib/marketplace/settings"
import { getViewerLocation } from "@/lib/marketplace/geo"
import { localCurrencyFor } from "@/lib/marketplace/money"
import { getAuthUser } from "@/lib/auth/clerk"

// Fonts live in app/fonts, so a build never depends on reaching Google Fonts.
const publicSans = localFont({
  src: "./fonts/public-sans-latin.woff2",
  weight: "400 700",
  variable: "--font-sans",
})
const poppins = localFont({
  src: [
    { path: "./fonts/poppins-600-latin.woff2", weight: "600" },
    { path: "./fonts/poppins-700-latin.woff2", weight: "700" },
    { path: "./fonts/poppins-800-latin.woff2", weight: "800" },
  ],
  variable: "--font-display",
})
const geistMono = localFont({
  src: "./fonts/geist-mono-latin.woff2",
  weight: "100 900",
  variable: "--font-mono",
})

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  minimumScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
}

export const metadata: Metadata = {
  title: {
    default: "WorldStreet Vision",
    template: "%s · WorldStreet Vision",
  },
  description:
    "Cinematic streaming for WorldStreet members. Watch premium content, build your list, and host watch parties — all in one place.",
  metadataBase: new URL(resolveVisionAppUrl()),
  icons: {
    icon: [
      { url: "/worldstreet-logo/WorldStreet1x.png", type: "image/png" },
      { url: "/worldstreet-logo/WorldStreet-logo.png", sizes: "any", type: "image/png" },
    ],
    apple: [{ url: "/worldstreet-logo/WorldStreet1x.png", type: "image/png" }],
  },
  openGraph: {
    title: "WorldStreet Vision",
    description:
      "Cinematic streaming for WorldStreet members with premium films, watch parties, and a high-class media experience.",
    siteName: "WorldStreet Vision",
    images: [{ url: "/worldstreet-logo/WorldStreet-logo.png" }],
  },
}

const isProduction = process.env.NODE_ENV === "production"

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [recommendations, rates, viewer, location] = await Promise.all([
    listTitles({ show: "watchable", limit: 10 }).catch(() => []),
    getFxRates(),
    getAuthUser().catch(() => null),
    getViewerLocation(),
  ])
  // Prices are in dollars; this is the currency shown small beside them.
  const localCurrency = localCurrencyFor(location.country, rates)

  const tree = (
    <html
      lang="en"
      suppressHydrationWarning
      data-ws-theme="platform"
      className={cn(
        "antialiased",
        geistMono.variable,
        "font-sans",
        publicSans.variable,
        poppins.variable,
      )}
    >
      <body>
        <ThemeProvider>
          <ProfileProvider>
            <AuthProvider>
              <NuqsAdapter>
                <AuthGate>
                  <TooltipProvider>
                    <ProfilePickerGate>
                      <FxProvider local={localCurrency}>
                        <LayoutShell recommendations={recommendations} signedIn={Boolean(viewer)}>
                          {children}
                        </LayoutShell>
                      </FxProvider>
                    </ProfilePickerGate>
                  </TooltipProvider>
                </AuthGate>
              </NuqsAdapter>
            </AuthProvider>
          </ProfileProvider>
        </ThemeProvider>
      </body>
    </html>
  )

  // ClerkProvider is mounted whenever a Clerk publishable key is configured \u2014
  // even with the dev-auth bypass on for the app shell. This lets multi-user
  // features (watch parties, live chat) read the *real* signed-in identity via
  // `useUser()` so two browser tabs aren\u2019t collapsed onto the same dev user.
  const hasClerkKey = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY)

  if (isDevAuthBypassEnabled() && !hasClerkKey) {
    return tree
  }

  return (
    <ClerkProvider
      {...(isProduction
        ? {
            // Satellite app: primary domain is worldstreetgold.com; Vision runs on vision.*
            domain: "worldstreetgold.com",
            isSatellite: true,
            signInUrl: "https://www.worldstreetgold.com/login",
            signUpUrl: "https://www.worldstreetgold.com/register",
          }
        : {})}
    >
      {tree}
    </ClerkProvider>
  )
}
