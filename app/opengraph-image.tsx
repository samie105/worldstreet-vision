// Shared WorldStreet OG image (8 Dec 2026, _notes/audit-2026-12-08/og-template.tsx). Only PLATFORM changes.
import { ImageResponse } from "next/og"
import { readFile } from "node:fs/promises"
import { join } from "node:path"

const PLATFORM = {
  name: "Vsion", // the name on the platform switcher
  tagline: "Originals and exclusives, streaming now.", // one line, 6 words or fewer, what the user gets
  color: "#E20055", // the DS platform colour for data-platform="vsion" (--color-platform-vsion)
  host: "vision.worldstreetgold.com", // production host, never the staging one
  logo: "app/icon.svg", // the Vsion logo (same file as the favicon)
}

export const alt = `${PLATFORM.name}: ${PLATFORM.tagline}`
export const size = { width: 1200, height: 630 }
export const contentType = "image/png"

export default async function Image() {
  const file = await readFile(join(process.cwd(), PLATFORM.logo))
  const mime = PLATFORM.logo.endsWith(".svg") ? "image/svg+xml" : "image/png"
  const logo = `data:${mime};base64,${file.toString("base64")}`
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between",
          padding: 72, color: "#fff", backgroundColor: "#0B0B0C",
          backgroundImage: `radial-gradient(900px 600px at 100% 0%, ${PLATFORM.color}55, transparent 60%), radial-gradient(700px 500px at 0% 100%, ${PLATFORM.color}22, transparent 60%)`,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logo} width={88} height={88} alt="" style={{ objectFit: "contain" }} />
          <div style={{ fontSize: 44, fontWeight: 700, letterSpacing: -1 }}>{PLATFORM.name}</div>
        </div>
        <div style={{ display: "flex", fontSize: 84, fontWeight: 800, lineHeight: 1.05, letterSpacing: -3, maxWidth: 980 }}>
          {PLATFORM.tagline}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 28, color: "#ffffffb3" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <div style={{ width: 14, height: 14, borderRadius: 99, backgroundColor: PLATFORM.color }} />
            <div>Part of WorldStreet</div>
          </div>
          <div>{PLATFORM.host}</div>
        </div>
      </div>
    ),
    size,
  )
}
