import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { auth, ok, bad } from "@/lib/api-helpers";
import { SETTING_KEYS, getSettings, invalidateSettingsCache, type SettingsKey } from "@/lib/settings";
import { csvIds } from "@/lib/settingsClient";

/** GET /api/settings — public design settings (merged with defaults). */
export async function GET() {
  return ok(await getSettings());
}

const HEX = /^#[0-9a-fA-F]{6}$/;
const SIZES = ["small", "medium", "large"];
const POSITIONS = ["top", "center", "bottom", "left", "right"];
const BGSIZE = ["cover", "contain", "auto"];
// Pixel-size settings accept a plain number (px). [min, max]
const PX_SIZES: Partial<Record<SettingsKey, [number, number]>> = {
  splash_logo_size: [32, 640],
  brand_slogan_size: [8, 32],
  ads_radius: [0, 64],
  ads_interval: [2, 60],
};
// Curation settings that are plain bounded integers. [min, max]
const COUNT_SIZES: Partial<Record<SettingsKey, [number, number]>> = {
  discover_limit: [1, 100],
  discover_max_age_days: [0, 365],
  magazines_limit: [1, 200],
};
// Curation settings with a fixed set of allowed values.
const CURATION_ENUMS: Partial<Record<SettingsKey, string[]>> = {
  discover_order: ["newest", "manual"],
  magazines_sort: ["featured", "newest", "alpha", "manual"],
};
// Curation settings stored as comma-separated id lists — each id must exist
// in the given table, so the admin console can never save dangling ids.
const ID_LISTS: Partial<Record<SettingsKey, "edition" | "magazine" | "category" | "publisher">> = {
  discover_pinned_ids: "edition",
  discover_rank_ids: "edition",
  discover_category_ids: "category",
  discover_publisher_ids: "publisher",
  magazines_hidden_ids: "magazine",
  magazines_rank_ids: "magazine",
  magazines_category_ids: "category",
};
const isPx = (val: string, [min, max]: [number, number]) =>
  !isNaN(Number(val)) && Number(val) >= min && Number(val) <= max && Number.isInteger(Number(val));

/** PUT /api/settings — admin updates design settings. Body: partial settings map. */
export async function PUT(req: NextRequest) {
  const { res } = await auth(["ADMIN"]);
  if (res) return res;
  const body = (await req.json()) as Record<string, unknown>;

  const updates: [SettingsKey, string][] = [];
  for (const [k, v] of Object.entries(body)) {
    if (!SETTING_KEYS.includes(k as SettingsKey)) continue;
    const key = k as SettingsKey;
    const val = String(v ?? "");
    if (["primary_color", "splash_bg_color", "brand_slogan_color"].includes(key) && val && !HEX.test(val))
      return bad("Colors must be hex values like #274540.");
    if (val && key in PX_SIZES) {
      const legacy = key === "splash_logo_size" && SIZES.includes(val); // presets from a cached old admin page
      if (!legacy && !isPx(val, PX_SIZES[key]!)) return bad(`Invalid value for ${key} — use a whole number of pixels between ${PX_SIZES[key]![0]} and ${PX_SIZES[key]![1]}.`);
    } else if (val && (key.endsWith("_size") || key === "background_size") && key !== "background_image_id" && !BGSIZE.includes(val) && !SIZES.includes(val))
      return bad(`Invalid value for ${key}.`);
    if (val && (key === "background_position" || key.endsWith("_position")) && !POSITIONS.includes(val))
      return bad(`Invalid value for ${key}.`);
    if (key === "background_parallax" && val && !["on", "off"].includes(val)) return bad("Parallax must be on or off.");
    if (key === "font_family" && val && !["inter", "poppins", "merriweather", "system"].includes(val))
      return bad("Unknown font.");
    if (key === "background_opacity" && val && (isNaN(Number(val)) || Number(val) < 0 || Number(val) > 1))
      return bad("Opacity must be a number between 0 and 1.");
    // ---- content curation validation ----
    if (val && key in COUNT_SIZES) {
      const [min, max] = COUNT_SIZES[key]!;
      if (!isPx(val, [min, max])) return bad(`Invalid value for ${key} — use a whole number between ${min} and ${max}.`);
    }
    if (val && key in CURATION_ENUMS && !CURATION_ENUMS[key]!.includes(val)) return bad(`Invalid value for ${key}.`);
    if (key in ID_LISTS) {
      const ids = val ? csvIds(val) : [];
      if (ids.length > 300) return bad(`${key} is too long — at most 300 entries.`);
      if (ids.length) {
        const table = ID_LISTS[key]!;
        const found = await (table === "edition"
          ? db.edition.findMany({ where: { id: { in: ids } }, select: { id: true } })
          : table === "magazine"
            ? db.magazine.findMany({ where: { id: { in: ids } }, select: { id: true } })
            : table === "category"
              ? db.category.findMany({ where: { id: { in: ids } }, select: { id: true } })
              : db.publisher.findMany({ where: { id: { in: ids } }, select: { id: true } }));
        const known = new Set(found.map((r) => r.id));
        const missing = ids.filter((id) => !known.has(id));
        if (missing.length) return bad(`${key} contains unknown ids (missing: ${missing.slice(0, 3).join(", ")}).`);
      }
      updates.push([key, ids.join(",")]);
      continue;
    }
    updates.push([key, val]);
  }
  if (!updates.length) return bad("No valid settings provided.");

  for (const [key, value] of updates) {
    await db.setting.upsert({ where: { key }, update: { value }, create: { key, value } });
  }
  // Drop the read cache so this response — and every later read — reflects
  // the admin's change immediately instead of within the TTL window.
  invalidateSettingsCache();
  return ok(await getSettings());
}
