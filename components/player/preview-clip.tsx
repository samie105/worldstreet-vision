"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import { attachVideoSource } from "@/lib/video/attach-source"

interface PreviewClipProps {
  src: string | null
  poster: string
  active: boolean
  muted?: boolean
  className?: string
}

/**
 * Lightweight HLS preview that lazy-loads `hls.js` only when the card is
 * actively hovered. The clip stays paused until `active` flips to true so we
 * don't waste bandwidth on every card in a rail.
 */
export function PreviewClip({ src, poster, active, muted = true, className }: PreviewClipProps) {
  const videoRef = React.useRef<HTMLVideoElement | null>(null)
  const [ready, setReady] = React.useState(false)

  React.useEffect(() => {
    const video = videoRef.current
    if (!video || !src || !active) return

    setReady(false)
    const detach = attachVideoSource(video, src, {
      hlsConfig: { capLevelToPlayerSize: true },
      onReady: () => {
        setReady(true)
        video.play().catch(() => {})
      },
    })

    return () => {
      detach()
      video.pause()
      video.removeAttribute("src")
      video.load()
    }
  }, [src, active])

  return (
    <div className={cn("absolute inset-0 overflow-hidden", className)}>
      <video
        ref={videoRef}
        className={cn(
          "h-full w-full object-cover transition-opacity duration-500",
          ready && active ? "opacity-100" : "opacity-0",
        )}
        poster={poster}
        muted={muted}
        playsInline
        preload="none"
      />
    </div>
  )
}
