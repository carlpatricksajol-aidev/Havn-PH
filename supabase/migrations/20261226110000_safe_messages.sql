-- Keeping rude and joke messages away from Keepers (Carl, 25-26 Dec 2026: "how do we make sure that no one will message
-- keeper randomly and make fun on their rooms just because the price is too much").
--
-- Applied 26 Dec 2026 on Carl's go ("yes to all 5, make it live").
--
-- What changes for people:
--   1. Only signed-in people can send a message to a Keeper (today anyone can, with any name and number).
--   2. A Keeper can block a renter who wrote to them, and tell us why. A blocked renter's messages no longer reach that
--      Keeper by email and are out of their inbox. The renter is not told.
--   3. Three different Keepers block the same person: that person cannot write to any Keeper until the team decides.
--      They see that their messages are paused and how to reach us.
-- Messages already sent stay as they are. Nothing is deleted.
-- limit_inquiries, on_inquiry, keeper_inquiries and limit_replies below are the live versions plus the lines marked "blocks".
-- Undo: at the bottom of this file.

begin;

-- 1. Signed in to send -----------------------------------------------------------------------------------------------
drop policy if exists "inquiries: anyone sends" on public.inquiries;
drop policy if exists "inquiries: signed in sends" on public.inquiries;
create policy "inquiries: signed in sends" on public.inquiries for insert to authenticated with check (renter_id = auth.uid());
revoke insert on public.inquiries from anon;

-- 2. Blocks ----------------------------------------------------------------------------------------------------------
create table if not exists public.renter_blocks (
  keeper_id   uuid not null references public.profiles(id) on delete cascade,
  renter_id   uuid not null references public.profiles(id) on delete cascade,
  inquiry_id  uuid references public.inquiries(id) on delete set null,
  reason      text check (reason is null or reason in ('rude', 'spam', 'money', 'other')),   -- set when they told us too
  created_at  timestamptz not null default now(),
  primary key (keeper_id, renter_id),
  check (keeper_id <> renter_id)
);
create index if not exists renter_blocks_renter_idx on public.renter_blocks (renter_id);
alter table public.renter_blocks enable row level security;
drop policy if exists "blocks: keeper reads own, admin reads all" on public.renter_blocks;
create policy "blocks: keeper reads own, admin reads all" on public.renter_blocks for select to authenticated using (keeper_id = auth.uid() or public.is_admin());
revoke all on public.renter_blocks from anon, authenticated;
grant select on public.renter_blocks to authenticated;

-- 3. People paused after three Keepers blocked them, and what the team decided -----------------------------------------
create table if not exists public.renter_pauses (
  renter_id   uuid primary key references public.profiles(id) on delete cascade,
  paused_at   timestamptz not null default now(),
  decision    text check (decision is null or decision in ('stay', 'back')),   -- null = waiting for the team
  decided_at  timestamptz
);
alter table public.renter_pauses enable row level security;
drop policy if exists "pauses: admin reads" on public.renter_pauses;
create policy "pauses: admin reads" on public.renter_pauses for select to authenticated using (public.is_admin());
revoke all on public.renter_pauses from anon, authenticated;
grant select on public.renter_pauses to authenticated;

create or replace function public.renter_paused(who uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.renter_pauses where renter_id = who and decision is distinct from 'back')
$$;
revoke all on function public.renter_paused(uuid) from public, anon, authenticated;
-- How many Keepers block this person, counted from the team's last "they can write again".
create or replace function public.blocks_now(who uuid) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.renter_blocks b
  where b.renter_id = who and b.created_at > coalesce((select decided_at from public.renter_pauses where renter_id = who and decision = 'back'), '-infinity'::timestamptz)
$$;
revoke all on function public.blocks_now(uuid) from public, anon, authenticated;

create or replace function public.block_renter(inquiry uuid, why text default null) returns void
language plpgsql security definer set search_path = public as $$
declare who uuid;
begin
  select q.renter_id into who from public.inquiries q join public.listings l on l.id = q.listing_id
   where q.id = inquiry and l.owner_id = auth.uid();
  if who is null or who = auth.uid() then raise exception 'block_who'; end if;
  insert into public.renter_blocks (keeper_id, renter_id, inquiry_id, reason) values (auth.uid(), who, inquiry, why)
    on conflict (keeper_id, renter_id) do update set reason = coalesce(excluded.reason, renter_blocks.reason);
  if public.blocks_now(who) >= 3 and not public.renter_paused(who) then
    insert into public.renter_pauses (renter_id) values (who)
      on conflict (renter_id) do update set paused_at = now(), decision = null, decided_at = null;
  end if;
end $$;
create or replace function public.unblock_renter(inquiry uuid) returns void
language plpgsql security definer set search_path = public as $$
declare who uuid;
begin
  select q.renter_id into who from public.inquiries q join public.listings l on l.id = q.listing_id
   where q.id = inquiry and l.owner_id = auth.uid();
  delete from public.renter_blocks where keeper_id = auth.uid() and renter_id = who;
  if public.blocks_now(who) < 3 then delete from public.renter_pauses where renter_id = who and decision is null; end if;
end $$;
-- The team decides: stay = they cannot write to Keepers; back = they can, and the count starts again.
create or replace function public.decide_renter(who uuid, stay boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  update public.renter_pauses set decision = case when stay then 'stay' else 'back' end, decided_at = now() where renter_id = who;
end $$;
revoke all on function public.block_renter(uuid, text), public.unblock_renter(uuid), public.decide_renter(uuid, boolean) from public, anon;
grant execute on function public.block_renter(uuid, text), public.unblock_renter(uuid), public.decide_renter(uuid, boolean) to authenticated;

-- 4. The rules on sending, with the new lines ------------------------------------------------------------------------
create or replace function public.limit_inquiries() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.renter_paused(auth.uid()) then raise exception 'renter_paused'; end if;   -- blocks
  if (select count(*) from public.inquiries where (renter_mobile = new.renter_mobile or renter_id = auth.uid()) and created_at > now() - interval '1 hour') >= 5 then   -- blocks: per account too
    raise exception 'Too many messages. Please wait a little and try again.';
  end if;
  -- Link the inquiry to a real listing when the room id is one.
  new.listing_id := (select id from public.listings where id::text = new.listing_ref and status = 'live');
  return new;
end $$;

create or replace function public.on_inquiry() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.renter_blocks b join public.listings l on l.owner_id = b.keeper_id
              where l.id = new.listing_id and b.renter_id = new.renter_id) then return new; end if;   -- blocks: no email to the Keeper
  perform public.notify('inquiry', jsonb_build_object('inquiry_id', new.id));
  return new;
end $$;

create or replace function public.keeper_inquiries() returns setof jsonb language sql stable security definer set search_path = public as $$
  select (to_jsonb(q) - 'admin_note' - 'status')
      || jsonb_build_object(
           'renter_mobile', case when s.paid or s.answered then q.renter_mobile end,
           'renter_email',  case when s.paid or s.answered then q.renter_email end,
           'paid', s.paid, 'answered', s.answered,
           'locked', not s.paid and not s.answered and public.free_replies_used(auth.uid()) >= public.free_reply_limit(),
           'blocked', exists (select 1 from public.renter_blocks b where b.keeper_id = auth.uid() and b.renter_id = q.renter_id))   -- blocks
  from public.inquiries q
  join public.listings l on l.id = q.listing_id and l.owner_id = auth.uid()
  cross join lateral (select public.plan_on(l.id) as paid,
                             exists (select 1 from public.inquiry_messages m where m.inquiry_id = q.id and m.sender_role = 'keeper') as answered) s
  order by q.created_at desc
  limit 200
$$;

create or replace function public.limit_replies() returns trigger language plpgsql security definer set search_path = public as $$
declare
  lid uuid; keeper uuid;
begin
  if new.sender_role = 'renter' and public.renter_paused(auth.uid()) then raise exception 'renter_paused'; end if;   -- blocks
  if (select count(*) from public.inquiry_messages where sender_id = auth.uid() and created_at > now() - interval '1 hour') >= 40 then
    raise exception 'Too many messages. Please wait a little and try again.';
  end if;
  if new.sender_role = 'keeper' and not public.is_admin() then
    select l.id, l.owner_id into lid, keeper from public.inquiries q join public.listings l on l.id = q.listing_id where q.id = new.inquiry_id;
    if lid is not null and not public.plan_on(lid)
       and not exists (select 1 from public.inquiry_messages m where m.inquiry_id = new.inquiry_id and m.sender_role = 'keeper')
       and public.free_replies_used(keeper) >= public.free_reply_limit() then
      raise exception 'reply_limit';
    end if;
  end if;
  update public.inquiries set updated_at = now() where id = new.inquiry_id;
  return new;
end $$;

commit;

-- Undo: run limit_inquiries and on_inquiry from migrations/20261111000000_ecstay_core.sql, keeper_inquiries and limit_replies
-- from migrations/20261114000000_plan_limits.sql, then:
--   drop policy "inquiries: signed in sends" on public.inquiries;
--   create policy "inquiries: anyone sends" on public.inquiries for insert to anon, authenticated with check (true);
--   grant insert on public.inquiries to anon;
--   drop function public.block_renter(uuid, text), public.unblock_renter(uuid), public.decide_renter(uuid, boolean),
--     public.blocks_now(uuid), public.renter_paused(uuid);
--   drop table public.renter_blocks, public.renter_pauses;
