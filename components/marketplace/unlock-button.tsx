"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { HugeiconsIcon } from "@hugeicons/react"
import { SquareLock02Icon } from "@hugeicons/core-free-icons"

import { newAttemptId } from "@/components/marketplace/form"
import { purchaseAccess } from "@/lib/actions/purchase"
import { Money } from "@/components/marketplace/money"

export interface TitleAccessUi {
  locked: boolean
  /** Set when locked. */
  offer?: {
    kind: "purchase" | "region"
    priceUsdMinor: number
    accessHours: number
    sellerName?: string
  }
  /** One line shown under the tagline, e.g. "Unlocked · 41h left". */
  note?: string
  walletBalanceMinor?: number | null
  titleId: string
  /** Where to send the viewer once paid. */
  playHref: string | null
}

/**
 * Two-step pay button: the first click shows the price and wallet balance,
 * the second pays. One attempt id per confirm, so a double click charges once.
 */
export function UnlockButton({
  access,
  className,
  testId,
}: {
  access: TitleAccessUi
  className: string
  testId?: string
}) {
  const router = useRouter()
  const [confirming, setConfirming] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [pending, startTransition] = React.useTransition()
  const attempt = React.useRef<string>("")
  const offer = access.offer
  if (!offer) return null
  const price = <Money usdMinor={offer.priceUsdMinor} />
  const short =
    access.walletBalanceMinor != null && access.walletBalanceMinor < offer.priceUsdMinor

  const pay = () => {
    setError(null)
    if (!attempt.current) attempt.current = newAttemptId()
    startTransition(async () => {
      const res = await purchaseAccess({ titleId: access.titleId, attemptId: attempt.current })
      if (!res.success) {
        attempt.current = "" // a fresh try after a failure gets a fresh key
        setError(res.error)
        return
      }
      if (access.playHref) router.push(access.playHref)
      else router.refresh()
    })
  }

  return (
    <div className="flex flex-col items-start gap-1.5">
      {!confirming ? (
        <button
          type="button"
          data-testid={testId ?? "title-unlock"}
          className={className}
          onClick={() => {
            attempt.current = ""
            setConfirming(true)
          }}
        >
          <HugeiconsIcon icon={SquareLock02Icon} strokeWidth={2.25} className="size-4" />
          Watch for {price}
        </button>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="title-unlock-confirm"
            className={className}
            disabled={pending || short}
            onClick={pay}
          >
            {pending ? "Paying…" : <>Pay {price} from wallet</>}
          </button>
          <button
            type="button"
            className="rounded-full px-3 py-2 text-sm text-white/80 hover:text-white"
            onClick={() => {
              setConfirming(false)
              setError(null)
            }}
            disabled={pending}
          >
            Cancel
          </button>
        </div>
      )}
      {confirming ? (
        <p className="text-xs text-white/70">
          {offer.accessHours}h to watch
          {offer.kind === "region" && offer.sellerName ? ` · sold in your area by ${offer.sellerName}` : ""}
          {access.walletBalanceMinor != null ? (
            <>
              {" "}
              · wallet <Money usdMinor={access.walletBalanceMinor} />
            </>
          ) : null}
          {short ? " — top up your WorldStreet wallet first" : ""}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="max-w-sm text-xs text-red-300">
          {error}
        </p>
      ) : null}
    </div>
  )
}
