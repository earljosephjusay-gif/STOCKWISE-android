import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "STOCKWISE",
    short_name: "STOCKWISE",
    description: "Smarter Stock. Better Decisions.",
    start_url: "/",
    display: "standalone",
    background_color: "#f1f5f9",
    theme_color: "#047857",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
