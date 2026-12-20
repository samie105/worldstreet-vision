"use client"

import * as React from "react"

import { Button } from "@/components/ui/button"
import { setFollowing } from "@/lib/actions/producers"

export function FollowButton({
  producerId,
  initialFollowing,
  initialCount,
}: {
  producerId: string
  initialFollowing: boolean
  initialCount: number
}) {
  const [following, setFollowingState] = React.useState(initialFollowing)
  const [count, setCount] = React.useState(initialCount)
  const [pending, startTransition] = React.useTransition()
  const [error, setError] = React.useState<string | null>(null)

  const toggle = () => {
    const next = !following
    // Optimistic; rolled back if the server says no.
    setFollowingState(next)
    setCount((c) => Math.max(0, c + (next ? 1 : -1)))
    setError(null)
    startTransition(async () => {
      const res = await setFollowing(producerId, next)
      if (!res.success) {
        setFollowingState(!next)
        setCount((c) => Math.max(0, c + (next ? -1 : 1)))
        setError(res.error)
        return
      }
      setCount(res.data.followerCount)
    })
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-3">
        <span className="text-sm text-muted-foreground tabular-nums" data-testid="follower-count">
          {count.toLocaleString()} follower{count === 1 ? "" : "s"}
        </span>
        <Button
          variant={following ? "outline" : "default"}
          onClick={toggle}
          disabled={pending}
          aria-pressed={following}
          data-testid="follow-button"
        >
          {following ? "Following" : "Follow"}
        </Button>
      </div>
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </div>
  )
}
