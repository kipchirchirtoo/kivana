import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "KIVANA CARE",
    short_name: "Kivana",
    description: "Kenyan-made skincare and body care.",
    start_url: "/",
    display: "standalone",
    background_color: "#fbf8fc",
    theme_color: "#fbf8fc",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
