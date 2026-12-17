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
