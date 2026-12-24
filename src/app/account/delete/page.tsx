import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Delete Account",
  description: "Request deletion of your Dot54 account and associated data.",
};

export default function DeleteAccountPage() {
  const subject = encodeURIComponent("Account and data deletion request");
  const body = encodeURIComponent(
    "Please delete my Dot54 account and associated personal data.\n\nAccount email:\nReason (optional):\n"
  );
  const mailto = `mailto:operations@pigeoncomms.co.za?subject=${subject}&body=${body}`;

  return (
    <main className="mx-auto min-h-screen w-full max-w-2xl px-5 py-10 sm:px-8">
      <nav className="mb-8 text-sm text-primary">
        <Link href="/" className="font-semibold">Dot54</Link>
      </nav>

      <article className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-black/10 sm:p-8">
        <h1 className="text-3xl font-bold tracking-tight text-black">Request account deletion</h1>
        <p className="mt-4 text-base leading-7 text-black/70">
          To request deletion of your Dot54 account and associated personal data, send us a
          deletion request from the email address associated with your account.
        </p>

        <div className="mt-6">
          <a
            href={mailto}
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-red-700 px-5 py-3 font-semibold text-white hover:bg-red-800"
          >
            Email account deletion request
          </a>
        </div>

        <h2 className="mt-8 text-lg font-semibold text-black">What will be deleted</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-black/70">
          <li>Your account, email address, display name, and password hash</li>
          <li>Your favourites, notifications, ratings, and push subscriptions</li>
          <li>Publisher profiles and uploaded publisher data, where applicable</li>
          <li>Magazines and editions published by the account, where applicable</li>
        </ul>

        <p className="mt-6 text-sm leading-6 text-black/55">
          Requests are handled from the account email address for verification. Published
          content may remain temporarily available while the request is being processed.
        </p>
      </article>
    </main>
  );
}
