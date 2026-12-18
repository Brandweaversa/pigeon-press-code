"use client";

import { SessionProvider } from "next-auth/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import type { PersistQueryClientProviderProps } from "@tanstack/react-query-persist-client";
import { createSyncStoragePersister } from "@tanstack/query-sync-storage-persister";
import { Toaster } from "sonner";
import { useState, useEffect } from "react";

// Cold starts paint the last seen public content straight from localStorage
// and revalidate in the background (stale-while-revalidate). Only shared,
// non-personal queries are persisted. The magazine/edition DETAIL responses
// embed the viewer's own state (`favourited`), and notifications, favourites,
// ratings and the publisher/admin consoles are account-bound — all excluded so
// one account can never be served another account's data. Bump CACHE_BUSTER to
// drop everyone's stored copy after a change to the persisted query shapes.
const PERSISTED_ROOT_KEYS = ["editions", "magazines", "categories", "page", "ads", "settings"] as const;
const CACHE_BUSTER = "pigeon-press-cache-v1";

// Server render has no localStorage; the shim keeps SSR and client hydration
// structurally identical.
const serverStorage: Pick<Storage, "getItem" | "setItem" | "removeItem"> = {
  getItem: () => null,
  setItem: () => undefined,
  removeItem: () => undefined,
};

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 15_000, retry: 1, refetchOnWindowFocus: false },
        },
      })
  );

  // Persistent cache is a production nicety — dev servers always run live so
  // code changes are never masked by stored data. NODE_ENV is identical on the
  // server and client of a given build, so this branches without hydration
  // mismatches.
  const [persisted] = useState<PersistQueryClientProviderProps | null>(() => {
    if (process.env.NODE_ENV !== "production") return null;
    return {
      client,
      persistOptions: {
        persister: createSyncStoragePersister({
          storage: (typeof window !== "undefined" ? window.localStorage : serverStorage) as Storage,
          key: "pigeon-press-query-cache",
        }),
        maxAge: 24 * 60 * 60 * 1000,
        buster: CACHE_BUSTER,
        dehydrateOptions: {
          shouldDehydrateQuery: (query) =>
            query.state.status === "success" &&
            typeof query.queryKey[0] === "string" &&
            (PERSISTED_ROOT_KEYS as readonly string[]).includes(query.queryKey[0]),
        },
      },
    };
  });

  // register the PWA service worker (production only)
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  const tree = (
    <>
      {children}
      <Toaster position="top-center" richColors closeButton toastOptions={{ style: { fontFamily: "inherit" } }} />
    </>
  );

  return (
    <SessionProvider>
      {persisted ? (
        <PersistQueryClientProvider client={persisted.client} persistOptions={persisted.persistOptions}>
          {tree}
        </PersistQueryClientProvider>
      ) : (
        <QueryClientProvider client={client}>{tree}</QueryClientProvider>
      )}
    </SessionProvider>
  );
}
