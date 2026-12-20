/**
 * Generate Vision's service token for the central WorldStreet wallet.
 *
 *   npm run wallet:token
 *   npm run wallet:token -- --name vision-staging
 *
 * The token lets Vision charge and credit ANY user's wallet, so it lives only
 * in server settings: never in NEXT_PUBLIC_* vars, the repo, or chat.
 *
 * It prints the two values to set (same process as worldstreet-prediction's
 * docs/deployment.md, step 3). Nothing is written to disk.
 */
import { randomBytes } from "node:crypto"

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`)
  return i > -1 ? process.argv[i + 1] : fallback
}

// The name is what the wallet stamps on every charge and hold, and it scopes
// refunds and captures to this platform.
const name = arg("name", "vision")
if (!/^[a-z][a-z0-9-]{1,31}$/.test(name)) {
  console.error("--name must be lowercase letters, digits or dashes, e.g. vision")
  process.exit(1)
}

const token = randomBytes(32).toString("hex")

console.log(`
Vision wallet service token (${name})
──────────────────────────────────────────────────────────────────

1. Wallet service (its Coolify env). Append this entry to the existing
   comma-separated WALLET_SERVICE_TOKENS list, then redeploy the wallet:

   ${name}:${token}

   e.g. WALLET_SERVICE_TOKENS=xstream:…,academy:…,shop:…,prediction:…,${name}:${token}

2. Vision (its server env, NOT a NEXT_PUBLIC_ var), then redeploy Vision:

   WALLET_API_URL=https://wallet-api.worldstreetgold.com
   WALLET_SERVICE_TOKEN=${token}

3. Check: Admin → Settings in Vision should say the live wallet is connected,
   and a signed-in user's balance should show on a paid film's Pay button.

Keep this token secret. Anyone holding it can move money in any wallet.
To rotate: run this again, swap both values, redeploy both services.
`)
