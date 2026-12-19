"use client";

/** Reloads the current navigation — used by the offline page's "Try again". */
export function RetryButton() {
  return (
    <button
      type="button"
      onClick={() => window.location.reload()}
      className="mt-1 rounded-full bg-white px-6 py-2.5 text-sm font-semibold text-[var(--splash-bg,#274540)] shadow-sm transition-transform active:scale-95"
    >
      Try again
    </button>
  );
}
