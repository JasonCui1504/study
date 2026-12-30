import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { STUDY_COOKIE, verifySessionToken } from "../../lib/auth";
import ImageZoom from "../components/ImageZoom";
import OfflineSync from "../components/OfflineSync";
import { gate } from "../../lib/gate";

// The phone flashcard view: no site header or footer, sized to the screen
// (including the notch and home indicator), with its own home-screen manifest
// so "Add to Home Screen" from here opens straight into review.

export const metadata: Metadata = {
  title: "Flashcards",
  manifest: "/m/manifest.webmanifest",
  appleWebApp: { capable: true, title: "MCAT Cards", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0d1110",
};

export default async function PhoneLayout({ children }: { children: React.ReactNode }) {
  const store = await cookies();
  if (!verifySessionToken(store.get(STUDY_COOKIE)?.value)) redirect("/login?next=/m");
  await gate("flashcards", "phone");
  return (
    <div className="phone-shell">
      {children}
      <OfflineSync />
      <ImageZoom />
    </div>
  );
}
