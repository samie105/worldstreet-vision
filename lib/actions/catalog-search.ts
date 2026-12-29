"use server"

import { listTitles } from "@/lib/catalog/queries"
import { watchableFirst } from "@/lib/catalog/coming-soon"
import type { CatalogTitle } from "@/lib/catalog/types"

interface SearchResult {
  query: string
  titles: CatalogTitle[]
}

export async function searchTitles(input: {
  q: string
  limit?: number
  genre?: string
}): Promise<SearchResult> {
  const query = (input.q ?? "").trim()
  if (query.length === 0 && !input.genre) {
    return { query, titles: [] }
  }
  // Looking a film up by name still finds the ones on their way, after those that play.
  const titles = await listTitles({
    search: query || undefined,
    genre: input.genre || undefined,
    show: query ? undefined : "watchable",
    limit: input.limit ?? 24,
  })
  return { query, titles: watchableFirst(titles) }
}
