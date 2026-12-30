import type { Metadata } from "next";
import { headers } from "next/headers";
import { calendarToken, notifyToken } from "../../../lib/auth";
import { getSettings } from "../../../lib/settings";
import SettingsClient from "./SettingsClient";

export const metadata: Metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ off?: string; cleared?: string; restored?: string }> }) {
  const { off, cleared, restored } = await searchParams;
  const settings = await getSettings();
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "study.jascui.com";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const origin = `${proto}://${host}`;
  return (
    <SettingsClient
      settings={settings}
      off={off ?? ""}
      cleared={!!cleared}
      restored={!!restored}
      feedUrl={`${origin}/api/calendar.ics?token=${calendarToken()}`}
      notifyUrl={`${origin}/api/notify?token=${notifyToken()}`}
    />
  );
}
