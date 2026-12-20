/**
 * Check that the WorldStreet wallet accepts Vision's service token.
 * Read-only: it asks for one balance and moves no money.
 *
 *   npm run wallet:check                      (token from the shell or .env.local)
 *   npm run wallet:check -- --user user_2abc  (also show that user's USD balance)
 *
 * The token itself is never printed.
 */
import path from "node:path"
import { fileURLToPath } from "node:url"
import dotenv from "dotenv"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.resolve(__dirname, "../.env.local"), quiet: true })

const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`)
  return i > -1 ? process.argv[i + 1] : undefined
}

const apiUrl = (process.env.WALLET_API_URL || "https://wallet-api.worldstreetgold.com").replace(/\/+$/, "")
const token = process.env.WALLET_SERVICE_TOKEN
if (!token) {
  console.error("WALLET_SERVICE_TOKEN is not set (shell env or .env.local).")
  process.exit(1)
}

const userId = arg("user") || "vision-token-check"
let status
let body
try {
  const res = await fetch(`${apiUrl}/v1/wallet/${encodeURIComponent(userId)}/balances`, {
    headers: { "X-Wallet-Service-Token": token },
    signal: AbortSignal.timeout(15_000),
  })
  status = res.status
  body = await res.json().catch(() => null)
} catch (error) {
  console.error(`Couldn't reach ${apiUrl}: ${error.message}`)
  process.exit(1)
}

console.log(`Wallet: ${apiUrl}`)
console.log(`Answer: HTTP ${status}${body?.code ? ` · ${body.code}` : ""}${body?.error ? ` · ${body.error}` : ""}`)

if (status === 401 || status === 403) {
  console.log("✗ The wallet rejected the token. Check the vision:<token> entry in WALLET_SERVICE_TOKENS and that the wallet was redeployed.")
  process.exit(1)
}
if (body?.ok === true) {
  const usd = body.balances?.USD
  console.log("✓ Token accepted.")
  if (arg("user") && usd) console.log(`  ${userId}: $${(usd.availableMinor / 100).toFixed(2)} available, $${(usd.lockedMinor / 100).toFixed(2)} on hold`)
  process.exit(0)
}
if (status >= 400 && status < 500) {
  console.log("✓ Token accepted (the wallet got past auth and only refused the test user id).")
  process.exit(0)
}
console.log("? The wallet answered with a server error. Try again, or check the wallet service logs.")
process.exit(1)
