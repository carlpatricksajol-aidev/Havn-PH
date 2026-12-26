// ECStay — notify: the database calls this (see public.notify in the migration) when something happens that
// someone should hear about. It loads the matching email template from the website (/emails/dist), fills it in
// and sends it with Resend.
//
// Secrets (supabase secrets set ...): RESEND_API_KEY, EMAIL_FROM (e.g. "ECStay <hello@mail.yourdomain.com>"),
// TEAM_EMAIL (where sample-listing inquiries and contact messages go), NOTIFY_SECRET (same value as in Vault),
// SITE_URL (e.g. https://www.ecstay.ph). SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const env = (k: string) => Deno.env.get(k) ?? '';
const SITE = env('SITE_URL').replace(/\/$/, '') || 'https://www.ecstay.ph';
const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });

type Data = Record<string, string | number | null | undefined>;

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const fill = (tpl: string, d: Data, html: boolean) => tpl.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (_, k) => (html ? esc(d[k]) : String(d[k] ?? '')));
const peso = (n: number) => '₱' + Number(n).toLocaleString('en-PH');
const mobile = (m: string) => (/^09\d{9}$/.test(m) ? `${m.slice(0, 4)} ${m.slice(4, 7)} ${m.slice(7)}` : m);
const first = (name?: string | null) => (name || '').trim().split(/\s+/)[0] || 'there';
// A person's first name: what they typed as their first name, else the first word of their full name.
const firstOf = (p: any) => (p?.first_name || '').trim() || first(p?.full_name);
const priceFrom = (rooms: { price: number }[] = []) => Math.min(...rooms.map((r) => r.price).filter(Boolean));

let subjects: Record<string, { subject: string; preheader: string }> | null = null;
async function template(name: string) {
  // Read again when a template is not in it yet (one added to the site after this instance started).
  if (!subjects || !subjects[name]) subjects = await (await fetch(`${SITE}/emails/dist/subjects.json`)).json();
  const [html, text] = await Promise.all([fetch(`${SITE}/emails/dist/${name}`), fetch(`${SITE}/emails/dist/${name}.txt`)]);
  if (!html.ok) throw new Error(`template ${name}: ${html.status}`);
  return { html: await html.text(), text: text.ok ? await text.text() : '', subject: subjects![name]?.subject ?? 'ECStay' };
}

async function send(to: string, name: string, data: Data, replyTo?: string) {
  if (!to) return;
  const t = await template(name);
  const d = { site_url: SITE, ...data };
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env('RESEND_API_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env('EMAIL_FROM'), to: [to], subject: fill(t.subject, d, false), html: fill(t.html, d, true), text: fill(t.text, d, false), ...(replyTo ? { reply_to: replyTo } : {}) }),
  });
  if (!r.ok) throw new Error(`resend ${r.status}: ${await r.text()}`);
}

async function listingWithOwner(id: string) {
  const { data: l } = await db.from('listings').select('*').eq('id', id).single();
  if (!l) throw new Error('listing not found');
  const { data: p } = await db.from('profiles').select('*').eq('id', l.owner_id).single();
  return { l, p };
}

// The ID check (Verified Keeper mark): the photos sit in a private bucket until the check is decided.
const PAPERS = 'keeper-papers';
const ID_NAMES: Record<string, string> = { philid: 'National ID', drivers: "driver's license", passport: 'passport', umid: 'UMID', prc: 'PRC ID', postal: 'postal ID', other: 'government ID' };
const names = (xs: string[]) => (xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1]);

// Deletes the photos of a decided check. Then anything else in the bucket that is not part of a check still waiting
// (papers of a check that was never sent, of an account that was removed) goes too, once it is an hour old.
async function removePapers(c: any) {
  const B = db.storage.from(PAPERS);
  try {
    const paths = (c.files || []).map((f: any) => f.path).filter(Boolean);
    if (paths.length) { const r = await B.remove(paths); if (r.error) throw r.error; }
    await db.from('keeper_checks').update({ papers_deleted_at: new Date().toISOString() }).eq('id', c.id);
  } catch (e) { console.error('papers', c.id, e); }
  try {
    const { data: waiting } = await db.from('keeper_checks').select('id').eq('status', 'waiting');
    const keep = new Set((waiting || []).map((w: any) => w.id));
    const old = (f: any) => f.id && Date.now() - new Date(f.created_at).getTime() > 3600e3;
    const { data: people } = await B.list('', { limit: 1000 });
    for (const who of people || []) {
      const { data: inside } = await B.list(who.name, { limit: 1000 });
      const loose = (inside || []).filter(old).map((f: any) => `${who.name}/${f.name}`);
      if (loose.length) await B.remove(loose);
      for (const ck of (inside || []).filter((x: any) => !x.id && !keep.has(x.name))) {
        const { data: files } = await B.list(`${who.name}/${ck.name}`, { limit: 100 });
        const gone = (files || []).filter(old).map((f: any) => `${who.name}/${ck.name}/${f.name}`);
        if (gone.length) await B.remove(gone);
      }
    }
  } catch (e) { console.error('sweep', e); }
}

// Enough photos to send a listing: 5, or 2 when one shows the room and one the CR (public.photos_ok in the database).
const photosOk = (ps: any[] = []) => ps.length >= 5 || (ps.length >= 2 && ['room', 'cr'].every((k) => ps.some((p) => p?.part === k)));
// "1 bed and 2 private rooms": what is free in a place, in words.
const UNIT: Record<string, string> = { Bedspace: 'bed', 'Shared room': 'shared room', 'Private room': 'private room', Studio: 'studio' };
const freeLine = (rooms: any[] = []) => names(rooms.filter((r) => r.count > 0).map((r) => `${r.count} ${UNIT[r.type] || 'room'}${r.count === 1 ? '' : 's'}`));

const STEPS_DONE = (l: any) =>
  [l.name && l.place_type && l.gender && (l.description || '').length >= 40, l.area && l.address && l.lat != null,
   (l.rooms || []).length && l.advance_months != null && l.deposit_months != null, (l.amenities || []).length && l.rules?.visitors,
   photosOk(l.photos), l.contact_mobile && l.confirmed].filter(Boolean).length;

Deno.serve(async (req) => {
  if (req.method !== 'POST' || req.headers.get('X-Notify-Secret') !== env('NOTIFY_SECRET')) return new Response('no', { status: 401 });
  const { event, data } = await req.json();
  try {
    if (event === 'welcome' || event === 'welcome-renter') {
      // welcome = a Keeper starting their first listing; welcome-renter = a renter who just finished their details.
      const { data: p } = await db.from('profiles').select('*').eq('id', data.profile_id).single();
      if (p?.email) await send(p.email, event, { name: firstOf(p), unsubscribe_url: `${SITE}/host/profile` });
    } else if (event === 'listing-review' || event === 'listing-live' || event === 'listing-changes') {
      const { l, p } = await listingWithOwner(data.listing_id);
      const base = { name: firstOf(p), listing_name: l.name };
      if (event === 'listing-review') await send(p.email, 'listing-submitted', { ...base, area: l.area, price: peso(priceFrom(l.rooms)), photo_url: l.photos?.[0]?.url ?? '' });
      if (event === 'listing-live') await send(p.email, 'listing-live', { ...base, listing_url: `${SITE}/room/${l.id}` });
      if (event === 'listing-changes') await send(p.email, 'listing-needs-changes', { ...base, review_note: l.review_note ?? '', edit_url: `${SITE}/host/edit/${l.id}` });
      if (event === 'listing-review' && env('TEAM_EMAIL')) await send(env('TEAM_EMAIL'), 'listing-submitted', { ...base, name: 'team', area: l.area, price: peso(priceFrom(l.rooms)), photo_url: l.photos?.[0]?.url ?? '' });
    } else if (event === 'finish-your-listing') {
      const { l, p } = await listingWithOwner(data.listing_id);
      if (p?.marketing_ok) await send(p.email, 'finish-your-listing', { name: firstOf(p), steps_done: STEPS_DONE(l), edit_url: `${SITE}/host/edit/${l.id}`, unsubscribe_url: `${SITE}/host/profile` });
    } else if (event === 'inquiry') {
      const { data: q } = await db.from('inquiries').select('*').eq('id', data.inquiry_id).single();
      if (!q) throw new Error('inquiry not found');
      // A renter's number and email reach the Keeper at once only while the listing's paid plan runs (the same rule as
      // keeper_inquiries() in the database). On Free, the email sends the Keeper to their inbox, where the number
      // shows once they reply. Sample-listing inquiries go to the team with everything.
      let to = env('TEAM_EMAIL'), area = 'Davao', full = true;
      if (q.listing_id) {
        const { l, p } = await listingWithOwner(q.listing_id);
        to = p?.email || to; area = l.area || area;
        const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10); // Manila date
        full = !!(l.plan && l.plan_until && l.plan_until >= today);
      }
      const d = { listing_name: q.listing_name, renter_name: q.renter_name, renter_mobile: mobile(q.renter_mobile), move_in: q.move_in || 'Not sure yet',
        message: q.message || '', sms_url: `sms:${q.renter_mobile}`, tel_url: `tel:${q.renter_mobile}`, inbox_url: `${SITE}/messages` };
      if (full) await send(to, 'new-inquiry', d, q.renter_email || undefined);
      else await send(to, 'new-inquiry-free', { listing_name: d.listing_name, renter_name: d.renter_name, move_in: d.move_in, message: d.message, inbox_url: d.inbox_url });
      if (q.renter_email) await send(q.renter_email, 'inquiry-sent', { ...d, near: area, search_url: `${SITE}/rooms` });
    } else if (event === 'reply') {
      // A Keeper (or the team) answered a renter: the renter hears by email. Someone who wrote without an account has no
      // conversation to open, so they are left out (since 26 Dec 2026 writing needs an account).
      const { data: m } = await db.from('inquiry_messages').select('*').eq('id', data.message_id).single();
      const { data: q } = m ? await db.from('inquiries').select('*').eq('id', m.inquiry_id).single() : { data: null };
      if (q?.renter_id && (m.sender_role === 'keeper' || m.sender_role === 'team')) {
        const { data: r } = await db.from('profiles').select('email,first_name,full_name').eq('id', q.renter_id).single();
        const { data: l } = q.listing_id ? await db.from('listings').select('host_name').eq('id', q.listing_id).single() : { data: null };
        const keeper = m.sender_role === 'team' ? 'The ECStay team' : (l?.host_name || '').trim().split(/\s+/)[0] || 'The Keeper';
        const to = r?.email || q.renter_email;
        if (to) await send(to, 'new-reply', { name: firstOf(r), keeper, listing_name: q.listing_name || 'the room', message: m.body, inbox_url: `${SITE}/messages/${q.id}` });
      }
    } else if (event === 'still-free' || event === 'place-hidden') {
      // The daily job asks a Keeper who has not told us for two weeks; no answer to two emails hides the place.
      const { l, p } = await listingWithOwner(data.listing_id);
      const { data: a } = await db.from('place_asks').select('token').eq('listing_id', l.id).single();
      if (p?.email && a) {
        const page = `${SITE}/still-free/${a.token}`;
        await send(p.email, event, { name: firstOf(p), listing_name: l.name, free_line: freeLine(l.rooms), yes_url: `${page}?a=yes`, full_url: `${page}?a=full` });
      }
    } else if (event === 'room-free') {
      // A full place has a room again: one email to a renter who asked for it. (event data: listing_id, renter_id)
      const { l } = await listingWithOwner(data.listing_id);
      const { data: r } = await db.from('profiles').select('email').eq('id', data.renter_id).single();
      const open = (l.rooms || []).filter((x: any) => x.count > 0);
      const cover = (l.photos || []).find((x: any) => x?.url && !x.wait);
      if (r?.email && open.length) await send(r.email, 'room-free', { listing_name: l.name, area: l.area, price: peso(priceFrom(open)), photo_url: cover?.url ?? '', listing_url: `${SITE}/room/${l.id}` });
    } else if (event === 'photos-new') {
      // New photos on a live place wait for the team; the place stays on search meanwhile.
      const { l } = await listingWithOwner(data.listing_id);
      const n = (l.photos || []).filter((x: any) => x?.wait).length;
      if (n && env('TEAM_EMAIL')) {
        const r = await fetch('https://api.resend.com/emails', {
          method: 'POST', headers: { Authorization: `Bearer ${env('RESEND_API_KEY')}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ from: env('EMAIL_FROM'), to: [env('TEAM_EMAIL')], subject: `[ECStay photos] ${l.name}: ${n} to check`,
            text: `${l.name} is live and has ${n} new photo${n === 1 ? '' : 's'} waiting. Renters see ${n === 1 ? 'it' : 'them'} after you approve.\n\nOpen the admin workspace, Reviews.` }),
        });
        if (!r.ok) throw new Error(`resend ${r.status}`);
      }
    } else if (event === 'check-new') {
      // A Keeper sent their ID: the team has 2 days to answer.
      const { data: c } = await db.from('keeper_checks').select('*').eq('id', data.check_id).single();
      if (c && env('TEAM_EMAIL')) {
        const { data: p } = await db.from('profiles').select('*').eq('id', c.keeper_id).single();
        const who = (p?.full_name || '').trim() || p?.email || 'A Keeper';
        const r = await fetch('https://api.resend.com/emails', {
          method: 'POST', headers: { Authorization: `Bearer ${env('RESEND_API_KEY')}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ from: env('EMAIL_FROM'), to: [env('TEAM_EMAIL')], subject: `[ECStay check] ${who}: ID`,
            text: `${who} (${p?.email || mobile(p?.mobile || '')}) sent their ${ID_NAMES[c.id_type] || 'government ID'} for the Verified Keeper mark.\n\n` +
              `We promised an answer within 2 days. Open the admin workspace, ID checks.` + (c.note ? `\n\nTheir note: ${c.note}` : '') }),
        });
        if (!r.ok) throw new Error(`resend ${r.status}`);
      }
    } else if (event === 'check-passed' || event === 'check-failed') {
      // The team decided: the photos are deleted first, then the Keeper hears the answer.
      const { data: c } = await db.from('keeper_checks').select('*').eq('id', data.check_id).single();
      if (!c) throw new Error('check not found');
      await removePapers(c);
      const { data: p } = await db.from('profiles').select('*').eq('id', c.keeper_id).single();
      if (p?.email) {
        if (event === 'check-passed') {
          // Where the mark shows now: the Keeper's live places on a running Verified or Premium plan.
          const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10); // Manila date
          const { data: ls } = await db.from('listings').select('name,plan,plan_until').eq('owner_id', c.keeper_id).eq('status', 'live');
          const on = (ls || []).filter((l: any) => (l.plan === 'verified' || l.plan === 'premium') && l.plan_until && l.plan_until >= today).map((l: any) => l.name || 'your place');
          const shows = on.length ? `The Verified Keeper mark now shows on ${names(on)}.` : 'The Verified Keeper mark shows on each of your places while it is on the Verified or Premium plan.';
          await send(p.email, 'check-passed', { name: firstOf(p), shows, extra: c.reason ? `A note from us: ${c.reason}` : '', keeper_url: `${SITE}/host?tab=account` });
        } else {
          await send(p.email, 'check-failed', { name: firstOf(p), reason: c.reason || '', verify_url: `${SITE}/host/verify` });
        }
      }
    } else if (event === 'contact') {
      const { data: m } = await db.from('contact_messages').select('*').eq('id', data.message_id).single();
      if (m && env('TEAM_EMAIL')) {
        const r = await fetch('https://api.resend.com/emails', {
          method: 'POST', headers: { Authorization: `Bearer ${env('RESEND_API_KEY')}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ from: env('EMAIL_FROM'), to: [env('TEAM_EMAIL')], ...(m.email ? { reply_to: m.email } : {}), subject: `[ECStay contact: ${m.topic}] ${m.name}`, text: `${m.name} <${m.email || m.mobile}>\nTopic: ${m.topic}\n\n${m.message}` }),
        });
        if (!r.ok) throw new Error(`resend ${r.status}`);
      }
    }
    return new Response('ok');
  } catch (e) {
    console.error(event, e);
    return new Response(String(e), { status: 500 });
  }
});
