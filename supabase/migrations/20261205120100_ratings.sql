-- Applied 5 Dec 2026 on Carl's go (shown to him first). Was supabase/pending/ratings.sql.
-- Ratings on the room page (Carl, 4 Dec 2026). His rules:
--   * only confirmed tenants rate: the Keeper marks a renter's conversation "moved in";
--   * overall stars plus four parts (the Keeper, CR and cleanliness, water and power, safety) and an optional comment;
--   * a place with no ratings says "No ratings yet" (the page does that; nothing is ever invented).
-- Our own choices, for Carl to change: a tenant can rate 30 days after the Keeper's mark (they have lived through a
-- month of water, power and bills by then); the averages show from 3 ratings (one or two would be easy to trace to a
-- person, and swing too much); comments show without a name, with the month the stay began, and (Carl, 5 Dec) only
-- from 3 ratings too, so a Keeper with one rated tenant cannot tell who wrote it.
--
-- What changes:
--   1. inquiries.moved_in_at (new column) and mark_moved_in(), the only way to set it (the listing's Keeper, for a renter
--      with an ECStay account; it cannot be taken back once the renter has rated).
--   2. ratings (new table): one rating per stay; the renter writes and changes their own; nobody else writes stars.
--   3. hide_rating(): admins hide a comment that breaks the rules (the stars stay).
--   4. listing_ratings (new view): per live place, the count, the averages (from 3 ratings) and the shown comments.
-- Nothing in it names a renter or shows a number, an email or a message.
-- Undo: drop view listing_ratings; drop function hide_rating, mark_moved_in, ratings_guard; drop table ratings;
--       drop trigger inquiries_no_mark on inquiries; drop function inquiries_no_mark; alter table inquiries drop column moved_in_at.
-- Known limit: the Keeper chooses whom to mark, so a Keeper could leave out a tenant they expect a bad rating from.

-- 1. The Keeper's "moved in" mark ------------------------------------------------------------------------------------
alter table public.inquiries add column if not exists moved_in_at timestamptz;

-- Anyone can send a message (insert an inquiry), so a new message never carries a mark: only mark_moved_in() sets it.
create or replace function public.inquiries_no_mark() returns trigger
language plpgsql set search_path = public as $$
begin
  new.moved_in_at := null;
  return new;
end $$;
drop trigger if exists inquiries_no_mark on public.inquiries;
create trigger inquiries_no_mark before insert on public.inquiries for each row execute function public.inquiries_no_mark();

create or replace function public.mark_moved_in(inquiry uuid, moved boolean) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare v timestamptz;
begin
  if not exists (select 1 from public.inquiries q join public.listings l on l.id = q.listing_id
                  where q.id = inquiry and l.owner_id = auth.uid() and q.renter_id is not null
                    and q.renter_id <> auth.uid()) then   -- a Keeper cannot mark their own message to their own place
    raise exception 'Only the Keeper of this place can mark this, for a renter with an ECStay account.';
  end if;
  if not moved and exists (select 1 from public.ratings r where r.inquiry_id = inquiry) then
    raise exception 'This renter has already rated their stay, so the mark stays.';
  end if;
  update public.inquiries set moved_in_at = case when moved then coalesce(moved_in_at, now()) end
   where id = inquiry returning moved_in_at into v;
  return v;
end $$;
revoke all on function public.mark_moved_in(uuid, boolean) from public, anon;
grant execute on function public.mark_moved_in(uuid, boolean) to authenticated;

-- 2. Ratings ---------------------------------------------------------------------------------------------------------
create table if not exists public.ratings (
  id          uuid primary key default gen_random_uuid(),
  inquiry_id  uuid not null unique references public.inquiries(id) on delete cascade,   -- one rating per stay
  listing_id  uuid not null references public.listings(id) on delete cascade,
  renter_id   uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  overall     smallint not null check (overall between 1 and 5),
  keeper      smallint not null check (keeper between 1 and 5),
  cr_clean    smallint not null check (cr_clean between 1 and 5),
  water_power smallint not null check (water_power between 1 and 5),
  safety      smallint not null check (safety between 1 and 5),
  comment     text check (comment is null or char_length(trim(comment)) between 1 and 600),
  hidden      boolean not null default false,   -- set by the team only (hide_rating), for a comment that breaks the rules
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists ratings_listing_idx on public.ratings (listing_id);

-- Who may write: the renter of a stay the Keeper marked, from 30 days after the mark. The listing comes from the stay.
create or replace function public.ratings_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare lid uuid;
begin
  select q.listing_id into lid from public.inquiries q
   where q.id = new.inquiry_id and q.renter_id = auth.uid()
     and q.moved_in_at is not null and q.moved_in_at <= now() - interval '30 days';
  if lid is null then
    raise exception 'You can rate a place 30 days after its Keeper confirms you moved in.';
  end if;
  new.listing_id := lid;
  new.renter_id := auth.uid();
  new.comment := nullif(trim(coalesce(new.comment, '')), '');
  if tg_op = 'UPDATE' then
    new.created_at := old.created_at; new.hidden := old.hidden; new.updated_at := now();
  else
    new.hidden := false; new.created_at := now(); new.updated_at := now();
  end if;
  return new;
end $$;
drop trigger if exists ratings_guard on public.ratings;
create trigger ratings_guard before insert or update on public.ratings for each row execute function public.ratings_guard();

alter table public.ratings enable row level security;
create policy "ratings: renter reads own, admin reads all" on public.ratings for select using (renter_id = auth.uid() or public.is_admin());
create policy "ratings: renter writes own" on public.ratings for insert with check (renter_id = auth.uid());
create policy "ratings: renter changes own" on public.ratings for update using (renter_id = auth.uid()) with check (renter_id = auth.uid());
revoke all on public.ratings from anon;
grant select, insert on public.ratings to authenticated;
grant update (overall, keeper, cr_clean, water_power, safety, comment) on public.ratings to authenticated;

-- 3. The team hides a comment ----------------------------------------------------------------------------------------
create or replace function public.hide_rating(rating uuid, hide boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  update public.ratings set hidden = hide where id = rating;
end $$;
revoke all on function public.hide_rating(uuid, boolean) from public, anon;
grant execute on function public.hide_rating(uuid, boolean) to authenticated;

-- 4. What everyone sees: per live place ------------------------------------------------------------------------------
create or replace view public.listing_ratings with (security_invoker = false) as
  select r.listing_id,
         count(*)::int as n,
         case when count(*) >= 3 then round(avg(r.overall)::numeric, 1) end as overall,
         case when count(*) >= 3 then round(avg(r.keeper)::numeric, 1) end as keeper,
         case when count(*) >= 3 then round(avg(r.cr_clean)::numeric, 1) end as cr_clean,
         case when count(*) >= 3 then round(avg(r.water_power)::numeric, 1) end as water_power,
         case when count(*) >= 3 then round(avg(r.safety)::numeric, 1) end as safety,
         case when count(*) >= 3 then
           coalesce(jsonb_agg(jsonb_build_object('overall', r.overall, 'comment', r.comment,
                                                 'stay', to_char(q.moved_in_at at time zone 'Asia/Manila', 'YYYY-MM'))
                              order by r.created_at desc) filter (where r.comment is not null and not r.hidden), '[]'::jsonb)
         else '[]'::jsonb end as comments
    from public.ratings r
    join public.inquiries q on q.id = r.inquiry_id
    join public.listings l on l.id = r.listing_id and l.status = 'live'
   group by r.listing_id;
grant select on public.listing_ratings to anon, authenticated;
