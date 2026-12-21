"use client"

import * as React from "react"
import { attachVideoSource } from "@/lib/video/attach-source"

interface CloudflareStreamPlayerProps {
  src: string
  poster?: string
  autoPlay?: boolean
  videoRef: React.MutableRefObject<HTMLVideoElement | null>
  onLoadedMetadata?: () => void
}

export function CloudflareStreamPlayer({
  src,
  poster,
  autoPlay = true,
  videoRef,
  onLoadedMetadata,
}: CloudflareStreamPlayerProps) {
  const internalRef = React.useRef<HTMLVideoElement | null>(null)

  React.useEffect(() => {
    const video = internalRef.current
    if (!video || !src) return

    videoRef.current = video
    const detach = attachVideoSource(video, src)

    return () => {
      detach()
      if (videoRef.current === video) videoRef.current = null
    }
  }, [src, videoRef])

  return (
    <video
      ref={internalRef}
      controls
      playsInline
      autoPlay={autoPlay}
      poster={poster}
      onLoadedMetadata={onLoadedMetadata}
      className="h-full w-full bg-black object-contain"
    />
  )
}
