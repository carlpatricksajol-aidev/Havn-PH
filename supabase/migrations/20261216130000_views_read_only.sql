-- The two public views become read-only for visitors and signed-in users (found 16 Dec 2026 while checking the walks
-- change, migrations/20261216120000_walks.sql).
--
-- Applied 26 Dec 2026 on Carl's go ("yes to all 5, make it live").
--
-- A view made in the public schema gets every privilege for anon and authenticated (Supabase's default privileges),
-- and listings_public can be written through: it is a plain view of one table, it runs as its owner (security_invoker
-- = false; the owner, postgres, bypasses row security) and listings does not force row security. So anyone with the
-- site's public key (it is in the site's code) could, through /rest/v1/listings_public:
--   - delete any live listing for good, with its ratings and view counts (they cascade), and
--   - change a live listing's words or photos (the guard then sends it back to review: off the site, and the team is
--     emailed).
--   Adding a listing that way fails (owner_id cannot be empty). listing_ratings cannot be written through (it groups
--   rows), but has the same grants.
-- The site only reads both views (accounts.js liveListings and liveRatings, api/page.js). After this, reading works as
-- before and any write through them is refused. A view added later needs the same lines.
-- Checked 16 Dec (look-only): every table in public has row security on; these are the only two views; nothing in the
-- app, api/ or the email function writes to either.

revoke insert, update, delete, truncate, references, trigger on public.listings_public from anon, authenticated;
revoke insert, update, delete, truncate, references, trigger on public.listing_ratings from anon, authenticated;
