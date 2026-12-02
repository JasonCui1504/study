"use client";

import { createContext, useContext } from "react";
import { DEFAULT_FEATURES, type Features } from "../../lib/features";

// The settings client components need everywhere (which features are on,
// the focus-timer cycle, resource links), provided once by the app layout.

export type AppConfig = {
  features: Features;
  focus: { work: number; rest: number };
  links: { label: string; url: string }[];
};

const Ctx = createContext<AppConfig>({ features: DEFAULT_FEATURES, focus: { work: 50, rest: 10 }, links: [] });

export function AppConfigProvider({ value, children }: { value: AppConfig; children: React.ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useAppConfig = () => useContext(Ctx);
export const useFeatures = () => useContext(Ctx).features;
