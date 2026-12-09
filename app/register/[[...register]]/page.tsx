import { SignUp } from "@clerk/nextjs"

import { safeReturnPath } from "@/lib/auth/safe-return-path"
import { WS_PLATFORM_LOGOS } from "@/ws/platform-switcher-logos"

export const metadata = {
  title: "Create your account",
  description: "Create your WorldStreet account to start streaming on Vsion.",
  alternates: { canonical: "/register" },
}

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect_url?: string }>
}) {
  const sp = await searchParams
  const returnTo = safeReturnPath(sp.redirect_url) ?? "/"
  const signInHref =
    returnTo !== "/"
      ? `/login?redirect_url=${encodeURIComponent(returnTo)}`
      : "/login"
  return (
    <div className="vision-stage flex min-h-dvh items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <p className="text-xs uppercase tracking-[0.3em] text-muted-foreground">
            WorldStreet
          </p>
          <h1 className="mt-2 flex items-center justify-center gap-2.5 text-3xl font-semibold tracking-tight text-vision-stage-foreground">
            <img src={WS_PLATFORM_LOGOS.vision} alt="" className="size-9 object-contain" />
            Vsion
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Create your account to start streaming on Vsion.
          </p>
        </div>
        <SignUp
          appearance={{
            elements: {
              card: "bg-card border border-border/40 shadow-2xl",
              footer: "hidden",
            },
          }}
          path="/register"
          routing="path"
          signInUrl={signInHref}
          forceRedirectUrl={returnTo}
        />
      </div>
    </div>
  )
}
