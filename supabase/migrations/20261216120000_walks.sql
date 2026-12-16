-- Walking times along the streets, saved with each listing (Carl, 16 Dec 2026: the walk to school should "follow
-- roads ... to be more truthful"; then "go ahead with the card fix, show me the database change").
--
-- APPLIED 16 Dec 2026 with Carl's go ("apply the database change"), through the Management API, as one transaction.
-- Checked right after (look-only): walks is jsonb with its shape check; the 20 live sample rooms have their walks (150
-- in all); listings_walks_guard is on; listings_public has 24 columns, walks last, and a visitor reads it.
--
-- Today every card works its walking minutes out from the straight distance (plus 30%). Of the 17 sample rooms near a
-- school only 1 card had the minutes the walk along the streets takes, and Ma-a Road Rooms, across the Davao River from
-- UM Matina, said 14 minutes for a 38-minute walk (to the nearest bridge and back). The room page now asks for the
-- walk along the streets (api/walk.js). This saves those walks with the listing, so the cards, the search, the room
-- page and the pages search engines read all say the same.
--
--   listings.walks   { "pin": [lat, lng], "on": "YYYY-MM-DD", "to": { "<place id>": { "m": metres, "min": minutes } } }
--                    Every school and place in assets/js/data.js within about 30 minutes of the pin, worked out from
--                    that pin (a place with no walking route is left out). The site uses them only while the
--                    listing's pin is still that pin; for anything else it keeps the estimate.
--   Who writes it:   ECStay's admin desk, when a listing is approved (worked out while its card is open) and from the
--                    Listings tab. Keepers cannot: the guard below keeps the saved walks on every change a Keeper makes,
--                    and clears them when the Keeper moves the pin (the place goes back to review, and approving it
--                    works them out again).
--   Who reads it:    renters, through listings_public, the view the site reads: the same view, one column added at
--                    the end.
--   Nothing else:    no email (listings_status_mail fires on a status change only), no review, no plan change. The
--                    other listings triggers pass this update through unchanged; it moves updated_at, as any edit does.
--
-- Checked 16 Dec (look-only): listings has no walks column; the live listings_public is word for word the view in
-- migrations/20261205120000_answer_time.sql; the guard is written like listings_sample_guard. The sample rooms are
-- filled in before the guard is created, because a change made straight on the database is not an admin's to the
-- guard (it only knows site sign-ins).

begin;

-- 1. The field, and its shape.
alter table public.listings add column if not exists walks jsonb;
alter table public.listings drop constraint if exists listings_walks_shape;
alter table public.listings add constraint listings_walks_shape check (walks is null or (jsonb_typeof(walks) = 'object'
  and jsonb_typeof(walks -> 'to') = 'object' and jsonb_typeof(walks -> 'pin') = 'array'));

-- 2. The 20 sample rooms (every live listing on 16 Dec 2026), worked out that day exactly as the admin desk does it
--    (ui.js H.workOutWalks, through api/walk.js). Each holds only while the room's pin is the pin they came from.
-- Mintal Garden Boarding
update public.listings set walks = '{"pin":[7.087,125.4898],"on":"2026-12-16","to":{"upmin":{"m":814,"min":10}}}'::jsonb
  where id = '9a8faab1-aa87-4167-a61a-b60e2e193f6a' and sample and lat = 7.087 and lng = 125.4898;
-- Ma-a Road Rooms
update public.listings set walks = '{"pin":[7.0725,125.5895],"on":"2026-12-16","to":{"um-matina":{"m":3030,"min":38},"ddc":{"m":1897,"min":24},"ddh":{"m":2097,"min":26}}}'::jsonb
  where id = '3926ddfc-b78b-41b1-a703-15f69adbe2a1' and sample and lat = 7.0725 and lng = 125.5895;
-- Buhangin Bedspace Co.
update public.listings set walks = '{"pin":[7.1112,125.633],"on":"2026-12-16","to":{"sm-lanang":{"m":1689,"min":21},"cybergate":{"m":2394,"min":30},"damosa":{"m":1332,"min":17}}}'::jsonb
  where id = 'b9e667d4-f6b8-4cd5-8210-31bf445c7ddd' and sample and lat = 7.1112 and lng = 125.633;
-- Bolton Street Rooms
update public.listings set walks = '{"pin":[7.068,125.6085],"on":"2026-12-16","to":{"addu":{"m":1338,"min":17},"um":{"m":402,"min":5},"um-matina":{"m":2329,"min":29},"spc":{"m":1934,"min":24},"hcdc":{"m":1850,"min":23},"ddc":{"m":1014,"min":13},"gmall":{"m":1757,"min":22},"felcris":{"m":1312,"min":16},"ddh":{"m":781,"min":10},"city-hall":{"m":555,"min":7}}}'::jsonb
  where id = '5e05ee33-58ef-4024-a3db-b8aa4e614dfd' and sample and lat = 7.068 and lng = 125.6085;
-- Juna Subdivision House
update public.listings set walks = '{"pin":[7.06035,125.59362],"on":"2026-12-16","to":{"um-matina":{"m":1385,"min":17},"ddc":{"m":2285,"min":29},"felcris":{"m":2202,"min":28},"sm-ecoland":{"m":2406,"min":30},"ddh":{"m":2052,"min":26},"city-hall":{"m":2071,"min":26}}}'::jsonb
  where id = 'a4724308-4811-4a39-9c51-76624225fcc6' and sample and lat = 7.06035 and lng = 125.59362;
-- Loyola Street Bedspace
update public.listings set walks = '{"pin":[7.08843,125.6208],"on":"2026-12-16","to":{"usep":{"m":897,"min":11},"spc":{"m":1751,"min":22},"hcdc":{"m":1812,"min":23},"gmall":{"m":1646,"min":21},"sm-lanang":{"m":2520,"min":32},"abreeza":{"m":1246,"min":16},"nccc-vp":{"m":1626,"min":20},"spmc":{"m":1518,"min":19},"cybergate":{"m":1721,"min":22}}}'::jsonb
  where id = '743d4e68-380d-486b-90b7-864a8fd26421' and sample and lat = 7.08843 and lng = 125.6208;
-- Roxas Avenue House
update public.listings set walks = '{"pin":[7.0699,125.6124],"on":"2026-12-16","to":{"addu":{"m":748,"min":9},"um":{"m":614,"min":8},"usep":{"m":2430,"min":30},"spc":{"m":1489,"min":19},"hcdc":{"m":1405,"min":18},"ddc":{"m":1563,"min":20},"gmall":{"m":1349,"min":17},"nccc-vp":{"m":2094,"min":26},"felcris":{"m":1436,"min":18},"ddh":{"m":1330,"min":17},"city-hall":{"m":1059,"min":13}}}'::jsonb
  where id = 'cc198702-b2c0-41fd-acfb-d208ff3fc8cf' and sample and lat = 7.0699 and lng = 125.6124;
-- Anda Lofts
update public.listings set walks = '{"pin":[7.0664,125.6069],"on":"2026-12-16","to":{"addu":{"m":1598,"min":20},"um":{"m":487,"min":6},"um-matina":{"m":2092,"min":26},"spc":{"m":2194,"min":27},"hcdc":{"m":2110,"min":26},"ddc":{"m":953,"min":12},"gmall":{"m":2017,"min":25},"felcris":{"m":1094,"min":14},"ddh":{"m":719,"min":9},"city-hall":{"m":317,"min":4}}}'::jsonb
  where id = '9ddd310c-cc89-47de-8a5a-c487d2db5f61' and sample and lat = 7.0664 and lng = 125.6069;
-- Ecoland Bedspace
update public.listings set walks = '{"pin":[7.05018,125.5956],"on":"2026-12-16","to":{"felcris":{"m":2281,"min":29},"sm-ecoland":{"m":1654,"min":21}}}'::jsonb
  where id = '515f6c52-53ef-4a6e-a771-ef54a9e611e5' and sample and lat = 7.05018 and lng = 125.5956;
-- Dacudao Avenue Rooms
update public.listings set walks = '{"pin":[7.09433,125.61567],"on":"2026-12-16","to":{"usep":{"m":1252,"min":16},"spc":{"m":2520,"min":32},"hcdc":{"m":2580,"min":32},"gmall":{"m":2414,"min":30},"sm-lanang":{"m":2386,"min":30},"abreeza":{"m":843,"min":11},"nccc-vp":{"m":1630,"min":20},"citygate":{"m":2355,"min":29},"spmc":{"m":936,"min":12},"cybergate":{"m":1246,"min":16}}}'::jsonb
  where id = '3874eef1-f343-40c9-9767-6b650126ce60' and sample and lat = 7.09433 and lng = 125.61567;
-- Obrero House No. 14
update public.listings set walks = '{"pin":[7.087,125.6144],"on":"2026-12-16","to":{"addu":{"m":2143,"min":27},"usep":{"m":279,"min":3},"spc":{"m":1423,"min":18},"hcdc":{"m":1483,"min":19},"gmall":{"m":1317,"min":16},"abreeza":{"m":882,"min":11},"nccc-vp":{"m":677,"min":8},"spmc":{"m":2078,"min":26},"cybergate":{"m":2300,"min":29}}}'::jsonb
  where id = '465ec357-087f-45ab-8f64-7a72eaedad38' and sample and lat = 7.087 and lng = 125.6144;
-- Cabaguio Ladies' Dorm
update public.listings set walks = '{"pin":[7.09742,125.62045],"on":"2026-12-16","to":{"usep":{"m":1900,"min":24},"sm-lanang":{"m":1433,"min":18},"abreeza":{"m":1570,"min":20},"nccc-vp":{"m":2408,"min":30},"citygate":{"m":2172,"min":27},"spmc":{"m":345,"min":4},"cybergate":{"m":561,"min":7},"damosa":{"m":1988,"min":25}}}'::jsonb
  where id = '7edf51c4-ead8-4901-a1b0-80a648d857cf' and sample and lat = 7.09742 and lng = 125.62045;
-- Recto Annex
update public.listings set walks = '{"pin":[7.0769,125.6143],"on":"2026-12-16","to":{"addu":{"m":1154,"min":14},"um":{"m":1794,"min":22},"usep":{"m":1688,"min":21},"spc":{"m":708,"min":9},"hcdc":{"m":769,"min":10},"ddc":{"m":2258,"min":28},"gmall":{"m":130,"min":2},"abreeza":{"m":2516,"min":31},"nccc-vp":{"m":1352,"min":17},"ddh":{"m":2138,"min":27},"city-hall":{"m":2239,"min":28}}}'::jsonb
  where id = '4be5ffe8-9668-4ebf-a1bb-760b90ff94dc' and sample and lat = 7.0769 and lng = 125.6143;
-- Quimpo Boulevard Studios
update public.listings set walks = '{"pin":[7.058,125.60485],"on":"2026-12-16","to":{"addu":{"m":2522,"min":32},"um":{"m":1353,"min":17},"um-matina":{"m":2183,"min":27},"ddc":{"m":2142,"min":27},"felcris":{"m":517,"min":6},"ddh":{"m":1908,"min":24},"city-hall":{"m":1045,"min":13}}}'::jsonb
  where id = 'dd7c540f-a23d-4933-8560-f115b04aed0d' and sample and lat = 7.058 and lng = 125.60485;
-- Casa Bajada
update public.listings set walks = '{"pin":[7.0899,125.6105],"on":"2026-12-16","to":{"usep":{"m":1240,"min":16},"spc":{"m":1868,"min":23},"hcdc":{"m":1929,"min":24},"gmall":{"m":1763,"min":22},"abreeza":{"m":355,"min":4},"nccc-vp":{"m":577,"min":7},"spmc":{"m":1950,"min":24},"cybergate":{"m":2261,"min":28}}}'::jsonb
  where id = '9c818aeb-60ac-4f3a-9002-2f6f0ea0df95' and sample and lat = 7.0899 and lng = 125.6105;
-- Santa Ana Ladies' Dorm
update public.listings set walks = '{"pin":[7.0786,125.618],"on":"2026-12-16","to":{"addu":{"m":1280,"min":16},"um":{"m":2140,"min":27},"usep":{"m":1312,"min":16},"spc":{"m":679,"min":8},"hcdc":{"m":595,"min":7},"ddc":{"m":2573,"min":32},"gmall":{"m":840,"min":11},"abreeza":{"m":2170,"min":27},"nccc-vp":{"m":1339,"min":17},"ddh":{"m":2453,"min":31}}}'::jsonb
  where id = '07eeb922-40ca-4a07-8452-2163c868b307' and sample and lat = 7.0786 and lng = 125.618;
-- Ilustre Street Apartments
update public.listings set walks = '{"pin":[7.06869,125.60495],"on":"2026-12-16","to":{"addu":{"m":1767,"min":22},"um":{"m":802,"min":10},"um-matina":{"m":1924,"min":24},"spc":{"m":2438,"min":30},"hcdc":{"m":1904,"min":24},"ddc":{"m":572,"min":7},"gmall":{"m":2303,"min":29},"felcris":{"m":1507,"min":19},"ddh":{"m":338,"min":4},"city-hall":{"m":730,"min":9}}}'::jsonb
  where id = '289e9e59-b724-481c-ad80-375218feb201' and sample and lat = 7.06869 and lng = 125.60495;
-- Matina Stayhouse
update public.listings set walks = '{"pin":[7.0659,125.5938],"on":"2026-12-16","to":{"um":{"m":2557,"min":32},"um-matina":{"m":624,"min":8},"ddc":{"m":2396,"min":30},"felcris":{"m":2962,"min":37},"ddh":{"m":2064,"min":26},"city-hall":{"m":2168,"min":27}}}'::jsonb
  where id = 'cb4fa3e1-5dfb-4eb3-bd75-b9404c76dd45' and sample and lat = 7.0659 and lng = 125.5938;
-- Maharlika Residences
update public.listings set walks = '{"pin":[7.0747,125.6116],"on":"2026-12-16","to":{"addu":{"m":458,"min":6},"um":{"m":1097,"min":14},"usep":{"m":1900,"min":24},"spc":{"m":889,"min":11},"hcdc":{"m":805,"min":10},"ddc":{"m":1546,"min":19},"gmall":{"m":826,"min":10},"abreeza":{"m":2728,"min":34},"nccc-vp":{"m":1862,"min":23},"felcris":{"m":1920,"min":24},"ddh":{"m":1337,"min":17},"city-hall":{"m":1369,"min":17}}}'::jsonb
  where id = '5a8dfafb-8e86-498f-9c23-8ad931700597' and sample and lat = 7.0747 and lng = 125.6116;
-- Lanang Workers' Residence
update public.listings set walks = '{"pin":[7.10153,125.63383],"on":"2026-12-16","to":{"sm-lanang":{"m":536,"min":7},"spmc":{"m":1872,"min":23},"cybergate":{"m":1241,"min":16},"damosa":{"m":416,"min":5}}}'::jsonb
  where id = '4a812337-517a-429e-9be7-dd9e5820598f' and sample and lat = 7.10153 and lng = 125.63383;

-- 3. Only ECStay's admins write the walks; a Keeper's change keeps them, and a moved pin clears them.
create or replace function public.listings_walks_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() then return new; end if;
  if tg_op = 'INSERT' then new.walks := null; return new; end if;
  new.walks := old.walks;
  if new.lat is distinct from old.lat or new.lng is distinct from old.lng then new.walks := null; end if;
  return new;
end $$;
drop trigger if exists listings_walks_guard on public.listings;
create trigger listings_walks_guard before insert or update on public.listings
  for each row execute function public.listings_walks_guard();

-- 4. Renters read them through the site's view: the same view, with walks added at the end.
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
                  having min(m.created_at) is not null or i.created_at < now() - interval '1 day') a) as answers_within,
         l.walks   -- new (16 Dec 2026)
  from public.listings l where l.status = 'live';
grant select on public.listings_public to anon, authenticated;

commit;
