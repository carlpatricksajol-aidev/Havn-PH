-- What each plan holds (Carl, 30 Nov 2026).
--
-- NOT APPLIED. This file is kept outside supabase/migrations on purpose: it belongs to the redesign (branch
-- unslop-draft) and should go to the database in the same release as those pages. It has not been run against any
-- database yet: read it and try it on a copy first, then move it into supabase/migrations with a dated name.
--
-- Photos for one place, by that place's active plan: Free 5, Basic 10, Verified 15, Premium 20
--   (today: 10 for everyone, constraint listings_photos_max from 20261115000000_photo_limit.sql).
-- Places one Keeper may list, by their best active plan: Free 1, Basic 2, Verified 3, Premium 5
--   (today: no limit).
-- A place that already holds more keeps what it has: the photo rule is checked only when photos are added, the place
-- rule only when a new listing is started. Admins (public.is_admin()) are not limited.
-- Checked 5 Dec (look-only): no real Keeper is over either limit. The one account over the place limit is the one that
-- holds the 20 sample rooms (a host account, not an admin): it could not start a 21st place or add photos past its
-- plan's number to a sample, which is fine because the samples are removed before reopening.
-- The same numbers are in assets/js/accounts.js (ECS.PLAN_LIMITS); change both together.

alter table public.listings drop constraint if exists listings_photos_max;
-- a ceiling for everyone, whatever the plan
alter table public.listings add constraint listings_photos_max check (jsonb_array_length(photos) <= 20);

create or replace function public.active_plan(p text, until date) returns text
language sql stable as $$
  select case when p is not null and until is not null and until >= (now() at time zone 'Asia/Manila')::date then p else 'free' end
$$;

create or replace function public.listing_plan_limits() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  max_photos int;
  max_places int;
  have int;
begin
  if public.is_admin() then
    return new;
  end if;

  max_photos := case active_plan(new.plan, new.plan_until) when 'premium' then 20 when 'verified' then 15 when 'basic' then 10 else 5 end;
  if jsonb_array_length(new.photos) > max_photos
     and (tg_op = 'INSERT' or jsonb_array_length(new.photos) > jsonb_array_length(old.photos)) then
    raise exception 'Your plan holds % photos for this place.', max_photos using errcode = 'P0001';
  end if;

  if tg_op = 'INSERT' then
    select coalesce(max(case active_plan(plan, plan_until) when 'premium' then 5 when 'verified' then 3 when 'basic' then 2 else 1 end), 1),
           count(*)
      into max_places, have
      from listings
     where owner_id = new.owner_id and status <> 'removed';
    if have >= max_places then
      raise exception 'You have listed as many places as your plan holds (%).', max_places using errcode = 'P0001';
    end if;
  end if;

  return new;
end
$$;

drop trigger if exists listings_plan_limits on public.listings;
create trigger listings_plan_limits
  before insert or update of photos on public.listings
  for each row execute function public.listing_plan_limits();
