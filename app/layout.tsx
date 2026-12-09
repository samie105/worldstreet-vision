import type { Metadata, Viewport } from "next"
import { ClerkProvider } from "@clerk/nextjs"
import { NuqsAdapter } from "nuqs/adapters/next/app"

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
import { VISION_PRODUCTION_ORIGIN } from "@/lib/site"

// Fonts come from Joshua Miller's WorldStreet design system (worldstreet/styles, imported by globals.css):
// Geist for the UI, Manrope for 24px+ headings, Geist Mono for figures. Public Sans and Poppins are gone.

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  minimumScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
}

const DESCRIPTION =
  "Stream WorldStreet originals and exclusives on Vsion. Build your list and host watch parties with friends."

export const metadata: Metadata = {
  title: {
    default: "Vsion: stream WorldStreet originals",
    template: "%s · Vsion",
  },
  description: DESCRIPTION,
  applicationName: "Vsion",
  // "./" resolves against metadataBase, so every page names its own production URL as canonical.
  alternates: { canonical: "./" },
  // Links and previews always name the production host, even from staging (where NEXT_PUBLIC_APP_URL is local).
  metadataBase: new URL(VISION_PRODUCTION_ORIGIN),
  // Favicon, OG and X card images come from app/icon.svg, app/opengraph-image.png and app/twitter-image.png (static, from the 9 Dec OG set).
  openGraph: {
    type: "website",
    siteName: "Vsion",
    title: "Vsion: stream WorldStreet originals",
    description: DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    title: "Vsion: stream WorldStreet originals",
    description: DESCRIPTION,
  },
}

const isProduction = process.env.NODE_ENV === "production"

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const recommendations = await listTitles({ limit: 10 }).catch(() => [])

  const tree = (
    // Joshua Miller's WorldStreet design system: data-platform="vsion" (the DS's id for Vision) gives the brand
    // (rose); next-themes keeps html.dark, the DS's dark switch, in step with the theme.
    <html
      lang="en"
      suppressHydrationWarning
      data-ws-theme="platform"
      data-platform="vsion"
      className="font-sans antialiased"
    >
      <body>
        <ThemeProvider>
          <ProfileProvider>
            <AuthProvider>
              <NuqsAdapter>
                <AuthGate>
                  <TooltipProvider>
                    <ProfilePickerGate>
                      <LayoutShell recommendations={recommendations}>{children}</LayoutShell>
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
