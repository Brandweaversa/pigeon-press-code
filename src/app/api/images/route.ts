import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { auth, ok, bad, sniffImage, canUploadKind } from "@/lib/api-helpers";

const MB = 1024 * 1024;
const MAX = 2 * MB; // admin design assets
const SMALL_MAX = 1 * MB; // publisher/magazine logos and edition thumbnails

/** Publisher-facing logos: square (1:1), PNG/JPG/WebP, 1 MB. */
const SQUARE_LOGO_KINDS = ["magazine-logo", "company-logo"];

/** Admin design assets that must still be transparent PNGs. */
const PNG_ONLY_KINDS = ["brand-logo", "icon"];

export async function POST(req: NextRequest) {
  const { user, res } = await auth();
  if (res) return res;
  try {
    const form = await req.formData();
    const file = form.get("file");
    const kind = String(form.get("kind") || "");
    if (!(file instanceof File)) return bad("No file received.");
    if (!["magazine-logo", "edition", "company-logo", "brand-logo", "background", "icon", "ad-banner", "notification"].includes(kind))
      return bad("Unknown image kind.");
    if (!user || !canUploadKind(user.role, kind))
      return bad("You do not have permission to upload that kind of image.", 403);

    const mimeOk = ["image/png", "image/jpeg", "image/webp"].includes(file.type);
    if (!mimeOk) return bad("Only PNG, JPG or WebP images are allowed.");
    if (PNG_ONLY_KINDS.includes(kind) && file.type !== "image/png")
      return bad("Logos and icons must be PNG files.");
    const max = SQUARE_LOGO_KINDS.includes(kind) || kind === "edition" ? SMALL_MAX : MAX;
    if (file.size > max) return bad(`Image is larger than ${max / MB} MB.`);

    const buf = new Uint8Array(await file.arrayBuffer());
    const info = sniffImage(buf);
    if (info.mime === "application/octet-stream") return bad("That file is not a valid image.");
    if (SQUARE_LOGO_KINDS.includes(kind)) {
      if (info.width == null || info.height == null)
        return bad("Could not read the image dimensions — please re-save the file and upload again.");
      if (info.width !== info.height)
        return bad(`Logos must be square (1:1) — that image is ${info.width}×${info.height}.`);
    }

    const img = await db.image.create({
      data: {
        kind,
        mime: info.mime,
        size: buf.byteLength,
        width: info.width,
        height: info.height,
        data: buf,
      },
    });
    return ok({ id: img.id, url: `/api/images/${img.id}`, width: info.width, height: info.height }, 201);
  } catch {
    return bad("Upload failed. Please try again.", 500);
  }
}
