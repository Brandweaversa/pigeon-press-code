import { NextResponse } from "next/server";

export const dynamic = "force-dynamic"; // never bake env values at build time

/**
 * Digital Asset Links statement for the Android Trusted Web Activity (the
 * Play Store build of Pigeon Press). The TWA will only launch fullscreen,
 * without a browser address bar, once this URL returns a statement that lists
 * the app's package name and signing certificate fingerprint.
 *
 * How to fill it in:
 *  1. Build the release .aab (PWABuilder or bubblewrap) — you either provide
 *     or generate a signing key. Keep the .keystore safe; every future update
 *     must be signed with the same key.
 *  2. Extract the SHA-256 fingerprint of that key:
 *       keytool -list -v -keystore my-upload-keystore.keystore -alias my-key-alias
 *     (PWABuilder also prints the fingerprint it used.)
 *  3. Set the two environment variables below on your hosting and redeploy:
 *       ANDROID_PACKAGE_NAME   e.g. com.pigeonpress.app   (must equal applicationId in the AAB)
 *       ANDROID_CERT_FINGERPRINTS  colon-less SHA-256 hex, comma-separated, e.g.
 *           AA:BB:…  →  "AABB…"  (multiple keys → comma-separate them)
 *  4. Verify: https://<your-domain>/.well-known/assetlinks.json returns this
 *     statement, and the Play Console / 'adb shell pm verify-app-links' check passes.
 */
export async function GET() {
  const packageName = process.env.ANDROID_PACKAGE_NAME || "com.pigeonpress.app";
  const fingerprints = (process.env.ANDROID_CERT_FINGERPRINTS || "")
    .split(",")
    .map((f) => f.trim().replace(/:/g, "").toUpperCase())
    .filter(Boolean);

  const statement = {
    relation: ["delegate_permission/common.handle_all_urls"],
    target: {
      namespace: "android_app",
      package_name: packageName,
      sha256_cert_fingerprints: fingerprints,
    },
  };

  return NextResponse.json([statement], {
    headers: { "Cache-Control": "no-store" },
  });
}
