import type { MetadataRoute } from "next";

/** Lets phones install RABONA to the home screen, where it opens full-screen like an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "RABONA · The rare-answer football quiz",
    short_name: "RABONA",
    description: "Seven football questions a day. Only the rarest correct answers win.",
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#120e2e",
    theme_color: "#0d0a24",
    categories: ["games", "sports", "trivia"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
