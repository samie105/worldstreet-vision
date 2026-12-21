/**
 * Points a <video> at a source and calls `onReady` once it can start.
 *
 * - HLS (`.m3u8`, e.g. Mux or Cloudflare): use hls.js wherever Media Source
 *   Extensions exist, and the browser's own HLS only where they don't (iPhone
 *   Safari). Some Chromium builds answer "maybe" to the HLS type check yet
 *   can't play the stream, so that answer alone is not trusted.
 * - Anything else (MP4 from archive.org, the dev sample): plain `video.src`,
 *   which hls.js could not load.
 *
 * Returns a cleanup function for the effect that called it.
 */
export function attachVideoSource(
  video: HTMLVideoElement,
  src: string,
  options: {
    onReady?: () => void
    hlsConfig?: Record<string, unknown>
  } = {},
): () => void {
  let cancelled = false
  let hls: { destroy: () => void } | null = null

  const ready = () => {
    if (!cancelled) options.onReady?.()
  }
  const playNatively = () => {
    video.addEventListener("loadedmetadata", ready, { once: true })
    video.src = src
  }

  if (!isHlsUrl(src)) {
    playNatively()
  } else {
    void import("hls.js").then(({ default: Hls }) => {
      if (cancelled) return
      if (Hls.isSupported()) {
        const instance = new Hls({ enableWorker: true, lowLatencyMode: false, ...options.hlsConfig })
        hls = instance
        instance.on(Hls.Events.MANIFEST_PARSED, ready)
        instance.loadSource(src)
        instance.attachMedia(video)
      } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
        playNatively()
      }
    })
  }

  return () => {
    cancelled = true
    video.removeEventListener("loadedmetadata", ready)
    hls?.destroy()
    hls = null
  }
}

export function isHlsUrl(src: string): boolean {
  try {
    return new URL(src, "http://local").pathname.toLowerCase().endsWith(".m3u8")
  } catch {
    return /\.m3u8(\?|$)/i.test(src)
  }
}
