-- Keepers change how many beds or rooms are free without the place going back to review (Carl, 10 Dec 2026:
-- the Keeper home is designed from what a Keeper does every day, and the most common job is "a bed was taken").
--
-- Applied 26 Dec 2026 on Carl's go ("yes to all 5, make it live").
--
-- Today any change to a live (or paused) place sends it back to review, so marking one bed taken takes the place
-- off search until we check it again. After this change:
--   - A change to the free counts ONLY (rooms[i].count) saves at once and renters see it right away.
--   - Anything else in rooms (type, price, advance, deposit, move-in month, people per room, adding or removing a
--     room) still goes back to review, as before. So does every other field.
--   - On that no-review path each count must be a whole number from 0 to 200 (0 shows renters "Full"; 200 is the
--     editor's own top value). A count-only change is refused otherwise, so nothing odd reaches renters unchecked.
-- Checked 10 Dec (look-only): the live listings_guard is word for word the one in 20261111000000_ecstay_core.sql,
-- and every count on the site is a number (live max 6, in review max 10), so the new rule accepts all of them.
-- The other listings triggers (plan guard, plan limits, sample guard, status mail, Keeper welcome) are unchanged
-- and do not look at counts. The status mail only fires on a status change, so a count change sends no email.
-- The same rule is in assets/js/accounts.js (demo mode, "Edits to a listing that is live ... go back to review");
-- change both together.

-- rooms with every "count" taken out, in the same order: what review looks at.
create or replace function public.rooms_without_counts(rooms jsonb) returns jsonb
language sql immutable set search_path = public as $$
  select coalesce(jsonb_agg(case when jsonb_typeof(e) = 'object' then e - 'count' else e end order by o), '[]'::jsonb)
  from jsonb_array_elements(coalesce(rooms, '[]'::jsonb)) with ordinality as t(e, o);
$$;

-- true when every room's count is a whole number from 0 to 200.
create or replace function public.room_counts_ok(rooms jsonb) returns boolean
language sql immutable set search_path = public as $$
  select not exists (
    select 1
    from jsonb_array_elements(coalesce(rooms, '[]'::jsonb)) as t(e),
         lateral (select case when jsonb_typeof(e -> 'count') = 'number' then (e ->> 'count')::numeric end as n) c
    where c.n is null or c.n < 0 or c.n > 200 or c.n <> trunc(c.n));
$$;

-- What owners may and may not do. Admins may do anything. The only changes from 20261111000000_ecstay_core.sql are
-- the lines marked "free counts".
create or replace function public.listings_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  content_changed boolean;
begin
  new.updated_at := now();
  if public.is_admin() then
    if new.status = 'live' and old.status is distinct from 'live' then new.published_at := now(); new.review_note := null; end if;
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.status := 'draft'; new.review_note := null; new.published_at := null; new.submitted_at := null; new.host_name := null;
    return new;
  end if;
  -- Owners can never set these themselves.
  new.review_note := old.review_note; new.published_at := old.published_at; new.owner_id := old.owner_id; new.host_name := old.host_name;
  content_changed := (new.name, new.place_type, new.gender, new.description, new.area, new.address, new.lat, new.lng,
    public.rooms_without_counts(new.rooms),   -- free counts: a count alone is not a change review needs to see
    new.advance_months, new.deposit_months, new.bills, new.available_from, new.amenities, new.rules, new.photos, new.contact_mobile)
    is distinct from (old.name, old.place_type, old.gender, old.description, old.area, old.address, old.lat, old.lng,
    public.rooms_without_counts(old.rooms),
    old.advance_months, old.deposit_months, old.bills, old.available_from, old.amenities, old.rules, old.photos, old.contact_mobile);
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
-- The trigger itself (listings_guard, before insert or update) is unchanged and keeps calling this function.

-- Undo: run the listings_guard function from 20261111000000_ecstay_core.sql again, then
--   drop function public.room_counts_ok(jsonb); drop function public.rooms_without_counts(jsonb);
