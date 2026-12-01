-- The ID check without the business permit (1 Dec 2026).
--
-- Carl (1 Dec): "we don't need their business permit. It's not our problem if they don't have it." The check is now
-- about the Keeper alone: one government ID (front, and back if it has one) and a photo of them holding it. It is no
-- longer per place and it does not run out: once a Keeper's check passed, the Verified Keeper mark shows on each of
-- their places while that place's Verified or Premium plan runs, the places they add later too.
--
-- This replaces the per-place parts of 20261201000000_keeper_checks.sql (the permit files, listing_ids, results,
-- listings.checked_at / checked_until and the guard that cleared them when a place moved). The private bucket, its
-- policies, the team email and the 2-day promise stay as they were. There were no checks yet when this ran.

-- ---------------------------------------------------------------------------------------------------------
-- 1. Nothing per place any more
-- ---------------------------------------------------------------------------------------------------------
drop trigger if exists listings_check_guard on public.listings;
drop function if exists public.listings_check_guard();
drop function if exists public.decide_check(uuid, boolean, text, jsonb, text);

-- What the public sees: the day the Keeper's ID check passed (with the plan, it makes the mark). Same columns as
-- before, so the site reads it unchanged; it now comes from the Keeper's check instead of the place.
create or replace view public.listings_public with (security_invoker = false) as
  select l.id, l.name, l.place_type, l.gender, l.description, l.area, l.lat, l.lng, l.rooms, l.advance_months, l.deposit_months, l.bills,
         l.available_from, l.amenities, l.rules, l.photos, l.host_name, l.created_at, l.published_at,
         case when l.plan_until is not null and l.plan_until >= (now() at time zone 'Asia/Manila')::date then l.plan end as plan,
         l.sample,
         (select max(c.decided_at) from public.keeper_checks c where c.keeper_id = l.owner_id and c.status = 'passed') as checked_at
  from public.listings l where l.status = 'live';
grant select on public.listings_public to anon, authenticated;

alter table public.listings drop column if exists checked_at, drop column if exists checked_until;
alter table public.keeper_checks drop column if exists listing_ids, drop column if exists results;
comment on column public.keeper_checks.files is '[{kind: id_front | id_back | selfie, path, type}]';
comment on column public.keeper_checks.note is 'From the Keeper, e.g. why the name on the ID is not the name on the account';

-- ---------------------------------------------------------------------------------------------------------
-- 2. What a Keeper sends: only Keepers (someone with a place on ECStay, a draft counts), not once their ID passed,
--    one check waiting at a time, 5 in 30 days, every file in this check's own folder, exactly one ID front and one
--    photo holding it, at most one back. The team's fields start empty.
-- ---------------------------------------------------------------------------------------------------------
create or replace function public.keeper_checks_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare f jsonb;
begin
  new.status := 'waiting'; new.id_last4 := null; new.reason := null;
  new.decided_at := null; new.decided_by := null; new.papers_deleted_at := null; new.sent_at := now(); new.consent_at := now();
  new.note := nullif(trim(coalesce(new.note, '')), '');
  if exists (select 1 from public.keeper_checks where keeper_id = new.keeper_id and status = 'passed') then
    raise exception 'check_done';
  end if;
  if exists (select 1 from public.keeper_checks where keeper_id = new.keeper_id and status = 'waiting') then
    raise exception 'check_waiting';
  end if;
  if (select count(*) from public.keeper_checks where keeper_id = new.keeper_id and sent_at > now() - interval '30 days') >= 5 then
    raise exception 'check_limit';
  end if;
  if not exists (select 1 from public.listings where owner_id = new.keeper_id and status <> 'removed') then
    raise exception 'check_place';
  end if;
  if jsonb_typeof(new.files) is distinct from 'array' or jsonb_array_length(new.files) not between 2 and 3 then raise exception 'check_files'; end if;
  for f in select x from jsonb_array_elements(new.files) x loop
    if left(coalesce(f->>'path', ''), 74) is distinct from new.keeper_id::text || '/' || new.id::text || '/'
       or coalesce(f->>'kind', '') not in ('id_front', 'id_back', 'selfie') then
      raise exception 'check_files';
    end if;
  end loop;
  if (select count(*) from jsonb_array_elements(new.files) x where x->>'kind' = 'id_front') <> 1
     or (select count(*) from jsonb_array_elements(new.files) x where x->>'kind' = 'selfie') <> 1
     or (select count(*) from jsonb_array_elements(new.files) x where x->>'kind' = 'id_back') > 1 then
    raise exception 'check_files';
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------------------------------------------
-- 3. The team's answer. Passed: the ID's last characters are recorded. Not passed: a reason the Keeper can act on.
--    Either way the Keeper gets an email and the photos are deleted (notify).
-- ---------------------------------------------------------------------------------------------------------
create or replace function public.decide_check(cid uuid, passed boolean, last4 text, why text)
returns public.keeper_checks
language plpgsql security definer set search_path = public as $$
declare c public.keeper_checks;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  select * into c from public.keeper_checks where id = cid for update;
  if c.id is null then raise exception 'check_missing'; end if;
  if c.status <> 'waiting' then raise exception 'check_decided'; end if;
  why := nullif(trim(coalesce(why, '')), '');
  last4 := upper(nullif(regexp_replace(coalesce(last4, ''), '[^A-Za-z0-9]', '', 'g'), ''));
  if passed then
    if last4 is null or last4 !~ '^[A-Z0-9]{2,4}$' then raise exception 'check_last4'; end if;
  elsif why is null or char_length(why) < 5 then
    raise exception 'check_reason';
  end if;
  update public.keeper_checks
     set status = case when passed then 'passed' else 'failed' end,
         id_last4 = case when passed then last4 end,
         reason = why, decided_at = now(), decided_by = auth.uid()
   where id = cid
  returning * into c;
  perform public.notify('check-' || c.status, jsonb_build_object('check_id', c.id));
  return c;
end $$;
revoke all on function public.decide_check(uuid, boolean, text, text) from public, anon;
grant execute on function public.decide_check(uuid, boolean, text, text) to authenticated;
