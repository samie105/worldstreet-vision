// Checks every part of Vision. Changes nothing and never prints a key.
// Run from the app folder: node scripts/check-all.cjs
require("@next/env").loadEnvConfig(process.cwd(), false, { info() {}, error() {} })
const crypto = require("crypto"), E = process.env, SITE = E.CHECK_SITE || "https://vision.worldstreetgold.com"
const out = {}, add = (g, s, n, x) => (out[g] ||= []).push([s, n, x])
const ok = (g, n, x) => add(g, "OK  ", n, x), bad = (g, n, x) => add(g, "FAIL", n, x), warn = (g, n, x) => add(g, "WARN", n, x)
const get = (u, o = {}) => fetch(u, { redirect: "manual", signal: AbortSignal.timeout(15000), ...o })
const wait = (p, what) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error("no answer: " + what)), 12000))])
const why = (e) => e.codeName || (e.code && "code " + e.code) || (e.name === "TimeoutError" ? "no answer in 15s" : e.message === "fetch failed" ? "could not connect" : e.message.slice(0, 80))
const run = (g, f) => f().catch((e) => bad(g, g + " check stopped", why(e)))

async function settings() {
  const g = "Settings", miss = ["MONGODB_URI", "CLERK_SECRET_KEY", "ABLY_API_KEY", "MUX_TOKEN_ID", "MUX_TOKEN_SECRET", "MUX_SIGNING_KEY_ID", "MUX_SIGNING_PRIVATE_KEY", "WALLET_API_URL", "WALLET_SERVICE_TOKEN", "ADMIN_EMAILS"].filter((k) => !(E[k] || "").trim())
  miss.length ? bad(g, "Settings missing", miss.join(", ")) : ok(g, "All main settings filled in")
  ok(g, "Admins listed", (E.ADMIN_EMAILS || "").split(",").filter((s) => s.trim()).length)
  if (!E.MUX_WEBHOOK_SECRET) warn(g, "MUX_WEBHOOK_SECRET is empty", "a new upload only turns ready while its page is open")
}
async function login() {
  const r = await get("https://api.clerk.com/v1/users/count", { headers: { Authorization: "Bearer " + E.CLERK_SECRET_KEY } })
  r.ok ? ok("Sign-in", "Clerk key works") : bad("Sign-in", "Clerk key refused", r.status)
}
async function database() {
  const g = "Database", m = require("mongoose")
  const c = await m.createConnection(E.MONGODB_URI, { dbName: E.MONGODB_DB_NAME || "user-account", family: 4, serverSelectionTimeoutMS: 10000 }).asPromise(), col = (n) => c.db.collection("vision_" + n)
  const live = await col("titles").countDocuments({ status: "published" }); live ? ok(g, "Login and reading", live + " published films") : bad(g, "No published films")
  const roles = (await c.db.command({ connectionStatus: 1, showPrivileges: true })).authInfo.authenticatedUserPrivileges
  roles.some((p) => p.actions.includes("insert") && p.actions.includes("update")) ? ok(g, "Allowed to save changes") : bad(g, "Login is read-only")
  const s = (await col("settings").findOne({ key: "global" })) || {}
  ok(g, "Marketplace rules", `fee ${s.commissionPct ?? 30}%, ad earnings at ${s.monetiseThreshold ?? 500} followers and views, backup rate N${s.ngnPerUsd ?? 1500}`)
  const stuck = await col("assets").countDocuments({ muxUploadId: { $nin: [null, ""] }, status: { $nin: ["ready", "failed", "errored", "error"] }, createdAt: { $lt: new Date(Date.now() - 36e5) } })
  if (stuck) warn(g, "Uploads not ready after an hour", stuck)
  const titles = await col("titles").find({ status: "published" }, { projection: { title: 1, mainAssetId: 1 } }).toArray(), name = new Map(titles.map((t) => [String(t.mainAssetId), t.title])), free = new Map()
  for (const a of await col("assets").find({ demoPlaybackUrl: { $nin: [null, ""] } }).toArray()) if (name.has(String(a._id))) free.set(a.demoPlaybackUrl, [...(free.get(a.demoPlaybackUrl) || []), name.get(String(a._id))])
  const mux = await col("assets").findOne({ status: "ready", muxPlaybackId: { $nin: [null, ""] } }, { sort: { _id: -1 } })
  await c.close(); return { free: [...free], mux }
}
async function video({ free, mux }) {
  const g = "Video", basic = Buffer.from(E.MUX_TOKEN_ID + ":" + E.MUX_TOKEN_SECRET).toString("base64")
  const r = await get("https://api.mux.com/video/v1/assets?limit=1", { headers: { Authorization: "Basic " + basic } }); r.ok ? ok(g, "Mux key works") : bad(g, "Mux key refused", r.status)
  const b = (o) => Buffer.from(o).toString("base64url"), k = E.MUX_SIGNING_PRIVATE_KEY || "", kid = E.MUX_SIGNING_KEY_ID
  const head = b(JSON.stringify({ alg: "RS256", typ: "JWT", kid })) + "." + b(JSON.stringify({ sub: mux ? mux.muxPlaybackId : "check", aud: "v", exp: Math.floor(Date.now() / 1000) + 300, kid }))
  let token = ""; try { token = head + "." + crypto.createSign("RSA-SHA256").update(head).sign(k.includes("BEGIN") ? k : Buffer.from(k, "base64").toString()).toString("base64url") } catch { bad(g, "Mux playback key is not readable") }
  if (token && mux) { const p = await get(`https://stream.mux.com/${mux.muxPlaybackId}.m3u8${mux.signed === false ? "" : "?token=" + token}`); p.ok ? ok(g, "An uploaded film plays") : bad(g, "Uploaded film won't play", p.status) } else if (token) warn(g, "No uploaded film to play yet", "playback key is readable")
  const dead = []; let i = 0, slow = 0
  await Promise.all(Array.from({ length: 6 }, async () => { while (i < free.length) { const [u, films] = free[i++]; try { const p = await get(u, { redirect: "follow", headers: { Range: "bytes=0-99" } }); if (p.body) p.body.cancel(); if ([404, 410, 403].includes(p.status)) dead.push(...films); else if (!p.ok) slow++ } catch { slow++ } } }))
  dead.length ? bad(g, "Free films with a dead video link", dead.length + ": " + dead.join(", ")) : free.length && ok(g, "Free film links work", free.length + " checked")
  if (slow) warn(g, "Free film links that didn't answer, try again", slow)
}
async function wallet() {
  const g = "Wallet"; if (!E.WALLET_API_URL || !E.WALLET_SERVICE_TOKEN) return bad(g, "Wallet is not set up")
  const r = await get(`${E.WALLET_API_URL.replace(/\/+$/, "")}/v1/wallet/vision-token-check/balances`, { headers: { "X-Wallet-Service-Token": E.WALLET_SERVICE_TOKEN } }), j = await r.json().catch(() => null)
  if ([401, 403].includes(r.status)) bad(g, "Wallet token refused", r.status)
  else (j && r.status < 500) ? ok(g, "Wallet accepts Vision's token") : bad(g, "Wallet had an error", r.status)
}
async function together() {
  const g = "Watch Together"; let http, createClient
  try { http = require("@ably/pubsub-server").createHttpClient({ key: E.ABLY_API_KEY, logLevel: 0 }); createClient = require("@ably/pubsub-device").createClient } catch (e) { return bad(g, e.code === "MODULE_NOT_FOUND" ? "Old version running, redeploy 86629ee" : "Ably key is not in the right format") }
  const room = "vision:watch-party:CHECK" + Date.now().toString(36), open = []
  const join = (id) => wait(new Promise((yes, no) => { const c = createClient({ clientId: id, logLevel: 0, authCallback: (_, cb) => http.auth.createTokenRequest({ clientId: id, capability: { [room]: ["subscribe", "publish", "presence", "history"] }, ttl: 6e5 }).then((t) => cb(null, t), (e) => cb(e.message, null)) }); open.push(c); c.connection.on("connected", () => yes(c)); c.connection.on((s) => { const r = s.reason; if (r && (s.current === "failed" || r.statusCode < 500)) no(new Error("Ably refused the key, code " + ((r.cause && r.cause.code) || r.code))) }) }), "Ably")
  try {
    const [a, b] = (await Promise.all([join("vision-check-host"), join("vision-check-guest")])).map((c) => c.channels.get(room)); ok(g, "Two people connect")
    const hear = (c, n) => new Promise((r) => c.subscribe(n, (m) => r(m.data))), chat = hear(b, "comment"), reply = hear(a, "reply"), play = hear(b, "playback"); await Promise.all([a.attach(), b.attach()])
    await a.publish("comment", "hi"); await wait(chat, "chat"); await b.publish("reply", "hello"); await wait(reply, "reply"); ok(g, "Chat works both ways")
    await a.publish("playback", { positionSeconds: 42 }); await wait(play, "sync"); ok(g, "Playback sync works")
    try { await wait(Promise.all([a.presence.enter(), b.presence.enter()]), "presence"); ok(g, "Who's in the room works", (await a.presence.get()).length + " people") } catch (e) { bad(g, "Who's in the room is off", e.code === 40160 ? "tick Presence on the key in Ably" : why(e)) }
  } catch (e) { bad(g, "Watch Together stopped", why(e)) } finally { open.forEach((c) => c.close()) }
}
async function site() {
  const g = "Live site", home = await get(SITE + "/"), html = await home.text(); home.ok ? ok(g, "Homepage opens") : bad(g, "Homepage", home.status)
  const js = (html.match(/\/_next\/static\/[^"'\\ ]+\.(?:js|css)/g) || []).slice(0, 12), got = await Promise.all([...new Set(js)].map((u) => get(SITE + u).then((r) => r.ok, () => false)))
  got.length && got.every(Boolean) ? ok(g, "Page files load") : bad(g, "Page files failing", got.filter((x) => !x).length + " of " + got.length)
  ;(await get(SITE + "/api/images/00000000-0000-4000-8000-000000000000")).status === 404 ? ok(g, "Image uploads version is live") : bad(g, "Old version is live, redeploy")
  for (const p of ["/browse", "/studio", "/studio/channel", "/rentals", "/admin/settings"]) { const r = await get(SITE + p), to = r.headers.get("location") || ""; r.status < 400 && /worldstreetgold\.com\/login/.test(to) && !/localhost/.test(to) ? ok(g, p + " asks visitors to sign in") : bad(g, p, r.status + (/localhost/.test(to) ? " points to localhost" : "")) }
  const locked = await Promise.all([get(SITE + "/api/watch-party/token", { method: "POST" }), get(SITE + "/api/playback/check"), get(SITE + "/api/mux/webhook", { method: "POST", body: "{}" })]); locked.every((r) => r.status === 401) ? ok(g, "Private links refuse strangers") : bad(g, "Private links", locked.map((r) => r.status).join(", "))
}
async function naira() {
  const r = await get((E.PREDICTION_API_URL || "https://prediction-api.worldstreetgold.com").replace(/\/+$/, "") + "/v1/fx").catch(() => ({})); r.ok ? ok("Naira rate", "Shared rate from Prediction works") : warn("Naira rate", "Prediction isn't sharing its rate yet", "Vision uses its backup rate")
}
;(async () => {
  let d = { free: [] }; const db = run("Database", async () => { d = await database() })
  await Promise.all([run("Settings", settings), run("Sign-in", login), db.then(() => run("Video", () => video(d))), run("Wallet", wallet), run("Watch Together", together), run("Live site", site), run("Naira rate", naira)])
  const all = Object.values(out).flat()
  for (const g of ["Settings", "Sign-in", "Database", "Video", "Wallet", "Watch Together", "Live site", "Naira rate"]) { console.log("\n" + g); for (const [s, n, x] of out[g] || []) console.log("  " + s + "  " + n + (x === undefined ? "" : " - " + x)) }
  const n = (s) => all.filter((r) => r[0] === s).length; console.log(`\n${n("OK  ")} OK, ${n("WARN")} warnings, ${n("FAIL")} failed`); process.exit(n("FAIL") ? 1 : 0)
})()
