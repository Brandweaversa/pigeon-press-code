"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import { Star } from "lucide-react";
import { api, post } from "@/lib/api";
import { withBusy } from "@/lib/busy";
import { useApp } from "@/lib/store";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

type RatingSummary = {
  average: number; // 1 decimal, 0 when unrated
  count: number;
  distribution: number[]; // counts for [5, 4, 3, 2, 1] stars
  mine: number | null;
};

const STAR_ROWS = [5, 4, 3, 2, 1];

/**
 * Overall ratings card for a magazine — app-store style summary laid out like
 * the reference design: the big average ("4.7 out of 5") on the left, a
 * stair-step of star glyphs (5 → 1) with accent distribution bars on the
 * right, and the total count in the bottom-right corner. Below the summary a
 * 1–5 star picker lets signed-in readers rate the magazine and update their
 * rating at any time. Ratings live at magazine level; the same card appears
 * on the magazine page and on the edition page (before the publisher card).
 *
 * Accent colours: gold stars (amber) against the brand-green bars, with the
 * average set in the brand primary.
 */
export function RatingsCard({ magazineId }: { magazineId: string }) {
  const { data: session } = useSession();
  const qc = useQueryClient();
  const [hover, setHover] = useState(0);

  const { data: sum, isLoading, isError } = useQuery({
    queryKey: ["ratings", magazineId],
    queryFn: () => api<RatingSummary>(`/api/magazines/${magazineId}/ratings`),
  });

  const rateMut = useMutation({
    mutationFn: (rating: number) =>
      withBusy("Saving your rating…", () => post<RatingSummary>(`/api/magazines/${magazineId}/ratings`, { rating })),
    onSuccess: (next, rating) => {
      qc.setQueryData<RatingSummary>(["ratings", magazineId], next);
      qc.invalidateQueries({ queryKey: ["ratings", magazineId] });
      toast.success(
        sum?.mine != null && sum.mine !== rating
          ? `Rating updated to ${rating} star${rating === 1 ? "" : "s"}.`
          : `Thanks — you rated this magazine ${rating} star${rating === 1 ? "" : "s"}.`
      );
    },
    onError: (e) => toast.error((e as Error).message),
  });

  if (isError) return null;

  const signedIn = !!session?.user;
  const requireSignIn = () => {
    toast.info("Please sign in to rate this magazine.");
    useApp.getState().push({ name: "auth" });
  };
  const pick = (rating: number) => {
    if (!signedIn) return requireSignIn();
    if (!rateMut.isPending) rateMut.mutate(rating);
  };
  const active = hover || sum?.mine || 0;

  if (isLoading) {
    return (
      <div className="rounded-3xl bg-white/85 p-5 ring-1 ring-black/5">
        <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-black/45">Ratings</p>
        <div className="flex items-center gap-6">
          <Skeleton className="h-16 w-16 rounded-2xl" />
          <div className="flex-1 space-y-2">
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-2.5 w-full rounded-full" />
            ))}
          </div>
        </div>
      </div>
    );
  }
  if (!sum) return null;

  const pct = (n: number) => (sum.count > 0 ? (n / sum.count) * 100 : 0);

  return (
    <section className="rounded-3xl bg-white/85 p-5 ring-1 ring-black/5">
      <p className="mb-4 text-xs font-semibold uppercase tracking-wide text-black/45">Ratings</p>

      {sum.count === 0 ? (
        <p className="mb-1 text-sm text-black/60">No ratings yet — be the first to rate this magazine.</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
            {/* overall average */}
            <div className="text-center">
              <p className="text-5xl font-extrabold leading-none tracking-tight text-primary">{sum.average.toFixed(1)}</p>
              <p className="mt-1.5 text-xs font-medium text-black/50">out of 5</p>
            </div>

            {/* stair-step of star glyphs (5 → 1) with accent distribution bars */}
            <div className="min-w-[220px] flex-1 space-y-1.5">
              {STAR_ROWS.map((stars, i) => {
                const n = sum.distribution[i] ?? 0;
                const isMine = sum.mine === stars;
                return (
                  <div key={stars} className="flex items-center gap-2.5">
                    <div className="flex w-[72px] shrink-0 justify-end gap-px">
                      {Array.from({ length: stars }).map((_, s) => (
                        <Star
                          key={s}
                          className={cn(
                            "h-3 w-3 shrink-0",
                            isMine ? "fill-amber-500 text-amber-500" : "fill-amber-400 text-amber-400"
                          )}
                          aria-hidden
                        />
                      ))}
                    </div>
                    <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-black/10">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all duration-500",
                          isMine ? "bg-amber-500" : "bg-primary"
                        )}
                        style={{ width: `${pct(n)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* total, bottom-right like the reference */}
          <p className="mt-3 text-right text-sm font-semibold text-black/55">
            {sum.count} Rating{sum.count === 1 ? "" : "s"}
          </p>
        </>
      )}

      {/* reader's star picker */}
      <div className="mt-4 border-t border-black/5 pt-4">
        <p className="mb-2 text-sm font-semibold text-black">
          {sum.mine ? "Your rating" : "Rate this magazine"}
          {sum.mine ? <span className="ml-2 text-xs font-medium text-black/50">Tap a star to update</span> : null}
        </p>
        <div className="flex items-center gap-1.5" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((rating) => (
            <button
              key={rating}
              type="button"
              disabled={rateMut.isPending}
              aria-label={`Rate ${rating} star${rating === 1 ? "" : "s"}`}
              onClick={() => pick(rating)}
              onMouseEnter={() => setHover(rating)}
              className="rounded-lg p-0.5 transition-transform hover:scale-115 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
            >
              <Star
                className={cn(
                  "h-7 w-7 transition-colors",
                  rating <= active ? "fill-amber-400 text-amber-400" : "fill-transparent text-black/25"
                )}
              />
            </button>
          ))}
          {sum.mine ? <span className="ml-2 text-sm font-semibold text-amber-500">{sum.mine}.0</span> : null}
        </div>
      </div>
    </section>
  );
}
