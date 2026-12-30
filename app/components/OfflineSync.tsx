"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { offlineDecks, offlineSupported, syncOffline } from "../../lib/offline";

/**
 * In the site's layouts: quietly sends grades given offline and freshens
 * downloaded decks, and points to them when the connection drops.
 */
export default function OfflineSync() {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    if (!offlineSupported()) return;
    const sync = () => {
      if (navigator.onLine) syncOffline().catch(() => {});
    };
    const online = () => {
      setOffline(false);
      sync();
    };
    const dropped = () => offlineDecks().then((d) => setOffline(d.length > 0 && !navigator.onLine), () => {});
    const visible = () => document.visibilityState === "visible" && sync();
    sync();
    window.addEventListener("online", online);
    window.addEventListener("offline", dropped);
    document.addEventListener("visibilitychange", visible);
    return () => {
      window.removeEventListener("online", online);
      window.removeEventListener("offline", dropped);
      document.removeEventListener("visibilitychange", visible);
    };
  }, []);
  if (!offline) return null;
  return (
    <div className="fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-md items-center justify-between gap-3 rounded-lg border border-line bg-lift px-4 py-3 text-sm text-prose shadow-lg" role="status">
      You&apos;re offline.
      <Link href="/offline" className="text-accent underline">
        Study downloaded decks
      </Link>
    </div>
  );
}
