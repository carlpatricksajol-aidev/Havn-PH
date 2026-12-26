// ECStay — photo-link: the page behind the link a Keeper sends to someone at the house (/photos/<key>).
// That person has no account. The key opens one place for 3 days and can only do two things here:
//   GET  ?t=<key>                         the place's name and which photos are still missing
//   POST form: t, part, w, h, file        one JPEG (up to 4 MB) of one missing part, at most 10 per link
// Photos go into the Keeper's own folder in the listing-photos bucket and into photo_inbox, where they wait until the
// Keeper adds them (supabase/migrations/20261226120000_two_photos.sql). Nothing reaches renters from here.
// Deploy without JWT checks (there is no account): supabase functions deploy photo-link --no-verify-jwt
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const env = (k: string) => Deno.env.get(k) ?? '';
const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
const PARTS = ['room', 'cr', 'bed', 'kitchen', 'outside'];
const MAX = 10, SIZE = 4 * 1048576;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
const say = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

async function open(token: string) {
  if (!UUID.test(token)) return null;
  const { data: k } = await db.from('photo_links').select('token,listing_id,expires_at').eq('token', token).maybeSingle();
  if (!k || new Date(k.expires_at).getTime() < Date.now()) return null;
  const { data: l } = await db.from('listings').select('id,owner_id,name,host_name,photos,status').eq('id', k.listing_id).maybeSingle();
  if (!l || l.status === 'removed') return null;
  const { data: got } = await db.from('photo_inbox').select('part').eq('listing_id', l.id);
  const { count } = await db.from('photo_inbox').select('id', { count: 'exact', head: true }).eq('token', token);
  const have = new Set([...(l.photos || []).map((p: any) => p?.part), ...(got || []).map((p: any) => p.part)]);
  return { l, sent: count || 0, missing: PARTS.filter((p) => !have.has(p)) };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    if (req.method === 'GET') {
      const x = await open(new URL(req.url).searchParams.get('t') || '');
      return x ? say(200, { name: x.l.name || '', keeper: x.l.host_name || '', missing: x.missing }) : say(404, { error: 'link_gone' });
    }
    if (req.method !== 'POST') return say(405, { error: 'no' });
    if (Number(req.headers.get('content-length') || 0) > SIZE + 20000) return say(413, { error: 'too_big' });
    const f = await req.formData();
    const token = String(f.get('t') || ''), part = String(f.get('part') || ''), file = f.get('file');
    const x = await open(token);
    if (!x) return say(404, { error: 'link_gone' });
    if (x.sent >= MAX) return say(429, { error: 'link_full' });
    if (!x.missing.includes(part) || !(file instanceof File) || file.size > SIZE) return say(400, { error: 'photo' });
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes.length < 1000 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return say(400, { error: 'photo' });   // a real JPEG
    const path = `${x.l.owner_id}/${x.l.id}/${crypto.randomUUID()}.jpg`;
    const up = await db.storage.from('listing-photos').upload(path, bytes, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: false });
    if (up.error) throw up.error;
    const side = (v: unknown) => { const n = Math.round(Number(v)); return n > 0 && n < 10000 ? n : null; };
    const ins = await db.from('photo_inbox').insert({ listing_id: x.l.id, token, part, path, url: db.storage.from('listing-photos').getPublicUrl(path).data.publicUrl, w: side(f.get('w')), h: side(f.get('h')) });
    if (ins.error) { await db.storage.from('listing-photos').remove([path]); throw ins.error; }
    return say(200, { ok: true });
  } catch (e) {
    console.error('photo-link', e);
    return say(500, { error: 'server' });
  }
});
