import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "My Daily Notes",
    short_name: "Daily Notes",
    description: "Notes, money and tasks — just for me.",
    start_url: "/",
    display: "standalone",
    background_color: "#07071a",
    theme_color: "#07071a",
    orientation: "portrait",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
