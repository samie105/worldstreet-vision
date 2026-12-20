"use client"

import * as React from "react"

import { VisionPlayer } from "@/components/player/vision-player"

export function ScreeningPlayer({
  src,
  poster,
  title,
  subtitle,
}: {
  src: string
  poster?: string
  title: string
  subtitle: string
}) {
  const videoRef = React.useRef<HTMLVideoElement | null>(null)
  return (
    <div className="h-full w-full" data-testid="screening-player">
      <VisionPlayer src={src} poster={poster} autoPlay={false} videoRef={videoRef} meta={{ title, subtitle }} />
    </div>
  )
}
