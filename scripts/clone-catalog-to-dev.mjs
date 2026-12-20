/**
 * Copy the catalogue (titles, assets, rails) from the live database into a
 * separate dev database on the same cluster, so marketplace testing — test
 * producers, purchases, ledger rows, dev wallets — never touches live data.
 *
 * Reads the SOURCE read-only. Refuses to write into the source database.
 *
 *   node scripts/clone-catalog-to-dev.mjs --from user-account --to vision-dev [--dry-run]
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
const FROM = arg("from", "user-account")
const TO = arg("to", "vision-dev")
const DRY = process.argv.includes("--dry-run")
const COLLECTIONS = ["vision_titles", "vision_assets", "vision_rails"]

if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI missing")
if (FROM === TO) throw new Error("--from and --to must differ")
if (TO === "user-account") throw new Error("Refusing to write into the live 'user-account' database")

// Some home routers refuse SRV lookups (ESERVFAIL), which mongodb+srv needs.
// If the system resolver can't answer, fall back to public resolvers.
if (process.env.MONGODB_URI.startsWith("mongodb+srv://")) {
  const host = new URL(process.env.MONGODB_URI.replace("mongodb+srv://", "http://")).hostname
  try {
    await dns.promises.resolveSrv(`_mongodb._tcp.${host}`)
  } catch {
    console.warn("System DNS can't resolve the cluster; using 1.1.1.1 / 8.8.8.8")
    dns.setServers(["1.1.1.1", "8.8.8.8"])
  }
}

const conn = await mongoose.createConnection(process.env.MONGODB_URI, { family: 4 }).asPromise()
try {
  const src = conn.useDb(FROM, { useCache: false }).db
  const dst = conn.useDb(TO, { useCache: false }).db
  for (const name of COLLECTIONS) {
    const docs = await src.collection(name).find({}).toArray()
    const existing = await dst.collection(name).countDocuments()
    console.log(`${name}: ${docs.length} in ${FROM}, ${existing} already in ${TO}`)
    if (DRY || docs.length === 0) continue
    const ops = docs.map((d) => ({ replaceOne: { filter: { _id: d._id }, replacement: d, upsert: true } }))
    const res = await dst.collection(name).bulkWrite(ops, { ordered: false })
    console.log(`  → upserted ${res.upsertedCount}, replaced ${res.modifiedCount}`)
  }
  console.log(DRY ? "Dry run — nothing written." : `Done. Set MONGODB_DB_NAME=${TO} in .env.local.`)
} finally {
  await conn.close()
}
