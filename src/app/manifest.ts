import type { MetadataRoute } from "next";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  // The manifest may be rendered during a build with no database reachable
  // (e.g. Vercel prerender) — fall back to defaults instead of failing.
  // getSettings is the shared cached read (30s TTL), so launches stop
  // querying MySQL directly.
  const s = await getSettings().catch(() => null);
  const name = s?.app_name || "Pigeon Press";
  const icon = s?.app_icon_id || "";
  const brandIcon = icon
    ? await db.image.findUnique({
        where: { id: icon },
        select: { width: true, height: true },
      }).catch(() => null)
    : null;
  // Store packaging (PWABuilder / TWA) needs icons it can always fetch and
  // verify, so the static set below is ALWAYS included. The admin's brand
  // icon (app_icon_id) is listed first when set — PWABuilder uses the largest
  // "any" icon for the launcher. The maskable slot stays a purpose-built
  // padded icon: circle-cropping an arbitrary brand logo looks broken.
  const brandIcons: MetadataRoute.Manifest["icons"] = brandIcon?.width && brandIcon.height
    ? [
        {
          src: `/api/images/${icon}`,
          sizes: `${brandIcon.width}x${brandIcon.height}`,
          type: "image/png",
          purpose: "any",
        },
      ]
    : [];
  const staticIcons: MetadataRoute.Manifest["icons"] = [
    { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
    { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    { src: "/icons/icon-512-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
  ];
  const icons: MetadataRoute.Manifest["icons"] = [...brandIcons, ...staticIcons];
  return {
    id: "/",
    name,
    short_name: name,
    description: "Discover, favourite and read magazines from independent publishers.",
    start_url: "/",
    scope: "/",
    lang: "en",
    dir: "ltr",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: s?.splash_bg_color || "#274540",
    theme_color: s?.primary_color || "#274540",
    categories: ["news", "magazines"],
    icons,
  };
}