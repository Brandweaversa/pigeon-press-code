/**
 * Edition issue-period helpers — where an edition falls inside the magazine's
 * publishing frequency (e.g. year 2026 + quarter 3 of a Quarterly magazine).
 *
 * Pure data + pure functions, shared by the publisher form (period pickers),
 * the API routes (validation + chronological sorting) and the display labels.
 * Never imports server-only modules, so it is safe on the client.
 *
 * Ordering rule used everywhere: editions WITH a period sort by
 * (periodYear desc, periodIndex desc); editions WITHOUT a period keep the
 * legacy publishedAt order and come after all periodised editions.
 */

export const FREQUENCIES = ["Weekly", "Bi-Weekly", "Monthly", "Bi-Monthly", "Quarterly", "Annually"] as const;

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const BIMONTHLY = ["Jan–Feb", "Mar–Apr", "May–Jun", "Jul–Aug", "Sep–Oct", "Nov–Dec"];
const QUARTER_MONTHS = ["Jan–Mar", "Apr–Jun", "Jul–Sep", "Oct–Dec"];

/** How many issue slots one year has for a frequency (null = unknown frequency). */
export function periodsPerYear(frequency?: string | null): number | null {
  switch ((frequency || "").trim()) {
    case "Weekly": return 52;
    case "Bi-Weekly": return 26;
    case "Monthly": return 12;
    case "Bi-Monthly": return 6;
    case "Quarterly": return 4;
    case "Annually": return 1;
    default: return null;
  }
}

/** Human label for slot `index` (1-based) of a frequency — "March", "Q3 (Jul–Sep)", "Week 12". */
export function periodLabel(frequency: string | null | undefined, index: number): string {
  const count = periodsPerYear(frequency);
  const i = Math.min(Math.max(1, Math.round(index)), count ?? Math.round(index));
  switch ((frequency || "").trim()) {
    case "Weekly": return `Week ${i}`;
    case "Bi-Weekly": return `Period ${i}`;
    case "Monthly": return MONTHS[i - 1] ?? `Period ${i}`;
    case "Bi-Monthly": return BIMONTHLY[i - 1] ?? `Period ${i}`;
    case "Quarterly": return `Q${i} (${QUARTER_MONTHS[i - 1] ?? i})`;
    case "Annually": return "Annual";
    default: return `Period ${i}`;
  }
}

/** Full placement label — "Q3 2026" style (just the year for annual magazines). */
export function editionPeriodLabel(
  frequency: string | null | undefined,
  periodYear?: number | null,
  periodIndex?: number | null
): string | null {
  if (!periodYear || !periodIndex) return null;
  const label = periodLabel(frequency, periodIndex);
  return periodsPerYear(frequency) === 1 ? String(periodYear) : `${label} ${periodYear}`;
}

/** Year choices for the edition form: a few years back and one ahead. */
export function periodYearOptions(now = new Date()): number[] {
  const y = now.getFullYear();
  return [y - 4, y - 3, y - 2, y - 1, y, y + 1];
}

/** Suggested placement for "today" — prefills the edition form. */
export function currentPeriod(frequency?: string | null, now = new Date()): { year: number; index: number } {
  const year = now.getFullYear();
  const count = periodsPerYear(frequency);
  if (!count) return { year, index: 1 };
  if (count === 52) return { year, index: Math.min(52, isoWeek(now)) };
  if (count === 26) return { year, index: Math.min(26, Math.ceil(isoWeek(now) / 2)) };
  if (count === 12) return { year, index: now.getMonth() + 1 };
  if (count === 6) return { year, index: Math.floor(now.getMonth() / 2) + 1 };
  if (count === 4) return { year, index: Math.floor(now.getMonth() / 3) + 1 };
  return { year, index: 1 };
}

/** Plain ISO-style week number (1–52), good enough as a form default. */
function isoWeek(now: Date): number {
  const start = new Date(now.getFullYear(), 0, 1);
  const days = Math.floor((now.getTime() - start.getTime()) / 86_400_000);
  return Math.max(1, Math.ceil((days + 1) / 7));
}

/** Validate the publisher's period selection coming from an API body.
 *  Both fields present → checked numbers; neither → cleared (legacy ordering);
 *  anything else → a friendly error. Annually magazines always get index 1. */
export function parsePeriodInput(
  frequency: string | null | undefined,
  raw: { periodYear?: unknown; periodIndex?: unknown }
): { ok: true; year: number | null; index: number | null } | { ok: false; error: string } {
  const hasYear = raw.periodYear !== undefined && raw.periodYear !== null && raw.periodYear !== "";
  const hasIndex = raw.periodIndex !== undefined && raw.periodIndex !== null && raw.periodIndex !== "";

  if (!hasYear && !hasIndex) return { ok: true, year: null, index: null };

  const year = Number(raw.periodYear);
  const index = Number(raw.periodIndex);
  const count = periodsPerYear(frequency);
  const effIndex = count === 1 ? 1 : index; // Annually: the year is the whole placement

  if (hasYear && !Number.isInteger(year) || (year < 2000 || year > 2100))
    return { ok: false, error: "Please pick a valid year (2000–2100)." };
  if (!hasYear) return { ok: false, error: "Select the year this edition belongs to." };
  if (count !== 1 && !hasIndex) return { ok: false, error: `Select where this edition falls in ${frequency}.` };
  if (!Number.isInteger(effIndex) || effIndex < 1 || (count && effIndex > count))
    return { ok: false, error: count ? `Pick a period between 1 and ${count}.` : "Pick a valid period." };

  return { ok: true, year, index: effIndex };
}

/** Chronological sort, newest period first. Editions with a period sort by
 *  (periodYear desc, periodIndex desc); editions without one keep the legacy
 *  publishedAt order and follow all periodised editions. */
export function sortByPeriodDesc<T>(
  rows: T[],
  get: (row: T) => { periodYear?: number | null; periodIndex?: number | null; publishedAt?: Date | string | null }
): T[] {
  const key = (row: T): [number, number, number] => {
    const { periodYear, periodIndex, publishedAt } = get(row);
    const published = publishedAt ? new Date(publishedAt).getTime() : 0;
    if (periodYear && periodIndex) return [periodYear, periodIndex, published];
    return [0, 0, published]; // legacy edition — sorts after every periodised one
  };
  return [...rows].sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    for (let i = 0; i < 3; i++) {
      if (ka[i] !== kb[i]) return kb[i] - ka[i];
    }
    return 0;
  });
}
