/**
 * Pure rules for importing films from the Internet Archive: which licences
 * Vision may use, which file to play, how to read a messy uploader title.
 *
 * Deliberately import-free and side-effect-free, so it is safe in client
 * components and testable with `npm run test:unit`.
 */

// ── Licences ─────────────────────────────────────────────────────────────────

export interface ArchiveLicence {
  /** Value stored on `VisionTitle.licence`. */
  kind: "public-domain" | "cc"
  /** Short label for people, e.g. "CC BY-SA 4.0". */
  label: string
  url: string
  nonCommercial: boolean
  noDerivatives: boolean
  shareAlike: boolean
}

function parseLicenceUrl(url: string): ArchiveLicence | null {
  const match = url
    .trim()
    .toLowerCase()
    .match(/^https?:\/\/(?:www\.)?creativecommons\.org\/(publicdomain|licenses)\/([a-z-]+)(?:\/(\d\.\d))?/)
  if (!match) return null
  const [, family, code, version] = match
  const base = { url: url.trim(), nonCommercial: false, noDerivatives: false, shareAlike: false }

  if (family === "publicdomain") {
    if (code === "zero") return { ...base, kind: "public-domain", label: "CC0 (public domain)" }
    if (code === "mark") return { ...base, kind: "public-domain", label: "Public domain" }
    return null
  }
  if (code === "publicdomain") return { ...base, kind: "public-domain", label: "Public domain" }

  const terms = code.split("-")
  if (!terms.every((term) => ["by", "nc", "nd", "sa"].includes(term))) return null
  return {
    ...base,
    kind: "cc",
    label: `CC ${code.toUpperCase()}${version ? ` ${version}` : ""}`,
    nonCommercial: terms.includes("nc"),
    noDerivatives: terms.includes("nd"),
    shareAlike: terms.includes("sa"),
  }
}

/**
 * The licence Vision may rely on, or null when there is none it can use:
 * missing, not recognised, or NonCommercial (Vision sells films and plans ads).
 * An item with several licence links must pass on every one of them.
 */
export function usableLicence(licenceUrl: unknown): ArchiveLicence | null {
  const urls = (Array.isArray(licenceUrl) ? licenceUrl : [licenceUrl]).filter(
    (url): url is string => typeof url === "string" && url.trim() !== "",
  )
  const parsed = urls.map(parseLicenceUrl)
  if (parsed.length === 0 || parsed.some((licence) => !licence || licence.nonCommercial)) return null
  // The more restrictive label wins, so its conditions are never hidden.
  return parsed.find((licence) => licence?.kind === "cc") ?? parsed[0]
}

// ── Files ────────────────────────────────────────────────────────────────────

/** One entry of `files` in https://archive.org/metadata/<identifier>. */
export interface ArchiveFile {
  name: string
  format?: string
  source?: string
  original?: string
  length?: string
  height?: string
  size?: string
  private?: string | boolean
}

export interface ArchiveVideo {
  name: string
  durationSeconds: number
  height: number
  sizeBytes: number
}

/** "5472.94" or "1:31:12" → whole seconds; 0 when unknown. */
export function parseLength(value: string | undefined): number {
  const parts = (value ?? "").trim().split(":").map(Number)
  if (parts.length > 3 || parts.some((part) => !Number.isFinite(part))) return 0
  return Math.round(parts.reduce((total, part) => total * 60 + part, 0))
}

const MIN_HEIGHT = 480
const MAX_HEIGHT = 1080
const MAX_BITS_PER_SECOND = 5_000_000
/** Files within 10% of the longest are taken to be the same film. */
const SAME_FILM_RATIO = 0.9

/** Lower is better: h.264 at 480p+, any MP4 at 480p+, smaller ones, then `_512kb`. */
function fileTier(file: ArchiveFile): number {
  if (/_512kb\.mp4$/i.test(file.name) || /512kb/i.test(file.format ?? "")) return 4
  const isH264 = /h\.?264/i.test(file.format ?? "")
  const isSharp = Number(file.height) >= MIN_HEIGHT
  if (isSharp) return isH264 ? 0 : 1
  return isH264 ? 2 : 3
}

/**
 * Best is the sharpest up to 1080p and 5 Mbps. These files play as they are,
 * with no lower quality to fall back to, so anything heavier is a last choice.
 */
function heightRank(file: ArchiveFile): number {
  const height = Number(file.height) || 0
  const seconds = parseLength(file.length)
  const bitsPerSecond = seconds > 0 ? ((Number(file.size) || 0) * 8) / seconds : 0
  return height > MAX_HEIGHT || bitsPerSecond > MAX_BITS_PER_SECOND ? -height : height
}

/**
 * MP4s that could be the film, best first. `videoCount` is how many different
 * videos the item holds: above 1, a person has to check the right one was used.
 */
export function rankVideos(files: ArchiveFile[]): { videos: ArchiveVideo[]; videoCount: number } {
  const mp4s = files.filter((file) => /\.mp4$/i.test(file.name) && !file.private && file.size !== "0")
  const longest = Math.max(0, ...mp4s.map((file) => parseLength(file.length)))
  const isFilm = (file: ArchiveFile) => parseLength(file.length) >= longest * SAME_FILM_RATIO

  const videos = mp4s
    .filter(isFilm)
    .sort(
      (a, b) =>
        fileTier(a) - fileTier(b) ||
        heightRank(b) - heightRank(a) ||
        // ".ia.mp4" copies are rebuilt by the Archive so playback starts sooner.
        Number(/\.ia\.mp4$/i.test(b.name)) - Number(/\.ia\.mp4$/i.test(a.name)) ||
        (Number(a.size) || 0) - (Number(b.size) || 0),
    )
    .map((file) => ({
      name: file.name,
      durationSeconds: parseLength(file.length),
      height: Number(file.height) || 0,
      sizeBytes: Number(file.size) || 0,
    }))

  // Copies made by the Archive point at the upload they came from.
  const sources = mp4s.map((file) =>
    (file.source === "derivative" && file.original ? file.original : file.name)
      .toLowerCase()
      .replace(/\.[a-z0-9]+$/, "")
      .replace(/(_512kb|\.ia)$/, ""),
  )
  return { videos, videoCount: new Set(sources).size }
}

export function archiveItemUrl(identifier: string): string {
  return `https://archive.org/details/${encodeURIComponent(identifier)}`
}

/** File names may sit in folders ("Content/film.mp4"), so encode each part. */
export function archiveFileUrl(identifier: string, fileName: string): string {
  const path = fileName.split("/").map(encodeURIComponent).join("/")
  return `https://archive.org/download/${encodeURIComponent(identifier)}/${path}`
}

export type VideoCodec = "h264" | "other"

/**
 * Codec named in the start of an MP4's `moov` box. "MPEG4" in the Archive's
 * listing covers H.264, HEVC and old DivX alike; browsers only all play H.264.
 */
export function findVideoCodec(bytes: Uint8Array): VideoCodec | null {
  const text = new TextDecoder("latin1").decode(bytes)
  if (/avc[13]/.test(text)) return "h264"
  if (/hvc1|hev1|mp4v|av01|vp09/.test(text)) return "other"
  return null
}

/**
 * Walks the boxes in a slice of an MP4 that starts on a box boundary. Returns
 * where `moov` starts, or the offset to read next, both relative to the slice.
 */
export function locateMoov(bytes: Uint8Array): { moovAt: number } | { nextAt: number } | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let offset = 0
  while (offset + 16 <= bytes.byteLength) {
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8))
    if (type === "moov") return { moovAt: offset }
    // Anything else at the top level means this is not an MP4 (an error page, say).
    if (!/^(ftyp|free|skip|wide|mdat|uuid|udta|meta|pdin)$/.test(type)) return null
    const size32 = view.getUint32(offset)
    const size = size32 === 1 ? Number(view.getBigUint64(offset + 8)) : size32
    if (size < 8) return null
    offset += size
  }
  return offset > 0 ? { nextAt: offset } : null
}

// ── Titles and search ────────────────────────────────────────────────────────

const NOISE =
  /[\s,.:-]+(?:colou?ri[sz]ed|restored|remastered|full (?:movie|film)|hd|4k|\d{3,4}p|ipod and flash video versions?)$/i

/** "The Red Mill 1927 Colorized" → { title: "The Red Mill", year: 1927 } */
export function cleanTitle(
  raw: string,
  itemYear?: number | string | null,
): { title: string; year: number | null } {
  const thisYear = new Date().getFullYear()
  const asYear = (value: unknown) => {
    const year = Number(value)
    return Number.isInteger(year) && year >= 1870 && year <= thisYear ? year : null
  }
  const bracketed = asYear(raw.match(/[([]\s*((?:18|19|20)\d\d)\s*[)\]]/)?.[1])
  let year = bracketed ?? asYear(itemYear)

  let title = raw.replace(/\([^)]*\)|\[[^\]]*\]/g, " ").replace(/\s+/g, " ").trim()
  for (let previous = ""; previous !== title; ) {
    previous = title
    title = title.replace(NOISE, "").trim()
    const trailing = title.match(/^(.+?)[\s,.:-]+((?:18|19|20)\d\d)$/)
    const trailingYear = asYear(trailing?.[2])
    if (trailing && trailingYear && (year === null || year === trailingYear)) {
      title = trailing[1]
      year = trailingYear
    }
  }
  // Library order: "Stranger, The" → "The Stranger".
  title = title.replace(/^(.+), (the|an?)$/i, "$2 $1")
  return { title: title || raw.trim(), year }
}

const BASE_QUERY =
  "collection:feature_films AND mediatype:movies AND licenseurl:*creativecommons* AND NOT licenseurl:*by-nc*"

/** Archive search query for what an admin typed. Strips search operators. */
export function buildArchiveQuery(input: string): string {
  const words = input
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
  const last = words.at(-1) ?? ""
  // "detour 1945": the year is often missing from the title, so match either.
  if (words.length > 1 && /^(18|19|20)\d\d$/.test(last)) {
    const title = words.slice(0, -1).join(" ")
    return `${BASE_QUERY} AND title:(${title}) AND (year:${last} OR title:${last})`
  }
  return words.length > 0 ? `${BASE_QUERY} AND title:(${words.join(" ")})` : BASE_QUERY
}
