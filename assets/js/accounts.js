/* ECStay — accounts and data: landlord sign-in (Google or a 6-digit email code), listings and photos,
 * renter inquiries and contact messages.
 *
 * Three modes (ECS.mode):
 *   live  HAVN_CONFIG.supabaseUrl + supabaseAnonKey are set: Supabase does sign-in, data and photos,
 *         and sends the emails (see /supabase/README.md).
 *   demo  open any page with ?demo=1 (kept for this browser tab, ?demo=0 ends it): every screen works,
 *         but everything stays in this browser and nothing is sent. A banner says so; the code is 123456.
 *   off   neither: the site keeps the older listing form and Messenger, and account pages point to it.
 *
 * Every call returns a Promise. Errors are Error objects with a message that can be shown to people.
 */
(function () {
  var C = window.HAVN_CONFIG || {};
  var ECS = (window.ECS = {});
  var DEMO_FLAG = 'ecs-demo', DEMO_DB = 'ecs-demo-db', DEMO_SESSION = 'ecs-demo-session';
  var SUPABASE_JS = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';
  var BUCKET = 'listing-photos';
  var PAPERS = 'keeper-papers';   // private: a Keeper's ID photos, until the check is decided

  function ss(k, v) {
    try { if (v === undefined) return sessionStorage.getItem(k); if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) { return null; }
  }
  try {
    if (/[?&]demo=1(&|$)/.test(location.search)) ss(DEMO_FLAG, '1');
    if (/[?&]demo=0(&|$)/.test(location.search)) ss(DEMO_FLAG, null);
  } catch (e) { /* storage blocked: demo stays off */ }

  // ?demo=1 always wins, so the whole flow can be shown without touching real accounts.
  ECS.mode = ss(DEMO_FLAG) === '1' ? 'demo' : C.supabaseUrl && C.supabaseAnonKey ? 'live' : 'off';
  ECS.google_on = ECS.mode === 'demo' || !!C.googleSignIn;
  ECS.sms_on = ECS.mode === 'demo' || !!C.smsSignIn;   // sign in with a mobile number (a code by text)
  ECS.enabled = function () { return ECS.mode !== 'off'; };
  ECS.DEMO_CODE = '123456';

  function fail(msg) { return Promise.reject(new Error(msg)); }
  function uid() { return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) { var r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }); }
  function now() { return new Date().toISOString(); }

  /* ---------- Shared helpers ---------- */
  // A Philippine mobile as 09XXXXXXXXX, or '' when it isn't one.
  ECS.mobile = function (v) {
    var d = String(v || '').replace(/[^\d]/g, '');
    if (/^639\d{9}$/.test(d)) d = '0' + d.slice(2);
    if (/^9\d{9}$/.test(d)) d = '0' + d;
    return /^09\d{9}$/.test(d) ? d : '';
  };
  ECS.showMobile = function (d) { return /^09\d{9}$/.test(d) ? d.slice(0, 4) + ' ' + d.slice(4, 7) + ' ' + d.slice(7) : d || ''; };
  ECS.email = function (v) { v = String(v || '').trim().toLowerCase(); return /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(v) ? v : ''; };
  // What a person typed to sign in: an email, or (when texts are on) a mobile number as 09XXXXXXXXX. '' when it is neither.
  ECS.loginId = function (v) { var e = ECS.email(v); if (e) return e; return ECS.sms_on && !/@/.test(String(v || '')) ? ECS.mobile(v) : ''; };
  // How to name the signed-in person on screen: their email, or their mobile number when they have no email.
  ECS.who = function (u) { return u ? u.email || ECS.showMobile(u.phone || '') : ''; };

  // The flows of 26 Dec 2026 that wait for their database part (HAVN_CONFIG): roomAlerts, safeMessages, twoPhotos.
  ECS.on = function (k) { return ECS.mode === 'demo' || (ECS.mode === 'live' && !!C[k]); };
  // The five photos every place needs, in the order the form asks for them. Two are enough to go live (Carl, 25 Dec
  // 2026), when they show the room and the CR; the database has the same rule (public.photos_ok).
  ECS.PHOTO_PARTS = ['room', 'cr', 'bed', 'kitchen', 'outside'];
  function hasPart(ps, k) { return (ps || []).some(function (p) { return p && p.part === k; }); }
  ECS.photosOk = function (ps) { ps = ps || []; return ps.length >= 5 || (ECS.on('twoPhotos') && ps.length >= 2 && hasPart(ps, 'room') && hasPart(ps, 'cr')); };
  ECS.photosMissing = function (ps) { return ECS.PHOTO_PARTS.filter(function (k) { return !hasPart(ps, k); }); };
  ECS.photosChecked = function (ps) { return (ps || []).filter(function (p) { return p && !p.wait; }); };   // what renters see
  ECS.roomsFree = function (rooms) { return (rooms || []).reduce(function (n, x) { return n + (x && x.count > 0 ? x.count : 0); }, 0); };

  // A new listing has at least one free; a place that has been on search may be full.
  ECS.countMin = function (l) { return !l.status || l.status === 'draft' ? 1 : 0; };

  // Listing steps and what each needs; the editor and the dashboard both use this.
  ECS.STEPS = [
    { id: 'place', label: 'Your place', done: function (l) { return !!(l.name && l.name.trim().length >= 4 && l.place_type && l.gender && (l.description || '').trim().length >= 40); } },
    { id: 'location', label: 'Location', done: function (l) { return !!(l.area && l.address && typeof l.lat === 'number' && typeof l.lng === 'number' && l.rules && l.rules.flood); } },
    // Each room type carries its own advance and deposit (older listings: one pair for the whole place).
    { id: 'rooms', label: 'Rooms and prices', done: function (l) { var r = l.rooms || []; return r.length > 0 && r.every(function (x) { return x.type && x.price >= 500 && x.count >= ECS.countMin(l) && (x.advance != null ? x.advance : l.advance_months) != null && (x.deposit != null ? x.deposit : l.deposit_months) != null && ECS.roomShareDone(x); }) && l.advance_months != null && l.deposit_months != null && !!(l.bills && l.bills.electric && l.bills.water && l.bills.wifi); } },
    { id: 'amenities', label: 'Amenities and rules', done: function (l) { var r = l.rules || {}; return (l.amenities || []).length >= 1 && !!(r.visitors && r.overnight && r.onsite && (!r.curfew || r.gate_open)); } },
    { id: 'photos', label: 'Photos', done: function (l) { var p = l.photos || []; return ECS.photosOk(p) && p.every(function (x) { return !!(x && x.part); }); } },
    { id: 'contact', label: 'Contact and review', done: function (l) { return !!(ECS.mobile(l.contact_mobile) && l.confirmed); } },
  ];
  // Concept round (Carl, 4 Dec): who shares a room and a CR. Bedspaces and shared rooms say how many sleep in one room;
  // every kind of room says whether its CR is its own or shared, and by how many people.
  ECS.SHARED_TYPES = ['Bedspace', 'Shared room'];
  // The concept-round questions a listing has not answered yet, as [editor step, words], in the editor's order. The
  // Keeper home names them on a live place made before the questions; the admin's listings table shows the same.
  ECS.missingAnswers = function (l) {
    var r = l.rules || {}, b = l.bills || {}, out = [];
    if (!r.flood) out.push(['location', 'flooding on the street']);
    if ((l.rooms || []).some(function (x) { return !ECS.roomShareDone(x); })) out.push(['rooms', 'how many share a room and a CR']);
    if (!b.electric || !b.water || !b.wifi) out.push(['rooms', 'how bills are paid']);
    if (!r.overnight) out.push(['amenities', 'overnight guests']);
    if (!r.onsite) out.push(['amenities', 'who lives in the house']);
    if ((l.photos || []).some(function (p) { return p && !p.part; })) out.push(['photos', 'what each photo shows']);
    return out;
  };
  ECS.roomShareDone = function (x) { return (ECS.SHARED_TYPES.indexOf(x.type) < 0 || x.per_room >= 2) && (x.cr === 'own' || (x.cr === 'shared' && x.per_cr >= 2)); };
  ECS.stepsDone = function (l) { return ECS.STEPS.filter(function (s) { return s.done(l); }).length; };
  ECS.ready = function (l) { return ECS.stepsDone(l) === ECS.STEPS.length; };
  // The Free plan: a Keeper answers this many new renters a month; a paid plan has no limit.
  ECS.FREE_REPLIES = 5;
  ECS.LIMIT_MSG = 'You have answered 5 new renters this month. A paid plan lets you answer every renter.';
  function manilaDay(d) { return new Date((d ? new Date(d) : new Date()).getTime() + 8 * 36e5).toISOString().slice(0, 10); }
  ECS.planOn = function (l) { return !!(l && l.plan && l.plan_until && l.plan_until >= manilaDay()); };
  // What each plan holds (Carl, 30 Nov 2026). Places: how many boarding houses one Keeper may list, by their best
  // active plan. Photos: per place, by that place's own plan. A place that already holds more keeps what it has.
  // The database holds Keepers to the same numbers (supabase/migrations/20261205130000_plan_limits.sql).
  ECS.PLAN_LIMITS = { free: { places: 1, photos: 5 }, basic: { places: 2, photos: 10 }, verified: { places: 3, photos: 15 }, premium: { places: 5, photos: 20 } };
  ECS.planOf = function (l) { return ECS.planOn(l) && ECS.PLAN_LIMITS[l.plan] ? l.plan : 'free'; };
  ECS.isAdmin = function () { return !!(ECS.user && ECS.user.role === 'admin'); };
  /* The ID check behind the Verified Keeper mark (Carl, 1 Dec 2026: no business permit). It is about the Keeper, not a
   * place, and it does not run out: once it passed, the mark shows on each of their places while its Verified or
   * Premium plan runs. */
  ECS.ID_TYPES = [['philid', 'National ID (PhilID or ePhilID)'], ['drivers', 'Driver\'s license'], ['passport', 'Passport'], ['umid', 'UMID'], ['prc', 'PRC ID'], ['postal', 'Postal ID'], ['other', 'Another government ID']];
  ECS.CHECK_DAYS = 2;   // how long the team takes to answer, at most
  // The Keeper's check that passed, from their checks, or null.
  ECS.idPassed = function (checks) { return (checks || []).filter(function (c) { return c.status === 'passed'; })[0] || null; };
  // The mark shows on a place when its Verified or Premium plan runs and its Keeper's ID passed (markOn(l, true): would show).
  ECS.markOn = function (l, passed) { return ECS.planOn(l) && (l.plan === 'verified' || l.plan === 'premium') && !!passed; };
  /* Papers to send: a photo is made smaller (long side 2000 px) and saved again as a JPEG, which also leaves out what a
   * phone writes into a photo (where and when it was taken). A PDF goes as it is, up to 10 MB. */
  ECS.PAPER_MAX = 10 * 1048576;
  function prepPaper(file) {
    if (file && file.type === 'application/pdf') {
      return file.size > ECS.PAPER_MAX ? Promise.reject(new Error(t('That file is too big. Use a photo, or a PDF under 10 MB.'))) : Promise.resolve({ blob: file, type: 'application/pdf', ext: '.pdf' });
    }
    return ECS.shrink(file, 2000, 0.85).then(function (r) { return { blob: r.blob, type: 'image/jpeg', ext: '.jpg' }; });
  }
  // Admins (they own the sample listings) are not held to a plan: up to 10 photos, the most the database takes today.
  ECS.photoMax = function (l) { var n = ECS.PLAN_LIMITS[ECS.planOf(l)].photos; return ECS.isAdmin() ? Math.max(n, 10) : n; };
  ECS.placeMax = function (ls) { var best = 1; (ls || []).forEach(function (l) { best = Math.max(best, ECS.PLAN_LIMITS[ECS.planOf(l)].places); }); return best; };
  // The day the Free count starts again, e.g. "December 1".
  ECS.quotaResets = function () { var p = manilaDay().split('-'); return new Date(+p[0], +p[1], 1).toLocaleDateString('en-PH', { month: 'long', day: 'numeric' }); };
  ECS.priceFrom = function (l) { var p = (l.rooms || []).map(function (r) { return r.price; }).filter(Boolean); return p.length ? Math.min.apply(null, p) : 0; };
  /* Free beds and rooms (Carl, 10 Dec 2026, Keeper home B): a change to how many are free, and nothing else, shows at
   * once with no new check, so marking one bed taken does not take the place off search. The database does the same
   * once supabase/migrations/20261210120000_free_counts.sql is applied (HAVN_CONFIG.freeCounts); the demo always does. */
  ECS.COUNT_MAX = 200;   // the listing form's own top number
  ECS.freeCounts = function () { return ECS.mode === 'demo' || !!(window.HAVN_CONFIG && HAVN_CONFIG.freeCounts); };
  ECS.roomsNoCounts = function (rooms) { return (rooms || []).map(function (r) { if (!r || typeof r !== 'object') return r; var o = Object.assign({}, r); delete o.count; return o; }); };
  ECS.countsOk = function (rooms) { return (rooms || []).every(function (r) { var n = r && r.count; return typeof n === 'number' && n >= 0 && n <= ECS.COUNT_MAX && Math.floor(n) === n; }); };

  // Photos: shrink before upload (max 1600 px on the long side, JPEG), so phones on data upload quickly.
  ECS.shrink = function (file, max, quality) {
    max = max || 1600; quality = quality || 0.82;
    return new Promise(function (resolve, reject) {
      if (!/^image\//.test(file.type)) { reject(new Error(t('Please choose a photo (JPG, PNG or HEIC saved as JPG).'))); return; }
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        var w = Math.round(img.naturalWidth * s), h = Math.round(img.naturalHeight * s);
        var c = document.createElement('canvas'); c.width = w; c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
        c.toBlob(function (blob) { blob ? resolve({ blob: blob, w: w, h: h }) : reject(new Error(t('That photo could not be read. Try another one.'))); }, 'image/jpeg', quality);
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error(t('That photo could not be read. Try another one.'))); };
      img.src = url;
    });
  };

  /* ================= Demo backend: this browser only ================= */
  var demo = (function () {
    function db() { var d = H.store.get(DEMO_DB, null); return d && d.v === 1 ? d : { v: 1, users: {}, profiles: {}, listings: {}, inquiries: [], contacts: [], outbox: [] }; }
    function save(d) { try { localStorage.setItem(DEMO_DB, JSON.stringify(d)); } catch (e) { throw new Error(t('This browser is out of space for the demo. Remove a few photos and try again.')); } }
    function me() { var s = H.store.get(DEMO_SESSION, null); var d = db(); return s && d.users[s] ? d.users[s] : null; }
    function mail(d, to, template, data) { d.outbox.unshift({ id: uid(), to: to, template: template, data: data, at: now() }); }
    var listeners = [];
    function emit() { var u = me(); listeners.forEach(function (f) { f(u ? { user: u } : null); }); }
    function signIn(id, name, avatar) {
      // `id` is an email, or a mobile number (09XXXXXXXXX) for people who sign in by text.
      var d = db(), u = null, phone = /@/.test(id) ? '' : id, email = phone ? '' : id;
      Object.keys(d.users).forEach(function (k) { if (phone ? d.users[k].phone === phone : d.users[k].email === email) u = d.users[k]; });
      var isNew = !u;
      if (!u) {
        u = { id: uid(), email: email, phone: phone, name: name || '', avatar: avatar || '' };
        d.users[u.id] = u;
        d.profiles[u.id] = { id: u.id, email: email || null, full_name: name || '', mobile: phone, contact_pref: 'either', marketing_ok: true, role: 'host', created_at: now() };
        // No welcome yet: a renter gets one when their details are done, a Keeper when they start a listing.
      }
      save(d); H.store.set(DEMO_SESSION, u.id); emit();
      return { user: u, isNew: isNew };
    }
    function mine(d, id) { var u = me(), l = d.listings[id]; if (!u || !l || l.owner_id !== u.id) throw new Error(t('That listing was not found.')); return l; }
    // Free plan in the demo: the same rules the database applies on the real service.
    function ownIds(d, u) { return Object.keys(d.listings).filter(function (k) { return d.listings[k].owner_id === u.id; }); }
    function answered(d, q) { return (d.messages || []).some(function (m) { return m.inquiry_id === q.id && m.sender_role === 'keeper'; }); }
    function used(d, u) {
      var ids = ownIds(d, u), month = manilaDay().slice(0, 7), first = {};
      (d.messages || []).forEach(function (m) {
        if (m.sender_role !== 'keeper' || m.sender_id !== u.id) return;
        if (!first[m.inquiry_id] || m.created_at < first[m.inquiry_id]) first[m.inquiry_id] = m.created_at;
      });
      return d.inquiries.filter(function (q) { return ids.indexOf(q.listing_id) >= 0 && first[q.id] && manilaDay(first[q.id]).slice(0, 7) === month; }).length;
    }
    function asKeeper(d, u, q) {
      if (q.example) return Object.assign({}, q, { paid: false, answered: true, locked: false });
      var a = answered(d, q), off = (d.blocks || []).some(function (b) { return b.keeper_id === u.id && b.renter_id === q.renter_id; });
      return Object.assign({}, q, { paid: false, answered: a, blocked: off, locked: !a && used(d, u) >= ECS.FREE_REPLIES }, a ? {} : { renter_mobile: null, renter_email: null });
    }
    // Everyone waiting for a place hears once that a room is free (the demo's emails show on the account page).
    function tellWaiting(d, l) {
      (d.alerts || []).filter(function (a) { return a.listing_id === l.id && !a.told_at; }).forEach(function (a) {
        a.told_at = now(); var p = d.profiles[a.renter_id] || {};
        mail(d, p.email || 'renter', 'room-free', { listing_name: l.name, area: l.area, price: H.peso(ECS.priceFrom(l)), photo_url: l.photos[0] && l.photos[0].url, listing_url: location.origin + '/room/' + l.id });
      });
    }
    function placeOf(d, u, id) { var l = d.listings[id]; if (!l || l.owner_id !== u.id) throw new Error(t('That listing was not found.')); return l; }
    var CONTENT = ['name', 'place_type', 'gender', 'description', 'area', 'address', 'lat', 'lng', 'rooms', 'advance_months', 'deposit_months', 'bills', 'available_from', 'amenities', 'rules', 'photos', 'contact_mobile'];
    /* Demo: an ID check passes by itself 20 seconds after it was sent (also when the page was reloaded in the meantime),
     * and the "passed" email lands in the demo outbox, worded as the server words it. */
    var DEMO_CHECK_MS = 20000;
    function settleChecks() {
      var d = db(), changed = false;
      (d.checks || []).forEach(function (x) {
        if (x.status !== 'waiting' || Date.now() - new Date(x.sent_at).getTime() < DEMO_CHECK_MS) return;
        x.status = 'passed'; x.decided_at = now(); x.id_last4 = '4821'; x.files = []; x.papers_deleted_at = now();
        var on = Object.keys(d.listings).map(function (k) { return d.listings[k]; })
          .filter(function (l) { return l.owner_id === x.keeper_id && l.status === 'live' && ECS.markOn(l, true); }).map(function (l) { return l.name; });
        var pr = d.profiles[x.keeper_id] || {};
        mail(d, pr.email || '', 'check-passed', { name: pr.first_name || (pr.full_name || '').split(' ')[0], extra: '', keeper_url: location.origin + '/host?tab=account',
          shows: on.length ? 'The Verified Keeper mark now shows on ' + on.join(', ') + '.' : 'The Verified Keeper mark shows on each of your places while it is on the Verified or Premium plan.' });
        changed = true;
      });
      if (changed) save(d);
      return changed;
    }
    return {
      /* Demo links that open a screen directly (Carl, 30 Nov: "a link to each page ... no need to log in"):
       * ?demo=1&as=keeper | renter | new (or out, for nobody) signs this browser in as a made-up person with example data, so every
       * screen can be looked at without going through sign-in. Demo only, this browser only; each link starts clean. */
      tour: function (kind) {
        if (kind === 'out') { try { localStorage.removeItem(DEMO_SESSION); } catch (e) {} return; }   // signed out, to look at the sign-in screens
        if (['keeper', 'renter', 'new'].indexOf(kind) < 0) return;
        try { localStorage.removeItem(DEMO_DB); localStorage.removeItem(DEMO_SESSION); } catch (e) {}
        var u = signIn('maria.santos.demo@gmail.com', 'Maria Santos', '').user;
        var d = db(), ago = function (h) { return new Date(Date.now() - h * 36e5).toISOString(); };
        var PARTS = ['room', 'bed', 'cr', 'outside', 'common', 'kitchen'];
        var ph = function (i, k) { return { url: location.origin + '/assets/photos/' + i + '-1200.webp', path: 'demo/' + i, part: PARTS[k % PARTS.length] }; };
        var keeper = kind !== 'renter';
        Object.assign(d.profiles[u.id], { first_name: 'Maria', last_name: 'Santos', full_name: 'Maria Santos', mobile: '09171234567', joined_as: keeper ? 'keeper' : 'renter', marketing_ok: false });
        d.seeded = d.seeded || {}; d.seeded[u.id] = true;   // no "(example)" conversations on top of these
        d.messages = []; d.inquiries = [];
        var base = { place_type: 'Boarding house', description: 'A clean and quiet boarding house near the main road, with WiFi in every room, a shared kitchen and a study area for students. The owner lives next door.',
          address: '12 Porras Street', advance_months: 1, deposit_months: 1, bills: { electric: 'meter', water: 'included', wifi: 'included' }, rules: { visitors: 'daytime', visitors_until: '20:00', curfew: '22:00', gate_open: '05:00', cooking: 'yes', overnight: 'family', onsite: 'keeper', flood: 'no' },
          contact_mobile: '09181234567', confirmed: true, created_at: ago(900), updated_at: ago(100) };
        var L = function (id, o) { d.listings[id] = Object.assign({ id: id }, base, o); return d.listings[id]; };
        var other = { owner_id: 'keeper-other', host_name: 'Lorna Reyes', status: 'live', published_at: ago(800) };
        // other Keepers' places, so the rooms list, the map and the room page have something to show
        L('tour-matina', Object.assign({}, other, { name: 'Matina Crossing Bedspace', gender: 'mixed', area: 'Matina', lat: 7.0655, lng: 125.5962, amenities: ['wifi'], rooms: [{ type: 'Bedspace', price: 1800, count: 12, advance: 1, deposit: 1, per_room: 6, cr: 'shared', per_cr: 6 }], photos: ['r-550d1a39', 'r-4a602277', 'r-4a0f0f98', 'r-46550766', 'r-44f95861'].map(ph) }));
        L('tour-obrero', Object.assign({}, other, { name: 'Obrero Student Dormitory', gender: 'male', area: 'Obrero', lat: 7.0797, lng: 125.6131, amenities: ['wifi', 'aircon'], rooms: [{ type: 'Shared room', price: 3500, count: 4, advance: 1, deposit: 1, per_room: 2, cr: 'shared', per_cr: 4 }], photos: ['r-3dbd0031', 'r-191b644f', 'r-173e10f9', 'r-46550766', 'r-44f95861'].map(ph) }));
        L('tour-roxas', Object.assign({}, other, { name: 'Roxas Avenue Studio', gender: 'mixed', area: 'Poblacion', lat: 7.0722, lng: 125.6118, amenities: ['wifi', 'aircon', 'own-cr'], rooms: [{ type: 'Studio', price: 12000, count: 1, advance: 1, deposit: 2, cr: 'own' }], photos: ['u-0d45ed16', 'u-0eb0c9a3', 'r-173e10f9', 'r-46550766', 'r-44f95861'].map(ph) }));
        var mineBase = { owner_id: u.id, host_name: 'Maria Santos', contact_mobile: '09171234567' };
        var talk = function (id, lid, lname, who, mob, first, h, msgs, asRenter) {
          d.inquiries.push({ id: id, renter_id: asRenter ? u.id : 'renter-' + id, listing_ref: lid, listing_id: lid, listing_name: lname, renter_name: who, renter_mobile: mob, move_in: 'January', message: first, created_at: ago(h) });
          (msgs || []).forEach(function (m, j) { d.messages.push({ id: id + '-m' + j, inquiry_id: id, sender_role: m[0], sender_id: m[0] === 'keeper' ? (asRenter ? 'keeper-other' : u.id) : (asRenter ? u.id : 'renter-' + id), body: m[1], created_at: ago(m[2]) }); });
        };
        if (kind === 'keeper') {
          L('tour-live', Object.assign({}, mineBase, { status: 'live', published_at: ago(300), name: 'Santos Ladies Boarding House', gender: 'female', area: 'Bajada', address: '12 Lapu-Lapu Street', lat: 7.0868, lng: 125.6139, amenities: ['wifi', 'own-cr', 'kitchen'],
            rooms: [{ type: 'Bedspace', price: 2500, count: 8, advance: 1, deposit: 1, per_room: 4, cr: 'shared', per_cr: 4 }, { type: 'Private room', price: 6500, count: 2, advance: 1, deposit: 2, cr: 'own' }], photos: ['r-a7ecbd80', 'r-4a602277', 'r-173e10f9', 'r-46550766', 'r-44f95861', 'r-4a0f0f98'].map(ph) }));
          L('tour-changes', Object.assign({}, mineBase, { status: 'changes', review_note: 'The pin is on the street corner. Please move it onto the building, and add a photo of the CR.', name: 'Santos Annex, Obrero', gender: 'mixed', area: 'Obrero', lat: 7.0801, lng: 125.6125, amenities: ['wifi'],
            rooms: [{ type: 'Shared room', price: 3200, count: 3, advance: 1, deposit: 1, per_room: 2, cr: 'shared', per_cr: 4 }], photos: ['r-3dbd0031', 'r-191b644f', 'r-173e10f9', 'r-46550766', 'r-44f95861'].map(ph), updated_at: ago(20) }));
          L('tour-draft', Object.assign({}, mineBase, { status: 'draft', confirmed: false, name: 'Santos Rooms, Matina', gender: 'female', area: 'Matina', address: '5 Sampaguita Street', lat: 7.0661, lng: 125.5968, amenities: [], rules: {}, bills: null, rooms: [], photos: [], contact_mobile: '09171234567', updated_at: ago(2) }));
          // a place that went live with two photos: one renter asked to see the bed, one waits for nothing yet
          L('tour-two', Object.assign({}, mineBase, { status: 'live', published_at: ago(360), name: 'Santos Rooms, Buhangin', gender: 'mixed', area: 'Buhangin', address: '8 Milan Street', lat: 7.1093, lng: 125.6131, amenities: ['wifi', 'fan'],
            rooms: [{ type: 'Private room', price: 4000, count: 1, advance: 1, deposit: 1, cr: 'own' }], photos: [Object.assign(ph('r-ed88119e', 0), { part: 'room' }), Object.assign(ph('u-5fefe8c9', 2), { part: 'cr' })] }));
          d.photoAsks = [{ listing_id: 'tour-two', part: 'bed', renter_id: 'renter-x', created_at: ago(3) }];
          talk('tourq-4', 'tour-live', 'Santos Ladies Boarding House', 'Leo R.', '09187778888', '\u20b16,500?? Sino ang magbabayad niyan, hahaha', 5, []);
          talk('tourq-1', 'tour-live', 'Santos Ladies Boarding House', 'Jessa Dela Cruz', '09181112222', 'Hi po, is the bedspace still available? I am a nursing student at SPC.', 2, []);
          talk('tourq-2', 'tour-live', 'Santos Ladies Boarding House', 'Angelica Reyes', '09183334444', 'Hello, how much is the deposit for the private room?', 9, []);
          talk('tourq-3', 'tour-live', 'Santos Ladies Boarding House', 'Rodel Bautista', '09185556666', 'Good day. Can my sister visit this Sunday afternoon?', 30,
            [['keeper', 'Hello Rodel! Yes, Sunday at 2 PM works. I will meet you at the gate.', 28], ['renter', 'Thank you po, see you then.', 27]]);
        } else if (kind === 'renter') {
          L('tour-bajada', Object.assign({}, other, { name: 'Santos Ladies Boarding House', gender: 'female', area: 'Bajada', lat: 7.0868, lng: 125.6139, amenities: ['wifi', 'own-cr'], rooms: [{ type: 'Private room', price: 6500, count: 2, advance: 1, deposit: 1, cr: 'own' }], photos: ['r-a7ecbd80', 'r-4a602277', 'r-173e10f9', 'r-46550766', 'r-44f95861'].map(ph) }));
          talk('tourq-1', 'tour-bajada', 'Santos Ladies Boarding House', 'Maria Santos', '09171234567', 'Hi! Is the private room still free for January? I study at USeP.', 30, [['keeper', 'Hello! Yes, one private room is free from January 5. You can visit any day after 5 PM.', 2]], true);
          talk('tourq-2', 'tour-matina', 'Matina Crossing Bedspace', 'Maria Santos', '09171234567', 'Good day po. Is one bed still free? How much is the deposit?', 5, [], true);
          // a stay: Maria moved into the Obrero dorm 40 days ago (its Keeper marked it), so she can rate it
          talk('tourq-stay', 'tour-obrero', 'Obrero Student Dormitory', 'Maria Santos', '09171234567', 'Hi! Is a bed in the shared room free from October?', 1100,
            [['keeper', 'Yes, from October 1. You can visit on Saturday.', 1090], ['renter', 'I will take it. See you on the 1st!', 1000]], true);
          d.inquiries[d.inquiries.length - 1].moved_in_at = ago(960);
          // a saved place that is full now, and one with two photos so far
          L('tour-full', Object.assign({}, other, { name: 'Ponciano House', gender: 'mixed', area: 'Poblacion', lat: 7.0689, lng: 125.6103, amenities: ['wifi'], rooms: [{ type: 'Private room', price: 5200, count: 0, advance: 1, deposit: 1, cr: 'own' }], photos: ['m-6a9f6d5f', 'm-4a602277', 'm-173e10f9', 'm-46550766', 'm-44f95861'].map(ph) }));
          L('tour-two', Object.assign({}, other, { name: 'Buhangin Rooms', gender: 'mixed', area: 'Buhangin', lat: 7.1093, lng: 125.6131, amenities: ['wifi', 'fan'], rooms: [{ type: 'Private room', price: 4000, count: 1, advance: 1, deposit: 1, cr: 'own' }], photos: [Object.assign(ph('r-ed88119e', 0), { part: 'room' }), Object.assign(ph('u-5fefe8c9', 2), { part: 'cr' })] }));
          ['tour-roxas', 'tour-obrero', 'tour-full'].forEach(function (id) { if (!H.saved.has(id)) H.saved.toggle(id); });
        }
        // Ratings from earlier tenants of the Matina bedspace (other renters), so the room page shows them in the demo.
        d.ratings = [];
        [[4, 5, 4, 4, 5, 'The Keeper fixes things fast. The CR gets busy in the morning with six of us.', 4300], [5, 5, 5, 4, 5, '', 3900],
         [4, 4, 3, 4, 4, 'Water is weak after 7 AM, so I shower early. Safe street, the gate is always locked at night.', 2500], [5, 5, 4, 5, 5, 'Near UM, I walk to class. Quiet at night.', 1500]].forEach(function (s, i) {
          var qid = 'stay-matina-' + i;
          d.inquiries.push({ id: qid, renter_id: 'renter-' + qid, listing_ref: 'tour-matina', listing_id: 'tour-matina', listing_name: 'Matina Crossing Bedspace', renter_name: 'Tenant', renter_mobile: '09170000000', message: 'Is a bed free?', created_at: ago(s[6] + 200), moved_in_at: ago(s[6]) });
          d.ratings.push({ id: 'rate-' + qid, inquiry_id: qid, listing_id: 'tour-matina', renter_id: 'renter-' + qid, overall: s[0], keeper: s[1], cr_clean: s[2], water_power: s[3], safety: s[4], comment: s[5] || null, hidden: false, created_at: ago(s[6] - 900), updated_at: ago(s[6] - 900) });
        });
        save(d);
        H.store.set('ecs-keeper', keeper);
      },
      session: function () { var u = me(); return Promise.resolve(u ? { user: u } : null); },
      onChange: function (f) { listeners.push(f); },
      google: function () {
        // Simulated: a Google account chooser would appear here.
        return Promise.resolve(signIn('maria.santos.demo@gmail.com', 'Maria Santos', ''));
      },
      sendCode: function (email) { return Promise.resolve({ sent: true, demo: true }); },
      verifyCode: function (email, code) {
        if (String(code).replace(/\D/g, '') !== ECS.DEMO_CODE) return fail(t(/@/.test(email) ? 'That code is not right. Check the email and try again.' : 'That code is not right. Check the text and try again.'));
        return Promise.resolve(signIn(email, ''));
      },
      signOut: function () { H.store.set(DEMO_SESSION, null); emit(); return Promise.resolve(); },
      verify: function () { return Promise.resolve(true); },
      adminDesk: function () { return Promise.resolve(''); },
      profile: function () { var u = me(); return u ? Promise.resolve(db().profiles[u.id]) : fail(t('Please sign in first.')); },
      saveProfile: function (p) {
        var u = me(); if (!u) return fail(t('Please sign in first.'));
        var d = db(), cur = d.profiles[u.id], was = !!(cur.full_name && cur.mobile);
        ['first_name', 'last_name', 'full_name', 'mobile', 'contact_pref', 'marketing_ok', 'joined_as'].forEach(function (k) { if (k in p) cur[k] = p[k]; });
        if (p.full_name) d.users[u.id].name = p.full_name;
        if (!was && cur.full_name && cur.mobile && cur.email && !cur.welcomed_renter_at && (cur.joined_as || 'renter') === 'renter' && !ownIds(d, u).length) {
          cur.welcomed_renter_at = now(); mail(d, cur.email, 'welcome-renter', { name: cur.first_name || cur.full_name.split(' ')[0] });
        }
        save(d); return Promise.resolve(cur);
      },
      myListings: function () {
        var u = me(); if (!u) return fail(t('Please sign in first.'));
        settleChecks();
        var d = db();
        return Promise.resolve(Object.keys(d.listings).map(function (k) { return d.listings[k]; })
          .filter(function (l) { return l.owner_id === u.id; })
          .sort(function (a, b) { return a.updated_at < b.updated_at ? 1 : -1; }));
      },
      listing: function (id) { try { return Promise.resolve(mine(db(), id)); } catch (e) { return Promise.reject(e); } },
      saveListing: function (l) {
        var u = me(); if (!u) return fail(t('Please sign in first.'));
        var d = db(), cur = l.id ? d.listings[l.id] : null;
        if (cur && cur.owner_id !== u.id) return fail(t('That listing was not found.'));
        if (!cur) {
          cur = { id: uid(), owner_id: u.id, status: 'draft', created_at: now() }; d.listings[cur.id] = cur;
          var pr = d.profiles[u.id];   // their first listing: the Keeper welcome, once
          if (pr && pr.email && !pr.welcomed_keeper_at) { pr.welcomed_keeper_at = now(); mail(d, pr.email, 'welcome', { name: pr.first_name || (pr.full_name || '').split(' ')[0] }); }
        }
        var changed = false, onSearch = cur.status === 'live' || cur.status === 'paused';
        // Only the free counts changed on a live or paused place: they show at once, if each is a sensible number.
        if ('rooms' in l && onSearch && JSON.stringify(ECS.roomsNoCounts(cur.rooms)) === JSON.stringify(ECS.roomsNoCounts(l.rooms)) && !ECS.countsOk(l.rooms)) {
          return fail(t('Rooms free must be a whole number from 0 to 200.'));
        }
        var hadFree = ECS.roomsFree(cur.rooms), was = cur.photos || [];
        CONTENT.concat(['confirmed']).forEach(function (k) {
          if (!(k in l) || JSON.stringify(cur[k]) === JSON.stringify(l[k])) return;
          if (k === 'photos') {
            // As the database (public.listings_guard): a new photo on a live place waits for a check, the place stays on search.
            cur.photos = l.photos.map(function (p) {
              var q = Object.assign({}, p); delete q.wait;
              if (onSearch && !was.some(function (o) { return o.path === p.path && o.url === p.url && !o.wait; })) q.wait = true;
              return q;
            });
            if (!onSearch || !ECS.photosOk(ECS.photosChecked(cur.photos))) changed = true;
            return;
          }
          var countsOnly = k === 'rooms' && JSON.stringify(ECS.roomsNoCounts(cur[k])) === JSON.stringify(ECS.roomsNoCounts(l[k]));
          cur[k] = l[k]; if (k !== 'confirmed' && !countsOnly) changed = true;
        });
        // Edits to a listing that is live (or paused) go back to review, as on the real service (a change to the free
        // counts alone does not: see ECS.freeCounts).
        if (changed && (cur.status === 'live' || cur.status === 'paused')) { cur.status = 'review'; cur.submitted_at = now(); mail(d, u.email, 'listing-submitted', { listing_name: cur.name }); }
        cur.updated_at = now();
        if (cur.status === 'live' && !hadFree && ECS.roomsFree(cur.rooms)) tellWaiting(d, cur);
        save(d);
        if (cur.status === 'live' && cur.photos.some(function (p) { return p.wait; })) setTimeout(function () {   // demo only: the team approves them
          var d3 = db(), y = d3.listings[cur.id];
          if (y && y.status === 'live') { y.photos.forEach(function (p) { delete p.wait; }); save(d3); document.dispatchEvent(new CustomEvent('ecs:changed')); }
        }, 20000);
        return Promise.resolve(cur);
      },
      submitListing: function (id) {
        var d = db(), l;
        try { l = mine(d, id); } catch (e) { return Promise.reject(e); }
        if (!ECS.ready(l)) return fail(t('A few steps still need your details.'));
        l.status = 'review'; l.submitted_at = l.updated_at = now();
        mail(d, me().email, 'listing-submitted', { listing_name: l.name });
        save(d);
        // Demo only: approve after a short wait so the whole journey can be seen.
        setTimeout(function () {
          var d2 = db(), x = d2.listings[id];
          if (x && x.status === 'review') { x.status = 'live'; x.published_at = now(); mail(d2, me() ? me().email : '', 'listing-live', { listing_name: x.name }); save(d2); document.dispatchEvent(new CustomEvent('ecs:changed')); }
        }, 20000);
        return Promise.resolve(l);
      },
      setPaused: function (id, paused) {
        var d = db(), l;
        try { l = mine(d, id); } catch (e) { return Promise.reject(e); }
        if (paused && l.status === 'live') l.status = 'paused';
        else if (!paused && l.status === 'paused') l.status = 'live';
        else return fail(t('Only live listings can be paused.'));
        l.updated_at = now(); if (l.status === 'live') { delete (d.quiet || {})[id]; if (ECS.roomsFree(l.rooms)) tellWaiting(d, l); }
        save(d); return Promise.resolve(l);
      },
      deleteListing: function (id) {
        var d = db(), l;
        try { l = mine(d, id); } catch (e) { return Promise.reject(e); }
        if (l.status !== 'draft') return fail(t('Only drafts can be deleted. Pause a live listing instead.'));
        delete d.listings[id]; save(d); return Promise.resolve();
      },
      uploadPhoto: function (listingId, file) {
        return ECS.shrink(file, 900, 0.72).then(function (r) {
          return new Promise(function (resolve) {
            var fr = new FileReader();
            fr.onload = function () { resolve({ path: 'demo/' + uid(), url: fr.result, w: r.w, h: r.h }); };
            fr.readAsDataURL(r.blob);
          });
        });
      },
      removePhoto: function () { return Promise.resolve(); },
      inquiries: function () {
        var u = me(); if (!u) return fail(t('Please sign in first.'));
        var d = db(), ids = Object.keys(d.listings).filter(function (k) { return d.listings[k].owner_id === u.id; });
        return Promise.resolve(d.inquiries.filter(function (q) { return ids.indexOf(q.listing_id) >= 0; }).map(function (q) { return asKeeper(d, u, q); }));
      },
      replyQuota: function () { var u = me(); return u ? Promise.resolve({ limit: ECS.FREE_REPLIES, used: used(db(), u) }) : fail(t('Please sign in first.')); },
      listingContact: function () { return Promise.resolve(null); },
      sendInquiry: function (q) {
        var d = db();
        if (ECS.on('safeMessages') && !me()) return fail(t('Please sign in first.'));
        q = Object.assign({ id: uid(), created_at: now(), renter_id: me() ? me().id : null }, q);
        d.inquiries.unshift(q);
        mail(d, 'landlord', 'new-inquiry', q);
        if (q.renter_email) mail(d, q.renter_email, 'inquiry-sent', q);
        save(d); return Promise.resolve(q);
      },
      sendContact: function (m) { var d = db(); d.contacts.unshift(Object.assign({ id: uid(), created_at: now() }, m)); save(d); return Promise.resolve(); },
      outbox: function () { return Promise.resolve(db().outbox); },
      myInquiries: function () { var u = me(), d = db(); return Promise.resolve(u ? d.inquiries.filter(function (q) { return q.renter_id === u.id && !q.example; }) : []); },
      // Demo inbox: the person's own conversations, plus two examples (one as Keeper, one as renter) the first time.
      threads: function () {
        var u = me(); if (!u) return fail(t('Please sign in first.'));
        var d = db(); d.messages = d.messages || [];
        if (!d.seeded || !d.seeded[u.id]) {
          var ago = function (h) { return new Date(Date.now() - h * 36e5).toISOString(); };
          var a = uid(), b = uid();
          d.inquiries.push({ id: a, example: true, photo: 'r-a7ecbd80', as_keeper: u.id, listing_ref: 'example', listing_name: "Bajada Ladies' Boarding House (example)", renter_name: 'Maria Santos', renter_mobile: '09171234567', move_in: 'January', message: "Hi! Is the bedspace still available? I'm a nursing student at SPC starting in January.", created_at: ago(27) });
          [['keeper', 'Hi Maria! Yes, one bed is left in the 4-person room. It is \u20b12,800 a month with water and WiFi included.', 26], ['renter', 'Is there a curfew? And can I see the room this Saturday?', 25.5], ['keeper', 'Curfew is 10 PM. Saturday at 2 PM works. I will meet you at the gate.', 24], ['renter', 'Great, see you Saturday. Thank you!', 3]].forEach(function (m) {
            d.messages.push({ id: uid(), inquiry_id: a, sender_role: m[0], body: m[1], created_at: ago(m[2]) });
          });
          d.inquiries.push({ id: b, example: true, photo: 'u-6a9f6d5f', renter_id: u.id, listing_ref: 'example', listing_name: 'Matina Student Rooms (example)', listing_id: 'example', renter_name: u.name || 'You', renter_mobile: '09170000000', move_in: 'December', message: 'Hi! Is the private room still available? I work near SM Ecoland.', created_at: ago(50) });
          [['keeper', 'Hello! Yes, it is free from December 1. \u20b15,500 a month, own CR, you pay your own electric meter.', 49], ['renter', 'How much do I need to move in?', 48], ['keeper', 'One month advance and one month deposit, so \u20b111,000. You can visit any day after 5 PM.', 47]].forEach(function (m) {
            d.messages.push({ id: uid(), inquiry_id: b, sender_role: m[0], body: m[1], created_at: ago(m[2]) });
          });
          // One example reaction from the other side, so the demo shows how they look.
          d.reactions = d.reactions || [];
          var mineMsg = d.messages.filter(function (m) { return m.inquiry_id === a && m.sender_role === 'keeper'; }).pop();
          if (mineMsg) d.reactions.push({ inquiry_id: a, target: mineMsg.id, user_id: 'example-renter', emoji: '👍' });
          d.seeded = d.seeded || {}; d.seeded[u.id] = 1; save(d);
        }
        var mine = Object.keys(d.listings).map(function (k) { return d.listings[k]; }).filter(function (l) { return l.owner_id === u.id; });
        var ids = mine.map(function (l) { return l.id; });
        var inqs = d.inquiries.filter(function (q) { return q.renter_id === u.id || q.as_keeper === u.id || ids.indexOf(q.listing_id) >= 0; });
        var roleOf = function (q, own) { return q.as_keeper === u.id || (own && q.renter_id !== u.id) ? 'keeper' : 'renter'; };
        inqs = inqs.map(function (q) { return roleOf(q, ids.indexOf(q.listing_id) >= 0) === 'keeper' ? asKeeper(d, u, q) : q; });
        var out = ECS.buildThreads(inqs, mine, d.messages, u.id, roleOf, d.reactions || []);
        out.quota = { limit: ECS.FREE_REPLIES, used: used(d, u) };
        return Promise.resolve(out);
      },
      sendReply: function (inquiryId, role, body) {
        var u = me(); if (!u) return fail(t('Please sign in first.'));
        var d = db(); d.messages = d.messages || [];
        var q = d.inquiries.filter(function (x) { return x.id === inquiryId; })[0];
        if (role === 'keeper' && q && !q.example && !answered(d, q) && used(d, u) >= ECS.FREE_REPLIES) return fail(t(ECS.LIMIT_MSG));
        var m = { id: uid(), inquiry_id: inquiryId, sender_id: u.id, sender_role: role, body: String(body).slice(0, 2000), created_at: now() };
        // The renter's email, as the database sends it (public.on_reply): not again for quick lines after one another.
        var all = d.messages.filter(function (x) { return x.inquiry_id === inquiryId; }), lastR = all.filter(function (x) { return x.sender_role === 'renter'; }).pop();
        if (role === 'keeper' && q && !q.example && !all.some(function (x) { return x.sender_role === 'keeper' && Date.now() - new Date(x.created_at) < 6 * 36e5 && (!lastR || x.created_at > lastR.created_at); })) {
          mail(d, q.renter_email || 'renter', 'new-reply', { name: String(q.renter_name || '').split(' ')[0], keeper: (u.name || '').split(' ')[0] || 'The Keeper', listing_name: q.listing_name, message: m.body, inbox_url: location.origin + '/messages/' + q.id });
        }
        d.messages.push(m); save(d); return Promise.resolve(m);
      },
      // One reaction per person per message; no emoji = take it away.
      react: function (inquiryId, target, emoji) {
        var u = me(); if (!u) return fail(t('Please sign in first.'));
        var d = db(); d.reactions = (d.reactions || []).filter(function (r) { return !(r.inquiry_id === inquiryId && r.target === target && r.user_id === u.id); });
        if (emoji) d.reactions.push({ inquiry_id: inquiryId, target: target, user_id: u.id, emoji: emoji });
        save(d); return Promise.resolve();
      },
      // Ratings, kept as the database will (migrations/20261205120100_ratings.sql): only a stay the Keeper marked "moved in",
      // from 30 days after the mark, one rating per stay.
      liveRatings: function () {
        var d = db(), by = {};
        (d.ratings || []).forEach(function (r) {
          var l = d.listings[r.listing_id]; if (!l || l.status !== 'live') return;
          var q = d.inquiries.filter(function (x) { return x.id === r.inquiry_id; })[0] || {};
          (by[r.listing_id] = by[r.listing_id] || []).push(Object.assign({ stay: String(q.moved_in_at || '').slice(0, 7) }, r));
        });
        return Promise.resolve(Object.keys(by).map(function (id) { return ECS.ratingSummary(id, by[id]); }));
      },
      markMovedIn: function (inquiryId, moved) {
        var u = me(); if (!u) return fail(t('Please sign in first.'));
        var d = db(), q = d.inquiries.filter(function (x) { return x.id === inquiryId; })[0];
        if (!q || !d.listings[q.listing_id] || d.listings[q.listing_id].owner_id !== u.id || !q.renter_id) return fail(t('Only the Keeper of this place can mark this, for a renter with an ECStay account.'));
        if (!moved && (d.ratings || []).some(function (r) { return r.inquiry_id === inquiryId; })) return fail(t('This renter has already rated their stay, so the mark stays.'));
        q.moved_in_at = moved ? (q.moved_in_at || now()) : null; save(d);
        return Promise.resolve(q.moved_in_at);
      },
      myStays: function () {
        var u = me(); if (!u) return Promise.resolve([]);
        var d = db();
        return Promise.resolve(d.inquiries.filter(function (q) { return q.renter_id === u.id && q.moved_in_at && !q.example; }).map(function (q) {
          return { inquiry_id: q.id, listing_id: q.listing_id, listing_name: q.listing_name, moved_in_at: q.moved_in_at, rating: (d.ratings || []).filter(function (r) { return r.inquiry_id === q.id; })[0] || null };
        }));
      },
      saveRating: function (r) {
        var u = me(); if (!u) return fail(t('Please sign in first.'));
        var d = db(), q = d.inquiries.filter(function (x) { return x.id === r.inquiry_id; })[0];
        if (!q || q.renter_id !== u.id || !ECS.canRate(q.moved_in_at)) return fail(t('You can rate a place 30 days after its Keeper confirms you moved in.'));
        d.ratings = d.ratings || [];
        var old = d.ratings.filter(function (x) { return x.inquiry_id === q.id; })[0];
        var row = Object.assign({ id: old ? old.id : uid(), inquiry_id: q.id, listing_id: q.listing_id, renter_id: u.id, hidden: old ? old.hidden : false, created_at: old ? old.created_at : now(), updated_at: now() },
          ECS.ratingFields(r));
        d.ratings = d.ratings.filter(function (x) { return x !== old; }).concat([row]); save(d);
        return Promise.resolve(row);
      },
      countListing: function () { return Promise.resolve(); },
      // Demo: example numbers for the listings that are live (the same every time for the same listing).
      keeperStats: function () {
        var u = me(); if (!u) return fail(t('Please sign in first.'));
        var d = db(), out = [];
        ownIds(d, u).forEach(function (id) {
          if (d.listings[id].status !== 'live') return;
          var seed = 7; for (var i = 0; i < id.length; i++) seed = (seed * 31 + id.charCodeAt(i)) % 9973;
          for (var k = 29; k >= 0; k--) {
            seed = (seed * 137 + 71) % 9973;
            out.push({ listing_id: id, day: manilaDay(Date.now() - k * 864e5), views: 2 + seed % 8 + (k < 8 ? 3 : 0), saves: seed % 4 === 0 ? 1 : 0 });
          }
        });
        return Promise.resolve(out);
      },
      adminInsights: function () { return fail(t('The admin workspace works with real accounts only.')); },
      accessToken: function () { return fail(t('The admin workspace works with real accounts only.')); },
      countSite: function () { return Promise.resolve(); },
      adminData: function () { return fail(t('The admin workspace works with real accounts only.')); },
      hideRating: function () { return fail(t('The admin workspace works with real accounts only.')); },
      setLead: function () { return fail(t('The admin workspace works with real accounts only.')); },
      setContact: function () { return fail(t('The admin workspace works with real accounts only.')); },
      liveListings: function () {
        // As the database's public view: a place carries the day its Keeper's ID check passed.
        var d = db(), ok = {};
        (d.checks || []).forEach(function (c) { if (c.status === 'passed') ok[c.keeper_id] = c.decided_at; });
        return Promise.resolve(Object.keys(d.listings).map(function (k) { return d.listings[k]; }).filter(function (l) { return l.status === 'live'; })
          .map(function (l) { return Object.assign({}, l, { checked_at: ok[l.owner_id] || null }); }));
      },
      // Demo: anyone may play the reviewer, so the whole journey can be tried.
      reviewQueue: function () {
        var d = db();
        return Promise.resolve(Object.keys(d.listings).map(function (k) { return d.listings[k]; }).filter(function (l) { return l.status === 'review'; })
          .map(function (l) { var p = d.profiles[l.owner_id] || {}; l.owner = { full_name: p.full_name, email: p.email, mobile: p.mobile }; return l; }));
      },
      setPlan: function () { return fail(t('The admin workspace works with real accounts only.')); },
      saveWalks: function () { return fail(t('The admin workspace works with real accounts only.')); },
      review: function (id, status, note, walks) {
        var d = db(), l = d.listings[id];
        if (!l) return fail(t('That listing was not found.'));
        l.status = status; l.review_note = note || null; l.updated_at = now();
        if (walks) l.walks = walks;
        if (status === 'live') { l.published_at = now(); (l.photos || []).forEach(function (p) { delete p.wait; }); }
        var owner = d.profiles[l.owner_id] || {};
        mail(d, owner.email || '', status === 'live' ? 'listing-live' : 'listing-needs-changes', { listing_name: l.name, review_note: note || '' });
        save(d); return Promise.resolve(l);
      },
      /* ---- The flows of 26 Dec 2026, kept as the database will (supabase/migrations/20261226*.sql) ---- */
      // A full place: tell me when a room is free again.
      myAlerts: function () { var u = me(); return Promise.resolve(u ? (db().alerts || []).filter(function (a) { return a.renter_id === u.id && !a.told_at; }).map(function (a) { return a.listing_id; }) : []); },
      alertMe: function (id, wanted) {
        var u = me(); if (!u) return fail(t('Please sign in first.'));
        var d = db(); d.alerts = (d.alerts || []).filter(function (a) { return !(a.listing_id === id && a.renter_id === u.id); });
        if (wanted) d.alerts.push({ listing_id: id, renter_id: u.id, created_at: now() });
        save(d); return Promise.resolve(!!wanted);
      },
      // What a Keeper's places are waiting for: renters to tell, photos asked for, photos from the house.
      keeperState: function () {
        var u = me(); if (!u) return fail(t('Please sign in first.'));
        var d = db(), out = {};
        ownIds(d, u).forEach(function (id) {
          var asks = {}; (d.photoAsks || []).forEach(function (a) { if (a.listing_id === id && !hasPart(d.listings[id].photos, a.part)) asks[a.part] = (asks[a.part] || 0) + 1; });
          out[id] = { waiting: (d.alerts || []).filter(function (a) { return a.listing_id === id && !a.told_at; }).length, quiet: !!(d.quiet || {})[id], asks: asks,
            inbox: (d.inbox || []).filter(function (p) { return p.listing_id === id; }) };
        });
        return Promise.resolve(out);
      },
      // The page behind the "Still free?" email. In the demo the key is the place's own id.
      stillFree: function (key) {
        var d = db(), l = d.listings[key]; if (!l || (l.status !== 'live' && l.status !== 'paused')) return Promise.resolve(null);
        return Promise.resolve({ name: l.name, area: l.area, photo: l.photos[0] && l.photos[0].url, rooms: l.rooms, state: (d.quiet || {})[key] ? 'hidden' : ECS.roomsFree(l.rooms) ? 'free' : 'full' });
      },
      stillFreeAnswer: function (key, answer) {
        var d = db(), l = d.listings[key]; if (!l) return fail(t('This link is no longer working.'));
        if (answer === 'full') l.rooms.forEach(function (r) { r.count = 0; });
        if ((d.quiet || {})[key]) { delete d.quiet[key]; if (l.status === 'paused') l.status = 'live'; }
        save(d); return Promise.resolve(answer);
      },
      blockRenter: function (inquiryId, why) {
        var u = me(); if (!u) return fail(t('Please sign in first.'));
        var d = db(), q = d.inquiries.filter(function (x) { return x.id === inquiryId; })[0];
        if (!q || !q.renter_id) return fail(t('Something went wrong. Please try again.'));
        d.blocks = (d.blocks || []).filter(function (b) { return !(b.keeper_id === u.id && b.renter_id === q.renter_id); });
        d.blocks.push({ keeper_id: u.id, renter_id: q.renter_id, inquiry_id: q.id, reason: why || null, created_at: now() });
        save(d); return Promise.resolve();
      },
      unblockRenter: function (inquiryId) {
        var u = me(), d = db(), q = d.inquiries.filter(function (x) { return x.id === inquiryId; })[0] || {};
        d.blocks = (d.blocks || []).filter(function (b) { return !(b.keeper_id === (u && u.id) && b.renter_id === q.renter_id); });
        save(d); return Promise.resolve();
      },
      decideRenter: function () { return fail(t('The admin workspace works with real accounts only.')); },
      approvePhotos: function () { return fail(t('The admin workspace works with real accounts only.')); },
      myPhotoAsks: function (id) { var u = me(); return Promise.resolve(u ? (db().photoAsks || []).filter(function (a) { return a.renter_id === u.id && a.listing_id === id; }).map(function (a) { return a.part; }) : []); },
      askPhoto: function (id, part) {
        var u = me(); if (!u) return fail(t('Please sign in first.'));
        var d = db(); d.photoAsks = d.photoAsks || [];
        if (!d.photoAsks.some(function (a) { return a.listing_id === id && a.part === part && a.renter_id === u.id; })) d.photoAsks.push({ listing_id: id, part: part, renter_id: u.id, created_at: now() });
        save(d); return Promise.resolve();
      },
      // The link for someone at the house (the demo's key is the place's id).
      photoLink: function (id) { var u = me(), d = db(); try { placeOf(d, u || {}, id); } catch (e) { return Promise.reject(e); } d.links = d.links || {}; d.links[id] = now(); save(d); return Promise.resolve(id); },
      linkInfo: function (key) {
        var d = db(), l = d.listings[key]; if (!l || !(d.links || {})[key]) return Promise.resolve(null);
        return Promise.resolve({ name: l.name, keeper: (l.host_name || '').split(' ')[0], missing: ECS.photosMissing((l.photos || []).concat((d.inbox || []).filter(function (p) { return p.listing_id === key; }))) });
      },
      linkSend: function (key, part, blob) {
        return ECS.shrink(blob, 900, 0.72).then(function (r) {
          return new Promise(function (resolve) { var fr = new FileReader(); fr.onload = function () { resolve(fr.result); }; fr.readAsDataURL(r.blob); }).then(function (url) {
            var d = db(); d.inbox = d.inbox || []; d.inbox.push({ id: uid(), listing_id: key, part: part, path: 'demo/' + uid(), url: url, w: r.w, h: r.h }); save(d);
          });
        });
      },
      clearInbox: function (items) { var d = db(), gone = items.map(function (p) { return p.id; }); d.inbox = (d.inbox || []).filter(function (p) { return gone.indexOf(p.id) < 0; }); save(d); return Promise.resolve(); },
      /* The ID check. In the demo nothing is uploaded: the photos are only read to see they are photos or PDFs, and
       * the check passes by itself after a short wait, so the whole journey can be seen. Same rules as the database. */
      myChecks: function () {
        var u = me(); if (!u) return fail(t('Please sign in first.'));
        settleChecks();
        return Promise.resolve((db().checks || []).filter(function (c) { return c.keeper_id === u.id; }));
      },
      sendCheck: function (o) {
        var u = me(); if (!u) return fail(t('Please sign in first.'));
        var d = db(); d.checks = d.checks || [];
        var mineC = d.checks.filter(function (c) { return c.keeper_id === u.id; });
        if (mineC.some(function (c) { return c.status === 'passed'; })) return fail(t('Your ID is already checked.'));
        if (mineC.some(function (c) { return c.status === 'waiting'; })) return fail(t('Your ID is already with us. We answer within 2 days.'));
        if (!ownIds(d, u).some(function (id) { return d.listings[id].status !== 'removed'; })) return fail(t('Add your place first, then send your ID.'));
        return Promise.all(o.files.map(function (f) { return prepPaper(f.file); })).then(function () {
          var d1 = db(); d1.checks = d1.checks || [];
          var c = { id: uid(), keeper_id: u.id, status: 'waiting', id_type: o.idType, note: o.note || null, sent_at: now(),
            files: o.files.map(function (f) { return { kind: f.kind, path: 'demo/' + f.kind }; }) };
          d1.checks.unshift(c); save(d1);
          setTimeout(function () { if (settleChecks()) document.dispatchEvent(new CustomEvent('ecs:changed')); }, DEMO_CHECK_MS + 200);
          return c;
        });
      },
      checkPapers: function () { return fail(t('The admin workspace works with real accounts only.')); },
      decideCheck: function () { return fail(t('The admin workspace works with real accounts only.')); },
    };
  })();

  /* ================= Live backend: Supabase ================= */
  var live = (function () {
    var clientP = null, listeners = [];
    function client() {
      if (!clientP) {
        clientP = import(SUPABASE_JS).then(function (m) {
          var c = m.createClient(C.supabaseUrl, C.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' } });
          c.auth.onAuthStateChange(function (ev, session) { listeners.forEach(function (f) { f(session ? { user: shape(session.user) } : null); }); });
          return c;
        });
      }
      return clientP;
    }
    function shape(u) {
      var m = u.user_metadata || {};
      return { id: u.id, email: u.email || '', phone: ECS.mobile(u.phone), name: m.full_name || m.name || '', avatar: m.avatar_url || m.picture || '' };
    }
    function check(r) { if (r.error) throw new Error(friendly(r.error)); return r.data; }
    function friendly(e) {
      var m = String(e && e.message || e || '');
      if (/reply_limit/.test(m)) return t(ECS.LIMIT_MSG);
      if (/renter_paused/.test(m)) return t('Your messages are paused while our team looks at them. If this is a mistake, write to us on the Contact page.');
      if (/alert_not_full/.test(m)) return t('Good news: a room here is free now. Refresh the page.');
      if (/alert_limit/.test(m)) return t('You are waiting for 30 places already. Take one off first.');
      if (/ask_gone|link_gone/.test(m)) return t('This link is no longer working.');
      if (/link_full/.test(m)) return t('This link already has 10 photos. Ask for a new one.');
      // The ID check: what the Keeper can do about it (the team's own messages stay in English)
      if (/check_done/.test(m)) return t('Your ID is already checked.');
      if (/check_waiting/.test(m)) return t('Your ID is already with us. We answer within 2 days.');
      if (/check_limit/.test(m)) return t('You have sent your ID 5 times this month. Please contact us.');
      if (/check_place/.test(m)) return t('Add your place first, then send your ID.');
      if (/check_files/.test(m)) return t('A photo is missing. Add every photo and send them again.');
      if (/check_last4/.test(m)) return 'Type the last 2 to 4 letters or numbers of the ID number.';
      if (/check_reason/.test(m)) return 'Write the reason, so the Keeper knows what to send again.';
      if (/check_decided|check_missing/.test(m)) return 'Someone already answered this check. The page will refresh.';
      if (/payload too large|maximum allowed size|exceeded the maximum/i.test(m)) return t('That file is too big. Use a photo, or a PDF under 10 MB.');
      if (/mime type|invalid_mime/i.test(m)) return t('Please choose a photo or a PDF.');
      if (/rate limit|too many/i.test(m)) return t('Too many tries. Please wait a minute and try again.');
      if (/expired|invalid.*(otp|token)|token.*(expired|invalid)/i.test(m)) return t('That code is not right or has expired. Ask for a new one.');
      if (/network|fetch/i.test(m)) return t('No connection. Check your internet and try again.');
      if (/sms|phone|hook/i.test(m)) return t('We could not send the text. Please try again, or use your email.');
      return t('Something went wrong. Please try again.');
    }
    function uidNow() { return client().then(function (c) { return c.auth.getUser(); }).then(function (r) { if (!r.data || !r.data.user) throw new Error(t('Please sign in first.')); return r.data.user.id; }); }
    return {
      session: function () { return client().then(function (c) { return c.auth.getSession(); }).then(function (r) { var s = r.data && r.data.session; return s ? { user: shape(s.user) } : null; }); },
      onChange: function (f) { listeners.push(f); client(); },
      google: function (next) {
        return client().then(function (c) {
          return c.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: C.siteUrl + '/signin?next=' + encodeURIComponent(next || '/host') } });
        }).then(check);
      },
      // `id` is an email, or a mobile number (09XXXXXXXXX): then the code goes out by text.
      sendCode: function (id) {
        var to = /@/.test(id) ? { email: id } : { phone: '+63' + id.slice(1) };
        return client().then(function (c) { return c.auth.signInWithOtp(Object.assign(to, { options: { shouldCreateUser: true } })); }).then(check).then(function () { return { sent: true }; });
      },
      verifyCode: function (id, code) {
        var who = /@/.test(id) ? { email: id, type: 'email' } : { phone: '+63' + id.slice(1), type: 'sms' };
        return client().then(function (c) { return c.auth.verifyOtp(Object.assign(who, { token: String(code).replace(/\D/g, '') })); })
          .then(check).then(function (d) { return { user: shape(d.user) }; });
      },
      signOut: function () { return client().then(function (c) { return c.auth.signOut(); }); },
      // The admin workspace's private address: the database gives it to admins only.
      adminDesk: function () { return client().then(function (c) { return c.rpc('admin_desk'); }).then(check); },
      // The browser keeps a sign-in for a while on its own. Ask the server: if the account (or its profile) was removed
      // or banned, log out here. A network problem never logs anyone out.
      verify: function () {
        return client().then(function (c) {
          var gone = function () { return c.auth.signOut({ scope: 'local' }).then(function () { return false; }, function () { return false; }); };
          return c.auth.getUser().then(function (r) {
            var e = r.error;
            if (e) return e.status === 401 || e.status === 403 || /not[_ ]?found|banned|does not exist/i.test((e.code || '') + ' ' + (e.message || '')) ? gone() : true;
            return c.from('profiles').select('id').eq('id', r.data.user.id).maybeSingle().then(function (p) { return !p.error && !p.data ? gone() : true; });
          });
        });
      },
      profile: function () {
        return Promise.all([client(), uidNow()]).then(function (a) { return a[0].from('profiles').select('*').eq('id', a[1]).single(); }).then(check);
      },
      saveProfile: function (p) {
        var row = {}; ['first_name', 'last_name', 'full_name', 'mobile', 'contact_pref', 'marketing_ok', 'joined_as'].forEach(function (k) { if (k in p) row[k] = p[k]; });
        return Promise.all([client(), uidNow()]).then(function (a) { return a[0].from('profiles').update(row).eq('id', a[1]).select().single(); }).then(check);
      },
      myListings: function () {
        return Promise.all([client(), uidNow()]).then(function (a) { return a[0].from('listings').select('*').eq('owner_id', a[1]).order('updated_at', { ascending: false }); }).then(check);
      },
      listing: function (id) { return client().then(function (c) { return c.from('listings').select('*').eq('id', id).single(); }).then(check); },
      saveListing: function (l) {
        var row = {};
        ['name', 'place_type', 'gender', 'description', 'area', 'address', 'lat', 'lng', 'rooms', 'advance_months', 'deposit_months', 'bills', 'available_from', 'amenities', 'rules', 'photos', 'contact_mobile', 'confirmed']
          .forEach(function (k) { if (k in l) row[k] = l[k]; });
        return Promise.all([client(), uidNow()]).then(function (a) {
          var c = a[0];
          if (l.id) return c.from('listings').update(row).eq('id', l.id).select().single();
          row.owner_id = a[1];
          return c.from('listings').insert(row).select().single();
        }).then(check);
      },
      submitListing: function (id) {
        return client().then(function (c) { return c.from('listings').update({ status: 'review' }).eq('id', id).select().single(); }).then(check);
      },
      setPaused: function (id, paused) {
        return client().then(function (c) { return c.from('listings').update({ status: paused ? 'paused' : 'live' }).eq('id', id).select().single(); }).then(check);
      },
      deleteListing: function (id) {
        return client().then(function (c) { return c.from('listings').delete().eq('id', id).eq('status', 'draft'); }).then(check);
      },
      uploadPhoto: function (listingId, file) {
        return Promise.all([client(), uidNow(), ECS.shrink(file)]).then(function (a) {
          var c = a[0], path = a[1] + '/' + listingId + '/' + uid() + '.jpg';
          return c.storage.from(BUCKET).upload(path, a[2].blob, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: false }).then(check).then(function () {
            return { path: path, url: c.storage.from(BUCKET).getPublicUrl(path).data.publicUrl, w: a[2].w, h: a[2].h };
          });
        });
      },
      removePhoto: function (path) { return client().then(function (c) { return c.storage.from(BUCKET).remove([path]); }).then(check); },
      inquiries: function () {
        return client().then(function (c) { return c.rpc('keeper_inquiries'); }).then(check).then(function (rows) { return (rows || []).slice(0, 50); });
      },
      replyQuota: function () { return client().then(function (c) { return c.rpc('keeper_quota'); }).then(check); },
      // Call and Text on a paid listing: the Keeper's number, for signed-in people only.
      listingContact: function (id) { return client().then(function (c) { return c.rpc('listing_contact', { lid: id }); }).then(check); },
      sendInquiry: function (q) {
        return client().then(function (c) { return c.from('inquiries').insert(q); }).then(check).then(function () { return q; });
      },
      sendContact: function (m) { return client().then(function (c) { return c.from('contact_messages').insert(m); }).then(check); },
      outbox: function () { return Promise.resolve([]); },
      // What the signed-in person sent to Keepers.
      myInquiries: function () {
        return Promise.all([client(), uidNow()]).then(function (a) { return a[0].from('inquiries').select('*').eq('renter_id', a[1]).order('created_at', { ascending: false }).limit(50); }).then(check);
      },
      // The inbox. Row-level security decides what comes back: conversations the person started, ones about
      // their own listings, and (admins) the rest.
      threads: function () {
        return Promise.all([client(), uidNow()]).then(function (a) {
          var c = a[0];
          return Promise.all([
            c.from('inquiries').select('*').order('created_at', { ascending: false }).limit(200).then(check),
            c.from('listings').select('id,name,area,photos,rooms,owner_id').limit(500).then(check),
            c.from('inquiry_messages').select('*').order('created_at', { ascending: true }).limit(3000).then(check),
            // About the person's own listings: the database leaves the renter's number out until they answer.
            c.rpc('keeper_inquiries').then(check).catch(function () { return []; }),
            c.rpc('keeper_quota').then(check).catch(function () { return null; }),
            c.from('message_reactions').select('inquiry_id,target,user_id,emoji').limit(5000).then(check).catch(function () { return []; }),
          ]).then(function (r) {
            var have = {}; r[0].forEach(function (q) { have[q.id] = true; });
            var out = ECS.buildThreads(r[0].concat((r[3] || []).filter(function (q) { return !have[q.id]; })), r[1], r[2], a[1], null, r[5]);
            out.quota = r[4];
            return out;
          });
        });
      },
      sendReply: function (inquiryId, role, body) {
        return client().then(function (c) { return c.from('inquiry_messages').insert({ inquiry_id: inquiryId, sender_role: role, body: String(body).slice(0, 2000) }).select().single(); }).then(check);
      },
      // One reaction per person per message; no emoji = take it away. The database checks the person is in the conversation.
      react: function (inquiryId, target, emoji) {
        return Promise.all([client(), uidNow()]).then(function (a) {
          var c = a[0];
          if (!emoji) return c.from('message_reactions').delete().eq('inquiry_id', inquiryId).eq('target', target).eq('user_id', a[1]);
          return c.from('message_reactions').upsert({ inquiry_id: inquiryId, target: target, user_id: a[1], emoji: emoji }, { onConflict: 'inquiry_id,target,user_id' });
        }).then(check);
      },
      // Ratings (migrations/20261205120100_ratings.sql; used only while HAVN_CONFIG.ratings is true). The database decides who
      // may rate: the renter of a stay its Keeper marked "moved in", from 30 days after the mark.
      liveRatings: function () { return client().then(function (c) { return c.from('listing_ratings').select('*'); }).then(check); },
      markMovedIn: function (inquiryId, moved) { return client().then(function (c) { return c.rpc('mark_moved_in', { inquiry: inquiryId, moved: !!moved }); }).then(check); },
      myStays: function () {
        return Promise.all([client(), uidNow()]).then(function (a) {
          return Promise.all([
            a[0].from('inquiries').select('id,listing_id,listing_name,moved_in_at').eq('renter_id', a[1]).not('moved_in_at', 'is', null).then(check),
            a[0].from('ratings').select('*').eq('renter_id', a[1]).then(check),
          ]);
        }).then(function (r) {
          return r[0].map(function (q) { return { inquiry_id: q.id, listing_id: q.listing_id, listing_name: q.listing_name, moved_in_at: q.moved_in_at, rating: r[1].filter(function (x) { return x.inquiry_id === q.id; })[0] || null }; });
        });
      },
      // A new rating is added; a changed one updates only the stars and the comment (all the database lets a renter change).
      saveRating: function (r) {
        return client().then(function (c) {
          var f = ECS.ratingFields(r);
          return r.id ? c.from('ratings').update(f).eq('id', r.id).select().single() : c.from('ratings').insert(Object.assign({ inquiry_id: r.inquiry_id }, f)).select().single();
        }).then(check);
      },
      // Admins: visits and searches by day, and each listing's views and saves, for the last 30 days.
      adminInsights: function () { return client().then(function (c) { return c.rpc('admin_insights'); }).then(check); },
      // the signed-in person's access token, for our own server functions that check who is asking (api/clarity.js)
      accessToken: function () { return client().then(function (c) { return c.auth.getSession(); }).then(function (r) { var s = r.data && r.data.session; if (!s) throw new Error(t('Please sign in first.')); return s.access_token; }); },
      // One more visit to the site, or one more search for a place (the database skips the team).
      countSite: function (kind, key) { return client().then(function (c) { return c.rpc('count_site', { kind: kind, key: key || '' }); }).then(function () {}, function () {}); },
      // One more view or save of a live listing (the database skips the Keeper's own visits and the team's).
      countListing: function (id, kind) { return client().then(function (c) { return c.rpc('count_listing', { lid: id, kind: kind }); }).then(function () {}, function () {}); },
      // Views and saves per day, last 30 days, for the signed-in Keeper's listings.
      keeperStats: function () { return client().then(function (c) { return c.rpc('keeper_stats'); }).then(check).then(function (r) { return r || []; }); },
      // Admins: everything, for the admin workspace (row-level security returns nothing to anyone else).
      adminData: function () {
        return client().then(function (c) {
          return Promise.all([
            c.from('inquiries').select('*').order('created_at', { ascending: false }).limit(500).then(check),
            c.from('listings').select('*').order('updated_at', { ascending: false }).limit(500).then(check),
            c.from('profiles').select('*').order('created_at', { ascending: false }).limit(1000).then(check),
            c.from('contact_messages').select('*').order('created_at', { ascending: false }).limit(300).then(check),
            c.from('keeper_checks').select('*').order('sent_at', { ascending: false }).limit(200).then(check).catch(function () { return []; }),
            // Rating comments, for hiding one that breaks the rules (only once the ratings are on; never the renter's name)
            ECS.ratingsOn ? c.from('ratings').select('id,listing_id,overall,comment,hidden,created_at').not('comment', 'is', null).order('created_at', { ascending: false }).limit(300).then(check).catch(function () { return []; }) : [],
            ECS.on('safeMessages') ? c.from('renter_blocks').select('*').order('created_at', { ascending: false }).limit(500).then(check).catch(function () { return []; }) : [],
            ECS.on('safeMessages') ? c.from('renter_pauses').select('*').limit(500).then(check).catch(function () { return []; }) : [],
          ]);
        }).then(function (r) { return { inquiries: r[0], listings: r[1], profiles: r[2], contacts: r[3], checks: r[4] || [], ratings: r[5] || [], blocks: r[6] || [], pauses: r[7] || [] }; });
      },
      // Admins: hide a rating's comment, or show it again (the stars stay either way). migrations/20261205120100_ratings.sql
      hideRating: function (id, hide) { return client().then(function (c) { return c.rpc('hide_rating', { rating: id, hide: !!hide }); }).then(check); },
      setLead: function (id, patch) {
        var row = { updated_at: new Date().toISOString() }; ['status', 'admin_note'].forEach(function (k) { if (k in patch) row[k] = patch[k]; });
        return client().then(function (c) { return c.from('inquiries').update(row).eq('id', id).select().single(); }).then(check);
      },
      setContact: function (id, patch) {
        return client().then(function (c) { return c.from('contact_messages').update({ status: patch.status }).eq('id', id).select().single(); }).then(check);
      },
      // Oldest approval first: each one goes to the front of the list, so the newest listing shows first.
      liveListings: function () { return client().then(function (c) { return c.from('listings_public').select('*').order('published_at', { ascending: true }); }).then(check); },
      reviewQueue: function () {
        return client().then(function (c) {
          return c.from('listings').select('*').eq('status', 'review').order('submitted_at', { ascending: true }).then(check).then(function (ls) {
            var ids = ls.map(function (l) { return l.owner_id; });
            return (ids.length ? c.from('profiles').select('id,full_name,email,mobile').in('id', ids).then(check) : Promise.resolve([])).then(function (ps) {
              var by = {}; ps.forEach(function (p) { by[p.id] = p; });
              return ls.map(function (l) { l.owner = by[l.owner_id] || {}; return l; });
            });
          });
        });
      },
      // A Keeper's paid plan and the day its term ends. The database lets only an admin change these.
      setPlan: function (id, plan, until) {
        return client().then(function (c) { return c.from('listings').update({ plan: plan || null, plan_until: plan ? until : null }).eq('id', id).select().single(); }).then(check);
      },
      // walks (approving): the walks along the streets the admin desk worked out (H.workOutWalks), saved with it.
      review: function (id, status, note, walks) {
        var row = { status: status, review_note: note || null };
        if (walks) row.walks = walks;
        return client().then(function (c) { return c.from('listings').update(row).eq('id', id).select().single(); }).then(check);
      },
      // A live place's walks along the streets (listings.walks). The database lets only an admin write them
      // (supabase/pending/20261216120000_walks.sql), and clears them when a Keeper moves the pin.
      saveWalks: function (id, walks) {
        return client().then(function (c) { return c.from('listings').update({ walks: walks }).eq('id', id).select().single(); }).then(check);
      },
      /* ---- The flows of 26 Dec 2026 (supabase/migrations/20261226*.sql) ---- */
      myAlerts: function () { return client().then(function (c) { return c.from('room_alerts').select('listing_id').is('told_at', null); }).then(check).then(function (r) { return r.map(function (x) { return x.listing_id; }); }); },
      alertMe: function (id, wanted) { return client().then(function (c) { return c.rpc('alert_me', { lid: id, wanted: !!wanted }); }).then(check); },
      keeperState: function () {
        return client().then(function (c) {
          var none = function () { return []; };
          return Promise.all([
            ECS.on('roomAlerts') ? c.rpc('keeper_state').then(check).catch(none) : [],
            ECS.on('twoPhotos') ? c.rpc('keeper_photo_asks').then(check).catch(none) : [],
            ECS.on('twoPhotos') ? c.from('photo_inbox').select('*').order('created_at', { ascending: true }).limit(100).then(check).catch(none) : [],
          ]);
        }).then(function (r) {
          var out = {}, at = function (id) { return (out[id] = out[id] || { waiting: 0, quiet: false, asks: {}, inbox: [] }); };
          (r[0] || []).forEach(function (x) { var o = at(x.listing_id); o.waiting = x.waiting; o.quiet = x.quiet; });
          (r[1] || []).forEach(function (x) { at(x.listing_id).asks[x.part] = x.n; });
          (r[2] || []).forEach(function (x) { at(x.listing_id).inbox.push(x); });
          return out;
        });
      },
      stillFree: function (key) { return client().then(function (c) { return c.rpc('still_free', { tok: key }); }).then(check); },
      stillFreeAnswer: function (key, answer) { return client().then(function (c) { return c.rpc('still_free_answer', { tok: key, answer: answer }); }).then(check); },
      blockRenter: function (inquiryId, why) { return client().then(function (c) { return c.rpc('block_renter', { inquiry: inquiryId, why: why || null }); }).then(check); },
      unblockRenter: function (inquiryId) { return client().then(function (c) { return c.rpc('unblock_renter', { inquiry: inquiryId }); }).then(check); },
      decideRenter: function (id, stay) { return client().then(function (c) { return c.rpc('decide_renter', { who: id, stay: !!stay }); }).then(check); },
      // Admins: the new photos of a live place, checked (saved without their mark) or taken out.
      approvePhotos: function (id, photos) { return client().then(function (c) { return c.from('listings').update({ photos: photos }).eq('id', id).select().single(); }).then(check); },
      myPhotoAsks: function (id) { return client().then(function (c) { return c.from('photo_asks').select('part').eq('listing_id', id); }).then(check).then(function (r) { return r.map(function (x) { return x.part; }); }); },
      askPhoto: function (id, part) { return client().then(function (c) { return c.rpc('ask_photo', { lid: id, what: part }); }).then(check); },
      photoLink: function (id) { return client().then(function (c) { return c.rpc('photo_link', { lid: id }); }).then(check); },
      // The page behind that link has no account: it talks to the photo-link function, which checks the key.
      linkInfo: function (key) {
        return fetch(C.supabaseUrl + '/functions/v1/photo-link?t=' + encodeURIComponent(key), { headers: { apikey: C.supabaseAnonKey } }).catch(function () { throw new Error(friendly('network')); })
          .then(function (r) { if (r.status === 404) return null; if (!r.ok) throw new Error(friendly('')); return r.json(); });
      },
      linkSend: function (key, part, blob) {
        return ECS.shrink(blob).then(function (x) {
          var f = new FormData(); f.append('t', key); f.append('part', part); f.append('w', x.w); f.append('h', x.h); f.append('file', x.blob, part + '.jpg');
          return fetch(C.supabaseUrl + '/functions/v1/photo-link', { method: 'POST', headers: { apikey: C.supabaseAnonKey }, body: f }).catch(function () { throw new Error(friendly('network')); });
        }).then(function (r) { return r.ok ? null : r.json().catch(function () { return {}; }).then(function (j) { throw new Error(friendly(j.error)); }); });
      },
      // Photos from the house leave the waiting list; `files` too when the Keeper did not want them.
      clearInbox: function (items, files) {
        return client().then(function (c) {
          return c.from('photo_inbox').delete().in('id', items.map(function (p) { return p.id; })).then(check).then(function () {
            if (files) return c.storage.from(BUCKET).remove(items.map(function (p) { return p.path; })).then(function () {}, function () {});
          });
        });
      },
      /* The ID check. The Keeper's photos go into a private bucket, in a folder of their own for this check
       * (<user id>/<check id>/...); then the check is written, naming each file. Only admins can open the files. */
      myChecks: function () {
        return Promise.all([client(), uidNow()]).then(function (a) {
          return a[0].from('keeper_checks').select('id,status,id_type,note,sent_at,decided_at,reason').eq('keeper_id', a[1]).order('sent_at', { ascending: false }).limit(10);
        }).then(check);
      },
      sendCheck: function (o) {
        return Promise.all([client(), uidNow()]).then(function (a) {
          var c = a[0], me = a[1], id = uid();
          return Promise.all(o.files.map(function (f, i) {
            return prepPaper(f.file).then(function (x) {
              var path = me + '/' + id + '/' + (i + 1) + '-' + f.kind + x.ext;
              return c.storage.from(PAPERS).upload(path, x.blob, { contentType: x.type, cacheControl: '0', upsert: false }).then(check).then(function () {
                return { kind: f.kind, path: path, type: x.type };
              });
            });
          })).then(function (files) {
            return c.from('keeper_checks').insert({ id: id, keeper_id: me, id_type: o.idType, files: files, note: o.note || null }).then(check).then(function () { return { id: id, status: 'waiting', sent_at: new Date().toISOString() }; });
          });
        });
      },
      // Admins: links to a check's papers that work for 15 minutes.
      checkPapers: function (paths) {
        return client().then(function (c) { return c.storage.from(PAPERS).createSignedUrls(paths, 900); }).then(check);
      },
      // Admins: the answer. The database records it (a pass puts the mark on the Keeper's Verified and Premium places)
      // and emails the Keeper; the photos are deleted by the server, and this is the first try at it.
      decideCheck: function (id, o) {
        return client().then(function (c) {
          return c.rpc('decide_check', { cid: id, passed: !!o.passed, last4: o.last4 || null, why: o.reason || null }).then(check).then(function (row) {
            if (o.paths && o.paths.length) c.storage.from(PAPERS).remove(o.paths).then(function () {}, function () {});
            return row;
          });
        });
      },
    };
  })();

  var off = {
    session: function () { return Promise.resolve(null); },
    onChange: function () {},
  };
  /* Conversations for the inbox: each inquiry with its replies, which side the reader is on, and the room it is
   * about. `waiting` = the last word was the other side's, so it is the reader's turn. */
  ECS.REACTIONS = ['❤️', '😆', '😮', '😢', '😠', '👍'];
  ECS.buildThreads = function (inqs, listings, msgs, me, roleOf, reacts) {
    var L = {}; (listings || []).forEach(function (l) { L[l.id] = l; });
    var R = {}; (reacts || []).forEach(function (r) { var k = r.inquiry_id + '|' + r.target; (R[k] = R[k] || []).push({ emoji: r.emoji, user: r.user_id }); });
    var M = {}; (msgs || []).forEach(function (m) { (M[m.inquiry_id] = M[m.inquiry_id] || []).push(m); });
    return (inqs || []).map(function (q) {
      var own = L[q.listing_id], site = window.H && H.byId ? H.byId(q.listing_ref) : null;
      var role = roleOf ? roleOf(q, own) : q.renter_id === me ? 'renter' : own && own.owner_id === me ? 'keeper' : 'team';
      var cover = own && own.photos && own.photos[0];
      var room = site ? { name: site.name, photo: site.photos && site.photos[0], price: site.price, area: site.area, url: '/room/' + q.listing_ref } :
        own ? { name: q.listing_name || own.name || t('Untitled listing'), photo: cover && (cover.url || cover), price: ECS.priceFrom(own), area: own.area, url: role === 'keeper' ? '/host/edit/' + own.id : null } :
        { name: q.listing_name || t('A room'), photo: q.photo || null, price: 0, area: '', url: null };
      var list = [{ id: q.id + '-0', inquiry_id: q.id, sender_role: 'renter', body: q.message || '', created_at: q.created_at }]
        .concat((M[q.id] || []).slice().sort(function (a, b) { return new Date(a.created_at) - new Date(b.created_at); }));
      // Reactions sit on each message; the renter's opening message is the target 'first'.
      list = list.map(function (m, i) { return Object.assign({}, m, { target: i === 0 ? 'first' : m.id, reacts: R[q.id + '|' + (i === 0 ? 'first' : m.id)] || [] }); });
      var rsig = list.map(function (m) { return m.reacts.map(function (r) { return r.user + r.emoji; }).join(','); }).join('|');
      return { q: q, role: role, room: room, msgs: list, waiting: list[list.length - 1].sender_role !== role, rsig: rsig };
    }).sort(function (a, b) { return new Date(b.msgs[b.msgs.length - 1].created_at) - new Date(a.msgs[a.msgs.length - 1].created_at); });
  };
  /* Read marks (Carl, 10 Dec 2026: a Keeper's reply should stand out "like how Messenger shows it" until it is read).
   * For each conversation, the time of its last message when the reader last had it open, kept in this browser.
   * A conversation is unread when the other side wrote last, after that. (Kept per browser: reading on a phone does
   * not clear it on a computer. Read marks kept in the database would do that.) */
  var SEEN = 'ecs-seen';
  function lastAt(th) { var m = th.msgs[th.msgs.length - 1]; return m ? new Date(m.created_at).getTime() : 0; }
  ECS.unread = function (th) { return !!(th && th.waiting) && lastAt(th) > ((H.store.get(SEEN, {}) || {})[th.q.id] || 0); };
  ECS.markSeen = function (th) {
    if (!th || !th.q) return;
    var m = H.store.get(SEEN, {}) || {}, at = lastAt(th);
    if ((m[th.q.id] || 0) >= at) return;
    m[th.q.id] = at;
    var ks = Object.keys(m);   // the 300 most recent are plenty
    if (ks.length > 300) ks.sort(function (a, b) { return m[a] - m[b]; }).slice(0, ks.length - 300).forEach(function (k) { delete m[k]; });
    H.store.set(SEEN, m);
  };

  var impl = ECS.mode === 'live' ? live : ECS.mode === 'demo' ? demo : off;
  /* Paying for a plan. PayMongo plugs in HERE: make this return { url: <the PayMongo checkout page for the order> }
   * and set HAVN_CONFIG.payments to true; the order page then sends the Keeper to that page. Until then the order
   * goes to the team (as a contact message), who send the payment link by hand. */
  ECS.startCheckout = function (o) {
    return ECS.sendContact({ name: String(o.name || 'Keeper').slice(0, 80), email: o.email || null, mobile: o.mobile || null, topic: 'partner',
      message: 'Plan order: ' + o.plan + ', ' + o.term + ' months, ' + o.total + ' pesos. Listing: ' + (o.listing_name || 'not live yet') + (o.listing_id ? ' (' + o.listing_id + ')' : '') + (o.mobile ? '. Mobile: ' + o.mobile : '') + '. Sent from the order page.' })
      .then(function () { return { url: null }; });
  };

  // A demo link that opens a screen directly (?demo=1&as=keeper | renter | new): set the person up before anything is drawn,
  // then take `as` out of the address so a refresh keeps what they did.
  if (ECS.mode === 'demo') (function () {
    var q = new URLSearchParams(location.search), as = q.get('as'); if (!as) return;
    try { demo.tour(as); } catch (e) {}
    q.delete('as'); var rest = q.toString();
    history.replaceState(history.state, '', location.pathname + (rest ? '?' + rest : '') + location.hash);
  })();
  Object.keys(demo).forEach(function (k) {
    ECS[k] = function () { return impl[k] ? impl[k].apply(null, arguments) : fail(t('Accounts are not switched on yet.')); };
  });

  /* Ratings (Carl, 4 Dec): only tenants the Keeper confirmed, overall + four parts + an optional comment. On the live
   * site they stay off until the database part is in (HAVN_CONFIG.ratings); the demo always has them. */
  ECS.ratingsOn = ECS.mode === 'demo' || (ECS.mode === 'live' && !!HAVN_CONFIG.ratings);
  ECS.RATE_AFTER_DAYS = 30;
  ECS.RATING_PARTS = [['keeper', 'The Keeper'], ['cr_clean', 'CR and cleanliness'], ['water_power', 'Water and power'], ['safety', 'Safety']];
  ECS.rateFrom = function (movedIn) { return new Date(Date.parse(movedIn) + ECS.RATE_AFTER_DAYS * 864e5); };
  ECS.canRate = function (movedIn) { return !!movedIn && ECS.rateFrom(movedIn).getTime() <= Date.now(); };
  ECS.ratingFields = function (r) {
    var star = function (v) { v = Math.round(Number(v)); return v >= 1 && v <= 5 ? v : null; };
    var o = { overall: star(r.overall), comment: String(r.comment || '').trim().slice(0, 600) || null };
    ECS.RATING_PARTS.forEach(function (p) { o[p[0]] = star(r[p[0]]); });
    return o;
  };
  // As the database's listing_ratings view: the count; the averages and the comments (newest first) only from 3 ratings.
  ECS.ratingSummary = function (listingId, rows) {
    var n = rows.length, avg = function (k) { return n >= 3 ? Math.round(rows.reduce(function (s, r) { return s + r[k]; }, 0) / n * 10) / 10 : null; };
    var out = { listing_id: listingId, n: n, overall: avg('overall') };
    ECS.RATING_PARTS.forEach(function (p) { out[p[0]] = avg(p[0]); });
    out.comments = rows.filter(function (r) { return n >= 3 && r.comment && !r.hidden; }).sort(function (a, b) { return a.created_at < b.created_at ? 1 : -1; })
      .map(function (r) { return { overall: r.overall, comment: r.comment, stay: r.stay }; });
    return out;
  };

  /* A listing from the service, in the shape the rooms list, map and room page use. The street address and the
   * contact number are never part of it; renters reach the landlord through the inquiry form. */
  var BILL_TXT = { included: 'included', meter: 'own meter', shared: 'shared, split by tenants' };
  var RULE_TXT = { allowed: 'Allowed', daytime: 'Daytime only', none: 'Not allowed', yes: 'Allowed', no: 'Not allowed', outside: 'Outside only' };
  ECS.toSite = function (r) {
    var rooms = (r.rooms || []).filter(function (x) { return x.price; }).sort(function (a, b) { return a.price - b.price; });
    var first = rooms[0] || {}, rules = r.rules || {}, bills = r.bills || {};
    var curfew = rules.curfew ? (rules.curfew === '00:00' ? '12:00 AM' : (parseInt(rules.curfew, 10) - 12) + ':00 PM') : '';
    return {
      id: r.id, dbId: r.id, live: true, sample: !!r.sample, plan: r.plan || null, checkedAt: r.checked_at || null, name: r.name, type: first.type || 'Private room', rooms: rooms, gender: r.gender || 'mixed',
      area: r.area || '', street: '', lat: r.lat, lng: r.lng, price: first.price || 0,
      // Nothing free in any room: full. It is off the list, the map and Featured; its page still opens (Carl, 25 Dec 2026).
      status: rooms.length && !ECS.roomsFree(rooms) ? 'full' : 'available', slots: ECS.roomsFree(rooms), size: null,
      bath: (r.amenities || []).indexOf('own-cr') >= 0 ? 'own' : 'shared',
      bills: 'Electricity: ' + (BILL_TXT[bills.electric] || 'ask the landlord') + ' · Water: ' + (BILL_TXT[bills.water] || 'ask the landlord'),
      billsKey: { electric: BILL_TXT[bills.electric] || 'ask the Keeper', water: BILL_TXT[bills.water] || 'ask the Keeper' },   // the same, in parts the room page can translate
      amenities: r.amenities || [], advance: first.advance != null ? first.advance : r.advance_months, deposit: first.deposit != null ? first.deposit : r.deposit_months,
      rules: { curfew: curfew, visitors: RULE_TXT[rules.visitors] || '', cooking: RULE_TXT[rules.cooking] || '' },
      // The Keeper's own answers, as saved (concept round, 4 Dec): the room page words them; '' = not answered yet.
      house: { curfew: rules.curfew || '', gate: rules.gate_open || '', visitors: rules.visitors || '', until: rules.visitors_until || '', overnight: rules.overnight || '',
        onsite: rules.onsite || '', flood: rules.flood || '', cooking: rules.cooking || '', pets: rules.pets || '', smoking: rules.smoking || '', other: rules.other || '' },
      billsRaw: { electric: bills.electric || '', water: bills.water || '', wifi: bills.wifi || '', electric_amount: Number(bills.electric_amount) || 0 },
      desc: r.description || '', host: { name: r.host_name || 'ECStay landlord', since: new Date(r.created_at || Date.now()).getFullYear() },
      reviewedAt: r.published_at || null,   // when ECStay last approved it (the day it went live)
      answersWithin: r.answers_within || '',   // 'hour' | 'hours' | 'day' from the public view (migrations/20261205120000_answer_time.sql); '' = not known
      walks: r.walks || null,   // the walks along the streets, saved when ECStay approved it (H.savedWalk); null = estimates
      photos: ECS.photosChecked(r.photos).map(function (p) { return p.url; }).filter(Boolean),
      photoParts: ECS.photosChecked(r.photos).filter(function (p) { return p.url; }).map(function (p) { return p.part || ''; }),   // what each photo shows
    };
  };
  // The site was opened, or a place was searched: counted once a day per browser (per place), with no personal data.
  var LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || /\.(localhost|test)$/.test(location.hostname) || /\.vercel\.app$/.test(location.hostname) ||
    /^(10|192\.168|172\.(1[6-9]|2\d|3[01]))\.\d+\.\d+(\.\d+)?$/.test(location.hostname);   // a developer's copy (also one opened on a phone over Wi-Fi) or a draft preview does not count as a visitor
  ECS.track = function (kind, key) {
    if (ECS.mode !== 'live' || LOCAL) return;
    key = String(key || '').trim().toLowerCase().slice(0, 60);
    if (kind === 'search' && key.length < 2) return;
    var day = manilaDay(), m = H.store.get('ecs-tracked', null);
    if (!m || m.day !== day) m = { day: day, ids: {} };
    var k = kind + ':' + key; if (m.ids[k]) return;
    m.ids[k] = 1; H.store.set('ecs-tracked', m);
    ECS.countSite(kind, key);
  };
  setTimeout(function () { ECS.track('visit'); }, 1500);
  // A renter opened or saved a real listing: counted for its Keeper, once a day per browser.
  ECS.count = function (l, kind) {
    if (ECS.mode !== 'live' || LOCAL || !l || !l.live || !l.dbId) return;
    var day = manilaDay(), m = H.store.get('ecs-counted', null);
    if (!m || m.day !== day) m = { day: day, ids: {} };
    var k = kind + ':' + l.dbId; if (m.ids[k]) return;
    m.ids[k] = 1; H.store.set('ecs-counted', m);
    ECS.countListing(l.dbId, kind);
  };
  // Live listings join the samples on the rooms list and map. Until they have arrived, pages show loading rows, not "nothing found".
  ECS.listingsLoaded = false;
  ECS.listingsFailed = false;   // the listings could not be fetched (no connection): pages say so, they do not say "nothing here"
  if (ECS.mode !== 'off') {
    // The ratings come with the listings (a failed ratings fetch only means no stars are shown).
    ECS.listingsReady = Promise.all([ECS.liveListings(), ECS.ratingsOn ? ECS.liveRatings().catch(function () { return []; }) : []]).then(function (got) {
      var rows = got[0], rated = {}; (got[1] || []).forEach(function (r) { rated[r.listing_id] = r; });
      var have = new Map(HAVN_LISTINGS.map(function(l){ return [l.id,l]; }));
      rows.map(ECS.toSite).forEach(function(l){
        var existing = have.get(l.id);
        if (!l.photos.length || typeof l.lat !== 'number' || (existing && !existing.previewSnapshot)) return;
        l.ratings = rated[l.dbId] || null;
        if (existing) {
          // Refresh local preview data without duplicating samples or changing carousel order.
          if (l.sample && l.photos.every(function(url,i){
            return existing.photos[i] && url.endsWith('/'+existing.photos[i]+'-1200.webp');
          }) && l.photos.length === existing.photos.length) l.photos = existing.photos;
          HAVN_LISTINGS[HAVN_LISTINGS.indexOf(existing)] = l;
        } else HAVN_LISTINGS.unshift(l);
        have.set(l.id,l);
      });
    }).catch(function () { ECS.listingsFailed = true; }).then(function () { ECS.listingsLoaded = true; document.dispatchEvent(new CustomEvent('havn:listings')); });
  } else { ECS.listingsLoaded = true; ECS.listingsReady = Promise.resolve(); }

  // The signed-in person, kept current for the header.
  ECS.user = null;
  ECS.onChange(function (s) { ECS.user = s && s.user; if (!ECS.user) H.store.set('ecs-keeper', false); document.dispatchEvent(new CustomEvent('ecs:auth')); });
  function withRole() {
    if (!ECS.user || ECS.mode !== 'live') return;
    ECS.profile().then(function (p) {
      if (!ECS.user || !p) return;
      ECS.user.role = p.role; if (p.full_name) ECS.user.name = p.full_name;
      document.dispatchEvent(new CustomEvent('ecs:auth'));
      // An admin on a device that does not know the admin address yet: ask for it, so the Admin link shows.
      if (p.role === 'admin' && window.App && App.setDesk && !App.desk()) ECS.adminDesk().then(function (path) { App.setDesk(path); }).catch(function () {});
    }).catch(function () {});
  }
  ECS.session().then(function (s) {
    ECS.user = s && s.user; document.dispatchEvent(new CustomEvent('ecs:auth')); withRole();
    // A removed account is logged out on its next visit (and sent home from the account pages).
    if (s) ECS.verify().then(function (ok) { if (!ok && /^\/(host|messages)/.test(location.pathname)) location.replace('/'); }).catch(function () {});
  }).catch(function () {});
  ECS.onChange(function () { setTimeout(withRole, 0); });
})();
