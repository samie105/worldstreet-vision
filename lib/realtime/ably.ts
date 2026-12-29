import "server-only"

import { createHttpClient, type PubSubHttpClient } from "@ably/pubsub-server"

import { env } from "@/lib/env"

let cachedClient: PubSubHttpClient | null = null

export function getAblyRest(): PubSubHttpClient {
  if (cachedClient) return cachedClient
  cachedClient = createHttpClient(env.ably.apiKey)
  return cachedClient
}

export function watchPartyChannelName(inviteCode: string): string {
  return `vision:watch-party:${inviteCode}`
}
