/** Shared setting keys + defaults — safe to import from client components. */

export const SETTING_KEYS = [
  "app_name",
  "brand_slogan",
  "brand_slogan_size",
  "brand_slogan_color",
  "primary_color",
  "font_family",
  "splash_bg_color",
  "splash_logo_id",
  "splash_logo_size",
  "splash_logo_position",
  "header_logo_id",
  "header_logo_size",
  "header_logo_position",
  "background_image_id",
  "background_position",
  "background_size",
  "background_parallax",
  "background_opacity",
  "app_icon_id",
  "ads_radius",
  "ads_interval",
  // ---- content curation: Discover feed ---------------------------------
  // How many editions the feed shows (1–100).
  "discover_limit",
  // "newest" = newest-first, "manual" = admin-curated order (discover_rank_ids).
  "discover_order",
  // Hide editions published more than N days ago (0 = show all).
  "discover_max_age_days",
  // CSV of category ids the feed is restricted to (empty = every category).
  "discover_category_ids",
  // CSV of publisher ids the feed is restricted to (empty = every publisher).
  "discover_publisher_ids",
  // CSV of edition ids pinned to the top of the feed, in pin order. Pinned
  // editions float above everything else and ignore the filters / age limit.
  "discover_pinned_ids",
  // CSV of edition ids in curated display order (used when order = "manual").
  "discover_rank_ids",
  // CSV of edition ids shown in the Featured strip on Discover, in display
  // order. Lives above the Latest editions grid as an infinite carousel.
  "discover_featured_ids",
  // ---- content curation: Magazines catalogue ---------------------------
  // "featured" | "newest" | "alpha" | "manual" (magazines_rank_ids).
  "magazines_sort",
  // How many magazines the public catalogue shows (1–200).
  "magazines_limit",
  // CSV of category ids the catalogue is restricted to (empty = every category).
  "magazines_category_ids",
  // CSV of magazine ids hidden from the public catalogue and Discover feed
  // (deep links to a hidden magazine still work — it is unlisted, not deleted).
  "magazines_hidden_ids",
  // CSV of magazine ids in curated display order (used when sort = "manual").
  "magazines_rank_ids",
] as const;

export type SettingsKey = (typeof SETTING_KEYS)[number];

export const DEFAULT_SETTINGS: Record<SettingsKey, string> = {
  app_name: "Pigeon Press",
  brand_slogan: "",
  brand_slogan_size: "12",
  brand_slogan_color: "#8c8c8c",
  primary_color: "#274540",
  font_family: "inter",
  splash_bg_color: "#274540",
  splash_logo_id: "",
  // Splash logo width in px (legacy "small"/"medium"/"large" presets are still
  // accepted and mapped to 96/160/240 on the frontend).
  splash_logo_size: "160",
  splash_logo_position: "center",
  header_logo_id: "",
  header_logo_size: "medium",
  header_logo_position: "left",
  background_image_id: "",
  background_position: "center",
  background_size: "cover",
  background_parallax: "off",
  background_opacity: "0.10",
  app_icon_id: "",
  // Ad banner carousel: corner radius in px and seconds per slide.
  ads_radius: "16",
  ads_interval: "5",
  // Content curation defaults — identical to the behaviour before curation
  // existed, so nothing changes until an admin touches these.
  discover_limit: "60",
  discover_order: "newest",
  discover_max_age_days: "0",
  discover_category_ids: "",
  discover_publisher_ids: "",
  discover_pinned_ids: "",
  discover_rank_ids: "",
  discover_featured_ids: "",
  magazines_sort: "featured",
  magazines_limit: "200",
  magazines_category_ids: "",
  magazines_hidden_ids: "",
  magazines_rank_ids: "",
};

/** Splash logo width in px. Accepts a plain number ("240") or the legacy
 *  presets; anything unparseable falls back to the default. */
export function splashLogoPx(size: string | undefined): number {
  if (!size) return 160;
  const n = Number(size);
  if (Number.isFinite(n) && n > 0) return Math.min(Math.max(Math.round(n), 32), 640);
  if (size === "small") return 96;
  if (size === "large") return 240;
  return 160; // "medium" and any legacy fallback
}

/** Ad banner corner radius in px (0–64). */
export function adsRadiusPx(size: string | undefined): number {
  const n = Number(size);
  if (!Number.isFinite(n) || n < 0) return 16;
  return Math.min(Math.round(n), 64);
}

/** Seconds each banner stays on screen before sliding to the next (2–60). */
export function adsIntervalSec(value: string | undefined): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 5;
  return Math.min(Math.max(Math.round(n), 2), 60);
}

/** Parse a comma-separated id list setting ("id1,id2") into a clean, unique
 *  array. Tolerant of stray spaces and trailing commas; empty string → []. */
export function csvIds(value: string | undefined | null): string[] {
  if (!value) return [];
  const out: string[] = [];
  for (const part of value.split(",")) {
    const id = part.trim();
    if (id && !out.includes(id)) out.push(id);
  }
  return out;
}

/** Parse a bounded integer setting, falling back to `fallback` when missing,
 *  malformed or out of range. */
export function intInRange(value: string | undefined | null, fallback: number, min: number, max: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(Math.max(Math.round(n), min), max);
}
