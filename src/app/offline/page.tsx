import type { Metadata } from "next";
import { RetryButton } from "./retry-button";

export const metadata: Metadata = {
  title: "You're offline",
};

/** Branded offline fallback served by the service worker when a navigation
 *  cannot reach the network. Must stay dependency-free (no live data) so the
 *  service worker can precache it at install time. */
export default function OfflinePage() {
  return (
    <main
      className="min-h-dvh flex flex-col items-center justify-center gap-5 px-6 text-center"
      style={{ background: "var(--splash-bg, #274540)" }}
    >
      <img src="/icons/logo-mark.png" alt="" width={96} height={96} className="opacity-90" />
      <div className="text-white">
        <h1 className="text-2xl font-semibold tracking-tight">You&apos;re offline</h1>
        <p className="mt-2 max-w-sm text-sm leading-relaxed opacity-80">
          Pigeon Press needs a connection to load the latest editions. Check your signal or Wi-Fi,
          then try again — your favourites and reading progress are waiting.
        </p>
      </div>
      <RetryButton />
    </main>
  );
}
