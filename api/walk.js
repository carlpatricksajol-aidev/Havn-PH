/* ECStay — the walk from a room to a school or place, along the streets.
 *
 * The room map used to draw a straight dotted line from the room to the nearest school, through buildings and over
 * places with no way through (Carl, 16 Dec 2026: follow the roads, "to be more truthful"). This asks for the walk on
 * foot along OpenStreetMap's streets and paths.
 *
 *   GET /api/walk?from=<lat>,<lng>&to=<place id>   ->   { m, min, line }
 *     m     metres on foot: the route, plus the few metres from each pin to the nearest street or path
 *     min   minutes at 4.8 km/h, the pace every card uses (ui.js, H.walkMin)
 *     line  [[lng, lat], ...] from the room's pin to the place's pin, for the map
 *
 * The route comes from the FOSSGIS routing server (routing.openstreetmap.de, OSRM with its foot profile), run by
 * volunteers. Its terms (fossgis.de/arbeitsgruppen/osm-server/nutzungsbedingungen, read 16 Dec 2026):
 *   - the OpenStreetMap credit (the map shows it) and a link to openstreetmap.org/fixthemap (the note under the room
 *     page's list of walks has it);
 *   - an email address of the site's operator, easy to find on the site (the Contact page: admin@ecstay.ph);
 *   - a real user agent and referrer, at most one request a second;
 *   - commercial use only as a small part of a site ("directions sketches on websites" is their example), and no
 *     high-traffic sites. If ECStay grows into one, run our own OSRM with a Davao extract instead.
 * So the answer is cached by Vercel's CDN for 30 days (the server is asked about once per room and place, not once
 * per visit), this function waits a second between its own requests, and it only answers for places in data.js and
 * pins in and around Davao City: it is not an open routing service.
 * Anything goes wrong: an error status, and the room page shows the walking time from the straight distance. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const OSRM = 'https://routing.openstreetmap.de/routed-foot/route/v1/foot/';
const HEADERS = { 'User-Agent': 'ECStay/1.0 (+https://www.ecstay.ph)', Referer: 'https://www.ecstay.ph/' };
const PACE = 4800 / 60;         // metres a minute (4.8 km/h)
const FAR = 6000;               // straight metres: farther than this is not a walk, so it is not asked
let PLACES = null;
let next = 0;                   // the earliest this instance may ask the routing server again

function places() {
  if (PLACES) return PLACES;
  const win = {};
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'assets', 'js', 'data.js'), 'utf8'), vm.createContext({ window: win }));
  PLACES = {};
  (win.HAVN_SCHOOLS || []).concat(win.HAVN_LANDMARKS || []).forEach((p) => { PLACES[p.id] = p; });
  return PLACES;
}

/* Metres between two [lng, lat] points. */
function metres(a, b) {
  const R = 6371000, r = Math.PI / 180, dLat = (b[1] - a[1]) * r, dLng = (b[0] - a[0]) * r;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
const round5 = (p) => [Math.round(p[0] * 1e5) / 1e5, Math.round(p[1] * 1e5) / 1e5];

function send(res, status, body, cache) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', cache);
  return res.status(status).send(JSON.stringify(body));
}

module.exports = async function handler(req, res) {
  const q = req.query || {};
  const at = /^(\d{1,2}\.\d{1,7}),(\d{2,3}\.\d{1,7})$/.exec(String(q.from || ''));
  let to = null;
  try { to = places()[String(q.to || '')] || null; } catch (e) { console.error('walk places', String(e && e.message)); }
  const from = at ? [+at[2], +at[1]] : null;
  // In and around Davao City only (the city runs from the gulf to the mountains, about lat 6.9 to 7.6).
  if (!from || !to || from[1] < 6.8 || from[1] > 7.7 || from[0] < 125.1 || from[0] > 125.8) {
    return send(res, 400, { error: 'from must be a pin in Davao City and to a place on ECStay' }, 'public, max-age=3600, s-maxage=86400');
  }
  const goal = [to.lng, to.lat];
  if (metres(from, goal) > FAR) return send(res, 422, { error: 'too far to walk' }, 'public, max-age=3600, s-maxage=86400');

  try {
    // One request a second from this instance, even when several arrive at once: each takes the next free second.
    const slot = Math.max(Date.now(), next);
    if (slot - Date.now() > 3000) return send(res, 503, { error: 'busy, try again' }, 'no-store');
    next = slot + 1000;
    if (slot > Date.now()) await new Promise((r) => setTimeout(r, slot - Date.now()));
    const url = OSRM + from.join(',') + ';' + goal.join(',') + '?overview=full&geometries=geojson&steps=false&alternatives=false';
    const r = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(6000) });
    const j = r.ok ? await r.json() : null;
    const route = j && j.code === 'Ok' && j.routes && j.routes[0];
    if (!route || !route.geometry || !route.geometry.coordinates || route.geometry.coordinates.length < 2) {
      const none = j && j.code === 'NoRoute';
      return send(res, none ? 404 : 502, { error: none ? 'no walking route' : 'routing server error' }, none ? 'public, max-age=3600, s-maxage=86400' : 'no-store');
    }
    // The route runs between the nearest streets or paths; the pins themselves are joined on at each end.
    const coords = route.geometry.coordinates.map(round5);
    const line = [];
    if (metres(from, coords[0]) > 2) line.push(round5(from));
    coords.forEach((p) => { const prev = line[line.length - 1]; if (!prev || prev[0] !== p[0] || prev[1] !== p[1]) line.push(p); });
    if (metres(coords[coords.length - 1], goal) > 2) line.push(round5(goal));
    const m = Math.round(route.distance + metres(from, coords[0]) + metres(coords[coords.length - 1], goal));
    return send(res, 200, { m, min: Math.max(1, Math.round(m / PACE)), line }, 'public, max-age=86400, s-maxage=2592000, stale-while-revalidate=604800');
  } catch (e) {
    console.error('walk', String(e && e.message));
    return send(res, 502, { error: 'routing server did not answer' }, 'no-store');
  }
};
