"use client"

import * as React from "react"
import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import { Notice } from "@/components/marketplace/form"
import { requestPayout } from "@/lib/actions/payouts"
import { Money } from "@/components/marketplace/money"

export function PayoutButton({ availableMinor }: { availableMinor: number }) {
  const router = useRouter()
  const [pending, startTransition] = React.useTransition()
  const [message, setMessage] = React.useState<{ tone: "error" | "success"; text: React.ReactNode } | null>(null)
  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        data-testid="payout-button"
        disabled={pending || availableMinor <= 0}
        onClick={() => {
          setMessage(null)
          startTransition(async () => {
            const res = await requestPayout()
            if (!res.success) return setMessage({ tone: "error", text: res.error })
            setMessage({
              tone: "success",
              text: (
                <>
                  <Money usdMinor={res.data.amountMinor} /> sent to your WorldStreet wallet.
                </>
              ),
            })
            router.refresh()
          })
        }}
      >
        {pending
          ? "Sending…"
          : availableMinor > 0
            ? <>Cash out <Money usdMinor={availableMinor} /> to wallet</>
            : "Nothing to cash out yet"}
      </Button>
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
    </div>
  )
}
