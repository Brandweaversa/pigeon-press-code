"use client";

import { create } from "zustand";

export type ViewName =
  | "discover"
  | "magazines"
  | "saved"
  | "alerts"
  | "profile"
  | "publisher"
  | "admin"
  | "auth"
  | "magazine"
  | "edition"
  | "page";

export type View = { name: ViewName; params?: Record<string, string> };

// Every navigation mirrors itself into the browser history so the phone /
// browser back button walks the in-app screen stack instead of leaving the
// app. The sequence number lets popstate work out how many screens to unwind.
export type NavState = { seq: number; view?: View; reader?: boolean };

type AppState = {
  stack: View[];
  reader: { url: string; title: string; magazine: string; publisher?: string } | null;
  current: View;
  seq: number;
  push: (v: View) => void;
  replace: (v: View) => void;
  back: () => void;
  openReader: (r: { url: string; title: string; magazine: string; publisher?: string }) => void;
  closeReader: () => void;
  handlePop: (state: NavState | null) => void;
};

const sameView = (a: View, b: View) =>
  a.name === b.name && JSON.stringify(a.params ?? null) === JSON.stringify(b.params ?? null);

export const useApp = create<AppState>((set, get) => ({
  stack: [{ name: "discover" }],
  reader: null,
  current: { name: "discover" },
  seq: 0,
  push: (v) => {
    const s = get();
    // Tapping the active tab / current screen again should not stack a copy.
    if (sameView(v, s.current)) return;
    const seq = s.seq + 1;
    try {
      history.pushState({ seq, view: v } satisfies NavState, "");
    } catch {
      // History unavailable (sandboxed webview) — in-app navigation still works.
    }
    set({ stack: [...s.stack, v], current: v, seq });
  },
  replace: (v) => {
    try {
      history.replaceState({ seq: get().seq, view: v } satisfies NavState, "");
    } catch {
      // Ignore — same fallback as push.
    }
    set((s) => ({ stack: [...s.stack.slice(0, -1), v], current: v }));
  },
  back: () => {
    const s = get();
    // While the reader overlay is open the topmost entry is its sentinel, so
    // going back closes the reader. Otherwise only unwind while there is an
    // in-app screen to pop: once back at the first screen the browser/PWA
    // keeps its default behaviour (which closes a standalone app).
    if (s.reader || s.stack.length > 1) history.back();
  },
  openReader: (reader) => {
    try {
      // Sentinel entry on top of the current screen so the hardware back
      // button closes the reader before it navigates away from the screen.
      history.pushState({ seq: get().seq, reader: true } satisfies NavState, "");
    } catch {}
    set({ reader });
  },
  closeReader: () => {
    set({ reader: null });
    // Drop the sentinel entry the open reader pushed. The popstate this
    // triggers lands back on the current screen's own entry (same seq), so
    // handlePop treats it as a no-op.
    const st = history.state as NavState | null;
    if (st?.reader) history.back();
  },
  // Syncs the in-app stack with whatever history entry the browser landed on.
  handlePop: (state) => {
    const s = get();
    // Landed on a reader sentinel entry (e.g. desktop forward button): step
    // back out of it — the overlay itself is not open.
    if (state?.reader) {
      if (!s.reader) setTimeout(() => history.back());
      return;
    }
    const closeReader = s.reader;
    const seq = state?.seq ?? 0;
    const view = state?.view;
    const extra = closeReader ? { reader: null } : {};
    // Same screen as we are on already — e.g. the popstate caused by
    // closeReader dropping its sentinel entry, or hardware back closing the
    // reader overlay (the entry below the sentinel is the current screen).
    if (seq === s.seq) {
      if (closeReader) set({ reader: null });
      return;
    }
    if (seq < s.seq) {
      // Hardware/browser back: unwind the internal stack to match.
      const delta = Math.min(s.seq - seq, s.stack.length - 1);
      const stack = s.stack.slice(0, s.stack.length - delta);
      set({ stack, current: view ?? stack[stack.length - 1], seq, ...extra });
      return;
    }
    // Forward navigation (desktop forward button): re-apply the view.
    if (view) set({ stack: [...s.stack, view], current: view, seq, ...extra });
    else set({ seq, ...extra });
  },
}));
