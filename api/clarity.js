/* ECStay — the Clarity summary on the admin Insights tab (Carl, 20 Dec 2026: "add the Clarity summary inside Insights").
 *
 *   GET /api/clarity   with   Authorization: Bearer <the admin's own sign-in token>   ->   the summary below
 *
 * Reads Microsoft Clarity's Data Export API for project zvtihg1wd7, the last 3 days (the most it gives). The Clarity
 * API token is the Vercel environment variable CLARITY_TOKEN (made in Clarity -> Settings -> Data Export); it stays on
 * the server and never reaches a browser.
 * Admins only: the caller's sign-in token is checked with Supabase (auth/v1/user), then the role on their own profile
 * (each person can read their own profile row; only an admin's says admin).
 * Clarity allows 10 reads a day per project, so the answer is kept here for 3 hours (and on the admin's device, see
 * admin.js). If the limit is reached, the last answer is sent again with limited: true.
 *
 * Answer: { at, days, sessions, users, pagesPerSession, scroll, activeTime, totalTime, signals: { rage, dead, quickback,
 *   excessiveScroll, scriptErrors, errorClicks }, pages, devices, referrers, countries, metrics }
 * Errors: { error: 'signin' | 'admin' | 'setup' | 'token' | 'limit' | 'clarity' } with a matching status. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const API = 'https://www.clarity.ms/export-data/api/v1/project-live-insights?numOfDays=3';
const KEEP = 3 * 3600e3;
let kept = null;   // { at, data }: the last good answer, kept while this function stays warm

let CFG = null;
function cfg() {
  if (CFG) return CFG;
  const win = {};
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'assets', 'js', 'data.js'), 'utf8'), vm.createContext({ window: win }));
  CFG = win.HAVN_CONFIG;
  return CFG;
}

function timed(url, opts, ms) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms || 10000);
  return fetch(url, Object.assign({}, opts, { signal: ac.signal })).finally(() => clearTimeout(t));
}

async function isAdmin(token) {
  const c = cfg();
  const h = { apikey: c.supabaseAnonKey, Authorization: 'Bearer ' + token };
  const u = await timed(c.supabaseUrl + '/auth/v1/user', { headers: h });
  if (!u.ok) return 'signin';
  const user = await u.json();
  if (!user || !/^[0-9a-f-]{36}$/i.test(user.id || '')) return 'signin';
  const p = await timed(c.supabaseUrl + '/rest/v1/profiles?select=role&id=eq.' + user.id, { headers: h });
  if (!p.ok) return 'admin';
  const rows = await p.json();
  return Array.isArray(rows) && rows[0] && rows[0].role === 'admin' ? 'ok' : 'admin';
}

/* ---- Clarity's answer, made small. Its field names are read loosely (any case, a few spellings), so a renamed
   field shows as missing instead of breaking the page. ---- */
const num = (v) => { const n = typeof v === 'string' ? Number(v.replace(/,/g, '')) : Number(v); return v !== null && v !== '' && isFinite(n) ? n : null; };
const key = (s) => String(s || '').replace(/[^a-z]/gi, '').toLowerCase();
function pick(o, names) {
  if (!o) return null;
  const ks = Object.keys(o);
  for (const n of names) { const k = ks.find((x) => key(x) === key(n)); if (k !== undefined && num(o[k]) !== null) return num(o[k]); }
  return null;
}
function label(o, names) {
  const ks = Object.keys(o || {});
  for (const n of names) { const k = ks.find((x) => key(x) === key(n)); if (k !== undefined && typeof o[k] === 'string' && o[k].trim()) return o[k].trim(); }
  return null;
}
function list(rows, names, counts, max) {
  return (rows || []).map((r) => [label(r, names), pick(r, counts)]).filter((x) => x[0] && x[1] !== null)
    .sort((a, b) => b[1] - a[1]).slice(0, max || 8);
}
function summarize(raw) {
  const by = {};
  (Array.isArray(raw) ? raw : []).forEach((m) => { if (m && m.metricName) by[key(m.metricName)] = Array.isArray(m.information) ? m.information : []; });
  const one = (k) => (by[k] || [])[0] || null;
  const tr = one('traffic'), eng = one('engagementtime');
  const signal = (k) => { const o = one(k); return o ? { pct: pick(o, ['sessionsWithMetricPercentage']), n: pick(o, ['subTotal', 'sessionsCount']) } : null; };
  const COUNT = ['sessionsCount', 'visitsCount', 'totalSessionCount', 'count', 'visits'];
  return {
    sessions: pick(tr, ['totalSessionCount']),
    users: pick(tr, ['distantUserCount', 'distinctUserCount']),
    pagesPerSession: pick(tr, ['pagesPerSessionPercentage', 'pagesPerSession']),
    scroll: pick(one('scrolldepth'), ['averageScrollDepth', 'scrollDepth']),
    activeTime: pick(eng, ['activeTime']),
    totalTime: pick(eng, ['totalTime']),
    signals: {
      rage: signal('rageclickcount'), dead: signal('deadclickcount'), quickback: signal('quickbackclick'),
      excessiveScroll: signal('excessivescroll'), scriptErrors: signal('scripterrorcount'), errorClicks: signal('errorclickcount'),
    },
    pages: list(by.popularpages, ['url', 'name', 'page'], COUNT, 8),
    devices: list(by.device, ['name', 'device'], COUNT, 5),
    referrers: list(by.referrerurl, ['name', 'url', 'referrer'], COUNT, 6),
    countries: list(by.countryregion || by.country, ['name', 'country', 'countryregion'], COUNT, 5),
    metrics: Object.keys(by),
  };
}

function send(res, status, body) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'private, no-store');
  return res.status(status).send(JSON.stringify(body));
}

module.exports = async function handler(req, res) {
  try {
    const token = String((req.headers && req.headers.authorization) || '').replace(/^Bearer\s+/i, '');
    if (!token || token.length > 4096) return send(res, 401, { error: 'signin' });
    const who = await isAdmin(token);
    if (who !== 'ok') return send(res, who === 'signin' ? 401 : 403, { error: who });

    if (kept && Date.now() - kept.at < KEEP) return send(res, 200, kept.data);
    const ct = process.env.CLARITY_TOKEN;
    if (!ct) return send(res, 503, { error: 'setup' });
    const r = await timed(API, { headers: { Authorization: 'Bearer ' + ct.trim(), 'Content-Type': 'application/json' } }, 15000);
    if (r.status === 429) return kept ? send(res, 200, Object.assign({}, kept.data, { limited: true })) : send(res, 429, { error: 'limit' });
    if (r.status === 401 || r.status === 403) return send(res, 502, { error: 'token' });
    if (!r.ok) return kept ? send(res, 200, Object.assign({}, kept.data, { stale: true })) : send(res, 502, { error: 'clarity' });
    const data = Object.assign({ at: new Date().toISOString(), days: 3 }, summarize(await r.json()));
    kept = { at: Date.now(), data };
    return send(res, 200, data);
  } catch (e) {
    console.error('clarity', String(e && e.message));
    return kept ? send(res, 200, Object.assign({}, kept.data, { stale: true })) : send(res, 502, { error: 'clarity' });
  }
};
module.exports.summarize = summarize;
