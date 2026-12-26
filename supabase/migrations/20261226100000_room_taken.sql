-- "Room taken" (Carl, 25-26 Dec 2026: "how should we set up that when a room of a Keeper is already filled up ... a
-- button they will press and automatically it's gone in the website"; "build it. finish everything").
--
-- Applied 26 Dec 2026 on Carl's go ("yes to all 5, make it live").
--
-- What it adds. No existing column, row or rule changes.
--   1. room_alerts: a signed-in renter asks to be told when a full place has a room again. One email, once.
--   2. place_asks: when each Keeper last told us how many rooms are free, and the "Still free?" emails.
--        14 days without a word: first email. 7 days later: second email. 7 days later: the place is paused (hidden
--        from search, nothing deleted) and the Keeper gets one email with a button that brings it back.
--        Sample rooms and full places are never asked.
--   3. A job that runs once a day at 10:00 in Davao (needs the pg_cron extension, turned on here).
-- What leaves the database: a Keeper sees how many renters wait, never who. A renter sees only their own requests.
-- The link in the "Still free?" email carries a random key for that one place; it can only say "still free" or "full".
-- Emails need the new version of the notify function first (supabase/functions/notify: still-free, place-hidden, room-free).
-- Undo: at the bottom of this file.

begin;

-- How many beds and rooms are free in a place, added up.
create or replace function public.rooms_free(rooms jsonb) returns int
language sql immutable set search_path = public as $$
  select coalesce(sum(case when jsonb_typeof(e -> 'count') = 'number' then greatest((e ->> 'count')::numeric, 0) else 0 end), 0)::int
  from jsonb_array_elements(coalesce(rooms, '[]'::jsonb)) as t(e);
$$;

-- 1. "Tell me when it's free" ----------------------------------------------------------------------------------------
create table if not exists public.room_alerts (
  listing_id  uuid not null references public.listings(id) on delete cascade,
  renter_id   uuid not null references public.profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  told_at     timestamptz,
  primary key (listing_id, renter_id)
);
alter table public.room_alerts enable row level security;
drop policy if exists "alerts: renter reads own" on public.room_alerts;
create policy "alerts: renter reads own" on public.room_alerts for select to authenticated using (renter_id = auth.uid());
revoke all on public.room_alerts from anon, authenticated;
grant select on public.room_alerts to authenticated;

-- Ask, or stop asking. Only for a place that is live and has nothing free; at most 30 open requests per person.
create or replace function public.alert_me(lid uuid, wanted boolean) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Please sign in first.'; end if;
  if not wanted then
    delete from public.room_alerts where listing_id = lid and renter_id = auth.uid();
    return false;
  end if;
  if not exists (select 1 from public.listings l where l.id = lid and l.status = 'live' and l.owner_id <> auth.uid() and public.rooms_free(l.rooms) = 0) then
    raise exception 'alert_not_full';
  end if;
  if (select count(*) from public.room_alerts where renter_id = auth.uid() and told_at is null) >= 30 then
    raise exception 'alert_limit';
  end if;
  insert into public.room_alerts (listing_id, renter_id) values (lid, auth.uid())
    on conflict (listing_id, renter_id) do update set created_at = now(), told_at = null;
  return true;
end $$;
revoke all on function public.alert_me(uuid, boolean) from public, anon;
grant execute on function public.alert_me(uuid, boolean) to authenticated;

-- 2. "Still free?" ---------------------------------------------------------------------------------------------------
create table if not exists public.place_asks (
  listing_id    uuid primary key references public.listings(id) on delete cascade,
  token         uuid not null unique default gen_random_uuid(),   -- the key in the email's link
  confirmed_at  timestamptz not null default now(),               -- when the Keeper last told us (a count, a pause, an answer)
  asked_at      timestamptz,
  asks          int not null default 0,
  quiet_at      timestamptz                                       -- hidden because nobody answered
);
alter table public.place_asks enable row level security;   -- no policies: only the functions below touch it
revoke all on public.place_asks from anon, authenticated;

-- A change to the free counts or to live/paused is the Keeper telling us: the clock starts again. And when a place
-- goes from nothing free to something free while it is live, everyone waiting is told, once.
create or replace function public.on_rooms_free() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if new.status in ('live', 'paused') and (new.rooms is distinct from old.rooms or new.status is distinct from old.status) then
    insert into public.place_asks (listing_id) values (new.id)
      on conflict (listing_id) do update set confirmed_at = now(), asks = 0, asked_at = null, quiet_at = null;
  end if;
  if new.status = 'live' and public.rooms_free(new.rooms) > 0 and (old.status <> 'live' or public.rooms_free(old.rooms) = 0) then
    for r in update public.room_alerts set told_at = now() where listing_id = new.id and told_at is null returning renter_id loop
      perform public.notify('room-free', jsonb_build_object('listing_id', new.id, 'renter_id', r.renter_id));
    end loop;
  end if;
  return new;
end $$;
drop trigger if exists listings_rooms_free on public.listings;
create trigger listings_rooms_free after update on public.listings for each row execute function public.on_rooms_free();

-- What the page behind the email's link shows, for whoever holds the link: the place's name, area and free counts.
-- A link stops working 60 days after it was sent.
create or replace function public.still_free(tok uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('name', l.name, 'area', l.area, 'photo', l.photos -> 0 ->> 'url',
           'rooms', (select coalesce(jsonb_agg(jsonb_build_object('type', e ->> 'type', 'count', e -> 'count') order by o), '[]'::jsonb)
                       from jsonb_array_elements(l.rooms) with ordinality as x(e, o)),
           'state', case when a.quiet_at is not null then 'hidden' when public.rooms_free(l.rooms) = 0 then 'full' else 'free' end)
  from public.place_asks a join public.listings l on l.id = a.listing_id
  where a.token = tok and l.status in ('live', 'paused') and a.asked_at > now() - interval '60 days'
$$;
revoke all on function public.still_free(uuid) from public;
grant execute on function public.still_free(uuid) to anon, authenticated;

-- The answer: 'yes' (still free, and back on search if we had hidden it) or 'full' (nothing free).
create or replace function public.still_free_answer(tok uuid, answer text) returns text
language plpgsql security definer set search_path = public as $$
declare a public.place_asks; asked timestamptz;
begin
  select * into a from public.place_asks where token = tok and asked_at > now() - interval '60 days';
  if a.listing_id is null or not exists (select 1 from public.listings where id = a.listing_id and status in ('live', 'paused')) then
    raise exception 'ask_gone';
  end if;
  if answer not in ('yes', 'full') then raise exception 'ask_answer'; end if;
  asked := a.asked_at;
  if answer = 'full' then
    update public.listings l set
      rooms = (select coalesce(jsonb_agg(jsonb_set(e, '{count}', '0'::jsonb) order by o), '[]'::jsonb) from jsonb_array_elements(l.rooms) with ordinality as x(e, o))
      where l.id = a.listing_id;
  end if;
  if a.quiet_at is not null then
    update public.listings set status = 'live' where id = a.listing_id and status = 'paused';
  end if;
  -- asked_at stays, so the same link still opens the page (someone who tapped the wrong answer can change it)
  update public.place_asks set confirmed_at = now(), asks = 0, asked_at = asked, quiet_at = null where listing_id = a.listing_id;
  return answer;
end $$;
revoke all on function public.still_free_answer(uuid, text) from public;
grant execute on function public.still_free_answer(uuid, text) to anon, authenticated;

-- Once a day: who has not told us for 14 days?
create or replace function public.still_free_run() returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  insert into public.place_asks (listing_id, confirmed_at)
    select l.id, greatest(coalesce(l.published_at, now()), now() - interval '13 days') from public.listings l   -- no email the day this starts
     where l.status = 'live' and not l.sample
    on conflict (listing_id) do nothing;
  for r in select a.*, l.id as lid from public.place_asks a join public.listings l on l.id = a.listing_id
             join public.profiles p on p.id = l.owner_id
            where l.status = 'live' and not l.sample and public.rooms_free(l.rooms) > 0 and p.email is not null
              and ((a.asks = 0 and a.confirmed_at < now() - interval '14 days') or (a.asks > 0 and a.asked_at < now() - interval '7 days'))
  loop
    if r.asks = 0 then
      update public.place_asks set token = gen_random_uuid(), asks = 1, asked_at = now() where listing_id = r.lid;
      perform public.notify('still-free', jsonb_build_object('listing_id', r.lid));
    elsif r.asks = 1 then
      update public.place_asks set asks = 2, asked_at = now() where listing_id = r.lid;
      perform public.notify('still-free', jsonb_build_object('listing_id', r.lid));
    else
      update public.listings set status = 'paused' where id = r.lid;   -- this resets the row, so it is marked after
      update public.place_asks set asks = 0, asked_at = now(), quiet_at = now() where listing_id = r.lid;
      perform public.notify('place-hidden', jsonb_build_object('listing_id', r.lid));
    end if;
  end loop;
end $$;
revoke all on function public.still_free_run() from public, anon, authenticated;

-- For the signed-in Keeper: per place, how many renters wait to be told, and whether we hid it for no answer.
create or replace function public.keeper_state() returns setof jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('listing_id', l.id,
           'waiting', (select count(*) from public.room_alerts r where r.listing_id = l.id and r.told_at is null),
           'quiet', exists (select 1 from public.place_asks a where a.listing_id = l.id and a.quiet_at is not null))
  from public.listings l where l.owner_id = auth.uid() and l.status in ('live', 'paused')
$$;
revoke all on function public.keeper_state() from public, anon;
grant execute on function public.keeper_state() to authenticated;

commit;

-- 3. The daily job, 10:00 in Davao (02:00 UTC). On its own, so the rest stands even if the extension cannot be turned on.
create extension if not exists pg_cron;
select cron.schedule('ecstay-still-free', '0 2 * * *', 'select public.still_free_run()');
-- Held while the site is closed (the email's link would open the "Not open yet" note). Start it when the site reopens:
--   select cron.alter_job((select jobid from cron.job where jobname = 'ecstay-still-free'), active := true);
select cron.alter_job((select jobid from cron.job where jobname = 'ecstay-still-free'), active := false);

-- Undo:
--   select cron.unschedule('ecstay-still-free');
--   drop trigger listings_rooms_free on public.listings;
--   drop function public.on_rooms_free(), public.still_free_run(), public.still_free(uuid), public.still_free_answer(uuid, text),
--     public.keeper_state(), public.alert_me(uuid, boolean);
--   drop table public.room_alerts, public.place_asks;  drop function public.rooms_free(jsonb);
