import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "About Dot54",
  description:
    "Dot54 is a digital newsstand for independent African publishers, operated by Pigeon Advertising and Communications (Pty) Ltd.",
};

export default function AboutPage() {
  return (
    <main className="mx-auto min-h-screen w-full max-w-2xl px-5 py-10 sm:px-8">
      <nav className="mb-8 flex flex-wrap gap-x-5 gap-y-2 text-sm text-primary">
        <Link href="/" className="font-semibold">Dot54</Link>
        <Link href="/about">About</Link>
        <Link href="/contact">Contact us</Link>
        <Link href="/legal/privacy">Privacy Policy</Link>
      </nav>

      <article className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-black/10 sm:p-8">
        <h1 className="text-3xl font-bold tracking-tight text-black">About Dot54</h1>

        <h2 className="mt-6 text-lg font-semibold text-black">What Dot54 is</h2>
        <p className="mt-2 text-base leading-7 text-black/70">
          Dot54 is Africa&apos;s digital newsstand. Independent magazine publishers publish
          their latest editions on the platform, and readers discover, save and read them in
          one place. New editions appear in the Discover feed the moment their publisher
          releases them, so the newsstand is continuously refreshed with current content.
        </p>

        <h2 className="mt-6 text-lg font-semibold text-black">Who operates Dot54</h2>
        <p className="mt-2 text-base leading-7 text-black/70">
          Dot54 is developed and operated by{" "}
          <strong className="font-semibold text-black">
            Pigeon Advertising and Communications (Pty) Ltd
          </strong>
          , a South African media and communications company. Pigeon Advertising and
          Communications also runs{" "}
          <a
            href="https://www.pigeoncomms.co.za"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-primary underline"
          >
            www.pigeoncomms.co.za
          </a>
          .
        </p>

        <h2 className="mt-6 text-lg font-semibold text-black">Content and sourcing</h2>
        <p className="mt-2 text-base leading-7 text-black/70">
          Every magazine and edition on Dot54 is supplied by its publisher, who remains
          responsible for its content. Each edition clearly shows its original source: the
          magazine it belongs to, the issue or period it covers, the date it was published,
          and the publishing company behind it — including that publisher&apos;s contact
          details on the magazine and edition pages. Publishers are approved by the Dot54
          team before any of their content can appear on the newsstand.
        </p>

        <div className="mt-8 rounded-2xl bg-primary/5 p-5 ring-1 ring-primary/15">
          <p className="text-base leading-7 text-black/75">
            Questions, feedback or a content concern? We would like to hear from you.
          </p>
          <Link
            href="/contact"
            className="mt-3 inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-5 py-3 font-semibold text-primary-foreground hover:opacity-90"
          >
            Contact us
          </Link>
        </div>
      </article>
    </main>
  );
}
