import { redirect } from "next/navigation";
import type { FeatureId } from "./features";
import { getSettings, type Settings } from "./settings";

/** For a page: sends you to Settings → Features when its feature is switched off. Returns the settings. */
export async function gate(...ids: FeatureId[]): Promise<Settings> {
  const settings = await getSettings();
  const off = ids.find((id) => !settings.features[id]);
  if (off) redirect(`/settings?off=${off}`);
  return settings;
}
