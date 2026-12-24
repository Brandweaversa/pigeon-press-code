import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

const LEGAL_PAGES = ["privacy", "terms", "terms-of-use"] as const;
type LegalSlug = (typeof LEGAL_PAGES)[number];

async function getLegalPage(slug: string) {
  if (!LEGAL_PAGES.includes(slug as LegalSlug)) return null;
  return db.page.findUnique({ where: { slug } });
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const page = await getLegalPage(slug);
  return page ? { title: page.title, description: `${page.title} for Dot54.` } : {};
}

export default async function LegalPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const page = await getLegalPage(slug);
  if (!page) notFound();

  return (
    <main className="mx-auto min-h-screen w-full max-w-3xl px-5 py-10 sm:px-8">
      <nav className="mb-8 flex flex-wrap gap-x-5 gap-y-2 text-sm text-primary">
        <Link href="/">Dot54</Link>
        <Link href="/about">About</Link>
        <Link href="/contact">Contact us</Link>
        <Link href="/legal/privacy">Privacy Policy</Link>
        <Link href="/legal/terms">Terms and Conditions</Link>
        <Link href="/legal/terms-of-use">Terms of Use</Link>
      </nav>
      <article>
        <h1 className="text-3xl font-bold tracking-tight">{page.title}</h1>
        <p className="mt-2 text-sm text-black/55">
          Last updated {new Intl.DateTimeFormat("en", { dateStyle: "long" }).format(page.updatedAt)}
        </p>
        <div className="mt-8 whitespace-pre-wrap rounded-2xl bg-white p-6 text-base leading-7 text-black/80 shadow-sm ring-1 ring-black/10">
          {page.content}
        </div>
        {slug === "privacy" && (
          <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-5">
            <h2 className="font-semibold text-red-900">Request account deletion</h2>
            <p className="mt-1 text-sm leading-6 text-red-800">
              You can request deletion of your account and associated personal data from our
              {" "}
              <Link href="/account/delete" className="font-semibold underline">
                account deletion page
              </Link>
              .
            </p>
          </div>
        )}
      </article>
    </main>
  );
}
