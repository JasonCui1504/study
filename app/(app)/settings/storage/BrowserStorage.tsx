"use client";

import { useEffect, useState } from "react";
import { panelCls } from "../../../ui";

/** What this site keeps on the device being used. */
export default function BrowserStorage() {
  const [text, setText] = useState("Checking…");
  useEffect(() => {
    let live = true;
    const show = (t: string) => live && setText(t);
    const check = navigator.storage?.estimate?.() ?? Promise.reject(new Error("unsupported"));
    check.then(
      (e) => show(`${((e.usage ?? 0) / 1e6).toFixed(1)} MB saved by this site in this browser, not counting its ordinary page cache.`),
      () => show("This browser doesn't say how much is saved.")
    );
    return () => {
      live = false;
    };
  }, []);
  return (
    <section className={`${panelCls} space-y-2`}>
      <h2 className="text-sm font-medium text-prose">On this device</h2>
      <p className="text-sm text-subtle">{text}</p>
      <p className="text-sm text-faint">Your cards and progress live in the online database, so the site needs a connection to work.</p>
    </section>
  );
}
