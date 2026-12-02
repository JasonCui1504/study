// Home-screen manifest for the phone flashcard view (app/m).
export function GET() {
  return Response.json(
    {
      id: "/m",
      name: "MCAT Flashcards",
      short_name: "MCAT Cards",
      description: "Review your MCAT flashcards.",
      start_url: "/m",
      scope: "/",
      display: "standalone",
      orientation: "portrait",
      background_color: "#0d1110",
      theme_color: "#0d1110",
      icons: [
        { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
        { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
        { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
    },
    { headers: { "Content-Type": "application/manifest+json" } }
  );
}
