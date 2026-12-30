import type { Metadata, Viewport } from "next";
import ImageZoom from "../components/ImageZoom";

// Outside the signed-in layout and fully static: the service worker keeps a copy
// that opens without a connection. It contains no study data; that is read from
// this device by the page.

export const metadata: Metadata = { title: "Offline decks", manifest: "/m/manifest.webmanifest" };
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#0d1110" };

export default function OfflineLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 pt-[max(1rem,env(safe-area-inset-top))] pr-[max(1rem,env(safe-area-inset-right))] pb-[max(1.5rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))]">
      {children}
      <ImageZoom />
    </main>
  );
}
