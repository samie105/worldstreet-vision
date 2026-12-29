/**
 * DEV ONLY: pretend a producer has reached the cash-out threshold, so payouts
 * can be tested without 500 real followers and views.
 *
 *   node scripts/dev-set-producer-reach.mjs --slug lagos-light-pictures --followers 500 --views 500
 *
 * Works only on a non-live database (MONGODB_DB_NAME must not be user-account).
 */
import dns from "node:dns"
import path from "node:path"
import { fileURLToPath } from "node:url"
import dotenv from "dotenv"
import mongoose from "mongoose"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.resolve(__dirname, "../.env.local"), quiet: true })

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`)
  return i > -1 ? process.argv[i + 1] : fallback
}
const slug = arg("slug")
const followers = Number(arg("followers", "500"))
const views = Number(arg("views", "500"))
const dbName = process.env.MONGODB_DB_NAME || "user-account"
if (!slug) throw new Error("--slug is required")
if (dbName === "user-account") throw new Error("Refusing to run against the live 'user-account' database")

const uri = process.env.MONGODB_URI
if (uri?.startsWith("mongodb+srv://")) {
  const host = new URL(uri.replace("mongodb+srv://", "http://")).hostname
  await dns.promises.resolveSrv(`_mongodb._tcp.${host}`).catch(() => dns.setServers(["1.1.1.1", "8.8.8.8"]))
}

const conn = await mongoose.createConnection(uri, { dbName, family: 4 }).asPromise()
try {
  const res = await conn.db.collection("vision_producers").findOneAndUpdate(
    { slug },
    { $set: { followerCount: followers, totalViews: views, payoutsUnlockedAt: null } },
    { returnDocument: "after" },
  )
  if (!res) throw new Error(`No producer with slug ${slug} in ${dbName}`)
  console.log(`${res.channelName}: ${res.followerCount} followers, ${res.totalViews} views (${dbName})`)
} finally {
  await conn.close()
}
