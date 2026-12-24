import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Contact us",
  description:
    "Contact the Dot54 team — operated by Pigeon Advertising and Communications (Pty) Ltd.",
};

const EMAIL = "operations@pigeoncomms.co.za";
const PHONE_DISPLAY = "+27 82 847 6087";
const PHONE_TEL = "+27828476087";

export default function ContactPage() {
  const subject = encodeURIComponent("Dot54 — support / feedback");
  const mailto = `mailto:${EMAIL}?subject=${subject}`;

  return (
    <main className="mx-auto min-h-screen w-full max-w-2xl px-5 py-10 sm:px-8">
      <nav className="mb-8 flex flex-wrap gap-x-5 gap-y-2 text-sm text-primary">
        <Link href="/" className="font-semibold">Dot54</Link>
        <Link href="/about">About</Link>
        <Link href="/contact">Contact us</Link>
        <Link href="/legal/privacy">Privacy Policy</Link>
      </nav>

      <article className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-black/10 sm:p-8">
        <h1 className="text-3xl font-bold tracking-tight text-black">Contact us</h1>
        <p className="mt-4 text-base leading-7 text-black/70">
          Dot54 is operated by <strong className="font-semibold text-black">
            Pigeon Advertising and Communications (Pty) Ltd
          </strong>
          . If you have a question about the app, the magazines on the newsstand, your
          account, or a content concern, contact us directly — we reply to every message.
        </p>

        <div className="mt-7 space-y-4">
          <div className="rounded-2xl bg-black/[0.03] p-5 ring-1 ring-black/5">
            <p className="text-xs font-semibold uppercase tracking-wide text-black/45">
              Email us
            </p>
            <a
              href={mailto}
              className="mt-1 inline-flex flex-wrap items-center gap-2 text-lg font-semibold text-primary hover:underline"
            >
              {EMAIL}
            </a>
            <p className="mt-1 text-sm leading-6 text-black/60">
              General support, feedback, account queries and content complaints. For faster
              account deletion, use the{" "}
              <Link href="/account/delete" className="font-medium text-primary underline">
                account deletion page
              </Link>
              .
            </p>
          </div>

          <div className="rounded-2xl bg-black/[0.03] p-5 ring-1 ring-black/5">
            <p className="text-xs font-semibold uppercase tracking-wide text-black/45">
              Call us
            </p>
            <a
              href={`tel:${PHONE_TEL}`}
              className="mt-1 inline-flex items-center gap-2 text-lg font-semibold text-primary hover:underline"
            >
              {PHONE_DISPLAY}
            </a>
            <p className="mt-1 text-sm leading-6 text-black/60">
              Phone and WhatsApp during South African business hours.
            </p>
          </div>

          <div className="rounded-2xl bg-black/[0.03] p-5 ring-1 ring-black/5">
            <p className="text-xs font-semibold uppercase tracking-wide text-black/45">
              Publishers
            </p>
            <p className="mt-1 text-sm leading-6 text-black/70">
              Want to publish your magazine on Dot54? Email{" "}
              <a href={`mailto:${EMAIL}?subject=${encodeURIComponent("Dot54 — publisher application")}`} className="font-medium text-primary underline">
                {EMAIL}
              </a>{" "}
              with your magazine name, description and cover art, and our team will help you
              set up your publisher account.
            </p>
          </div>
        </div>

        <div className="mt-7 rounded-2xl border border-black/10 p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-black/45">
            Operator details
          </p>
          <p className="mt-1 text-sm leading-6 text-black/70">
            Pigeon Advertising and Communications (Pty) Ltd — South Africa.
            <br />
            Company website:{" "}
            <a
              href="https://www.pigeoncomms.co.za"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-primary underline"
            >
              www.pigeoncomms.co.za
            </a>
            <br />
            Newsstand website:{" "}
            <a href="/" className="font-medium text-primary underline">
              dot54.africa
            </a>
          </p>
        </div>
      </article>
    </main>
  );
}
