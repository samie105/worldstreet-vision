import type { MetadataRoute } from "next"

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Vsion",
    short_name: "Vsion",
    description: "Stream WorldStreet originals and exclusives, and host watch parties.",
    start_url: "/",
    display: "standalone",
    background_color: "#171613",
    // The DS platform colour for data-platform="vsion".
    theme_color: "#E20055",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  }
}
