# Waiting for Carl's go

Each file here changes the live database. None is applied until Carl says yes to that file. They were run together, in
this order, on a throwaway copy built from `migrations/` (26 Dec 2026): 85 checks passed, and running one twice does no harm.

| Order | File | What people notice | Switch in `assets/js/data.js` |
|---|---|---|---|
| 1 | `20261210120000_free_counts.sql` | A Keeper marks a room taken and it shows at once, with no new check | `freeCounts: true` |
| 2 | `20261216130000_views_read_only.sql` | Nothing. The two public views become read-only | none |
| 3 | `20261226100000_room_taken.sql` | "Tell me when it's free", and the "Still free?" emails | `roomAlerts: true` |
| 4 | `20261226110000_safe_messages.sql` | Sign in before messaging a Keeper, Block, Report, three blocks pause a person | `safeMessages: true` |
| 5 | `20261226120000_two_photos.sql` | Live with 2 photos, new photos without leaving search, photo requests, the photo link | `twoPhotos: true` |

How to switch on, in this order:

1. Put the site live with every switch still off (the emails are read from the live site).
2. Deploy the functions: `supabase functions deploy notify --no-verify-jwt` (as before) and
   `supabase functions deploy photo-link --no-verify-jwt` (new; the person at the house has no account).
3. Apply the approved files, top to bottom. File 5 needs file 1.
4. Set the switches for the approved files to `true`, push, and check the site.
5. Move the applied files to `migrations/`.

Help, Privacy, Terms and the Keeper standards change by themselves with the switches (end of `assets/js/pages.js` and
`pages.tl.js`), so they never promise something that is not on.
