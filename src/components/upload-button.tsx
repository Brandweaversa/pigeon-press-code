"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { ImagePlus, Loader2 } from "lucide-react";
import { uploadImage } from "@/lib/api";
import { withBusy } from "@/lib/busy";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const MB = 1024 * 1024;
const ALLOWED_MIMES = ["image/png", "image/jpeg", "image/webp"];

/** Reads an image's pixel dimensions in the browser (null if it cannot be decoded). */
function imageDimensions(file: File): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

/** Uploads an image to /api/images and reports the new image id.
 *  Enforces the size / type / shape rules client-side; the API re-checks them. */
export function UploadButton({
  kind,
  label = "Upload image",
  accept = "image/png,image/jpeg,image/webp",
  maxBytes = 2 * MB,
  square = false,
  onUploaded,
  className,
  variant = "outline",
}: {
  kind: string;
  label?: string;
  accept?: string;
  /** Size limit in bytes (default 2 MB). Logos and edition thumbnails use 1 MB. */
  maxBytes?: number;
  /** Require a square (1:1) image — used for publisher and magazine logos. */
  square?: boolean;
  onUploaded: (r: { id: string; url: string }) => void;
  className?: string;
  variant?: "outline" | "default" | "secondary";
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const pick = async (file?: File) => {
    if (!file) return;
    if (!ALLOWED_MIMES.includes(file.type)) {
      toast.error("Only PNG, JPG or WebP images are allowed.");
      return;
    }
    if (file.size > maxBytes) {
      const maxMb = Math.round((maxBytes / MB) * 10) / 10;
      toast.error(`That image is over ${maxMb} MB — please choose a smaller file.`);
      return;
    }
    if (square) {
      const dims = await imageDimensions(file);
      if (dims && dims.width !== dims.height) {
        toast.error(
          `Logos must be square (1:1) — that image is ${dims.width}×${dims.height}. Please crop it to a square and try again.`
        );
        return;
      }
    }
    setBusy(true);
    try {
      const r = await withBusy("Uploading image…", () => uploadImage(file, kind));
      onUploaded({ id: r.id, url: r.url });
      toast.success("Image uploaded.");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = "";
    }
  };

  return (
    <>
      <input
        ref={ref}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => pick(e.target.files?.[0])}
        aria-hidden
      />
      <Button type="button" variant={variant} className={cn("gap-2", className)} onClick={() => ref.current?.click()} disabled={busy}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
        {busy ? "Uploading…" : label}
      </Button>
    </>
  );
}
