import "server-only"

import {
  archiveFileUrl,
  buildArchiveQuery,
  findVideoCodec,
  locateMoov,
  type ArchiveFile,
} from "@/lib/archive/rules"

/** Minimal Internet Archive client. Free, no key. Server-side only. */

const SEARCH_TIMEOUT_MS = 20_000
const FILE_TIMEOUT_MS = 30_000
const PROBE_BYTES = 64 * 1024
/** Enough of a film's index to reach the codec even when audio is listed first. */
const MOOV_BYTES = 1024 * 1024
const MAX_BOX_HOPS = 4

export interface ArchiveSearchDoc {
  identifier: string
  title?: string | string[]
  year?: number | string
  licenseurl?: string | string[]
}

export interface ArchiveItem {
  title: string
  year?: string
  licenceUrl: unknown
  files: ArchiveFile[]
}

async function archiveJson<T>(url: URL, timeoutMs: number): Promise<T> {
  const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(timeoutMs) })
  if (!response.ok) throw new Error(`The Internet Archive answered with an error (${response.status}). Try again.`)
  return (await response.json()) as T
}

export async function searchArchive(
  input: string,
  page: number,
  rows: number,
): Promise<{ total: number; docs: ArchiveSearchDoc[] }> {
  const url = new URL("https://archive.org/advancedsearch.php")
  url.searchParams.set("q", buildArchiveQuery(input))
  for (const field of ["identifier", "title", "year", "licenseurl"]) url.searchParams.append("fl[]", field)
  url.searchParams.append("sort[]", "downloads desc")
  url.searchParams.set("rows", String(rows))
  url.searchParams.set("page", String(page))
  url.searchParams.set("output", "json")

  const body = await archiveJson<{ response?: { numFound: number; docs: ArchiveSearchDoc[] } }>(
    url,
    SEARCH_TIMEOUT_MS,
  )
  if (!body.response) throw new Error("The Internet Archive could not run that search. Try other words.")
  return { total: body.response.numFound, docs: body.response.docs }
}

/** Item detail, or null when it is missing, taken down or restricted. */
export async function getArchiveItem(identifier: string): Promise<ArchiveItem | null> {
  const body = await archiveJson<{
    is_dark?: boolean
    metadata?: Record<string, unknown>
    files?: ArchiveFile[]
  }>(new URL(`https://archive.org/metadata/${encodeURIComponent(identifier)}`), SEARCH_TIMEOUT_MS)

  const meta = body.metadata
  if (!meta || body.is_dark || meta["access-restricted-item"] === "true") return null
  const first = (value: unknown) => String((Array.isArray(value) ? value[0] : value) ?? "")
  return {
    title: first(meta.title) || identifier,
    year: first(meta.year) || first(meta.date).slice(0, 4),
    licenceUrl: meta.licenseurl,
    files: body.files ?? [],
  }
}

/** Reads part of a file; null unless the server honours the range (HTTP 206). */
async function readRange(url: string, start: number, length: number): Promise<Uint8Array | null> {
  const response = await fetch(url, {
    headers: { range: `bytes=${start}-${start + length - 1}` },
    cache: "no-store",
    signal: AbortSignal.timeout(FILE_TIMEOUT_MS),
  })
  if (response.status !== 206) {
    await response.body?.cancel()
    return null
  }
  return new Uint8Array(await response.arrayBuffer())
}

/**
 * True when the file really exists, answers range requests (players need them
 * to seek) and holds H.264 video. Reads the file itself, not the listing.
 */
export async function isPlayableInBrowsers(identifier: string, fileName: string): Promise<boolean> {
  const url = archiveFileUrl(identifier, fileName)
  try {
    let position = 0
    for (let hop = 0; hop < MAX_BOX_HOPS; hop++) {
      const bytes = await readRange(url, position, PROBE_BYTES)
      if (!bytes) return false
      const found = locateMoov(bytes)
      if (!found) return false
      if ("moovAt" in found) {
        const codec =
          findVideoCodec(bytes.subarray(found.moovAt)) ??
          findVideoCodec((await readRange(url, position + found.moovAt, MOOV_BYTES)) ?? new Uint8Array())
        return codec === "h264"
      }
      position += found.nextAt
    }
  } catch (error) {
    console.warn("[vision/archive] could not check", url, error)
  }
  return false
}
