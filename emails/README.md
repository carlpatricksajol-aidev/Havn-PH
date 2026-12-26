# ECStay emails

Every email ECStay sends, rebuilt 5 Dec 2026 in the site's new look: ivory page, a white card with rounded corners,
Bricolage Grotesque headlines and Figtree text (Gmail and Outlook show Helvetica or Arial instead), one evergreen pill
button, and the site's footer (the hill, then evergreen). Good news gets a picture painted by the site's own code (the
Davao scene) with Kapi as the site shows him, the 3D render (a house key for Keepers, his backpack for renters, a wave
when a listing goes live); money, IDs, review notes and scam warnings stay straight and plain, with no Kapi.

```
emails/
  src/account.mjs    renter welcome and sign-in code layouts, using assets/email/kapi-peek.png and kapi-keys.png
  src/blocks.mjs     the pieces: headline, text, button(s), steps, message bubble, facts, listing card, note,
                     "Stay safe" box, small picture, sign-in code. Each gives its HTML and its plain text.
  src/emails.mjs     every email: subject, preheader, why they got it, the data it uses, its picture, its pieces
  build.mjs          writes dist/: <name>.html, <name>.txt, subjects.json, supabase-otp.html
  art.mjs            draws the pictures into assets/email/ from the site's code (scene.js) and Kapi's renders
  preview.mjs        fills every email with sample data and photographs it (600, 375, 375 dark)
```

```
node emails/build.mjs                      # after any change in src/
node emails/art.mjs                        # after the scene or Kapi changes (site served on :5174)
node emails/preview.mjs [names] [--out dir] [--base http://localhost:5174]
```

Edit `src/`, never `dist/`. `build.mjs` refuses an email that uses a `{{placeholder}}` the sending code does not send
for it (the `data` list of each email mirrors `supabase/functions/notify/index.ts`).

## How they are sent

`supabase/functions/notify` reads `dist/` from the site (`SITE_URL/emails/dist/...`) when it sends, fills the
placeholders (HTML-escaped in the HTML, plain in the text and subject) and sends both through Resend. So a change here
reaches people only when the site is deployed. The pictures load from `SITE_URL/assets/email/`.

| Email | When | Data (besides `site_url`) |
|---|---|---|
| `sign-in-code` | an email code to sign in (in production Supabase sends `supabase-otp.html`, below) | `code` |
| `welcome` | a Keeper's account (once); has the turn-off link | `name`, `unsubscribe_url` |
| `welcome-renter` | a renter's account (once) | `name` |
| `listing-submitted` | a listing sent for review (also a copy to the team) | `name`, `listing_name`, `area`, `photo_url` |
| `listing-live` | a listing approved | `name`, `listing_name`, `listing_url` |
| `listing-needs-changes` | a listing sent back with a note | `name`, `listing_name`, `review_note`, `edit_url` |
| `finish-your-listing` | a draft untouched for a day (once); has the turn-off link | `name`, `steps_done` (0-6: picks `steps-N.png`), `edit_url`, `unsubscribe_url` |
| `new-inquiry` | a renter writes to a Keeper on a paid plan | `listing_name`, `renter_name`, `renter_mobile`, `move_in`, `message`, `sms_url`, `tel_url`, `inbox_url` |
| `new-inquiry-free` | a renter writes to a Keeper on the Free plan | `listing_name`, `renter_name`, `move_in`, `message`, `inbox_url` |
| `inquiry-sent` | to the renter, after they write | `listing_name`, `renter_mobile`, `move_in`, `message`, `inbox_url`, `near`, `search_url` |
| `new-reply` | a Keeper or the team answers a renter (once for lines within 6 hours) | `name`, `keeper`, `listing_name`, `message`, `inbox_url` |
| `still-free` | 14 days after a Keeper last told us how many are free, and once more 7 days later | `name`, `listing_name`, `free_line`, `yes_url`, `full_url` |
| `place-hidden` | no answer 7 days after the second one: the place is paused | `name`, `listing_name`, `yes_url` |
| `room-free` | to renters who tapped "Tell me when it's free", once | `listing_name`, `area`, `price`, `photo_url`, `listing_url` |
| `check-passed` | the Keeper's ID check passed | `name`, `shows`, `extra`, `keeper_url` |
| `check-failed` | the ID check did not pass | `name`, `reason`, `verify_url` |

## The sign-in code in Supabase

`dist/supabase-otp.html` is `sign-in-code` with Supabase's own variables (`{{ .Token }}`, `{{ .SiteURL }}`). It uses live text for the code. Publish the new Kapi PNGs alongside the email files.
Check that the email code lifetime is 10 minutes before enabling this copy.
After deployment, use the template for Magic link and Confirm signup in Supabase Auth with the subject
`{{ .Token }} is your ECStay sign-in code` (the code in the subject keeps Gmail from stacking new codes under old
ones in one thread). Until then Supabase keeps sending the old one.

## Email-client notes

- Tables and inline styles, 600 wide; Outlook on Windows gets a fixed 600 table and Arial, and square corners.
- The `<style>` block holds only what inline styles cannot: phones (480 and narrower: tighter padding, full-width
  buttons) and dark mode (Apple Mail, iOS Mail; the logo swaps to the light one).
- Every picture has a plain colour behind it and alt text, so an email with images off still reads.
- The pictures are ECStay's own (the scene drawn by the site's code, Kapi rendered on ECStay's own image account; no
  stock). The scenes are JPEG to keep emails light (40 to 52 KB).
