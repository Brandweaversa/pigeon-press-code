/** Publisher social handles + website — parsing and normalization.
 *  Publishers may enter a bare handle (@name), a plain "name", or a full/lasty
 *  URL of the matching platform; everything is stored as one canonical URL. */

export const SOCIAL_FIELDS = ["website", "instagram", "twitter", "facebook", "youtube", "linkedin"] as const;
export type SocialField = (typeof SOCIAL_FIELDS)[number];

/** Display labels for the publisher console. */
export const SOCIAL_LABELS: Record<SocialField, string> = {
  website: "Website",
  instagram: "Instagram",
  twitter: "X (Twitter)",
  facebook: "Facebook",
  youtube: "YouTube",
  linkedin: "LinkedIn",
};

/** Strips scheme, www and any platform domain, leaving the path segments
 *  (a leading @ on a handle is kept so callers can detect handle input). */
function pathOf(field: SocialField, raw: string): string {
  const s = raw.trim().replace(/^https?:\/\//i, "").replace(/^www\./i, "");
  const domains: Record<SocialField, string[]> = {
    website: [],
    instagram: ["instagram.com"],
    twitter: ["x.com", "twitter.com"],
    facebook: ["facebook.com"],
    youtube: ["youtube.com", "youtu.be"],
    linkedin: ["linkedin.com"],
  };
  for (const d of domains[field]) {
    const prefix = d + "/";
    if (s.toLowerCase().startsWith(prefix)) return s.slice(prefix.length);
  }
  return s;
}

const HANDLE = /^[A-Za-z0-9._-]{1,64}$/;

/** Normalizes one field. Returns the canonical URL, null when cleared,
 *  or an error message the publisher can act on. */
export function normalizeSocial(field: SocialField, raw: string): { ok: true; value: string | null } | { ok: false; error: string } {
  const input = raw.trim();
  if (!input) return { ok: true, value: null };
  if (input.length > 255) return { ok: false, error: `${SOCIAL_LABELS[field]} — that entry is too long.` };

  if (field === "website") {
    let url = /^https?:\/\//i.test(input) ? input : `https://${input}`;
    url = url.replace(/\s+/g, "");
    if (!/^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+/i.test(url)) {
      return { ok: false, error: "Website — enter a full address like https://example.com." };
    }
    return { ok: true, value: url.slice(0, 255) };
  }

  const segments = pathOf(field, input).split("/").filter(Boolean);
  const head = (segments[0] || "").replace(/^@/, "");
  const isHandleInput = /^@/.test(segments[0] || "");

  // Two-segment profile paths: linkedin.com/<in|company>/<name>, youtube.com/<c|user|channel>/<id>.
  const twoSegment =
    (field === "linkedin" && /^(in|company)$/i.test(head)) ||
    (field === "youtube" && /^(c|user|channel)$/i.test(head));

  if (segments.length >= 2 && twoSegment) {
    const second = segments[1];
    if (!HANDLE.test(head) || !HANDLE.test(second)) {
      return { ok: false, error: `${SOCIAL_LABELS[field]} — “${head}/${second}” does not look like a valid profile path.` };
    }
    return { ok: true, value: `https://www.${field === "youtube" ? "youtube" : "linkedin"}.com/${head}/${second}`.slice(0, 255) };
  }

  if (!head) return { ok: false, error: `${SOCIAL_LABELS[field]} — enter your @handle or profile URL.` };
  if (!HANDLE.test(head)) {
    return { ok: false, error: `${SOCIAL_LABELS[field]} — “${head}” does not look like a valid handle.` };
  }

  const bases: Record<SocialField, string> = {
    website: "",
    instagram: "https://www.instagram.com/",
    twitter: "https://x.com/",
    facebook: "https://www.facebook.com/",
    youtube: isHandleInput ? "https://www.youtube.com/@" : "https://www.youtube.com/",
    linkedin: "https://www.linkedin.com/in/",
  };
  return { ok: true, value: (bases[field] + head).slice(0, 255) };
}
