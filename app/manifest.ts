import type { MetadataRoute } from "next"

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "WorldStreet Vision",
    short_name: "Vision",
    description:
      "Watch films, unlock new releases, and host watch parties with friends.",
    start_url: "/",
    display: "standalone",
    background_color: "#171613",
    theme_color: "#facc15",
    icons: [
      {
        src: "/worldstreet-logo/WorldStreet1x.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/worldstreet-logo/WorldStreet-logo.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  }
}
