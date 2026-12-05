-- Applied 5 Dec 2026 on Carl's go (shown to him first). Was supabase/pending/answer_time.sql.
-- "Usually answers within ..." for the Keeper part of the room page (concept round, 4 Dec).
--
-- What changes: one new read-only column, answers_within, in the public view of live listings. No table changes.
-- How it is worked out, per Keeper: every renter message from the last 90 days that is at least a day old or already
-- answered, and the time until the Keeper's first reply (no reply counts as never). The middle value of those times
-- gives a band: 'hour' (within an hour), 'hours' (within 6 hours) or 'day' (within a day). Fewer than 3 such
-- messages, or a slower middle value, gives nothing, and the page then says nothing about answer times.
-- What leaves the database: only that one word. No counts, no message text, no names, no times of day.
-- Undo: run the view as it was in migrations/20261201120000_id_check_only.sql.

create or replace view public.listings_public with (security_invoker = false) as
  select l.id, l.name, l.place_type, l.gender, l.description, l.area, l.lat, l.lng, l.rooms, l.advance_months, l.deposit_months, l.bills,
         l.available_from, l.amenities, l.rules, l.photos, l.host_name, l.created_at, l.published_at,
         case when l.plan_until is not null and l.plan_until >= (now() at time zone 'Asia/Manila')::date then l.plan end as plan,
         l.sample,
         (select max(c.decided_at) from public.keeper_checks c where c.keeper_id = l.owner_id and c.status = 'passed') as checked_at,
         (select case when count(*) >= 3 then
                   case when percentile_cont(0.5) within group (order by a.secs) <= 3600 then 'hour'
                        when percentile_cont(0.5) within group (order by a.secs) <= 6 * 3600 then 'hours'
                        when percentile_cont(0.5) within group (order by a.secs) <= 86400 then 'day' end end
            from (select coalesce(extract(epoch from (min(m.created_at) - i.created_at))::float8, 1e9::float8) as secs
                    from public.inquiries i
                    join public.listings o on o.id = i.listing_id and o.owner_id = l.owner_id
                    left join public.inquiry_messages m on m.inquiry_id = i.id and m.sender_role = 'keeper'
                   where i.created_at > now() - interval '90 days'
                   group by i.id, i.created_at
                  having min(m.created_at) is not null or i.created_at < now() - interval '1 day') a) as answers_within
  from public.listings l where l.status = 'live';
grant select on public.listings_public to anon, authenticated;
