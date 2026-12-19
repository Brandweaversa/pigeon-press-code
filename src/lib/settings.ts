import { db } from "@/lib/db";

export {
  SETTING_KEYS,
  DEFAULT_SETTINGS,
  type SettingsKey,
} from "@/lib/settingsClient";

import { DEFAULT_SETTINGS, SETTING_KEYS, type SettingsKey } from "@/lib/settingsClient";

// Settings only change when an admin saves, yet they are read on every page
// render (layout + metadata), every feed/catalogue request and every manifest
// fetch. A short-lived in-process copy removes those roundtrips while keeping
// admin edits near-instant (the settings PUT drops the cache on success). On
// multi-instance deployments staleness is bounded by the TTL either way.
const TTL_MS = 30_000;

let cached: { value: Record<SettingsKey, string>; at: number } | null = null;
let inflight: Promise<Record<SettingsKey, string>> | null = null;

export async function getSettings(): Promise<Record<SettingsKey, string>> {
  if (cached && Date.now() - cached.at < TTL_MS) return cached.value;
  // Collapse concurrent callers (layout + metadata + parallel requests) into
  // a single database read.
  inflight ??= db.setting
    .findMany()
    .then((rows) => {
      const merged = { ...DEFAULT_SETTINGS } as Record<string, string>;
      for (const r of rows) {
        if (SETTING_KEYS.includes(r.key as SettingsKey)) {
          merged[r.key] =
            r.key === "app_name" && r.value === "Pigeon Press" ? DEFAULT_SETTINGS.app_name : r.value;
        }
      }
      const value = merged as Record<SettingsKey, string>;
      cached = { value, at: Date.now() };
      return value;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

/** Drop the cached copy so the very next read sees fresh values. */
export function invalidateSettingsCache() {
  cached = null;
}
