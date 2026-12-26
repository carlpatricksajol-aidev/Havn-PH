-- A place can go live with two photos, and gets help reaching five (Carl, 25-26 Dec 2026: "how do we handle if a keeper
-- only has 1-2 photos to put into their listing?").
--
-- PENDING: not applied. Apply only with Carl's go, after 20261210120000_free_counts.sql (listings_guard below holds both).
--
-- What changes for people:
--   1. A listing can be sent for review with 2 photos when one shows the room and one the CR (today: 5 photos).
--      The team still checks every listing before it goes live.
--   2. Adding a photo to a live place no longer takes it off search. The new photo waits, marked, until the team has
--      looked at it; renters see the place with its checked photos meanwhile. Changing the order, the cover, what a photo
--      shows, or removing one shows at once, as long as the checked photos left still pass rule 1. Everything else in a
--      live listing still goes back to review, as today.
--   3. Signed-in renters can ask for a photo that is missing (the bed, the kitchen ...). The Keeper sees how many asked,
--      never who.
--   4. A Keeper can send someone at the house a link to take the missing photos. The link works for 3 days, takes at
--      most 10 photos, and can do nothing else. The photos wait for the Keeper to add them (supabase/functions/photo-link).
-- Undo: at the bottom of this file.

begin;

-- 1. Enough photos? 5 or more, or 2 or more with the room and the CR among them. (ECS.photosOk in assets/js/accounts.js.)
create or replace function public.photos_ok(photos jsonb) returns boolean
language sql immutable set search_path = public as $$
  select jsonb_array_length(coalesce(photos, '[]'::jsonb)) >= 5
      or (jsonb_array_length(coalesce(photos, '[]'::jsonb)) >= 2 and photos @> '[{"part":"room"}]'::jsonb and photos @> '[{"part":"cr"}]'::jsonb)
$$;
create or replace function public.listing_ready(l public.listings) returns boolean language sql immutable as $$
  select coalesce(char_length(trim(l.name)) >= 4, false)
     and l.place_type is not null and l.gender is not null
     and coalesce(char_length(trim(l.description)) >= 40, false)
     and l.area is not null and l.address is not null and l.lat is not null and l.lng is not null
     and jsonb_array_length(l.rooms) > 0
     and l.advance_months is not null and l.deposit_months is not null
     and cardinality(l.amenities) >= 1 and (l.rules ? 'visitors')
     and public.photos_ok(l.photos)   -- was: jsonb_array_length(l.photos) >= 5
     and l.contact_mobile is not null and l.confirmed;
$$;

-- 2. Photos on a live place ------------------------------------------------------------------------------------------
-- The checked ones only (what renters see), and the same list without the mark.
create or replace function public.photos_checked(photos jsonb) returns jsonb
language sql immutable set search_path = public as $$
  select coalesce(jsonb_agg(e order by o), '[]'::jsonb) from jsonb_array_elements(coalesce(photos, '[]'::jsonb)) with ordinality as t(e, o)
  where not (e ? 'wait')
$$;
create or replace function public.photos_plain(photos jsonb) returns jsonb
language sql immutable set search_path = public as $$
  select coalesce(jsonb_agg(case when jsonb_typeof(e) = 'object' then e - 'wait' else e end order by o), '[]'::jsonb)
  from jsonb_array_elements(coalesce(photos, '[]'::jsonb)) with ordinality as t(e, o)
$$;
-- A Keeper's new list of photos, with the mark put on every photo that was not there and checked before (the same file
-- and the same address), whatever the browser sent.
create or replace function public.photos_marked(was jsonb, now_ jsonb) returns jsonb
language sql immutable set search_path = public as $$
  select coalesce(jsonb_agg(case
           when jsonb_typeof(e) <> 'object' then jsonb_build_object('url', e, 'wait', true)
           when exists (select 1 from jsonb_array_elements(coalesce(was, '[]'::jsonb)) as w(x)
                         where x ->> 'path' = e ->> 'path' and x ->> 'url' = e ->> 'url' and not (x ? 'wait')) then e - 'wait'
           else e || '{"wait":true}'::jsonb end order by o), '[]'::jsonb)
  from jsonb_array_elements(coalesce(now_, '[]'::jsonb)) with ordinality as t(e, o)
$$;

-- What owners may and may not do. Admins may do anything. This is the version in 20261210120000_free_counts.sql plus the
-- lines marked "two photos".
create or replace function public.listings_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  content_changed boolean;
begin
  new.updated_at := now();
  if public.is_admin() then
    if new.status = 'live' and old.status is distinct from 'live' then
      new.published_at := now(); new.review_note := null;
      new.photos := public.photos_plain(new.photos);   -- two photos: approving the place approves every photo in it
    end if;
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.status := 'draft'; new.review_note := null; new.published_at := null; new.submitted_at := null; new.host_name := null;
    new.photos := public.photos_plain(new.photos);   -- two photos
    return new;
  end if;
  -- Owners can never set these themselves.
  new.review_note := old.review_note; new.published_at := old.published_at; new.owner_id := old.owner_id; new.host_name := old.host_name;
  -- two photos: on a live or paused place a new photo waits for a check; elsewhere the mark means nothing
  if old.status in ('live', 'paused') then
    if new.photos is distinct from old.photos then new.photos := public.photos_marked(old.photos, new.photos); end if;
  else
    new.photos := public.photos_plain(new.photos);
  end if;
  content_changed := (new.name, new.place_type, new.gender, new.description, new.area, new.address, new.lat, new.lng,
    public.rooms_without_counts(new.rooms),   -- free counts: a count alone is not a change review needs to see
    new.advance_months, new.deposit_months, new.bills, new.available_from, new.amenities, new.rules, new.contact_mobile)
    is distinct from (old.name, old.place_type, old.gender, old.description, old.area, old.address, old.lat, old.lng,
    public.rooms_without_counts(old.rooms),
    old.advance_months, old.deposit_months, old.bills, old.available_from, old.amenities, old.rules, old.contact_mobile)
    -- two photos: a photo change needs a full review only when the checked photos left are not enough
    or (new.photos is distinct from old.photos and not public.photos_ok(public.photos_checked(new.photos)));
  if old.status = 'removed' then raise exception 'This listing was removed.'; end if;
  -- free counts: when only the counts changed on a live or paused place they show at once (no review), so each one
  -- must be a sensible number.
  if not content_changed and new.rooms is distinct from old.rooms and old.status in ('live', 'paused')
     and not public.room_counts_ok(new.rooms) then
    raise exception 'Rooms free must be a whole number from 0 to 200.';
  end if;
  if new.status is distinct from old.status then
    if new.status = 'review' and old.status in ('draft', 'changes') then
      if not public.listing_ready(new) then raise exception 'A few steps still need your details.'; end if;
      new.submitted_at := now();
      new.host_name := (select split_part(coalesce(full_name, ''), ' ', 1) from public.profiles where id = old.owner_id);
    elsif new.status = 'paused' and old.status = 'live' and not content_changed then null;
    elsif new.status = 'live' and old.status = 'paused' and not content_changed then null;
    else raise exception 'That change is not allowed.';
    end if;
  elsif content_changed and old.status in ('live', 'paused') then
    -- Edits to a live listing are checked again before they show.
    if not public.listing_ready(new) then raise exception 'A few steps still need your details.'; end if;
    new.status := 'review'; new.submitted_at := now();
  end if;
  return new;
end $$;

-- The team hears about new photos on a live place (one email per save that adds some).
create or replace function public.on_new_photos() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'live' and jsonb_array_length(new.photos) - jsonb_array_length(public.photos_checked(new.photos))
      > jsonb_array_length(old.photos) - jsonb_array_length(public.photos_checked(old.photos)) then
    perform public.notify('photos-new', jsonb_build_object('listing_id', new.id));
  end if;
  return new;
end $$;
drop trigger if exists listings_new_photos on public.listings;
create trigger listings_new_photos after update of photos on public.listings for each row execute function public.on_new_photos();

-- What renters see: the same view as in 20261216120000_walks.sql, with the checked photos only.
create or replace view public.listings_public with (security_invoker = false) as
  select l.id, l.name, l.place_type, l.gender, l.description, l.area, l.lat, l.lng, l.rooms, l.advance_months, l.deposit_months, l.bills,
         l.available_from, l.amenities, l.rules, public.photos_checked(l.photos) as photos, l.host_name, l.created_at, l.published_at,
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
                  having min(m.created_at) is not null or i.created_at < now() - interval '1 day') a) as answers_within,
         l.walks
  from public.listings l where l.status = 'live';
grant select on public.listings_public to anon, authenticated;

-- 3. "Ask for a photo of the bed" --------------------------------------------------------------------------------------
create table if not exists public.photo_asks (
  listing_id  uuid not null references public.listings(id) on delete cascade,
  part        text not null check (part in ('room', 'cr', 'bed', 'kitchen', 'outside')),
  renter_id   uuid not null references public.profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (listing_id, part, renter_id)
);
alter table public.photo_asks enable row level security;
drop policy if exists "photo asks: renter reads own" on public.photo_asks;
create policy "photo asks: renter reads own" on public.photo_asks for select to authenticated using (renter_id = auth.uid());
revoke all on public.photo_asks from anon, authenticated;
grant select on public.photo_asks to authenticated;
create or replace function public.ask_photo(lid uuid, what text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Please sign in first.'; end if;
  if not exists (select 1 from public.listings where id = lid and status = 'live' and owner_id <> auth.uid()) then raise exception 'ask_gone'; end if;
  if (select count(*) from public.photo_asks where renter_id = auth.uid() and created_at > now() - interval '1 day') >= 20 then
    raise exception 'Too many messages. Please wait a little and try again.';
  end if;
  insert into public.photo_asks (listing_id, part, renter_id) values (lid, what, auth.uid()) on conflict do nothing;
end $$;
revoke all on function public.ask_photo(uuid, text) from public, anon;
grant execute on function public.ask_photo(uuid, text) to authenticated;

-- 4. The link for someone at the house ---------------------------------------------------------------------------------
create table if not exists public.photo_links (
  token       uuid primary key default gen_random_uuid(),
  listing_id  uuid not null references public.listings(id) on delete cascade,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '3 days'
);
create index if not exists photo_links_listing_idx on public.photo_links (listing_id);
alter table public.photo_links enable row level security;   -- no policies: the functions and the server only
revoke all on public.photo_links from anon, authenticated;

create table if not exists public.photo_inbox (
  id          uuid primary key default gen_random_uuid(),
  listing_id  uuid not null references public.listings(id) on delete cascade,
  token       uuid references public.photo_links(token) on delete set null,
  part        text not null check (part in ('room', 'cr', 'bed', 'kitchen', 'outside')),
  path        text not null, url text not null, w int, h int,
  created_at  timestamptz not null default now()
);
create index if not exists photo_inbox_listing_idx on public.photo_inbox (listing_id);
alter table public.photo_inbox enable row level security;
drop policy if exists "inbox photos: keeper reads own" on public.photo_inbox;
drop policy if exists "inbox photos: keeper removes own" on public.photo_inbox;
create policy "inbox photos: keeper reads own" on public.photo_inbox for select to authenticated using (listing_id in (select id from public.listings where owner_id = auth.uid()));
create policy "inbox photos: keeper removes own" on public.photo_inbox for delete to authenticated using (listing_id in (select id from public.listings where owner_id = auth.uid()));
revoke all on public.photo_inbox from anon, authenticated;
grant select, delete on public.photo_inbox to authenticated;

-- The Keeper's link for a place: the one that still works for a day or more, or a new one.
create or replace function public.photo_link(lid uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare tok uuid;
begin
  if not exists (select 1 from public.listings where id = lid and owner_id = auth.uid() and status <> 'removed') then raise exception 'ask_gone'; end if;
  select token into tok from public.photo_links where listing_id = lid and expires_at > now() + interval '1 day' order by created_at desc limit 1;
  if tok is null then
    if (select count(*) from public.photo_links where listing_id = lid and created_at > now() - interval '1 day') >= 5 then
      raise exception 'Too many messages. Please wait a little and try again.';
    end if;
    insert into public.photo_links (listing_id) values (lid) returning token into tok;
  end if;
  return tok;
end $$;
revoke all on function public.photo_link(uuid) from public, anon;
grant execute on function public.photo_link(uuid) to authenticated;

-- For the signed-in Keeper: how many renters asked for each photo a place does not show yet.
create or replace function public.keeper_photo_asks() returns setof jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('listing_id', l.id, 'part', a.part, 'n', count(*))
  from public.photo_asks a join public.listings l on l.id = a.listing_id and l.owner_id = auth.uid()
  where not (l.photos @> jsonb_build_array(jsonb_build_object('part', a.part)))
  group by l.id, a.part
$$;
revoke all on function public.keeper_photo_asks() from public, anon;
grant execute on function public.keeper_photo_asks() to authenticated;

commit;

-- Undo: run listing_ready from migrations/20261111000000_ecstay_core.sql, listings_guard from 20261210120000_free_counts.sql and the
-- view from migrations/20261216120000_walks.sql again, then:
--   drop trigger listings_new_photos on public.listings;
--   drop function public.on_new_photos(), public.photos_marked(jsonb, jsonb), public.photos_checked(jsonb), public.photos_plain(jsonb),
--     public.photos_ok(jsonb), public.ask_photo(uuid, text), public.photo_link(uuid), public.keeper_photo_asks();
--   drop table public.photo_inbox, public.photo_links, public.photo_asks;
-- (Places that went live with fewer than 5 photos stay live; the next change to one of them would then ask for 5.)
