import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Tome",
    short_name: "Tome",
    description: "Every book you've ever lived: a quiet private library.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#17120d",
    theme_color: "#17120d",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
