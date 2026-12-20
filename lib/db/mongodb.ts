import dns from "node:dns"

import mongoose from "mongoose"

import { env } from "@/lib/env"

interface MongooseCache {
  conn: typeof mongoose | null
  promise: Promise<typeof mongoose> | null
}

declare global {
  var __visionMongooseCache: MongooseCache | undefined
}

const cached: MongooseCache =
  global.__visionMongooseCache ?? { conn: null, promise: null }
global.__visionMongooseCache = cached

/**
 * Cached Mongoose connection to the org Mongo cluster (`user-account` DB by default).
 * Vision uses its own collections; only the connection URI may be shared with other Worldstreet apps.
 */
let dnsChecked = false

/**
 * DEV ONLY: some home routers refuse the SRV lookup `mongodb+srv://` needs
 * (ESERVFAIL). If the system resolver can't answer, use public resolvers.
 * Production keeps the platform's DNS untouched.
 */
async function ensureSrvResolvable(uri: string) {
  if (dnsChecked || process.env.NODE_ENV === "production" || !uri.startsWith("mongodb+srv://")) return
  dnsChecked = true
  const host = new URL(uri.replace("mongodb+srv://", "http://")).hostname
  try {
    await dns.promises.resolveSrv(`_mongodb._tcp.${host}`)
  } catch {
    console.warn("[vision/mongodb] System DNS can't resolve the cluster; using 1.1.1.1 / 8.8.8.8 (dev only)")
    dns.setServers(["1.1.1.1", "8.8.8.8"])
  }
}

export async function connectDB(): Promise<typeof mongoose> {
  if (cached.conn && cached.conn.connection.readyState === 1) {
    return cached.conn
  }

  if (cached.conn && cached.conn.connection.readyState !== 1) {
    cached.conn = null
    cached.promise = null
  }

  if (!cached.promise) {
    // Assign the promise synchronously so concurrent callers share one connect.
    const uri = env.mongo.uri
    cached.promise = ensureSrvResolvable(uri).then(() => mongoose.connect(uri, {
      bufferCommands: false,
      dbName: env.mongo.dbName,
      serverSelectionTimeoutMS: 15_000,
      socketTimeoutMS: 30_000,
      connectTimeoutMS: 15_000,
      maxPoolSize: 10,
      retryWrites: true,
      retryReads: true,
      family: 4,
    }))
  }

  try {
    cached.conn = await cached.promise
    return cached.conn
  } catch (error) {
    cached.promise = null
    cached.conn = null
    throw error
  }
}
