# Dot54 — Google Play News & Magazines compliance changes

Date: 24 December 2026
Repo: https://github.com/Brandweaversa/pigeon-press-code (branch: default, commit 0c54304)

## Why these changes

Google Play rejected the app (version code 1) under the **News and Magazines policy**,
citing:

1. No dedicated website **and** in-app page that is easy to find and clearly shows
   relevant contact information.
2. No clearly labelled "Contact us" section in the app and on the website.
3. Contact information (email address or phone number) related to the app/developer
   must be provided (social media does not count).
4. The News and Magazines declaration form's contact information URL must be updated.
5. Content must be less than 3 months old; articles must carry their original source
   (author/publisher).

## Changes made (all verified with a clean `next build`)

### 1. New public page: `/contact` (NEW — src/app/contact/page.tsx)
A clearly labelled **Contact us** page showing:
- Email: operations@pigeoncomms.co.za (clickable mailto)
- Phone: +27 82 847 6087 (clickable tel: link)
- Operator: Pigeon Advertising and Communications (Pty) Ltd, South Africa
- Company website: www.pigeoncomms.co.za — Newsstand: dot54.africa
- A dedicated publisher-application contact block
This page serves BOTH the "in-app contact page" and the "website contact page"
requirement (the Play package is a PWA/TWA of the same site), and it is the URL to
put in the declaration form's contact information field.

### 2. New public page: `/about` (NEW — src/app/about/page.tsx)
About Dot54 page: what the newsstand is, who operates it (Pigeon Advertising and
Communications (Pty) Ltd), and an explicit **Content and sourcing** section stating
that every edition shows its original source: magazine title, issue/period, publish
date, publishing company, and publisher contact details.

### 3. Contact links made easy to find (3 surfaces)
- `src/components/app-shell.tsx` — footer now has **About** and **Contact us** links
  (visible on every screen, above the mobile tab bar).
- `src/components/views/profile-page.tsx` — Profile screen now has **About Dot54**
  and **Contact us** rows.
- `src/app/legal/[slug]/page.tsx` — Privacy/Terms pages now link to About + Contact.

### 4. Source attribution in the reader (flipbook overlay)
- `src/lib/store.ts` — reader payload now carries `publisher`.
- `src/components/views/edition.tsx` — opens the reader with the publisher's company
  name.
- `src/components/app-shell.tsx` — reader header now shows
  `Source: <magazine> — <publisher company>`.
Combined with the existing PublisherCard (publisher logo, description, contact email)
on every edition and magazine page, this satisfies "original sources (publisher)".

### 5. Consistency fix
- `src/app/account/delete/page.tsx` — account-deletion requests now go to
  **operations@pigeoncomms.co.za** (was admin@pigeoncomms.co.za, which reviewers may
  treat as a dead end; one email, consistently used).
- `README.md` — deploy step now references `dot54.africa` instead of the
  never-implemented `pac.pigeoncomms.co.za`.

### 6. Security cleanup
- Deleted `src/app/api/debug-env/route.ts` (a temporary route, live in production at
  /api/debug-env, that disclosed environment probes and the Vercel deployment URL).
- See the report for required secret rotation (DB password and NEXTAUTH_SECRET were
  shared in plaintext).

## Not changed (already compliant)
- Manifest already declares `categories: ["news", "magazines"]` — matches the
  News & Magazines category.
- No subscription/paywall — the "content preview before purchase" rule does not apply.
- Ad banners exist but are not the app's primary purpose.
- Live content freshness verified on 24 Dec 2026 via the public feed:
  all 11 editions from 2 magazines (asambè, TravelPassport Africa) were published
  on 2026-12-19 — well inside the 3-month window. Keep a release schedule going.
