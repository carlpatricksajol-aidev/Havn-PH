-- Renters hear by email when a Keeper answers them (Carl, 26 Dec 2026: "add the renter email"). Until now they only saw
-- the answer if they opened ECStay again.
--
-- PENDING: not applied. Apply only with Carl's go, after the new notify function is deployed (event: reply).
--
-- What it adds: one trigger on new messages in a conversation. No table, column, row or rule changes.
--   - The Keeper's (or the ECStay team's) first message after the renter's last one: an email to the renter at once.
--   - More messages from the same side within 6 hours: no more emails, so three quick lines are one email.
--   - A message from the renter: nothing here (Keepers get the first one by email, as before).
-- The database only passes the message's id; the notify function reads the rest and writes to the renter's own email.
-- Undo: drop trigger inquiry_messages_mail on public.inquiry_messages; drop function public.on_reply();

create or replace function public.on_reply() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.sender_role in ('keeper', 'team') and not exists (
       select 1 from public.inquiry_messages m
        where m.inquiry_id = new.inquiry_id and m.id <> new.id and m.sender_role in ('keeper', 'team')
          and m.created_at > new.created_at - interval '6 hours'
          and m.created_at > coalesce((select max(r.created_at) from public.inquiry_messages r
                                        where r.inquiry_id = new.inquiry_id and r.sender_role = 'renter'), '-infinity'::timestamptz)) then
    perform public.notify('reply', jsonb_build_object('message_id', new.id));
  end if;
  return new;
end $$;
drop trigger if exists inquiry_messages_mail on public.inquiry_messages;
create trigger inquiry_messages_mail after insert on public.inquiry_messages for each row execute function public.on_reply();
