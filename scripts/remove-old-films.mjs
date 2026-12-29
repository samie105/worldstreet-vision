/**
 * Takes every Vision film released before 2000 off the site. Nothing is
 * deleted: the films are archived and tagged, so --undo brings them back.
 * Films uploaded by producers are left alone.
 *
 *   node scripts/remove-old-films.mjs --dry    (only list them)
 *   node scripts/remove-old-films.mjs
 *   node scripts/remove-old-films.mjs --undo
 */
import { createRequire } from "node:module"

const require = createRequire(import.meta.url)
require("@next/env").loadEnvConfig(process.cwd(), false, { info() {}, error() {} })
const mongoose = require("mongoose")

const DRY = process.argv.includes("--dry"), UNDO = process.argv.includes("--undo")
const BEFORE = 2000, TAG = "before-2000"

const conn = await mongoose
  .createConnection(process.env.MONGODB_URI, { dbName: process.env.MONGODB_DB_NAME || "user-account", family: 4, serverSelectionTimeoutMS: 15_000 })
  .asPromise()
const titles = conn.db.collection("vision_titles"), now = new Date()

const films = await titles
  .find(UNDO ? { tags: TAG, status: "archived" } : { releaseYear: { $lt: BEFORE }, status: { $in: ["published", "scheduled"] }, producerId: { $in: [null, ""] } })
  .sort({ releaseYear: 1 })
  .toArray()
for (const f of films) console.log(DRY ? "WOULD CHANGE" : UNDO ? "BACK" : "REMOVED", f.releaseYear, f.title)
if (!DRY && films.length) {
  await titles.updateMany(
    { _id: { $in: films.map((f) => f._id) } },
    UNDO
      ? { $set: { status: "published", updatedAt: now }, $pull: { tags: TAG } }
      : { $set: { status: "archived", updatedAt: now }, $addToSet: { tags: TAG } },
  )
}
const left = await titles.find({ releaseYear: { $lt: BEFORE }, status: "published" }).toArray()
console.log(`${films.length} films ${DRY ? "found" : UNDO ? "back on Vision" : "removed"}. Still showing from before ${BEFORE}: ${left.length}`, left.map((f) => f.title).join(", "))
await conn.close()
