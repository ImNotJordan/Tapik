# SEO plan

How tapik.online gets found on Google. Tick a box when the item is live, and add the date.

The Lighthouse SEO score is already 100, but that is only a technical checklist. Ranking comes from
pages that match what people search for, a local presence, and links from other sites.

## Done

- [x] `robots.txt`: keeps Studio, the client portal, invites and the APIs out of search (2026-12-07)
- [x] `sitemap.xml` (home page only) (2026-12-07)
- [x] Canonical links on the home page and on every card (2026-12-07)
- [x] Share preview for the home page: title, description and image (2026-12-07)
- [x] Faster home page: first paint 3.2 s → 1.4 s, page weight about halved (2026-12-07)

## 1. Small code changes

- [x] **Words people search for.** Title: "Tapik: NFC & Digital Business Cards in the Philippines". The line under
      the main heading now says what Tapik is and where; the share preview keeps the tagline. (2026-12-08)
- [x] **Hide the sample cards from Google.** Carmela, Joel, Lia and the other made-up sample people get "noindex".
      Visitors can still open them. Real client cards are unaffected. (2026-12-08)
- [x] **Link "Powered by Tapik" on every card to the home page.** Same look, opens in a new tab. Clients can still
      hide it. (2026-12-08)
- [x] **Structured data for the business.** Name, Zamboanga City (city only), tapiccard@gmail.com and the Facebook page.
      Details live in `lib/brand.ts` (`supportEmail`, `facebookUrl`, `city`). (2026-12-08)
- [x] **A real favicon.** The Tapik mark (logo option C, "Signal-t") on a dark tile replaces the default Next.js
      icon: browser tabs, iPhone home screen and Google's search results. (2026-12-08)
- [x] **A logo in the structured data**: `public/brand/tapik-icon-512.png`. (2026-12-08)
      All icons come from `node scripts/make-icons.mjs`; re-run it if the mark changes.

## 2. Content (biggest ranking lever)

- [x] **Pricing page** at `/pricing` (2026-12-10). Prices come from the admin (Settings → Templates & pricing), with
      the same rule used to charge, so the page never needs editing by hand. Hidden designs are left out. Changes show
      within about 15 minutes. The card itself says "message us": it has no price in the admin.
- [x] **"How NFC business cards work" page with a FAQ** at `/how-it-works` (2026-12-10). Copy lives in
      `lib/how-it-works.ts`, with the owner's answers on payment (bank transfer or InstaPay, Maya, cash), delivery,
      timing (about 1 to 3 days in the city) and renewal (none). Prices stay on `/pricing`; `npm run test:gallery`
      fails if a price, GCash or a "forever" promise appears. Linked from the menu and the footer.
- [x] **One page per audience**, each showing matching template examples (2026-12-10). Copy lives in
  `lib/audiences.ts`; `npm run test:gallery` checks every claim against the templates. Linked from the footer.
  - [x] Real estate agents: `/for/real-estate-agents`
  - [x] Clinics and doctors: `/for/clinics-and-doctors`
  - [x] Cafés and restaurants: `/for/cafes-and-restaurants`
  - [x] Churches and community groups: `/for/churches-and-community-groups`
- [x] **Public template gallery**: `/templates`, plus one page per template with a live sample card and
  its colour themes. Client-made templates (DMV Gates, Hyacinth Executive) are left out. (2026-12-08)
- [x] Add each new page to `app/sitemap.ts`: gallery, template pages, audience pages, Pricing and How it works
      (2026-12-11; 30 addresses). Keep adding new public pages there.

## 3. Off-site (owner)

- [x] Submit `https://tapik.online/sitemap.xml` in Google Search Console (2026-12-10). It first showed "Sitemap could not be
      read", a common first-time glitch; the file itself checks out. If it doesn't show Success with 28 pages within a few
      days, remove it (⋮ → Remove sitemap) and submit it again.
- [x] After section 1 is live: Search Console → URL Inspection → `https://tapik.online/` → Request indexing (2026-12-10;
      also `/templates` and the four `/for/…` pages)
- [x] Check the business details in Google's Rich Results Test (search.google.com/test/rich-results) (2026-12-10):
      Organization valid. Two optional warnings (street address, postal code) are expected: the site shows the city only.
- [x] **Google Business Profile** for Tapik in Zamboanga City (set up 2026-12-10): service business, address hidden.
      Logo, cover and two product photos are in `tapik-logos/` (not in the repo).
  - [ ] Verification finished (Google reviews the video or code; usually a few days)
  - [ ] Ask happy clients for reviews (Profile → Ask for reviews → share the link; no rewards for reviews)
- [x] Link to tapik.online from the Facebook page (2026-12-10: About → Links, public)
- [ ] Link from marketplace listings and local directories
- [ ] In 2–4 weeks, check Search Console for the searches people actually use, and write pages for them

## 4. Decision needed

- [ ] **Client cards in Google.** Cards are left out of the sitemap on purpose: it's the client's call.
      Option: an opt-in setting per card ("show my card when people google my name"), which adds the card to
      the sitemap and gives it its own structured data. Decide yes or no, then build it if yes.
