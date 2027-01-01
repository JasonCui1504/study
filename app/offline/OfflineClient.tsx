"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { downloadDeck, matchSuspended, OFFLINE_EVENT, offlineDecks, offlineSupported, overview, pendingCount, removeDeck, SignedOut, syncOffline, type OfflineDeck, type ServerDeck } from "../../lib/offline";
import { btnCls, errMsg, ghostCls, labelCls, panelCls, quietBtnCls } from "../ui";
import OfflineReview from "./OfflineReview";

const SYNC_DELAY_MS = 4000;

/** On an iPhone, Safari and the home-screen app keep separate storage. */
const inIosSafari = () => /iPhone|iPad|iPod/.test(navigator.userAgent) && (navigator as { standalone?: boolean }).standalone !== true;

export default function OfflineClient() {
  const [mine, setMine] = useState<OfflineDeck[] | null>(null);
  const [server, setServer] = useState<ServerDeck[] | null>(null);
  const [pending, setPending] = useState(0);
  const [online, setOnline] = useState(true);
  const [signedOut, setSignedOut] = useState(false);
  const [supported, setSupported] = useState(true);
  const [ios, setIos] = useState(false);
  const [busy, setBusy] = useState<{ id: number; text: string } | null>(null);
  const [error, setError] = useState("");
  const [study, setStudy] = useState<{ deck: string; name: string } | null>(null);

  const readDevice = useCallback(async () => {
    const [d, p] = await Promise.all([offlineDecks(), pendingCount()]);
    setMine(d);
    setPending(p);
  }, []);

  const connect = useCallback(async (force = false) => {
    try {
      await syncOffline(force);
      const { decks } = await overview();
      setServer(decks);
      await matchSuspended(new Map(decks.map((d) => [d.id, !!d.suspended])));
      setOnline(true);
      setSignedOut(false);
    } catch (err) {
      if (err instanceof SignedOut) setSignedOut(true);
      // fetch() rejects with a TypeError when the network is unreachable.
      else if (err instanceof TypeError || !navigator.onLine) setOnline(false);
      else setError(errMsg(err));
    }
  }, []);

  useEffect(() => {
    if (!offlineSupported()) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- browser-only check once mounted
      setSupported(false);
      return;
    }
    setIos(inIosSafari());
    let timer: ReturnType<typeof setTimeout> | undefined;
    const fail = (err: unknown) => setError(errMsg(err));
    readDevice().catch(fail);
    void connect();
    const onChange = () => {
      readDevice().catch(fail);
      // Send new grades shortly after they're given, if there's a connection.
      clearTimeout(timer);
      timer = setTimeout(async () => {
        if (navigator.onLine && (await pendingCount())) void connect();
      }, SYNC_DELAY_MS);
    };
    const onOnline = () => void connect();
    const onOffline = () => setOnline(false);
    window.addEventListener(OFFLINE_EVENT, onChange);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      clearTimeout(timer);
      window.removeEventListener(OFFLINE_EVENT, onChange);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [readDevice, connect]);

  async function act(id: number, text: string, fn: () => Promise<unknown>) {
    setBusy({ id, text });
    setError("");
    try {
      await fn();
    } catch (err) {
      setError(err instanceof TypeError ? "The connection dropped. Try again when you're online." : errMsg(err));
      if (err instanceof SignedOut) setSignedOut(true);
    } finally {
      setBusy(null);
    }
  }
  const download = (d: { id: number }) => act(d.id, "Downloading…", () => downloadDeck(d.id, (done, total) => total && setBusy({ id: d.id, text: `Images ${done} / ${total}` })));

  if (!supported) return <p className="py-16 text-center text-sm text-faint">This browser can&apos;t keep decks for offline use. Private windows often can&apos;t; try a normal one.</p>;
  if (study) return <OfflineReview deck={study.deck} name={study.name} onExit={() => setStudy(null)} />;

  const rest = server?.filter((d) => !mine?.some((m) => m.id === d.id)) ?? [];
  const connected = online && !signedOut;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-xl font-medium text-prose">Offline decks</h1>
        {connected && (
          <>
            <Link href="/m" className={`${ghostCls} py-2`}>
              Phone view
            </Link>
            <Link href="/decks" className={`${ghostCls} py-2`}>
              Full site
            </Link>
          </>
        )}
      </div>

      <div className={`${panelCls} flex flex-wrap items-center gap-3 text-sm`}>
        <p className="mr-auto text-subtle" role="status">
          {signedOut ? "You're signed out." : online ? "● Online." : "○ Offline."}{" "}
          {pending > 0 ? `${pending} ${pending === 1 ? "review is" : "reviews are"} saved here, waiting to sync.` : mine?.length ? "All your reviews are synced." : ""}
        </p>
        {signedOut ? (
          <Link href="/login?next=/offline" className={quietBtnCls}>
            Sign in
          </Link>
        ) : (
          <button onClick={() => act(0, "Syncing…", () => connect(true))} disabled={!!busy} className={quietBtnCls}>
            {busy?.id === 0 ? busy.text : online ? "Sync now" : "Try again"}
          </button>
        )}
      </div>
      {error && <p className="text-sm text-red-400">{error}</p>}

      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className={labelCls}>On this device</h2>
          {(mine?.filter((d) => !d.suspended).length ?? 0) > 1 && (
            <button onClick={() => setStudy({ deck: "", name: "All downloaded decks" })} className={btnCls}>
              Study all
            </button>
          )}
        </div>
        {mine?.length === 0 && <p className="text-sm text-faint">Nothing downloaded yet.{connected && " Pick a deck below to study it without internet."}</p>}
        <ul className="space-y-2">
          {mine?.map((d) => (
            <li key={d.id} className={`${panelCls} flex flex-wrap items-center gap-3`}>
              <div className="min-w-0 flex-1 basis-48">
                <p className="text-sm text-prose [overflow-wrap:anywhere]">{d.name}</p>
                <p className="text-xs text-faint">
                  {d.cards.toLocaleString()} cards{d.images > 0 && ` · ${d.images.toLocaleString()} images`}
                  {d.missing > 0 && ` (${d.missing} missing)`}
                </p>
              </div>
              <button onClick={() => act(d.id, "Removing…", () => removeDeck(d.id))} disabled={!!busy} className={quietBtnCls} aria-label={`Remove ${d.name} from this device`}>
                {busy?.id === d.id ? busy.text : "Remove"}
              </button>
              {d.suspended ? (
                <span className="px-3 text-sm text-faint">Suspended</span>
              ) : (
                <button onClick={() => setStudy({ deck: String(d.id), name: d.name })} className={btnCls} aria-label={`Study ${d.name}`}>
                  Study
                </button>
              )}
            </li>
          ))}
        </ul>
        {(mine?.length ?? 0) > 0 && <p className="text-xs text-faint">Remove only deletes this device&apos;s copy. The deck and your progress stay on the site.</p>}
      </section>

      {connected && rest.length > 0 && (
        <section className="space-y-2">
          <h2 className={labelCls}>Available to download</h2>
          {ios && (
            <p className="text-sm text-subtle">
              On an iPhone, Safari and the Home Screen app keep separate downloads. Add the site to your Home Screen (Share → Add to Home Screen) and download from there.
            </p>
          )}
          <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
            {rest.map((d) => (
              <li key={d.id} className="flex items-center gap-3 px-4 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-prose [overflow-wrap:anywhere]">{d.name}</p>
                  <p className="text-xs text-faint">{d.total.toLocaleString()} cards{!!d.suspended && " · suspended"}</p>
                </div>
                <button onClick={() => download(d)} disabled={!!busy} className={`${quietBtnCls} shrink-0`} aria-label={`Download ${d.name}`}>
                  {busy?.id === d.id ? busy.text : "↓ Download"}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
