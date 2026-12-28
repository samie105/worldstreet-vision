import { resolveVisionAppUrl } from "@/lib/site"

/**
 * Centralised environment access. Throws early on the server if required
 * variables are missing so we never ship a half-configured deploy.
 */
function required(name: string): string {
  const value = process.env[name]
  if (!value || value.trim() === "") {
    throw new Error(`Missing required env var: ${name}`)
  }
  return value
}

function optional(name: string): string | undefined {
  const value = process.env[name]
  return value && value.trim() !== "" ? value : undefined
}

export const env = {
  isProduction: process.env.NODE_ENV === "production",
  appUrl: resolveVisionAppUrl(),
  adminEmails: (optional("ADMIN_EMAILS") ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean),
  mongo: {
    get uri() {
      return required("MONGODB_URI")
    },
    dbName: optional("MONGODB_DB_NAME") ?? "user-account",
  },
  cloudflare: {
    get accountId() {
      return required("CLOUDFLARE_ACCOUNT_ID")
    },
    get apiToken() {
      return required("CLOUDFLARE_API_TOKEN")
    },
    streamWebhookSecret: optional("CLOUDFLARE_STREAM_WEBHOOK_SECRET"),
    streamSigningKeyId: optional("CLOUDFLARE_STREAM_SIGNING_KEY_ID"),
    streamSigningPrivateKey: optional("CLOUDFLARE_STREAM_SIGNING_PRIVATE_KEY"),
    streamDeliveryHost: optional("CLOUDFLARE_STREAM_DELIVERY_HOST") ?? "videodelivery.net",
  },
  /**
   * Mux Video. New uploads go to Mux while VIDEO_UPLOAD_PROVIDER is "mux"
   * (the default); assets already on Cloudflare keep playing from there.
   */
  mux: {
    get tokenId() {
      return required("MUX_TOKEN_ID")
    },
    get tokenSecret() {
      return required("MUX_TOKEN_SECRET")
    },
    webhookSecret: optional("MUX_WEBHOOK_SECRET"),
    signingKeyId: optional("MUX_SIGNING_KEY_ID"),
    signingPrivateKey: optional("MUX_SIGNING_PRIVATE_KEY"),
    configured: Boolean(optional("MUX_TOKEN_ID") && optional("MUX_TOKEN_SECRET")),
  },
  video: {
    /** Where new uploads go: "mux" (default) or "cloudflare". */
    uploadProvider: (optional("VIDEO_UPLOAD_PROVIDER") ?? "mux") === "cloudflare" ? ("cloudflare" as const) : ("mux" as const),
  },
  /**
   * Central WorldStreet wallet (server-to-server). Optional so the app boots
   * without it; lib/payments/wallet.ts falls back to a dev wallet outside
   * production and refuses to charge in production when unset.
   */
  wallet: {
    apiUrl: (optional("WALLET_API_URL") ?? "").replace(/\/+$/, ""),
    serviceToken: optional("WALLET_SERVICE_TOKEN"),
    /**
     * Path for crediting an earner. UNCONFIRMED — livestream gifts already
     * credit streamers; set this to that endpoint once the wallet team shares
     * it. `{userId}` is replaced with the Clerk id.
     */
    creditPath: optional("WALLET_CREDIT_PATH") ?? "/v1/wallet/{userId}/credits",
  },
  /** Public naira rate (GET /v1/fx), shared with WorldStreet Prediction. */
  predictionApiUrl: (optional("PREDICTION_API_URL") ?? "https://prediction-api.worldstreetgold.com").replace(/\/+$/, ""),
  ably: {
    get apiKey() {
      return required("ABLY_API_KEY")
    },
    clientName: optional("NEXT_PUBLIC_ABLY_CLIENT_NAME") ?? "worldstreet-vision",
  },
  tmdb: {
    get apiKey() {
      return required("TMDB_API_KEY")
    },
    /** Enrichment is optional — features degrade gracefully when the key is absent. */
    get isConfigured() {
      return Boolean(optional("TMDB_API_KEY"))
    },
  },
  omdb: {
    get apiKey() {
      return required("OMDB_API_KEY")
    },
    /** Second metadata provider — either key (or neither) is a valid deploy. */
    get isConfigured() {
      return Boolean(optional("OMDB_API_KEY"))
    },
  },
}
