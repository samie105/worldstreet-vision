/**
 * Adds modern films whose makers released them under a licence that allows a
 * commercial site to stream them (CC BY and similar), with the credit those
 * licences ask for. New films arrive as DRAFTS: an admin checks and publishes
 * each one. Running it again never overwrites what an admin has edited.
 *
 *   node scripts/seed-modern-free.mjs --dry       (only check the links)
 *   node scripts/seed-modern-free.mjs             (add them as drafts)
 *   node scripts/seed-modern-free.mjs --publish   (add them and put them live)
 *
 * --publish leaves films marked askFirst as drafts, and only touches drafts
 * this script made.
 */
import { existsSync } from "node:fs"
import { createRequire } from "node:module"

const require = createRequire(import.meta.url)
require("@next/env").loadEnvConfig(process.cwd(), false, { info() {}, error() {} })
const mongoose = require("mongoose")

const DRY = process.argv.includes("--dry")
const PUBLISH = process.argv.includes("--publish")
const CC = (terms) => `https://creativecommons.org/licenses/${terms}/`
const COMMONS = "https://upload.wikimedia.org/wikipedia/commons/thumb/"

/** Wikimedia Commons' 1080p copy of a video; `dir` is the folder Commons keeps it in. */
const commonsVideo = (name, dir) => {
  const file = encodeURIComponent(name)
  return `${COMMONS.replace("/thumb/", "/transcoded/")}${dir}/${file}/${file}.1080p.vp9.webm`
}

const FILMS = [
  {
    title: "Singularity", year: 2026, minutes: 7, rating: "pg", genres: ["Animation", "Sci-Fi"], director: "Andy Goralczyk",
    plot: "When a cosmic event swallows its home, a small space creature must find refuge among others watched over by a mysterious celestial being.",
    video: commonsVideo("SINGULARITY_-_Blender_Open_Movie-full_movie.webm", "f/f2"), source: "https://studio.blender.org/films/singularity/", credit: "Blender Studio", terms: "by/4.0",
  },
  {
    title: "Ada and Zangemann", year: 2024, minutes: 31, rating: "g", genres: ["Animation", "Family"], director: "Free Software Foundation Europe",
    plot: "The famous inventor Zangemann controls every gadget in the city. When he makes a decision that spoils things for the children, clever Ada and her friends work out how to take charge of the technology themselves.",
    item: "ada-zangemann-a-tale-of-software-skateboards-and-raspberry-ice-cream", file: "Ada_Zangemann-A_Tale_of_Software_Skateboards_and_Raspberry_Ice_Cream.ia.mp4", credit: "Free Software Foundation Europe", terms: "by-sa/4.0",
  },
  {
    title: "The Man Behind the Machine", year: 2023, minutes: 15, rating: "pg13", genres: ["Sci-Fi", "Thriller"], director: "Dalano Barnes",
    cast: ["Kamran Vahabi", "Robert Firth", "Lydia Helen", "William Bassoumba", "Hattie Hillard"],
    plot: "X33, an artificial life machine, battles with its own mortality and individuality after a new government ruling.",
    video: commonsVideo("The_Man_Behind_the_Machine_(sci-fi_thriller_short_film).webm", "9/9d"), source: "https://www.youtube.com/watch?v=Qn2wb3-iuRk", credit: "Dalano Barnes", terms: "by/3.0",
  },
  {
    title: "096", year: 2020, minutes: 24, rating: "r", genres: ["Horror", "Sci-Fi"], director: "Klay Abele",
    cast: ["James Fitzgerald", "Stephanie Haff"],
    plot: "After a deadly monster escapes from a secret facility, an inspector questions the doctor responsible for containing it, and everyone wants to know how it happened.",
    video: commonsVideo("096_-_SCP_Short_Film.webm", "2/2f"), source: "https://www.youtube.com/watch?v=MEOZkf4imaM", credit: "Klay Abele (MrKlay), based on SCP-096 by Dr. Dan, SCP Foundation", terms: "by-sa/3.0",
  },
  {
    title: "Sol Levante", year: 2020, minutes: 4, rating: "pg", genres: ["Animation", "Fantasy", "Action"], director: "Akira Saitoh",
    plot: "A young warrior and her familiar search for the sacred place said to grant wishes.",
    video: commonsVideo("Sol_Levante.webm", "4/44"), source: "https://opencontent.netflix.com/", credit: "Akira Saitoh, Production I.G and Netflix", terms: "by/4.0",
  },
  {
    title: "Meridian", year: 2016, minutes: 12, rating: "pg13", genres: ["Mystery", "Thriller"], director: "Curtis Clark",
    plot: "In 1947 Los Angeles, a detective investigates strange disappearances along a lonely stretch of coast road.",
    item: "meridian-netflix-2016", file: "Meridian_3840x2160_5994fps_SDR.ia.mp4", source: "https://opencontent.netflix.com/", credit: "Netflix", terms: "by/4.0",
  },
  {
    title: "Pendatang", year: 2023, minutes: 98, rating: "pg13", genres: ["Thriller", "Drama"], director: "Ng Ken Kin",
    plot: "In a future Malaysia where the law keeps the races apart, a Chinese family moves into its assigned village and finds a Malay girl hiding in the house. Protecting her could cost them everything.",
    item: "youtube-7mPu-T5y2Uc", file: "7mPu-T5y2Uc.mp4", credit: "Kuman Pictures", terms: "by/3.0", askFirst: true,
    // The film-maker's own release; the archive.org copy was uploaded by someone else.
    source: "https://commons.wikimedia.org/wiki/File:PENDATANG_(2023)_full_movie.webm",
  },
  {
    title: "Sprite Fright", year: 2021, minutes: 10, rating: "pg13", genres: ["Animation", "Comedy", "Horror"], director: "Matthew Luhn, Hjalti Hjalmarsson",
    plot: "A group of rowdy teenagers trek into an isolated forest and discover peaceful mushroom creatures that turn out to be an unexpected force of nature.",
    item: "sprite-fright", file: "Sprite Fright - Open Movie by Blender Studio-804p.mp4", credit: "Blender Studio", terms: "by/4.0",
  },
  {
    title: "Spring", year: 2019, minutes: 8, rating: "g", genres: ["Animation", "Fantasy"], director: "Andy Goralczyk",
    plot: "A shepherd girl and her dog face ancient spirits in the mountains so that the cycle of life can continue.",
    item: "springopenmovie", file: "springopenmovie.mp4", credit: "Blender Animation Studio", terms: "by/4.0",
    poster: `${COMMONS}0/05/Spring2019PillarPosterBlender.jpg/960px-Spring2019PillarPosterBlender.jpg`,
  },
  {
    title: "Cosmos Laundromat", year: 2015, minutes: 12, rating: "pg13", genres: ["Animation", "Sci-Fi"], director: "Mathieu Auvray",
    plot: "On a desolate island, a sheep who has given up on life meets a quirky salesman who offers him the gift of a lifetime.",
    item: "CosmosLaundromatFirstCycle", file: "Cosmos Laundromat - First Cycle (1080p).mp4", credit: "Blender Foundation", terms: "by/4.0",
    poster: `${COMMONS}c/c5/CosmosLaundromatPoster.jpg/960px-CosmosLaundromatPoster.jpg`,
  },
  {
    title: "Tears of Steel", year: 2012, minutes: 12, rating: "pg13", genres: ["Sci-Fi", "Action"], director: "Ian Hubert",
    plot: "In a ruined future Amsterdam, a group of fighters and scientists restage a moment from the past in a desperate attempt to save the world from robots.",
    item: "tears-of-steel_202604", file: "Tears of Steel.mp4", credit: "Blender Foundation", terms: "by/3.0",
    poster: `${COMMONS}7/70/Tos-poster.png/500px-Tos-poster.png`,
  },
  {
    title: "Wing It!", year: 2023, minutes: 4, rating: "g", genres: ["Animation", "Comedy"], director: "Rik Schutte",
    plot: "An uptight engineer gets a visit from an enthusiastic would-be pilot, and both are launched into the air in an out-of-control space shuttle.",
    item: "wing_it", file: "wing_it.mp4", credit: "Blender Studio", terms: "by/4.0",
  },
  {
    title: "Charge", year: 2022, minutes: 4, rating: "pg13", genres: ["Animation", "Sci-Fi", "Action"], director: "Hjalti Hjalmarsson",
    plot: "In a world short of energy, an old man breaks into a battery factory and comes face to face with a deadly security robot.",
    item: "charge_202601", file: "Charge.mp4", credit: "Blender Studio", terms: "by/4.0",
  },
  {
    title: "Coffee Run", year: 2020, minutes: 3, rating: "pg", genres: ["Animation", "Drama"], director: "Hjalti Hjalmarsson",
    plot: "Fuelled by caffeine, a young woman runs through the bittersweet memories of her past relationship.",
    item: "coffee-run", file: "Coffee Run.mp4", credit: "Blender Studio", terms: "by/4.0",
  },
  {
    title: "Hero", year: 2018, minutes: 4, rating: "pg", genres: ["Animation", "Action"], director: "Daniel M. Lara",
    plot: "A hand-drawn action short about a young hero who has to face what stands in his way.",
    item: "hero_20260106", file: "hero.mp4", credit: "Blender Studio", terms: "by/4.0",
  },
]

/** Films already on Vision that need a credit too. */
const CREDITS = [
  { slug: "sintel-2010", credit: "Blender Foundation", licenceUrl: CC("by/3.0"), sourceUrl: "https://archive.org/details/Sintel" },
  { slug: "big-buck-bunny-2008", credit: "Blender Foundation", licenceUrl: CC("by/3.0"), sourceUrl: "https://archive.org/details/BigBuckBunny_124" },
  { slug: "elephants-dream-2006", credit: "Blender Foundation", licenceUrl: CC("by/2.5"), sourceUrl: "https://archive.org/details/ElephantsDream" },
  { slug: "sita-sings-the-blues-2008", credit: "Nina Paley", licenceUrl: "https://creativecommons.org/publicdomain/zero/1.0/", sourceUrl: "https://archive.org/details/Sita_Sings_the_Blues" },
]

const slugOf = (f) => `${f.title}-${f.year}`.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
const urlOf = (f) => f.video ?? `https://archive.org/download/${f.item}/${encodeURIComponent(f.file)}`

async function answers(url, type) {
  for (let i = 0; i < 5; i++) {
    let wait = 2
    try {
      const r = await fetch(url, { headers: { Range: "bytes=0-99", "User-Agent": "VisionCatalogue/1.0" }, signal: AbortSignal.timeout(25_000) })
      await r.body?.cancel()
      if (r.ok) return (r.headers.get("content-type") || "").startsWith(type)
      if (r.status === 404) return false
      if (r.status === 429) wait = Math.min(Number(r.headers.get("retry-after")) || 5, 15) + 1 // busy: wait as long as it asks
    } catch { /* try again */ }
    await new Promise((done) => setTimeout(done, wait * 1000))
  }
  return false
}

/** A poster made from a still of the film, kept in public/posters. */
const madePoster = (f) => (existsSync(`public/posters/${slugOf(f)}.jpg`) ? `/posters/${slugOf(f)}.jpg` : "")

// Wikimedia turns away several requests at once, so its files are checked one by one.
let wikimedia = Promise.resolve()
const check = (url, type) => {
  if (!url) return false
  if (!url.startsWith("https://upload.wikimedia.org/")) return answers(url, type)
  return (wikimedia = wikimedia.then(() => answers(url, type)))
}

const checked = await Promise.all(FILMS.map(async (f) => {
  const [plays, ownPoster] = await Promise.all([check(urlOf(f), "video/"), check(f.poster, "image/")])
  return { ...f, plays, posterUrl: ownPoster ? f.poster : madePoster(f) }
}))
if (DRY) {
  for (const f of checked) console.log(f.plays ? "OK     " : "NO FILE", f.title, f.posterUrl ? "" : "(needs a poster)")
  process.exit(0)
}

const conn = await mongoose
  .createConnection(process.env.MONGODB_URI, { dbName: process.env.MONGODB_DB_NAME || "user-account", family: 4, serverSelectionTimeoutMS: 15_000 })
  .asPromise()
const titles = conn.db.collection("vision_titles"), assets = conn.db.collection("vision_assets")
const now = new Date()

for (const f of checked) {
  const slug = slugOf(f), key = f.item ? `archive-${f.item}` : `commons-${slug}`, live = PUBLISH && !f.askFirst && f.posterUrl
  const there = await titles.findOne({ $or: [{ slug }, ...(f.item ? [{ archiveItemId: f.item }] : [])] })
  if (there) {
    const set = {}
    if (!there.posterUrl && f.posterUrl) Object.assign(set, { posterUrl: f.posterUrl, backdropUrl: there.backdropUrl || f.posterUrl })
    if (live && f.plays && there.status === "draft") {
      const ours = await assets.findOne({ titleId: String(there._id), uploadedBy: "modern-free-seed" }, { projection: { _id: 1 } })
      if (ours) Object.assign(set, { status: "published", publishAt: now })
    }
    if (Object.keys(set).length) await titles.updateOne({ _id: there._id }, { $set: { ...set, updatedAt: now } })
    console.log(set.status ? "NOW LIVE" : set.posterUrl ? "POSTER ADDED" : "ALREADY THERE", f.title)
    continue
  }
  if (!f.plays) { console.log("SKIPPED, video didn't answer, run again:", f.title); continue }
  const titleId = new mongoose.Types.ObjectId(), durationSeconds = f.minutes * 60
  const asset = await assets.findOneAndUpdate(
    { externalId: key },
    {
      $set: { titleId: String(titleId), kind: "feature", status: "ready", errorMessage: "", signed: false, durationSeconds, uploadedBy: "modern-free-seed", demoPlaybackUrl: urlOf(f), updatedAt: now },
      $setOnInsert: { cloudflareVideoUid: null, aspectRatio: "16:9", posterTimeSeconds: 5, captions: [], createdAt: now },
    },
    { upsert: true, returnDocument: "after" },
  )
  await titles.insertOne({
    _id: titleId, slug, title: f.title, tagline: "", logoText: f.title, synopsis: f.plot, genres: f.genres, cast: f.cast ?? [], director: f.director,
    tags: ["free-to-stream", "creative-commons"], kind: "movie", releaseYear: f.year, durationSeconds, maturityRating: f.rating,
    status: live ? "published" : "draft", publishAt: live ? now : null, posterUrl: f.posterUrl, backdropUrl: f.posterUrl, mainAssetId: String(asset._id), trailerAssetId: null,
    collectionSlug: null, seasonNumber: null, episodeNumber: null, seasons: [], badge: null, previewClipUrl: "", weight: 440,
    searchTerms: [f.title.toLowerCase(), String(f.year)], licence: "cc", ...(f.item ? { archiveItemId: f.item } : {}), credit: f.credit,
    sourceUrl: f.source ?? `https://archive.org/details/${f.item}`, licenceUrl: CC(f.terms), createdAt: now, updatedAt: now,
  })
  console.log(live ? "ADDED, LIVE" : "ADDED AS DRAFT", f.title, f.posterUrl ? "" : "(needs a poster)")
}
for (const { slug, ...set } of CREDITS) {
  const r = await titles.updateOne({ slug, credit: { $in: [null, ""] } }, { $set: set })
  if (r.modifiedCount) console.log("CREDIT ADDED", slug)
}
await conn.close()
