-- The ID and permit check behind the Verified Keeper mark (1 Dec 2026).
-- CHANGED the same day by 20261201120000_id_check_only.sql: no business permit, and the check is per Keeper, not per place.
--
-- Carl (1 Dec): no video call. A Keeper sends photos of their papers, ECStay checks them and answers within 2 days,
-- the same way a listing is reviewed. What a Keeper sends, from /host/verify:
--   * the front (and back) of one government ID, and a photo of themselves holding it (so the ID is theirs);
--   * this year's business permit for each place that should carry the mark.
-- The photos go to a private bucket that only admins can open. They are deleted once the check is decided (the notify
-- Edge Function removes them, and the admin page tries first); what stays is the result: the type of ID, its last 4
-- characters, each permit's number and year, who checked and when.
--
-- A listing shows the Verified Keeper mark while BOTH hold: its Verified or Premium plan runs, and its check is valid
-- (listings.checked_at / checked_until, set only by decide_check()). A permit is good for its calendar year, so a check
-- lasts until 31 January of the next year (Davao City renews business permits in January).

-- ---------------------------------------------------------------------------------------------------------
-- 1. Where the papers go: a private bucket. A Keeper can only add files to their own folder
--    (<user id>/<check id>/...). Nobody but an admin can open, list or remove them.
-- ---------------------------------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('keeper-papers', 'keeper-papers', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "papers: keeper adds own" on storage.objects;
create policy "papers: keeper adds own" on storage.objects for insert to authenticated
  with check (bucket_id = 'keeper-papers' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "papers: admin opens" on storage.objects;
create policy "papers: admin opens" on storage.objects for select to authenticated
  using (bucket_id = 'keeper-papers' and public.is_admin());
drop policy if exists "papers: admin removes" on storage.objects;
create policy "papers: admin removes" on storage.objects for delete to authenticated
  using (bucket_id = 'keeper-papers' and public.is_admin());

-- ---------------------------------------------------------------------------------------------------------
-- 2. The checks
-- ---------------------------------------------------------------------------------------------------------
create table if not exists public.keeper_checks (
  id                uuid primary key default gen_random_uuid(),
  keeper_id         uuid not null references public.profiles(id) on delete cascade,
  status            text not null default 'waiting' check (status in ('waiting', 'passed', 'failed')),
  id_type           text not null check (id_type in ('philid', 'drivers', 'passport', 'umid', 'prc', 'postal', 'other')),
  listing_ids       uuid[] not null check (cardinality(listing_ids) between 1 and 10),
  files             jsonb not null default '[]'::jsonb,   -- [{kind: id_front | id_back | selfie | permit, listing_id, path, type}]
  note              text check (note is null or char_length(note) <= 500),   -- from the Keeper, e.g. whose name is on the permit
  consent_at        timestamptz not null default now(),
  sent_at           timestamptz not null default now(),
  -- the team's answer (decide_check)
  id_last4          text check (id_last4 is null or id_last4 ~ '^[A-Z0-9]{2,4}$'),
  results           jsonb not null default '[]'::jsonb,   -- [{listing_id, ok, permit_no, permit_year}]
  reason            text check (reason is null or char_length(reason) <= 500),   -- told to the Keeper
  decided_at        timestamptz,
  decided_by        uuid references public.profiles(id) on delete set null,
  papers_deleted_at timestamptz
);
create index if not exists keeper_checks_keeper_idx on public.keeper_checks (keeper_id, sent_at desc);
create index if not exists keeper_checks_waiting_idx on public.keeper_checks (sent_at) where status = 'waiting';

alter table public.keeper_checks enable row level security;
drop policy if exists "checks: keeper reads own, admin reads all" on public.keeper_checks;
create policy "checks: keeper reads own, admin reads all" on public.keeper_checks for select
  using (keeper_id = auth.uid() or public.is_admin());
drop policy if exists "checks: keeper sends own" on public.keeper_checks;
create policy "checks: keeper sends own" on public.keeper_checks for insert to authenticated
  with check (keeper_id = auth.uid());
-- No update or delete policy: the team answers through decide_check().

-- What a Keeper sends is checked here: one check waiting at a time, 5 in 30 days, only their own places, every file in
-- this check's own folder, an ID front, a photo holding it, and a permit for each place. The team's fields start empty.
create or replace function public.keeper_checks_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare f jsonb; lid uuid;
begin
  new.status := 'waiting'; new.id_last4 := null; new.results := '[]'::jsonb; new.reason := null;
  new.decided_at := null; new.decided_by := null; new.papers_deleted_at := null; new.sent_at := now(); new.consent_at := now();
  new.note := nullif(trim(coalesce(new.note, '')), '');
  if exists (select 1 from public.keeper_checks where keeper_id = new.keeper_id and status = 'waiting') then
    raise exception 'check_waiting';
  end if;
  if (select count(*) from public.keeper_checks where keeper_id = new.keeper_id and sent_at > now() - interval '30 days') >= 5 then
    raise exception 'check_limit';
  end if;
  foreach lid in array new.listing_ids loop
    if not exists (select 1 from public.listings where id = lid and owner_id = new.keeper_id) then raise exception 'check_listing'; end if;
  end loop;
  if jsonb_typeof(new.files) is distinct from 'array' or jsonb_array_length(new.files) not between 3 and 14 then raise exception 'check_files'; end if;
  for f in select x from jsonb_array_elements(new.files) x loop
    if left(coalesce(f->>'path', ''), 74) is distinct from new.keeper_id::text || '/' || new.id::text || '/'
       or coalesce(f->>'kind', '') not in ('id_front', 'id_back', 'selfie', 'permit') then
      raise exception 'check_files';
    end if;
  end loop;
  if not exists (select 1 from jsonb_array_elements(new.files) x where x->>'kind' = 'id_front')
     or not exists (select 1 from jsonb_array_elements(new.files) x where x->>'kind' = 'selfie') then
    raise exception 'check_files';
  end if;
  foreach lid in array new.listing_ids loop
    if not exists (select 1 from jsonb_array_elements(new.files) x where x->>'kind' = 'permit' and x->>'listing_id' = lid::text) then
      raise exception 'check_files';
    end if;
  end loop;
  return new;
end $$;
drop trigger if exists keeper_checks_guard on public.keeper_checks;
create trigger keeper_checks_guard before insert on public.keeper_checks for each row execute function public.keeper_checks_guard();

-- The team hears about every new check (an email to the team inbox).
create or replace function public.on_keeper_check() returns trigger
language plpgsql security definer set search_path = public as $$
begin perform public.notify('check-new', jsonb_build_object('check_id', new.id)); return new; end $$;
drop trigger if exists keeper_checks_mail on public.keeper_checks;
create trigger keeper_checks_mail after insert on public.keeper_checks for each row execute function public.on_keeper_check();

-- ---------------------------------------------------------------------------------------------------------
-- 3. The result on each place. Only decide_check() (an admin) sets it. A place that moves (a new street address,
--    or the pin more than about 100 m away) loses it: a permit is for one address.
-- ---------------------------------------------------------------------------------------------------------
alter table public.listings
  add column if not exists checked_at timestamptz,
  add column if not exists checked_until date;

create or replace function public.listings_check_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() then return new; end if;
  if tg_op = 'INSERT' then
    new.checked_at := null; new.checked_until := null;
    return new;
  end if;
  new.checked_at := old.checked_at; new.checked_until := old.checked_until;
  if new.address is distinct from old.address
     or abs(coalesce(new.lat, 0) - coalesce(old.lat, 0)) > 0.001 or abs(coalesce(new.lng, 0) - coalesce(old.lng, 0)) > 0.001 then
    new.checked_at := null; new.checked_until := null;
  end if;
  return new;
end $$;
drop trigger if exists listings_check_guard on public.listings;
create trigger listings_check_guard before insert or update on public.listings for each row execute function public.listings_check_guard();

-- ---------------------------------------------------------------------------------------------------------
-- 4. The team's answer. passed: at least one place passed (each passed place needs its permit number and year, and the
--    ID's last characters are recorded). Not passed: a reason the Keeper can act on. Either way the Keeper gets an
--    email and the papers are deleted (notify).
-- ---------------------------------------------------------------------------------------------------------
create or replace function public.decide_check(cid uuid, passed boolean, last4 text, places jsonb, why text)
returns public.keeper_checks
language plpgsql security definer set search_path = public as $$
declare
  c public.keeper_checks;
  r jsonb;
  yr int;
  ok_any boolean := false;
  this_year int := extract(year from (now() at time zone 'Asia/Manila'))::int;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  select * into c from public.keeper_checks where id = cid for update;
  if c.id is null then raise exception 'check_missing'; end if;
  if c.status <> 'waiting' then raise exception 'check_decided'; end if;
  why := nullif(trim(coalesce(why, '')), '');
  last4 := upper(nullif(regexp_replace(coalesce(last4, ''), '[^A-Za-z0-9]', '', 'g'), ''));
  places := coalesce(places, '[]'::jsonb);
  if jsonb_typeof(places) <> 'array' then raise exception 'check_permit'; end if;
  if passed then
    if last4 is null or last4 !~ '^[A-Z0-9]{2,4}$' then raise exception 'check_last4'; end if;
    for r in select x from jsonb_array_elements(places) x loop
      if r->>'listing_id' is null or not ((r->>'listing_id')::uuid = any (c.listing_ids)) then raise exception 'check_listing'; end if;
      if coalesce((r->>'ok')::boolean, false) then
        yr := (r->>'permit_year')::int;
        if yr is null or yr not between this_year - 1 and this_year + 1
           or char_length(trim(coalesce(r->>'permit_no', ''))) not between 2 and 40 then
          raise exception 'check_permit';
        end if;
        update public.listings set checked_at = now(), checked_until = make_date(yr + 1, 1, 31)
         where id = (r->>'listing_id')::uuid and owner_id = c.keeper_id;
        ok_any := true;
      end if;
    end loop;
    if not ok_any then raise exception 'check_none'; end if;
  else
    if why is null or char_length(why) < 5 then raise exception 'check_reason'; end if;
  end if;
  update public.keeper_checks
     set status = case when passed then 'passed' else 'failed' end,
         id_last4 = case when passed then last4 end,
         results = case when passed then places else '[]'::jsonb end,
         reason = why, decided_at = now(), decided_by = auth.uid()
   where id = cid
  returning * into c;
  perform public.notify('check-' || c.status, jsonb_build_object('check_id', c.id));
  return c;
end $$;
revoke all on function public.decide_check(uuid, boolean, text, jsonb, text) from public, anon;
grant execute on function public.decide_check(uuid, boolean, text, jsonb, text) to authenticated;

-- ---------------------------------------------------------------------------------------------------------
-- 5. What the public sees: the day of the check, only while it is valid (with the plan, it makes the mark).
-- ---------------------------------------------------------------------------------------------------------
create or replace view public.listings_public with (security_invoker = false) as
  select id, name, place_type, gender, description, area, lat, lng, rooms, advance_months, deposit_months, bills,
         available_from, amenities, rules, photos, host_name, created_at, published_at,
         case when plan_until is not null and plan_until >= (now() at time zone 'Asia/Manila')::date then plan end as plan,
         sample,
         case when checked_until is not null and checked_until >= (now() at time zone 'Asia/Manila')::date then checked_at end as checked_at
  from public.listings where status = 'live';
grant select on public.listings_public to anon, authenticated;
