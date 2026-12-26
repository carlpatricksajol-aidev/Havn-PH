/* ECStay — app shell: header, home, browse (rooms + map), filters, pages, routing. */
(function () {
  var A = (window.App = {});
  // bbox = the map area [west, south, east, north] once someone moves the map themselves.
  var DEFAULTS = { place: '', q: '', min: 0, max: 0, types: [], gender: '', amen: [], house: [], avail: false, saved: false, sort: 'rec', bbox: null };
  var PRICE_MIN = 1000, PRICE_MAX = 15000, PRICE_STEP = 500;
  var BUDGETS = [4000, 6000, 8000, 12000];
  var NEAR_KM = 2.0, NEAR_MIN = NEAR_KM * 1.3 / 4.8 * 60;   // "near a place": the walk the estimate gives 2 km (about 33 min)
  var desktop = window.matchMedia('(min-width: 1024px)');

  var S = clone(DEFAULTS);
  var mode = 'list';            // phones/tablets: 'list' | 'map'
  var view = '';                // 'home' | 'browse' | 'room' | 'page'
  var bmap = null, bmapP = null;
  var browseScroll = 0, homeScroll = 0;
  var findObs = null;
  var lastBrowseUrl = '/';

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  /* ---------------- URL <-> filter state ---------------- */
  function readUrl() {
    var p = new URLSearchParams(location.search);
    S = clone(DEFAULTS);
    if (p.get('near') && H.school(p.get('near'))) S.place = 'school:' + p.get('near');
    if (p.get('area') && HAVN_AREAS.indexOf(p.get('area')) !== -1) S.place = 'area:' + p.get('area');
    S.q = (p.get('q') || '').slice(0, 60);
    S.min = Math.max(0, parseInt(p.get('min'), 10) || 0);
    S.max = Math.max(0, parseInt(p.get('max'), 10) || 0);
    S.types = (p.get('type') || '').split(',').filter(function (x) { return HAVN_ROOM_TYPES.indexOf(x) !== -1; });
    S.gender = ['female', 'male', 'mixed'].indexOf(p.get('gender')) !== -1 ? p.get('gender') : '';
    S.amen = (p.get('amen') || '').split(',').filter(function (x) { return HAVN_AMENITIES[x]; });
    S.house = (p.get('house') || '').split(',').filter(function (x) { return HOUSE[x]; });
    S.avail = p.get('avail') === '1';
    S.saved = p.get('saved') === '1';
    S.sort = ['rec', 'low', 'high', 'near'].indexOf(p.get('sort')) !== -1 ? p.get('sort') : 'rec';
    var bb = (p.get('bbox') || '').split(',').map(Number);
    if (bb.length === 4 && bb.every(function (v) { return isFinite(v); }) && bb[0] < bb[2] && bb[1] < bb[3] && bb[1] >= -90 && bb[3] <= 90) S.bbox = bb;
  }
  function urlFor(s) {
    var p = new URLSearchParams();
    if (s.place.indexOf('school:') === 0) p.set('near', s.place.slice(7));
    if (s.place.indexOf('area:') === 0) p.set('area', s.place.slice(5));
    if (s.q) p.set('q', s.q);
    if (boxOn(s)) p.set('bbox', s.bbox.map(function (v) { return v.toFixed(5); }).join(','));
    if (s.min) p.set('min', s.min);
    if (s.max) p.set('max', s.max);
    if (s.types.length) p.set('type', s.types.join(','));
    if (s.gender) p.set('gender', s.gender);
    if (s.amen.length) p.set('amen', s.amen.join(','));
    if (s.house.length) p.set('house', s.house.join(','));
    if (s.avail) p.set('avail', '1');
    if (s.saved) p.set('saved', '1');
    if (s.sort !== 'rec') p.set('sort', s.sort);
    var q = p.toString();
    return '/rooms' + (q ? '?' + q.replace(/%2C/g, ',') : '');
  }
  // A browse URL for a few settings on top of the defaults (home page links).
  function stateWith(p) { var o = clone(DEFAULTS); Object.keys(p || {}).forEach(function (k) { o[k] = p[k]; }); return o; }

  /* ---------------- Filtering ---------------- */
  function placeSchool(s) { return s.place.indexOf('school:') === 0 ? H.school(s.place.slice(7)) : null; }
  function placeArea(s) { return s.place.indexOf('area:') === 0 ? s.place.slice(5) : ''; }

  // The saved list always shows every saved room, wherever the map is.
  function boxOn(s) { return !!(s.bbox && !s.saved); }
  function inBox(l, b) { return l.lng >= b[0] && l.lat >= b[1] && l.lng <= b[2] && l.lat <= b[3]; }
  function boxCenter(b) { return { lat: (b[1] + b[3]) / 2, lng: (b[0] + b[2]) / 2 }; }
  function areaMode(s) { return boxOn(s) && !s.place && !s.q; }

  /* The Keeper's answers a renter can filter by (concept round, 4 Dec). A place that has not answered yet does not
     match: the filter only shows places that said so. "Family can stay over" is true where anyone can, too. */
  var HOUSE = {
    overnight: ['Family can stay over', function (l) { var o = (l.house || {}).overnight; return o === 'yes' || o === 'family'; }],
    bills: ['Bills included in rent', function (l) { var b = l.billsRaw || {}; return b.electric === 'included' && b.water === 'included'; }],
  };
  // Own CR: the house's amenity, or any room the Keeper said has its own CR.
  function hasAmen(l, a) { return l.amenities.indexOf(a) !== -1 || (a === 'own-cr' && (l.rooms || []).some(function (r) { return r.cr === 'own'; })); }

  // anyArea: ignore the map area (map pins show every match, so you can pan toward them).
  function matches(l, s, anyArea) {
    if (l.status === 'full' && !s.saved) return false;   // nothing free there: off the list and the map until a room is free (Carl, 25 Dec 2026)
    if (!anyArea && boxOn(s) && !inBox(l, s.bbox)) return false;
    var sc = placeSchool(s), area = placeArea(s);
    if (sc && H.walkInfo(l, sc).mins > NEAR_MIN) return false;   // on foot: along the streets where the walks are saved
    if (area && l.area !== area) return false;
    if (s.q) {
      var ns = H.schoolsByWalk(l)[0].school, hay = [l.name, l.area, l.street, l.type, l.landmark || '', ns.short, ns.name].join(' ').toLowerCase();
      if (s.q.toLowerCase().split(/\s+/).some(function (w) { return w && hay.indexOf(w) === -1; })) return false;
    }
    if (s.min && l.price < s.min) return false;
    if (s.max && s.max < PRICE_MAX && l.price > s.max) return false;
    if (s.types.length && s.types.indexOf(l.type) === -1) return false;
    if (s.gender && l.gender !== s.gender) return false;
    if (s.amen.some(function (a) { return !hasAmen(l, a); })) return false;
    if ((s.house || []).some(function (k) { return !HOUSE[k][1](l); })) return false;
    if (s.avail && l.status === 'full') return false;
    if (s.saved && !H.saved.has(l.id)) return false;
    return true;
  }

  /* Paid plans. A listing carries plan: 'basic' | 'verified' | 'premium'. ?plans=demo puts plans on a few sample rooms to preview the look. */
  var PLAN_DEMO = {}; // the sample rooms are database listings now: give them plans from the admin side
  try {
    if (/[?&]plans=demo/.test(location.search)) sessionStorage.setItem('ecs-plans', 'demo');
    if (/[?&]plans=off/.test(location.search)) sessionStorage.removeItem('ecs-plans');
    if (sessionStorage.getItem('ecs-plans') === 'demo') HAVN_LISTINGS.forEach(function (l) { if (PLAN_DEMO[l.id]) l.plan = PLAN_DEMO[l.id]; });
  } catch (e) {}

  /* Featured rooms on /rooms (featured.js draws them): every Premium room that matches the search, never a full
     one, never the wrong gender (Carl, 21 Dec 2026: Featured is the Premium plan only, and all of them, not three).
     Each visit starts with a different Keeper. Fewer than four match: the closest other Premium rooms fill the
     rest (a little over the budget, or a little farther than the walk allows), each saying why it is a close
     match. Returns { list, close: { id: why }, matched }. */
  var FEAT_MIN = 4;
  function featuredFor(s) {
    var none = { list: [], close: {}, matched: 0 };
    if (s.saved || !window.Featured) return none;
    var sc = placeSchool(s), prem = Featured.premium();
    var match = Featured.turns(prem.filter(function (l) { return matches(l, s); }));
    var fill = [], cap = s.max && s.max < PRICE_MAX ? s.max : 0;
    if (match.length < FEAT_MIN && (cap || sc)) {
      var loose = clone(s); loose.max = 0; if (sc) loose.place = '';
      fill = prem.filter(function (l) { return !matches(l, s) && matches(l, loose); }).map(function (l) {
        var over = cap && l.price > cap ? l.price - cap : 0, far = sc ? Math.max(0, H.walkInfo(l, sc).mins - NEAR_MIN) : 0;
        return { l: l, over: over, miss: over / 100 + far };
      }).filter(function (x) { return x.miss <= 40; }).sort(function (a, b) { return a.miss - b.miss; }).slice(0, FEAT_MIN - match.length);
    }
    var close = {};
    fill.forEach(function (x) { close[x.l.id] = x.over ? t('{amt} over your budget', { amt: H.peso(x.over) }) : t('A bit farther'); });
    return { list: match.concat(fill.map(function (x) { return x.l; })), close: close, matched: match.length };
  }
  // The line under "Featured rooms" when a search is set: how many match, how many are close.
  function featuredSub(s, f) {
    var near = f.list.length - f.matched;
    var set = s.place || s.q || s.min || s.max || s.types.length || s.gender || s.amen.length || s.house.length || s.avail || boxOn(s);
    if (!f.list.length || (!set && !near)) return '';
    if (!near) return t('Picked for your search');
    if (!f.matched) return t('Close to your search');
    return t(f.matched === 1 ? '1 matches your search' : '{n} match your search', { n: f.matched }) + ', ' + t(near === 1 ? '1 close match' : '{n} close matches', { n: near });
  }

  /* What the plans page promises: Basic rooms show above free ones, Verified above Basic, Premium first (and in
     Featured rooms above the list). Only in the recommended order: a sort the renter picks (price, nearest) is kept
     as they asked. */
  var PLAN_RANK = { premium: 3, verified: 2, basic: 1 };
  function results(s, anyArea) {
    var sc = placeSchool(s);
    var list = HAVN_LISTINGS.filter(function (l) { return matches(l, s, anyArea); });
    var order = HAVN_LISTINGS.map(function (l) { return l.id; });
    var dist = function (l) { return sc ? H.walkInfo(l, sc).mins : H.schoolsByWalk(l)[0].mins; };   // nearest on foot
    list.sort(function (a, b) {
      var fa = a.status === 'full' ? 1 : 0, fb = b.status === 'full' ? 1 : 0;
      if (s.sort === 'low') return a.price - b.price;
      if (s.sort === 'high') return b.price - a.price;
      if (s.sort === 'near') return dist(a) - dist(b);
      if (fa !== fb) return fa - fb;
      var ra = PLAN_RANK[a.plan] || 0, rb = PLAN_RANK[b.plan] || 0;
      if (ra !== rb) return rb - ra;
      var pa = a.photos.length < 5 ? 1 : 0, pb = b.photos.length < 5 ? 1 : 0;   // a place with fewer than five photos comes after the others of its plan
      if (pa !== pb) return pa - pb;
      if (sc) return dist(a) - dist(b);
      return order.indexOf(a.id) - order.indexOf(b.id);
    });
    return list;
  }

  function activeCount(s) {
    return (s.place ? 1 : 0) + (s.min || s.max ? 1 : 0) + (s.types.length ? 1 : 0) + (s.gender ? 1 : 0) + s.amen.length + (s.house || []).length + (s.avail ? 1 : 0) + (s.q ? 1 : 0);
  }

  function placeLabel(s) {
    var sc = placeSchool(s);
    if (sc) return sc.short;
    return placeArea(s);
  }

  /* ---------------- Header ---------------- */
  function langButtons(cls) {
    return '<div class="lang ' + (cls || '') + '" role="group" aria-label="' + H.esc(t('Language')) + '">' +
      HAVN_I18N.langs.map(function (x) {
        return '<button type="button" data-lang="' + x[0] + '" aria-pressed="' + (HAVN_I18N.get() === x[0]) + '">' + x[1] + '</button>';
      }).join('') + '</div>';
  }

  /* Budget as a slider: drag left for a lower monthly budget; all the way right means any budget. */
  var BUDGET_MIN = 2000;
  function budgetText(min, max) {
    if (min) return H.peso(min) + '\u2013' + (max ? H.peso(max) : H.peso(PRICE_MAX) + '+');
    return max && max < PRICE_MAX ? t('Up to {p}', { p: H.peso(max) }) : t('Any budget');
  }
  function budgetSlider() {
    var v = S.max && S.max < PRICE_MAX ? Math.max(BUDGET_MIN, S.max) : PRICE_MAX, txt = budgetText(S.min, S.max);
    return '<div class="sf sf-select sf-budget"><label class="sf-label" for="budget"><span>' + H.esc(t('Budget')) + '</span><output id="budget-out" for="budget">' + H.esc(txt) + '</output></label>' +
      '<input type="range" id="budget" min="' + BUDGET_MIN + '" max="' + PRICE_MAX + '" step="' + PRICE_STEP + '" value="' + v + '" aria-valuetext="' + H.esc(txt) + '" style="--p:' + ((v - BUDGET_MIN) / (PRICE_MAX - BUDGET_MIN) * 100) + '%"></div>';
  }

  function budgetOptions() {
    var opts = '<option value="0">' + H.esc(t('Any budget')) + '</option>';
    var list = BUDGETS.slice();
    if (S.max && list.indexOf(S.max) === -1 && S.max < PRICE_MAX) list.push(S.max), list.sort(function (a, b) { return a - b; });
    list.forEach(function (b) {
      opts += '<option value="' + b + '"' + (S.max === b && !S.min ? ' selected' : '') + '>' + H.esc(t('Up to {p}', { p: H.peso(b) })) + '</option>';
    });
    if (S.min) opts += '<option value="custom" selected>' + H.peso(S.min) + '–' + (S.max ? H.peso(S.max) : H.peso(PRICE_MAX) + '+') + '</option>';
    return opts;
  }
  function typeOptions() {
    var o = '<option value="">' + H.esc(t('Any room')) + '</option>';
    HAVN_ROOM_TYPES.forEach(function (x) {
      o += '<option value="' + x + '"' + (S.types.length === 1 && S.types[0] === x ? ' selected' : '') + '>' + H.esc(t(x)) + '</option>';
    });
    if (S.types.length > 1) o += '<option value="multi" selected>' + H.esc(S.types.map(function (x) { return t(x); }).join(', ')) + '</option>';
    return o;
  }

  // Header account area. With accounts on: "Sign in" comes first and Saved only shows once signed in.
  // With accounts off (no sign-in service connected yet) the older links stay, so nothing leads nowhere.
  function accountLinks(savedN) {
    var saved = '<a class="hdr-link saved-link' + (S.saved && view === 'browse' ? ' on' : '') + '" href="/rooms?saved=1" data-link>' + H.icon('heart') + '<span>' + H.esc(t('Saved')) + '</span>' + (savedN ? '<b class="count">' + savedN + '</b>' : '') + '</a>';
    if (!(window.ECS && ECS.enabled())) return saved + '<a class="hdr-link list-link" href="/list" data-link>' + H.esc(t('Become a Keeper')) + '</a>';
    if (!ECS.user) {
      var here = location.pathname + location.search;
      return /^\/signin/.test(location.pathname) ? '' : saved + '<a class="signin-link" href="/signin?next=' + encodeURIComponent(/^\/(list)?$/.test(location.pathname) ? (location.pathname === '/list' ? '/host/new' : '/') : here) + '" data-link>' + H.esc(t('Sign in')) + '</a>';
    }
    var u = ECS.user, nm = String(u.name || '').trim(), who = ECS.who(u), admin = u.role === 'admin' && A.desk(), keeper = !!H.store.get('ecs-keeper', false);
    var item = function (href, icon, label, extra) { return '<a href="' + H.esc(href) + '" data-link' + (extra || '') + '>' + H.icon(icon) + '<span>' + H.esc(t(label)) + '</span></a>'; };
    // The arrow on the button and the Log out icon are drawn here, not taken from the page's icon sheet: the "page
    // not found" shell (404.html, which also answers addresses the server does not know) carries an older sheet
    // without them, and the account button showed there as an empty pill with only the initial.
    var draw = function (cls, d) { return '<svg class="i ' + cls + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + d + '</svg>'; };
    // Signed in, Saved and Messages live in the Account menu only (Carl 20 Nov); the saved count moves there too.
    return '' +
      // Account menu, at every width: a button that opens a short list, with Log out at the end.
      '<div class="acct">' +
        '<button type="button" class="acct-btn' + (/^\/host/.test(location.pathname) ? ' on' : '') + '" aria-expanded="false" aria-controls="acct-menu" aria-label="' + H.esc(t('Account menu')) + '" data-acct>' +
          '<span class="acct-av" aria-hidden="true">' + (/^[a-z\u00c0-\u024f]/i.test(nm || who) ? H.esc((nm || who).charAt(0).toUpperCase()) : H.icon('user')) + '</span>' +
          '<span class="acct-lbl">' + H.esc(t('Account')) + '</span>' + draw('acct-chev', '<path d="m6 9 6 6 6-6"/>') +
        '</button>' +
        '<div class="acct-menu" id="acct-menu" hidden>' +
          '<p class="acct-who">' + (nm ? '<b>' + H.esc(nm) + '</b>' : '') + '<small>' + H.esc(who) + '</small></p>' +
          (admin ? item(A.desk(), 'grid', 'Admin') : '') +
          item('/host', keeper ? 'home' : 'user', keeper ? 'Keeper home' : 'Your account') + item(keeper ? '/host?tab=messages' : '/messages', 'message', 'Messages') +
          item('/rooms?saved=1', 'heart', 'Saved rooms', ' class="acct-saved"').replace('</span></a>', '</span>' + (savedN ? '<b class="count">' + savedN + '</b>' : '') + '</a>') +
          item('/host/profile', 'pencil', 'Your details') +
          '<button type="button" class="acct-out" data-signout>' + draw('', '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/>') + '<span>' + H.esc(t('Log out')) + '</span></button>' +
        '</div>' +
      '</div>';
  }
  function needSignIn() { return window.ECS && ECS.enabled() && !ECS.user; }

  /* The Back link on a room page (sits above the room title, not in the top bar). */
  window.HavnBackLink = function () {
    return '<a class="back-link room-back" href="' + H.esc(lastBrowseUrl) + '" data-link data-back>' + H.icon('arrow-left') + '<span>' + H.esc(lastBrowseUrl === '/' ? t('Back') : t('Back to results')) + '</span></a>';
  };

  /* A Keeper on Keeper home or one of its pages (details, plans, the ID check): no search in the header, just the logo
   * and Account (Carl, 10 Dec 2026, "go with B": the Keeper home is four big buttons, one job at a time, so there is no
   * menu of sections to repeat up here). On every other page a Keeper gets "Keeper home" beside Account, like Airbnb's
   * "Switch to hosting". */
  function isKeeper() { return !!(window.ECS && ECS.enabled() && ECS.user) && !!H.store.get('ecs-keeper', false); }
  function keeperArea() { return view === 'page' && isKeeper() && /^\/host(\/(profile|plans|verify|review))?\/?$/.test(location.pathname); }

  function renderHeader() {
    var hdr = $('#site-header');
    var n = activeCount(S);
    var savedN = H.saved.count();
    var kArea = keeperArea();
    hdr.className = 'site-header' + (view === 'home' ? ' is-home' : '') + (view === 'page' || view === 'room' ? ' is-page' : '') + (kArea ? ' is-hz' : '');
    var middle;
    if (kArea) middle = '';
    else if (view === 'home') {
      // Appears once the big search on the home page scrolls out of view.
      middle = HomeView.tabs(homeApi(), 'tabs-hdr') +
        '<button type="button" class="hdr-find" data-find>' + H.icon('search') + '<span>' + H.esc(t('Search a mall, school or area')) + '</span></button>';
    } else if (view === 'page' || view === 'room') {
      middle = '<a class="hdr-find page-find" href="/rooms" data-link>' + H.icon('search') + '<span>' + H.esc(t('Search a mall, school or area')) + '</span></a>';
    } else {
      middle = searchHtml() +
        '<button type="button" class="filter-btn filter-btn-top" data-open-filters aria-label="' + H.esc(t('Filters')) + '">' + H.duo('sliders-horizontal') + (n ? '<b class="count">' + n + '</b>' : '') + '</button>';
    }
    hdr.innerHTML =
      '<div class="hdr">' +
        '<a href="/" class="logo" data-link data-home aria-label="' + H.esc(t('ECStay, home')) + '"><img class="logo-icon" src="/assets/brand/ecstay-mark.svg" width="45" height="30" alt=""><span class="logo-word">ECStay</span></a>' +
        middle +
        '<div class="hdr-actions">' +
          (isKeeper() && !kArea ? '<a class="hdr-link hz-switch" href="/host" data-link>' + H.esc(t('Keeper home')) + '</a>' : '') +
          accountLinks(savedN) +
          langButtons() +
        '</div>' +
      '</div>' +
      (view === 'browse' ? renderChips(n) : '');
    bindHeader();
    if (window.AdminView && AdminView.header) AdminView.header();   // the admin's page finder, only while the admin is open
  }

  function searchHtml() {
    var qVal = S.place ? placeLabel(S) : S.q;
    var mapArea = areaMode(S);
    return '<form class="search" id="search" role="search" autocomplete="off">' +
              '<div class="sf sf-where">' +
                '<label class="sf-label" for="q">' + H.esc(t('Where')) + '</label>' +
                '<div class="sf-input' + (mapArea ? ' is-area' : '') + '">' + H.icon(mapArea ? 'map' : 'search', 'sf-icon') +
                  '<input id="q" name="q" type="text" inputmode="search" enterkeyhint="search" placeholder="' + H.esc(mapArea ? t('Map area') : t('Search a mall, school or area')) + '" value="' + H.esc(qVal) + '" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="q-list">' +
                  '<button type="button" class="sf-clear" aria-label="' + H.esc(t('Clear all')) + '"' + (qVal || mapArea ? '' : ' hidden') + '>' + H.icon('x') + '</button>' +
                '</div>' +
                '<ul id="q-list" class="suggest" role="listbox" hidden></ul>' +
              '</div>' +
              budgetSlider() +
              '<div class="sf sf-select"><label class="sf-label" for="rtype">' + H.esc(t('Room type')) + '</label><select id="rtype">' + typeOptions() + '</select></div>' +
              '<button class="sf-go" type="submit">' + H.icon('search') + '<span>' + H.esc(t('Search')) + '</span></button>' +
            '</form>';
  }

  // icon: a two-tone icon in front of the words (the quick filters under the search); the Filters sheet has none.
  function chip(label, on, attrs, icon) {
    return '<button type="button" class="chip' + (on ? ' on' : '') + '" aria-pressed="' + !!on + '" ' + attrs + '>' + (icon ? H.duo(icon) : '') + '<span>' + H.esc(label) + '</span></button>';
  }
  // The picture for each room type, the same on the home page's kind row (home.js).
  var TYPE_ICON = { Bedspace: 'bunk', 'Shared room': 'users', 'Private room': 'door', Studio: 'couch' };
  // Quick filters in three labelled groups: one room type, who can stay, what the room has.
  function renderChips(n) {
    var group = function (label, chips, cls) { return '<div class="chip-group' + (cls ? ' ' + cls : '') + '" role="group" aria-label="' + H.esc(label) + '">' + chips + '</div>'; };
    var types = chip(t('All rooms'), !S.types.length, 'data-type=""', 'squares-four');
    HAVN_ROOM_TYPES.forEach(function (x) { types += chip(t(x), S.types.length === 1 && S.types[0] === x, 'data-type="' + x + '"', TYPE_ICON[x] || 'bed'); });
    var who = chip(t('Female only'), S.gender === 'female', 'data-gender="female"', 'gender-female') + chip(t('Male only'), S.gender === 'male', 'data-gender="male"', 'gender-male');
    var has = chip(t('Available now'), S.avail, 'data-toggle="avail"', 'calendar-check') +
      chip(t('Own CR'), S.amen.indexOf('own-cr') !== -1, 'data-amen="own-cr"', 'toilet') +
      chip(t('Aircon'), S.amen.indexOf('aircon') !== -1, 'data-amen="aircon"', 'snowflake') +
      chip(t('Wi-Fi'), S.amen.indexOf('wifi') !== -1, 'data-amen="wifi"', 'wifi-high');
    return '<div class="chips-row"><div class="chips">' + group(t('Room type'), types, 'cg-type') + group(t('Who can stay'), who) + group(t('Amenities'), has) + '</div>' +
      '<button type="button" class="filter-btn filter-btn-row" data-open-filters>' + H.duo('sliders-horizontal') + '<span>' + H.esc(t('Filters')) + '</span>' + (n ? '<b class="count">' + n + '</b>' : '') + '</button></div>';
  }

  function bindHeader() {
    var hdr = $('#site-header');
    var form = $('#search', hdr);
    if (form) bindSearch(form);
    bindChips(hdr);
  }

  // On the home page a search opens /rooms; on /rooms it filters in place.
  function commit() {
    if (view === 'home') { mode = 'list'; A.go(urlFor(S)); return; }
    apply(true);
  }

  function bindSearch(form) {
    {
      var input = $('#q', form), list = $('#q-list', form), clear = $('.sf-clear', form);
      var active = -1, items = [];
      var paintActive = function () {
        $$('li', list).forEach(function (li, i) { li.setAttribute('aria-selected', i === active); });
        input.setAttribute('aria-activedescendant', active >= 0 ? 'sg-' + active : '');
      };
      var close = function () { list.hidden = true; input.setAttribute('aria-expanded', 'false'); active = -1; };
      // On a phone the list runs the full width of the screen (no chip peeks out beside it) and ends above the
      // bottom bar, scrolling inside itself, so the last suggestion can always be reached.
      var place = function () {
        list.style.left = list.style.width = list.style.maxHeight = '';
        if (list.hidden || window.matchMedia('(min-width: 640px)').matches) return;
        var par = list.offsetParent || form, vv = window.visualViewport;
        var nav = document.getElementById('bottom-nav'), navH = nav && !nav.hidden ? nav.offsetHeight : 0;
        list.style.left = -par.getBoundingClientRect().left + 'px';
        list.style.width = document.documentElement.clientWidth + 'px';
        var room = (vv ? vv.height + vv.offsetTop : window.innerHeight) - list.getBoundingClientRect().top - navH;
        list.style.maxHeight = Math.max(176, room) + 'px';
      };
      var open = function () {
        items = suggestions(input.value);
        if (!items.length) return close();
        list.innerHTML = items.map(function (it, i) {
          return '<li id="sg-' + i + '" role="option" data-i="' + i + '">' + H.icon(it.icon) + '<span><b>' + H.esc(it.title) + '</b>' + (it.sub ? '<small>' + H.esc(it.sub) + '</small>' : '') + '</span></li>';
        }).join('');
        list.hidden = false; input.setAttribute('aria-expanded', 'true'); active = -1;
        list.scrollTop = 0; place();
      };
      var pick = function (it) {
        close();
        if (it.room) { A.go('/room/' + it.room); return; }
        S.place = it.place; S.q = ''; S.bbox = null;
        commit();
      };
      input.addEventListener('focus', open);
      input.addEventListener('input', function () { clear.hidden = !input.value && !areaMode(S); open(); });
      input.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowDown' && !list.hidden) { e.preventDefault(); active = Math.min(items.length - 1, active + 1); paintActive(); }
        else if (e.key === 'ArrowUp' && !list.hidden) { e.preventDefault(); active = Math.max(0, active - 1); paintActive(); }
        else if (e.key === 'Escape') { close(); }
        else if (e.key === 'Enter' && active >= 0 && items[active]) { e.preventDefault(); pick(items[active]); }
      });
      list.addEventListener('mousedown', function (e) { e.preventDefault(); });
      list.addEventListener('click', function (e) {
        var li = e.target.closest('li'); if (li) pick(items[+li.getAttribute('data-i')]);
      });
      input.addEventListener('blur', function () { setTimeout(close, 120); });
      clear.addEventListener('click', function () {
        S.place = ''; S.q = ''; S.bbox = null;
        if (view === 'home') { input.value = ''; clear.hidden = true; input.focus(); return; }
        apply(true); $('#q').focus();
      });
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var v = input.value.trim();
        var sug = suggestions(v);
        if (v && sug.length && !sug[0].room && sug[0].exact) { pick(sug[0]); return; }
        if (S.place && v === placeLabel(S)) { close(); commit(); return; }
        S.place = ''; S.q = v; if (v) S.bbox = null; close(); input.blur(); commit();
      });
      var bud = $('#budget', form), budOut = $('#budget-out', form);
      bud.addEventListener('input', function () {
        var v = +bud.value;
        budOut.textContent = budgetText(0, v >= PRICE_MAX ? 0 : v);
        bud.style.setProperty('--p', ((v - BUDGET_MIN) / (PRICE_MAX - BUDGET_MIN) * 100) + '%');
        bud.setAttribute('aria-valuetext', budOut.textContent);
      });
      bud.addEventListener('change', function () {
        var v = +bud.value;
        S.min = 0; S.max = v >= PRICE_MAX ? 0 : v; if (view !== 'home') apply(true);
      });
      $('#rtype', form).addEventListener('change', function (e) {
        var v = e.target.value; if (v === 'multi') return;
        S.types = v ? [v] : []; if (view !== 'home') apply(true);
      });
    }
  }

  function bindChips(hdr) {
    $$('.chip', hdr).forEach(function (b) {
      b.addEventListener('click', function () {
        if (b.hasAttribute('data-type')) {
          var x = b.getAttribute('data-type');
          // One room type at a time; tapping the chosen one again goes back to all rooms.
          S.types = !x || (S.types.length === 1 && S.types[0] === x) ? [] : [x];
        } else if (b.hasAttribute('data-toggle')) {
          S.avail = !S.avail;
        } else if (b.hasAttribute('data-gender')) {
          var g = b.getAttribute('data-gender'); S.gender = S.gender === g ? '' : g;
        } else if (b.hasAttribute('data-amen')) {
          var a = b.getAttribute('data-amen'), i = S.amen.indexOf(a);
          if (i === -1) {
            S.amen.push(a);
            // a room has its own CR or a shared one, never both
            var other = a === 'own-cr' ? 'shared-cr' : a === 'shared-cr' ? 'own-cr' : '';
            if (other && S.amen.indexOf(other) !== -1) S.amen.splice(S.amen.indexOf(other), 1);
          } else S.amen.splice(i, 1);
        }
        apply(true);
      });
    });
    var chipsEl = $('.chips', hdr);
    if (chipsEl) {
      var on = $('.chip.on:not([data-type=""])', chipsEl);
      if (on && on.offsetLeft > chipsEl.clientWidth - 60) chipsEl.scrollLeft = on.offsetLeft - 16;
      // The row scrolls sideways on a phone: its edge fades where more chips wait, so it never just stops mid-word.
      var fade = function () {
        chipsEl.classList.toggle('more-l', chipsEl.scrollLeft > 4);
        chipsEl.classList.toggle('more-r', chipsEl.scrollLeft + chipsEl.clientWidth < chipsEl.scrollWidth - 4);
      };
      chipsEl.addEventListener('scroll', fade, { passive: true });
      if (window.ResizeObserver) new ResizeObserver(fade).observe(chipsEl);
      fade();
    }
  }

  function suggestions(v) {
    var q = (v || '').trim().toLowerCase();
    var out = [];
    // Schools and everyday places (malls, hospitals, offices); with nothing typed, a mix of both.
    var places = HAVN_SCHOOLS.concat(HAVN_LANDMARKS);
    if (!q) places = HAVN_LANDMARKS.slice(0, 5).concat(HAVN_SCHOOLS.slice(0, 5));
    places.forEach(function (s) {
      var hit = !q || s.short.toLowerCase().indexOf(q) === 0 || s.name.toLowerCase().indexOf(q) !== -1;
      if (hit) out.push({ icon: s.kind ? HavnMap.placeIcon(s.kind) : 'cap', title: s.short, sub: s.name, place: 'school:' + s.id, exact: q && (s.short.toLowerCase() === q || s.name.toLowerCase() === q || out.length === 0) });
    });
    HAVN_AREAS.forEach(function (a) {
      if (!q || a.toLowerCase().indexOf(q) === 0) out.push({ icon: 'pin', title: a, sub: 'Davao City', place: 'area:' + a, exact: q && (a.toLowerCase() === q || out.length === 0) });
    });
    if (q.length >= 2) {
      HAVN_LISTINGS.forEach(function (l) {
        if (l.name.toLowerCase().indexOf(q) !== -1) out.push({ icon: 'home', title: l.name, sub: t(l.type) + ' · ' + H.priceText(l), room: l.id });
      });
    }
    return out.slice(0, q ? 8 : 12);
  }

  /* ---------------- Bottom nav (phones/tablets) ---------------- */
  /* One bar at the bottom of a phone, and "Home" never means two places:
   *  - renters and visitors: Home (the public home page), Rooms, Map, Saved. A renter keeps it on their account page.
   *  - a Keeper on the public pages: the same bar, but its first item is "Keeper home" (their way back, from any
   *    page; the logo still opens the public home page).
   * Hidden where a page has its own bar or its own way back: a room page, the listing editor, the inbox, sign-in, and
   * the Keeper home with the pages opened from it (your details, plans, the ID check, Keeper standards and Help opened
   * from there), which lead back to it from the top (Carl, 10 Dec 2026, "go with B": no menu bar on the Keeper side). */
  var navPillAt = null;
  function renderNav() {
    var nav = $('#bottom-nav');
    var savedN = H.saved.count();
    var path = location.pathname, page = view === 'page';
    var tab = view === 'home' ? 'home' : view === 'browse' ? (S.saved ? 'saved' : mode) : '';
    var keeper = !!(window.ECS && ECS.enabled() && ECS.user) && !!H.store.get('ecs-keeper', false);
    var keeperPage = keeper && page && (/^\/host\/(profile|plans|verify|review)\/?$/.test(path) || (PAGE_PATHS.test(path) && /[?&]from=keeper/.test(location.search)));
    nav.hidden = view === 'room' || keeperPage || (page && (/^\/(signin|messages|still-free\/|photos\/)/.test(path) || /^\/host\/(new|edit)/.test(path) || (keeper && /^\/host\/?$/.test(path)) || path === A.desk() || document.body.classList.contains('is-auth')));
    var ni = function (icon) { return H.icon(icon); };   // each icon moves when tapped (motion.js)
    var link = function (href, icon, label, on) { return '<a href="' + href + '" data-link' + (on ? ' aria-current="page"' : '') + '>' + ni(icon) + '<span>' + H.esc(t(label)) + '</span></a>'; };
    nav.innerHTML =
      (keeper ? link('/host', 'home', 'Keeper home') : '<button type="button" data-tab="home" aria-pressed="' + (tab === 'home') + '">' + ni('home') + '<span>' + H.esc(t('Home')) + '</span></button>') +
      '<button type="button" data-tab="list" aria-pressed="' + (tab === 'list') + '">' + H.icon('list') + '<span>' + H.esc(t('Rooms')) + '</span></button>' +
      '<button type="button" data-tab="map" aria-pressed="' + (tab === 'map') + '">' + ni('map') + '<span>' + H.esc(t('Map')) + '</span></button>' +
      (page ? link('/rooms?saved=1', 'heart', 'Saved').replace('</a>', (savedN ? '<b class="count">' + savedN + '</b>' : '') + '</a>') :
        '<button type="button" data-tab="saved" aria-pressed="' + (tab === 'saved') + '">' + ni('heart') + '<span>' + H.esc(t('Saved')) + '</span>' + (savedN ? '<b class="count">' + savedN + '</b>' : '') + '</button>');
    nav.classList.remove('three');
    nav.classList.toggle('is-keeper', keeperPage);
    // The green bubble behind the open tab stretches from the last one (an inchworm: Motion.stretch).
    var items = Array.prototype.slice.call(nav.children), on = -1;
    items.forEach(function (c, i) { if (c.getAttribute('aria-pressed') === 'true' || c.getAttribute('aria-current') === 'page') on = i; });
    var pill = document.createElement('span'); pill.className = 'nav-pill'; pill.setAttribute('aria-hidden', 'true'); pill.innerHTML = '<i></i>';
    nav.insertBefore(pill, nav.firstChild);
    if (on < 0) pill.hidden = true;
    else requestAnimationFrame(function () {
      var w = pill.clientWidth, pi = pill.firstChild; if (!w) return;
      var to = window.Motion && Motion.cell ? Motion.cell(on, items.length, w, 58) : null; if (!to) return;
      pi._at = navPillAt && navPillAt.w === w ? navPillAt.at : null;
      if (Motion.stretch) Motion.stretch(pi, to, 17); else pi.style.clipPath = 'inset(0 ' + to[1] + 'px 0 ' + to[0] + 'px round 17px)';
      navPillAt = { w: w, at: to };
    });
    // From a page (Help, Keeper standards, an account page) Rooms, Map and Saved open the rooms list. The bar's own
    // click handler only switches a list that is already open, so on a page Rooms and Map did nothing and Saved
    // threw an error: here Rooms and Map go to the list after that handler has set list or map, and Saved is a link.
    nav.onclick = page ? function (e) {
      var b = e.target.closest('button[data-tab]'), to = b && b.getAttribute('data-tab');
      if (to === 'list' || to === 'map') A.go('/rooms');
      else if (e.target.closest('a[href="/rooms?saved=1"]')) mode = 'list';
    } : null;
  }

  $('#bottom-nav').addEventListener('click', function (e) {
    var b = e.target.closest('[data-tab]'); if (!b) return;
    var tab = b.getAttribute('data-tab');
    if (tab === 'home') { if (view !== 'home') A.go('/'); else window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    if (view === 'home') {
      mode = tab === 'map' ? 'map' : 'list';
      A.go(tab === 'saved' ? '/rooms?saved=1' : '/rooms');
      return;
    }
    if (tab === 'saved') { S.saved = !S.saved || mode === 'map' ? true : false; S.bbox = null; setMode('list'); apply(false); window.scrollTo(0, 0); return; }
    if (S.saved) { S.saved = false; apply(false); }
    setMode(tab);
  });

  /* The account menu (a disclosure: the button shows or hides the list). Closes on Escape, a click outside or a choice. */
  function acctClose(focus) {
    var m = $('#acct-menu'), b = $('[data-acct]');
    if (!m || m.hidden) return;
    m.hidden = true; if (b) { b.setAttribute('aria-expanded', 'false'); if (focus) b.focus(); }
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-acct]');
    if (b) { var m = $('#acct-menu'), open = m.hidden; m.hidden = !open; b.setAttribute('aria-expanded', String(open)); return; }
    if (!e.target.closest('#acct-menu') || e.target.closest('a')) acctClose(false);
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') acctClose(true); });
  // Log out, from the menu or any account page.
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-signout]');
    if (!b || !window.ECS) return;
    e.preventDefault(); acctClose(false); b.disabled = true;
    ECS.signOut().then(function () { H.toast(t('You are logged out.')); A.go('/'); })
      .catch(function () { b.disabled = false; H.toast(t('Something went wrong. Please try again.')); });
  });

  function setMode(m) {
    mode = m;
    var b = $('.browse');
    if (b) { b.classList.toggle('mode-map', m === 'map'); b.classList.toggle('mode-list', m !== 'map'); }
    document.body.classList.toggle('map-open', m === 'map' && !desktop.matches);
    renderNav();
    if (m === 'map') { window.scrollTo(0, 0); ensureMap(); if (bmap) setTimeout(function () { bmap.resize(); refitMap(); }, 30); }
    else if (bmap) bmap.close();
  }

  // Back to the map area the person chose, or else fit the rooms.
  function refitMap() {
    if (!bmap) return;
    if (boxOn(S)) bmap.fitBox(S.bbox); else bmap.fit();
  }

  /* ---------------- Browse view ---------------- */
  function sampleNote() {
    var any = HAVN_LISTINGS.some(function (l) { return l.sample; });
    if (!any) return '';
    return '<p class="sample-note">' + H.icon('info') + '<span>' + H.esc(t('Sample listings: these rooms and photos are examples while real boarding houses are being added.')) + '</span></p>';
  }

  A.cardHtml = function (l, eager, opts) {
    opts = opts || {};
    var saved = H.saved.has(l.id);
    var href = '/room/' + l.id;
    var school = opts.school || (placeSchool(S) && placeSchool(S).id);
    if (opts.single) {
      var img = '<img src="' + H.photo(l.photos[0], 640) + '" width="640" height="480" alt="" loading="lazy" decoding="async">';
      return cardShell(l, saved, href, school, '<a class="slides" href="' + href + '" data-link tabindex="-1" aria-hidden="true">' + img + '</a>', '', opts.featured);
    }
    var imgs = l.photos.map(function (p, k) {
      return '<img src="' + H.photo(p, 640) + '" srcset="' + H.photo(p, 640) + ' 640w, ' + H.photo(p, 1200) + ' 1200w" sizes="(min-width: 2560px) 400px, (min-width: 1360px) calc(16.7vw - 27px), (min-width: 1024px) calc(25vw - 34px), (min-width: 680px) calc(33.3vw - 27px), (min-width: 640px) calc(50vw - 34px), 94vw" width="640" height="480" alt="" ' +
        (eager && k === 0 ? 'fetchpriority="high"' : 'loading="lazy"') + ' decoding="async">';
    }).join('');
    return cardShell(l, saved, href, school,
      '<a class="slides" href="' + href + '" data-link tabindex="-1" aria-hidden="true">' + imgs + '</a>' +
      '<button type="button" class="slide-btn prev" data-step="-1" tabindex="-1" aria-label="' + H.esc(t('Previous photo')) + '">' + H.icon('chev-left') + '</button>' +
      '<button type="button" class="slide-btn next" data-step="1" tabindex="-1" aria-label="' + H.esc(t('Next photo')) + '">' + H.icon('chev-right') + '</button>' +
      '<div class="dots" aria-hidden="true">' + l.photos.map(function () { return '<i></i>'; }).join('') + '</div>', ' data-slides', opts.featured);
  };

  var STAR_ICON = '<svg class="star" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.6l2.8 6 6.6.8-4.9 4.5 1.3 6.5L12 17.2 6.2 20.4l1.3-6.5L2.6 9.4l6.6-.8z"/></svg>';
  var VER_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6z"/><path d="m9 12 2.2 2.2L15 10"/></svg>';
  A.verIcon = VER_ICON;   // the home page's room rows show the same mark
  /* The Verified Keeper mark: a Verified or Premium plan, and a Keeper whose ID check passed (the database gives
   * checked_at, the day it passed). Sample rooms show it without a check: they are examples, marked Sample. */
  A.markOn = function (l) { return !!l && (l.plan === 'verified' || l.plan === 'premium') && (!!l.checkedAt || !!l.sample); };
  /* What a room is and where, in a few words: "Bedspace in Matina". A house with several room types: "Rooms in Matina". */
  function roomKinds(l) {
    var seen = {}, out = [];
    (l.rooms && l.rooms.length ? l.rooms : [{ type: l.type }]).forEach(function (r) { if (r.type && !seen[r.type]) { seen[r.type] = 1; out.push(r.type); } });
    return out.length ? out : [l.type];
  }
  A.cardTitle = function (l) {
    var kinds = roomKinds(l), area = (l.area || '').trim();
    if (kinds.length > 1) return area ? t('Rooms in {area}', { area: area }) : l.name;
    return area ? t('{type} in {area}', { type: t(kinds[0]), area: area }) : t(kinds[0]);
  };
  /* The room card (Carl, 2 Dec: "adding icons as identification instead of long phrases", and the spacing "hurts my
     eye"). Every card has the same rows in the same order, each one line, so cards side by side line up:
       the photo (status, heart, Sample) / the title, with the Verified Keeper seal / the house name /
       the walk, short ("6 min · AdDU") / a row of icons: who can stay, the CR, the room types when there are
       several, the ECStay check / the price / the money to move in.
     An icon keeps its words for screen readers and as a tooltip, so nothing is lost, only shown smaller. */
  var GENDER_ICON = { female: 'gender-female', male: 'gender-male' };
  function walkShort(l, schoolId) {
    var d = schoolId ? H.walkInfo(l, H.school(schoolId)) : H.schoolsByWalk(l)[0];   // along the streets where saved
    if (!schoolId && l.landmark && d.km > 3) return l.landmark;
    return d.min <= 25 ? t('{n} min · {school}', { n: d.min, school: d.school.short }) : t('{km} km · {school}', { km: d.km.toFixed(1), school: d.school.short });
  }
  A.walkShort = walkShort;   // the home page's featured cards say the walk the same short way
  // One fact: its icon, the words shown (if any) and the full words (read out, and the tooltip).
  function fact(icons, words, shown, cls) {
    return '<li' + (cls ? ' class="' + cls + '"' : '') + ' title="' + H.esc(words) + '">' + icons +
      (shown === words ? '<span>' + H.esc(shown) + '</span>' : (shown ? '<span aria-hidden="true">' + H.esc(shown) + '</span>' : '') + '<span class="x-sr">' + H.esc(words) + '</span>') + '</li>';
  }
  /* The CR in a few words and in full: [shown, words] ("6 per CR", "6 people share one CR"). The home page's
     featured cards say it the same way. */
  A.crBits = function (l) {
    var rs = (l.rooms || []).filter(function (r) { return r.cr; }), sh = rs.filter(function (r) { return r.cr === 'shared'; });
    var ns = sh.map(function (r) { return +r.per_cr || 0; }).filter(function (n) { return n >= 2; });
    if (rs.length && !sh.length) return [t('Own CR'), t('Own CR')];
    if (!ns.length) { var b = l.bath === 'own' ? t('Own CR') : t('Shared CR'); return [b, b]; }
    var hi = Math.max.apply(null, ns), lo = Math.min.apply(null, ns);
    var words = sh.length < rs.length ? t('Own CR in some rooms; in the others up to {n} people share one CR', { n: hi })
      : lo < hi ? t('Up to {n} people share one CR', { n: hi }) : t('{n} people share one CR', { n: hi });
    return [t('{n} per CR', { n: hi }), words];
  };
  /* What the card adds from the Keeper's answers (concept round, 4 Dec), each only when answered:
     the CR as how many share one ("6 per CR"), the curfew ("10 PM"), what the bills add to the price, the rating. */
  function crFact(l) { var c = A.crBits(l); return fact(H.duo('toilet'), c[1], c[0], 'cf-cr'); }
  function curfewFact(l) {
    var h = parseInt((l.house || {}).curfew, 10); if (isNaN(h)) return '';
    var ap = h % 24 < 12 ? 'AM' : 'PM', hh = h % 12 || 12;
    return fact(H.duo('moon-stars'), t('Curfew: the gate closes at {time}', { time: hh + ':00 ' + ap }), hh + ' ' + ap, 'cf-cur');
  }
  var CARD_BILL = {
    in: ['Bills included', 'Electricity and water are included in the rent'],
    meter: ['+ own meter', 'Plus electricity on its own meter: you pay what you use'],
    shared: ['+ shared bills', 'Plus electricity, split by the tenants'],
  };
  function billBit(l) {
    var b = l.billsRaw || {}, k = b.electric === 'included' && b.water === 'included' ? 'in' : b.electric === 'meter' ? 'meter' : b.electric === 'shared' ? 'shared' : '';
    if (!k) return '';
    return '<span class="card-bill cb-' + k + '" title="' + H.esc(t(CARD_BILL[k][1])) + '"><span aria-hidden="true">' + H.esc(t(CARD_BILL[k][0])) + '</span><span class="x-sr">' + H.esc(t(CARD_BILL[k][1])) + '</span></span>';
  }
  function rateBit(l) {
    var r = l.ratings; if (!r || r.overall == null) return '';
    var words = t('{avg} out of 5 from {n} tenants', { avg: Number(r.overall).toFixed(1), n: r.n });
    return '<span class="card-rate" title="' + H.esc(words) + '">' + H.duo('star') + '<b aria-hidden="true">' + Number(r.overall).toFixed(1) + '</b><span class="x-sr">' + H.esc(words) + '</span></span>';
  }
  /* The room card, the Airbnb way (Carl, 10 Dec 2026): the photo with the heart and at most the tags a renter acts
     on (Sample, who can stay, Fully booked or slots left; in the Featured row, a Featured tag, so a paid spot says
     it is one), then three short lines: what and where (with the Verified
     Keeper seal and the rating), the house name with the walk, the price a month. The CR, the curfew and the bills are
     on the room page; the card no longer carries a row of icons. */
  function cardShell(l, saved, href, school, media, slidesAttr, featured) {
    var title = A.cardTitle(l), verified = A.markOn(l);
    var overBy = featured && S.max && l.price > S.max ? l.price - S.max : 0;
    var walkFull = H.nearText(l, school), rate = rateBit(l);
    var tags = (featured ? '<span class="ct ct-feat">' + H.duo('star') + H.esc(t('Featured')) + '</span>' : '') +
      (l.sample ? '<span class="ct ct-sample">' + H.esc(t('Sample')) + '</span>' : '') +
      (l.gender === 'female' || l.gender === 'male' ? '<span class="ct">' + H.esc(H.genderLabel(l.gender)) + '</span>' : '') +
      (l.status === 'full' || l.status === 'few' ? '<span class="ct ct-' + l.status + '">' + H.esc(H.statusLabel(l)) + '</span>' : '');
    return '<article class="card c2' + (l.status === 'full' ? ' is-full' : '') + '" data-id="' + l.id + '">' +
      '<div class="card-media"' + slidesAttr + '>' + media +
        (featured && l.photos && l.photos.length>1 ? '<button class="browse-tour" data-tour="'+H.esc(l.id)+'">&#9654; &nbsp;'+H.esc(t('Photo tour'))+'</button>' : '') +
        (tags ? '<span class="c2-tags">' + tags + '</span>' : '') +
        '<button type="button" class="heart" data-save="' + l.id + '" aria-pressed="' + saved + '" aria-label="' + H.esc(saved ? t('Remove from saved') : t('Save this room')) + '">' + H.duo('heart') + '</button>' +
      '</div>' +
      '<a class="card-body" href="' + href + '" data-link>' +
        '<h2 class="card-title"><span>' + H.esc(title) + '</span>' +
          (verified ? '<span class="card-seal" title="' + H.esc(t('Verified Keeper')) + '">' + H.duo('seal-check') + '<span class="x-sr">' + H.esc(t('Verified Keeper')) + '</span></span>' : '') + rate + '</h2>' +
        /* Each fact on its own row, and the house-name row is there even when empty, so the walk and the price sit
           at the same height on every card in a row (Carl, 18 Dec 2026: "It should have their own div"). */
        (title !== l.name ? '<div class="c2-name">' + H.esc(l.name) + '</div>' : '<div class="c2-name" aria-hidden="true">&nbsp;</div>') +
        '<div class="c2-near"><span class="c2-walk" title="' + H.esc(walkFull) + '"><span aria-hidden="true">' + H.esc(walkShort(l, school)) + '</span><span class="x-sr">' + H.esc(walkFull) + '</span></span></div>' +
        '<div class="card-price"><b>' + H.priceText(l) + '</b> ' + H.esc(t('a month')) + '</div>' +
        (l.deposit!=null && l.advance!=null ? '<div class="cost-line">'+H.esc(t('Move-in estimate'))+' &middot; '+H.esc(moveCost(l))+'</div>' : '') +
        (overBy ? '<div class="card-over">' + H.esc(t('{amt} over your budget', { amt: H.peso(overBy) })) + '</div>' : '') +
      '</a>' +
    '</article>';
  }

  /* The card a price pin opens: what and where, the walk, the price, and whether a bed is free. The price and the
     status are two pieces that wrap whole ("Available now" never breaks in two); a sample room says so here too. */
  function miniHtml(l) {
    return '<a class="mini" href="/room/' + l.id + '" data-link>' +
      '<img src="' + H.photo(l.photos[0], 640) + '" width="640" height="480" alt="">' +
      '<span class="mini-b"><span class="mini-t"><b>' + H.esc(A.cardTitle(l)) + '</b>' + (l.sample ? '<span class="tag">' + H.esc(t('Sample')) + '</span>' : '') + '</span>' +
      '<span>' + H.esc(H.nearText(l, placeSchool(S) && placeSchool(S).id)) + '</span>' +
      '<span class="mini-p"><span><strong>' + H.priceText(l) + '</strong> ' + H.esc(t('/ month')) + '</span><em class="st-' + l.status + '">' + H.esc(H.statusLabel(l)) + '</em></span></span></a>';
  }

  /* Canonical link and robots rule: the same as api/page.js sends, so Google reads one answer before and after the
     app runs. A place, an area or one room type is its own page; budget, filters and sort are views of it. */
  A.canon = function (path, noindex) {
    var c = document.querySelector('link[rel="canonical"]'); if (c) c.setAttribute('href', HAVN_CONFIG.siteUrl + path);
    var r = document.querySelector('meta[name="robots"]');
    if (noindex && !r) { r = document.createElement('meta'); r.name = 'robots'; document.head.appendChild(r); }
    if (r) r.setAttribute('content', noindex ? 'noindex, follow' : 'index, follow');
  };
  function browseMeta() {
    var sc = placeSchool(S), ar = placeArea(S), path = '/rooms';
    if (ar) path += '?area=' + encodeURIComponent(ar);
    else if (sc) path += '?near=' + sc.id;
    else if (S.types.length === 1) path += '?type=' + encodeURIComponent(S.types[0]);
    else if (budgetPage(S)) path += '?max=' + S.max;
    A.canon(path, S.saved || !!S.bbox || !!S.q);
  }

  /* Budgets people search for ("room for rent davao 3k"): their own pages. */
  function budgetPage(s) { return !s.min && (s.max === 3000 || s.max === 5000); }
  /* "Boarding houses near AdDU (Ateneo de Davao University)": the short name and the full name, as people search
     both; a Davao City at the end when it fits. Same rule as api/page.js. */
  function placeTitle(sc) {
    var nm = sc.name.replace(/\s*\([a-z][^)]*\)/g, '');
    var label = nm.indexOf(sc.short) !== -1 ? nm : sc.short + ' (' + nm.replace(/\s*\([^)]*\)/g, '') + ')';
    var key = sc.kind ? 'Rooms for rent near {place}' : 'Boarding houses near {place}';
    var en = (sc.kind ? 'Rooms for rent near ' : 'Boarding houses near ') + label;
    if (en.length + 13 <= 62 && !/Davao City/.test(label)) return t(key + ', Davao City', { place: label });
    if (en.length <= 62) return t(key, { place: label });
    return t(key + ', Davao City', { place: sc.short });
  }

  /* The browser tab and search result title: the words people search for (the same as api/page.js sends first). */
  function docTitle(list) {
    if (S.saved) return t('Saved');
    if (areaMode(S)) return title(list);
    var sc = placeSchool(S), ar = placeArea(S);
    if (sc) return placeTitle(sc);
    if (ar) return t('Rooms for rent in {area}, Davao City', { area: ar });
    if (S.types.length === 1) return t('{type} for rent in Davao City', { type: t(S.types[0]) });
    if (budgetPage(S)) return t('Rooms for rent in Davao City under {p} a month', { p: H.peso(S.max) });
    return t('Rooms for rent in Davao City: boarding houses and bedspaces');
  }

  function title(list) {
    var n = list.length;
    if (S.saved) return !n ? t('Saved rooms') : n === 1 ? t('1 saved room') : t('{n} saved rooms', { n: n });
    if (areaMode(S)) return n === 1 ? t('1 room in this map area') : t('{n} rooms in this map area', { n: n });
    var place = placeLabel(S);
    if (place) return n === 1 ? t('1 room near {place}', { place: place }) : t('{n} rooms near {place}', { n: n, place: place });
    return n === 1 ? t('1 room in Davao City') : t('{n} rooms in Davao City', { n: n });
  }

  // The empty states are plain words and one action: the house-and-magnifier drawing is gone (it was decoration).
  // Since the redesign each one starts with one small two-tone icon that says which kind of empty it is.
  var EMPTY_ART = '';
  function emptyIcon(name) { return '<span class="rx-ei" aria-hidden="true">' + H.duo(name) + '</span>'; }

  /* Nothing matches. Each filter that is on, with how many rooms come back if only that one is taken off, so the
     person knows what to loosen. near: the rooms that miss by one filter (shown under the note, with their pins). */
  function loosen() {
    var F = [], add = function (label, drop) { var s = clone(S); drop(s); F.push({ label: label, drop: drop, list: results(s, true) }); };
    if (S.place) add(placeLabel(S), function (s) { s.place = ''; });
    if (S.q) add(S.q, function (s) { s.q = ''; });
    if (S.min || S.max) add(budgetText(S.min, S.max), function (s) { s.min = 0; s.max = 0; });
    if (S.types.length) add(S.types.map(function (x) { return t(x); }).join(', '), function (s) { s.types = []; });
    if (S.gender) add(H.genderLabel(S.gender), function (s) { s.gender = ''; });
    S.amen.forEach(function (a) { add(t(HAVN_AMENITIES[a].label), function (s) { s.amen = s.amen.filter(function (x) { return x !== a; }); }); });
    S.house.forEach(function (k) { add(t(HOUSE[k][0]), function (s) { s.house = s.house.filter(function (x) { return x !== k; }); }); });
    if (S.avail) add(t('Available now'), function (s) { s.avail = false; });
    var seen = {}, near = [];
    F.forEach(function (f) { f.list.forEach(function (l) { if (!seen[l.id]) { seen[l.id] = 1; near.push(l); } }); });
    near.sort(function (a, b) { return (a.status === 'full' ? 1 : 0) - (b.status === 'full' ? 1 : 0); });
    return { filters: F, near: near };
  }
  // What the map shows: every match, wherever the map is. With no match at all, the rooms offered instead.
  var altRooms = [];
  function mapRooms() { var all = results(S, true); return all.length ? all : altRooms; }

  // Re-use the cards already on screen, so moving the map never reloads photos that stay.
  function updateGrid(box, list) {
    var ctx = (placeSchool(S) && placeSchool(S).id) || '';
    var grid = box.firstElementChild;
    if (!grid || !grid.hasAttribute('data-main') || grid.getAttribute('data-ctx') !== ctx) {
      box.innerHTML = '<div class="grid" data-main data-ctx="' + ctx + '">' + list.map(function (l, i) { return A.cardHtml(l, i < 4); }).join('') + '</div>';
      return;
    }
    var old = {}, tmp = document.createElement('div'), fresh = 0;
    $$('.card', grid).forEach(function (c) { old[c.getAttribute('data-id')] = c; });
    list.forEach(function (l, i) {
      var c = old[l.id];
      if (c) delete old[l.id];
      else {
        tmp.innerHTML = A.cardHtml(l, false); c = tmp.firstElementChild;
        // A room that comes in after a filter change rises in, a few at a time (the first screen only), so the
        // person sees what the filter changed. Rooms already on screen stay still.
        if (fresh < 9) { c.classList.add('rx-in'); c.style.setProperty('--cd', (fresh * 40) + 'ms'); fresh++; }
      }
      if (grid.children[i] !== c) grid.insertBefore(c, grid.children[i] || null);
    });
    Object.keys(old).forEach(function (k) { old[k].remove(); });
  }

  /* The line on the phone map: how many rooms the list holds now (the list's own title), so the person sees the
     count change as they move the map. It is a label, not a button: the Rooms tab already opens the list. */
  function mapCountText(list) {
    if (list.length) return title(list);
    return boxOn(S) ? t('No rooms in this area') : t('No boarding houses match your filters');
  }

  /* refit: false keeps the map where it is (the person is moving it). */
  function moveCost(l) {
    if (l.advance == null || l.deposit == null) return t('Ask the Keeper');
    return H.peso(H.priceRange(l).lo * (Number(l.advance) + Number(l.deposit)));
  }
  function comparison(list) {
    var esc = H.esc;
    var lines = [
      ['Rent',function(l){return H.priceText(l);}],
      ['Move-in estimate',moveCost],
      ['Room type',function(l){return roomKinds(l).map(function(k){return t(k);}).join(', ');}],
      ['Bathroom',function(l){return t(l.bath==='own'?'Own CR':'Shared CR');}],
      ['Location',function(l){return H.nearText(l,null,true);}],
      ['Availability',function(l){return H.statusLabel(l);}]
    ];
    var prices = list.map(function(l){ return H.priceRange(l).lo; });
    var low = Math.min.apply(null, prices);
    var showLow = low > 0 && low < Math.max.apply(null, prices);
    return '<details class="compare"><summary>'+esc(t('Compare saved rooms'))+' ('+list.length+')</summary>'+
      '<p>'+esc(t('Estimates use the lowest rent to calculate advance and deposit. Confirm all costs with the Keeper.'))+'</p>'+
      '<div tabindex="0"><table><thead><tr><th scope="col">'+esc(t('Room'))+'</th>'+
      list.map(function(l){return '<th scope="col"><a data-link href="/room/'+esc(l.id)+'">'+
        (l.photos && l.photos.length ? '<img class="comparison-photo" alt="" loading="lazy" src="'+esc(H.photo(l.photos[0],640))+'">' : '')+
        esc(l.name)+' &#8599;</a></th>';}).join('')+
      '</tr></thead><tbody>'+lines.map(function(row){
        return '<tr><th scope="row">'+esc(t(row[0]))+'</th>'+list.map(function(l,i){
          var best = row[0] === 'Rent' && showLow && prices[i] === low;
          return '<td>'+esc(row[1](l))+(best ? '<small class="rent-low">'+esc(t('Lowest starting rent'))+'</small>' : '')+'</td>';
        }).join('')+'</tr>';
      }).join('')+'</tbody></table></div></details>';
  }
  function renderResults(refit) {
    var list = results(S);
    var box = $('#results-body');
    var bw = $('.browse'), wasSaved = bw && bw.classList.contains('is-saved');
    if (bw) { bw.classList.toggle('is-saved', !!S.saved); bw.classList.toggle('is-none', !list.length); }
    altRooms = [];
    document.body.classList.toggle('saved-view', view === 'browse' && !!S.saved);
    if (bw && wasSaved !== !!S.saved) setTimeout(function () { window.dispatchEvent(new Event('resize')); }, 0); // the map gets its space back
    // Featured rooms sit above the list and the map. The Premium rooms stay in the list too (first, by plan), so the
    // count in the title is the count of cards under it.
    var feat = featuredFor(S), fbox = $('#featured');
    if (fbox && window.Featured) Featured.mount(fbox, feat.list, { results: true, sub: featuredSub(S, feat), place: placeSchool(S), close: feat.close, max: S.max && S.max < PRICE_MAX ? S.max : 0, type: S.types.length === 1 ? S.types[0] : '', near: NEAR_MIN });
    var rest = list;
    // Saved, with rooms in it: Kapi naps on "rooms" (Carl 17 Dec 2026: Kapi in 3D on the words). Empty Saved has its own Kapi.
    var compare = $('#compare-slot');
    if(compare) compare.innerHTML = S.saved && list.length>1 ? comparison(list) : '';
    var rTitle = title(list), rEl = $('#results-title');
    if (S.saved && list.length && window.Kapi3 && Kapi3.word) rEl.innerHTML = Kapi3.word(rTitle, rTitle.split(' ').pop(), 'nap', { h: 1.45, at: .5, lines: ['Your saved rooms stay in this browser.', 'Zzz…'] });
    else rEl.textContent = rTitle;
    document.title = docTitle(list) + ' · ECStay';
    var slot = $('#sample-slot'); if (slot) slot.innerHTML = sampleNote(); // samples can arrive from the database after the page is drawn
    browseMeta();
    var sortSel = $('#sort');
    if (sortSel) sortSel.value = S.sort;
    if (!list.length) {
      var waiting = window.ECS && !ECS.listingsLoaded && !HAVN_LISTINGS.length;
      if (waiting && (!S.saved || H.saved.count())) {
        if (!S.saved) $('#results-title').textContent = t('Rooms in Davao City');
        box.innerHTML = H.loadingRows(6);   // two rows of three on a computer (three rows of two on a small laptop)
      } else if (S.saved) {
        // Saved has its own words. No account is needed: saved rooms are kept in this browser.
        box.innerHTML =
          '<div class="empty empty-saved">' + (window.Kapi3 ? '<span class="rx-art rx-k3" aria-hidden="true"><span class="k3-box" data-k3-tap data-k3-lines="' + H.esc(['Tap a heart on a room and it lands in my print.', 'Saving rooms needs no account.'].join('|')) + '">' + Kapi3.bubble(t('Tap a heart on a room and it lands in my print.')) + '<span class="k3-hop">' + Kapi3.hold('/assets/kapi/print-heart.svg') + '</span></span></span>'
            : window.Scene && Scene.kapiPose ? '<span class="rx-art" aria-hidden="true">' + Scene.kapiPose('bath') + '</span>' : emptyIcon('heart')) + '<h2>' + H.esc(t('No saved rooms yet')) + '</h2><p>' + H.icon('heart') + '<span>' + H.esc(t('Tap the heart on any room to keep it here.')) + '</span></p>' +
            '<a class="btn btn-primary" href="/rooms" data-link>' + H.esc(t('Browse rooms')) + '</a></div>';
      } else if (boxOn(S) && results(S, true).length) {
        var c = boxCenter(S.bbox);
        var near = results(S, true).sort(function (a, b) { return H.km(a, c) - H.km(b, c); }).slice(0, 3);
        box.innerHTML = '<div class="empty">' + emptyIcon('map-trifold') + '<h2>' + H.esc(t('No rooms in this part of the map')) + '</h2>' +
          '<p>' + H.esc(t('Zoom out or move the map to see more rooms.')) + '</p>' +
          '<button type="button" class="btn btn-primary" data-clear-map>' + H.esc(t('Show all rooms')) + '</button></div>' +
          '<h2 class="sub-head">' + H.esc(t('Nearest rooms')) + '</h2>' +
          '<div class="grid">' + near.map(function (l) { return A.cardHtml(l, false); }).join('') + '</div>';
      } else if (!HAVN_LISTINGS.length && window.ECS && ECS.listingsFailed) {
        $('#results-title').textContent = t('Rooms in Davao City');
        box.innerHTML = H.loadFailed();
      } else if (!HAVN_LISTINGS.length) {
        // nothing is listed at all: say so, do not blame filters that are not set
        box.innerHTML = '<div class="empty">' + emptyIcon('house-line') + '<h2>' + H.esc(t('The first boarding houses are being added')) + '</h2>' +
          '<p>' + H.esc(t('We review every listing before it goes live. Have a place to rent out? You can list it now.')) + '</p>' +
          '<a class="btn btn-primary" href="/list" data-link>' + H.esc(t('Become a Keeper')) + '</a></div>';
      } else {
        // Filters with no match: which filter to take off (with the rooms that come back), one way to clear them
        // all, and the rooms that miss by one filter as normal rows, with their pins on the map.
        var L = loosen(), one = L.filters.length < 2;
        var help = one ? [] : L.filters.filter(function (f) { return f.list.length; });
        var bud = one && (S.min || S.max) && L.filters[0] && L.filters[0].list.length ? Math.min.apply(null, L.filters[0].list.map(function (l) { return l.price; })) : 0;
        var alt = L.near.length ? L.near.slice(0, 6) : HAVN_LISTINGS.filter(function (l) { return l.status !== 'full'; }).slice(0, 3);
        altRooms = alt;
        var typed = S.q && one;   // only a typed search, and nothing is called that
        // Nothing matches: Kapi peeks over the note (the one place on /rooms he shows, concept round, 4 Dec).
        box.innerHTML = '<div class="empty empty-none">' + (window.Kapi3 ? '<span class="rx-art rx-peek rx-k3" aria-hidden="true"><span class="k3-box" data-k3-tap data-k3-lines="' + H.esc(['Try a bigger budget or another school.', 'Take a filter or two off, and I\'ll look again.'].join('|')) + '"><span class="k3-hop">' + Kapi3.img('peek', '', true) + '</span></span></span>'
          : window.Scene && Scene.kapiPose ? '<span class="rx-art rx-peek" aria-hidden="true">' + Scene.kapiPose('peek') + '</span>' : emptyIcon(typed ? 'magnifying-glass' : 'sliders-horizontal')) + '<h2>' + H.esc(typed ? t('Nothing found for “{q}”', { q: S.q }) : t('No boarding houses match your filters')) + '</h2>' +
          '<p>' + H.esc(typed ? t('Check the spelling, or search for a school, a mall or a barangay.') : help.length ? t('Take one filter off to see rooms:') : bud ? t('The lowest price listed is {p} a month.', { p: H.peso(bud) }) :
            S.place ? t('Try removing the school filter or raising your budget.') : t('Try fewer filters or a higher budget.')) + '</p>' +
          (help.length ? '<ul class="empty-drop">' + help.map(function (f, i) {
            return '<li><button type="button" data-drop="' + i + '">' + H.duo('x-circle') + '<span>' + H.esc(t('Remove “{filter}”', { filter: f.label })) + '</span></button>' +
              '<span>' + H.esc(f.list.length === 1 ? t('1 room matches without it') : t('{n} rooms match without it', { n: f.list.length })) + '</span></li>';
          }).join('') + '</ul>' : '') +
          '<button type="button" class="btn btn-primary" data-clear-all>' + H.esc(typed ? t('Show all rooms') : t('Clear all filters')) + '</button></div>' +
          (alt.length ? '<h2 class="sub-head">' + H.esc(t('Rooms you might like')) + '</h2>' +
          '<div class="grid">' + alt.map(function (l) { return A.cardHtml(l, false); }).join('') + '</div>' : '');
        $$('[data-drop]', box).forEach(function (b) {
          b.addEventListener('click', function () { help[+b.getAttribute('data-drop')].drop(S); S.bbox = null; apply(true); });
        });
      }
    } else {
      updateGrid(box, rest);
    }
    H.bindSlides(box);
    var mc = $('.map-count span');
    if (mc) mc.textContent = mapCountText(list);
    if (bmap) { bmap.set(mapRooms(), refit !== false && !boxOn(S)); bmap.setPlace(placeSchool(S)); }
    return list;
  }

  /* The person moved the map: the list becomes the rooms inside it. */
  function onMapMove(b) {
    if (view !== 'browse' || S.saved) return;
    var hadArea = areaMode(S);
    var before = results(S).map(function (l) { return l.id; }).join();
    S.bbox = b.map(function (v) { return Math.round(v * 1e5) / 1e5; });
    S.place = ''; S.q = '';
    lastBrowseUrl = urlFor(S);
    history.replaceState(history.state, '', lastBrowseUrl);
    if (!hadArea) renderHeader();
    var list = renderResults(false);
    if (desktop.matches && window.scrollY > 0 && list.map(function (l) { return l.id; }).join() !== before) window.scrollTo(0, 0);
  }

  function footHtml() {
    var a = function (href, label) { return '<a href="' + href + '" data-link>' + H.esc(t(label)) + '</a>'; };
    // The organic redo (Carl, 16 Dec 2026): evergreen, rounded on top, Kapi asleep on its edge (tiny Kapi, resting).
    return '<footer class="foot foot2 foot3">' +
      // Kapi asleep on the footer's edge; a tap wakes him for a line (assistantly's footer unicorn, Carl 16 Dec 2026)
      (window.Kapi3 ? '<span class="foot3-kapi" aria-hidden="true"><span class="k3-box" data-k3-rise data-k3-tap data-k3-wake data-k3-cf data-k3-lines="' +
          H.esc(['Zzz… oh! Hi there!', 'Psst… every room here shows its price.', 'Visit the room before you pay. Always.', 'Have rooms to rent? Listing one place is free.', 'Okay… back to my nap.'].join('|')) + '">' +
          '<span class="k3-hop">' + Kapi3.img('sleep', 'k3-sleep') + Kapi3.img('awake', 'k3-awake') + '</span></span></span>'
        : window.Kapi2 ? '<span class="foot3-kapi" aria-hidden="true">' + Kapi2({ pose: 'sleep' }) + '</span>' : '') +
      '<div class="foot-in">' +
        '<nav class="foot-cols" aria-label="' + H.esc(t('Site')) + '">' +
          '<div>' + a('/about', 'About') + a('/help', 'Help') + a('/contact', 'Contact') +
            (HAVN_CONFIG.facebook ? '<a href="' + H.esc(HAVN_CONFIG.facebook) + '" target="_blank" rel="noopener">Facebook</a>' : '') + '</div>' +
          '<div>' + a('/rooms', 'All rooms') + a('/rooms?saved=1', 'Saved rooms') + a('/help#stay-safe', 'Stay safe') + '</div>' +
          '<div>' + a('/list', 'Become a Keeper') + a('/listing-standards', 'Keeper standards') + (window.ECS && ECS.enabled() ? (ECS.user ? a('/host', H.store.get('ecs-keeper', false) ? 'Keeper home' : 'Your account') : a('/signin?next=/host', 'Sign in')) : '') + '</div>' +
          '<div>' + a('/privacy', 'Privacy Notice') + a('/terms', 'Terms of Use') + '</div>' +
        '</nav>' +
        '<div class="foot-bar">' +
          '<p class="foot-brand"><img src="/assets/brand/ecstay-mark-light.svg" width="42" height="28" alt=""><span><b class="logo-word">ECStay</b> ' + H.esc(t('Rooms and bedspaces in Davao')) + '</span></p>' +
          '<p class="foot-copy">© 2026 ECStay · Davao City, Philippines</p>' +
          '<div class="foot-set">' + soundButton() + langButtons('lang-foot') + '</div>' +
        '</div>' +
        '<p class="foot-note">' + H.esc(t('Stock photos are used in sample listings.')) + '</p>' +
      '</div>' +
    '</footer>';
  }

  A.footHtml = footHtml;   // the room page ends with the same footer

  /* The footer pages, the assistantly.com way (Carl, 16 Dec 2026). Kapi has a job near the top of Help, Contact and
     Keeper Standards (a tap: a hop and a true line); never on the report form, and Stay safe (scams) has none. */
  function quietDoc() { return /[?&]topic=report/.test(location.search); }
  function docKapi(arg, inner) {
    if (!window.Kapi3 || quietDoc()) return;
    var K = {
      help: { art: Kapi3.img('wave', '', true), say: 'Hi! Tap a question and the answer opens.', lines: ['Hi! Tap a question and the answer opens.', 'Still stuck? Write to us. We reply by email.'] },
      contact: { art: Kapi3.img('wave', '', true), say: 'We read every message and reply.', lines: ['We read every message and reply.', 'Prefer to talk? Call or text us.'] },
      'listing-standards': { art: Kapi3.hold(H.photo('r-76fbd04a', 640)) + '<span class="dk3-seal">' + H.duo('seal-check') + '</span>', lines: ['This is what we check.', 'Real photos, an honest price, the right pin.'] }
    }[arg];
    var h1 = K && inner.querySelector('.doc > h1'); if (!h1) return;
    h1.insertAdjacentHTML('afterend', '<span class="dk3 dk3-' + arg + '" aria-hidden="true"><span class="k3-box" data-k3-tap data-k3-lines="' + H.esc(K.lines.join('|')) + '">' +
      (K.say ? Kapi3.bubble(t(K.say)) : '') + '<span class="k3-hop">' + K.art + '</span></span></span>');
  }
  // The two ways in, at the end of the footer pages (assistantly ends every page with its "Find your Unicorn").
  function whoBlock() {
    if (!window.Kapi3) return '';
    return '<section class="h3-sec h3-who doc-who" aria-labelledby="dw-t"><div class="h3-head"><h2 id="dw-t">' + H.esc(t('Which one are you?')) + '</h2></div><div class="h3-wgrid">' +
      '<div class="h3-wcard"><span class="h3-wart" aria-hidden="true">' + Kapi3.img('student') + '</span><b>' + H.esc(t('I need a room')) + '</b>' +
        '<span>' + H.esc(t('Search by school, mall or area, save the ones you like and message the Keeper.')) + '</span>' +
        '<span class="dw-do"><a class="h3-wgo" href="/rooms" data-link>' + H.esc(t('Find a room')) + '</a></span></div>' +
      '<div class="h3-wcard h3-keeper"><span class="h3-wart" aria-hidden="true">' + Kapi3.hold(H.photo('r-191b644f', 640)) + '</span><b>' + H.esc(t('I have rooms to rent')) + '</b>' +
        '<span>' + H.esc(t('List your boarding house for free. Renters message you, and you answer from your phone.')) + '</span>' +
        '<span class="dw-do"><a class="h3-wgo" href="/list" data-link>' + H.esc(t('Become a Keeper')) + '</a><button type="button" class="dw-lead" data-ll-open>' + H.esc(t('Or leave your number')) + '</button></span></div>' +
      '</div></section>';
  }

  /* The sound switch (footer): buttons and icons make a quiet sound when pressed (motion.js); this turns it off for
     this browser. Shown where the browser can play it (CSS: html.mo-on). */
  function soundOn() { return !window.Motion || Motion.soundOn(); }
  function soundButton() {
    var on = soundOn();
    return '<button type="button" class="foot-sound" data-sound aria-pressed="' + on + '">' + H.duo(on ? 'speaker-high' : 'speaker-slash') + '<span>' + H.esc(t('Sound')) + '</span></button>';
  }
  function redrawSound() { Array.prototype.forEach.call(document.querySelectorAll('[data-sound]'), function (b) { b.outerHTML = soundButton(); }); }
  document.addEventListener('ecs:sound', redrawSound);

  /* ---------------- Home ---------------- */
  function homeApi() {
    return {
      searchHtml: searchHtml(),
      sampleNote: sampleNote(),
      foot: footHtml(),
      footScene: footHtml('foot-scene'),
      count: function (p) { return results(stateWith(p)).length; },
      list: function (p) { return results(stateWith(p)); },
      url: function (p) { return urlFor(stateWith(p)); },
      card: A.cardHtml,
    };
  }

  function renderHome() {
    var host = $('#view-home');
    HomeView.render(host, homeApi());
    if (!HomeView.ownSearch) bindSearch($('#search', host));
    // Header search button shows once the hero search has scrolled away.
    if (findObs) findObs.disconnect();
    var hdr = $('#site-header');
    if (window.IntersectionObserver) {
      findObs = new IntersectionObserver(function (es) {
        hdr.classList.toggle('find-on', view === 'home' && !es[0].isIntersecting && es[0].boundingClientRect.top < 0);
      }, { rootMargin: '-96px 0px 0px 0px' });
      findObs.observe($('#search', host));
    }
  }

  // The home page is rebuilt each visit; empty it on the way out (one search box on the page).
  function leaveHome() {
    if (findObs) { findObs.disconnect(); findObs = null; }
    $('#site-header').classList.remove('find-on');
    var h = $('#view-home'); HomeView.leave(h); h.hidden = true; h.innerHTML = '';
  }

  var docSpy = null;   // the "On this page" list's watcher on a long page
  function leavePage() {
    if (docSpy) { docSpy.disconnect(); docSpy = null; }
    if (window.HostView) HostView.leave();
    var p = $('#view-page'); if (p) { p.hidden = true; p.innerHTML = ''; }
    document.body.classList.remove('is-pageview', 'is-auth');
  }

  /* Business pages, landlord screens and "not found": one container, the normal header and footer. */
  var PAGE_PATHS = /^\/(about|help|listing-standards|privacy|terms|contact)\/?$/;
  function showPage(kind, arg) {
    if (view === 'home') homeScroll = window.scrollY;
    view = 'page';
    leaveHome(); leavePage();
    document.body.classList.remove('map-open');
    $('#view-browse').hidden = true;
    var room = $('#view-room'); room.hidden = true; RoomView.destroy(); room.innerHTML = '';
    var host = $('#view-page'); host.hidden = false;
    document.body.classList.add('is-pageview');
    document.body.classList.toggle('is-auth', kind === 'signin' || (kind === 'profile' && /[?&]welcome=1/.test(location.search)));
    renderHeader(); renderNav();
    var meta = function (title, desc, noindex) {
      document.title = /ECStay/.test(title) ? title : title + ' · ECStay';
      var d = document.querySelector('meta[name="description"]'); if (d && desc) d.setAttribute('content', desc);
      var c = document.querySelector('link[rel="canonical"]'); if (c) c.setAttribute('href', HAVN_CONFIG.siteUrl + location.pathname);
      var r = document.querySelector('meta[name="robots"]');
      if (noindex && !r) { r = document.createElement('meta'); r.name = 'robots'; document.head.appendChild(r); }
      if (r) r.setAttribute('content', noindex ? 'noindex' : 'index, follow');
    };
    var inner = document.createElement('div'); inner.className = 'page-in';
    host.innerHTML = ''; host.appendChild(inner);
    // Account screens are tools, not pages: no footer there.
    if (!/^(signin|dashboard|editor|profile|review|plans|verify|admin|messages|stillfree|housephotos)$/.test(kind)) { var foot = document.createElement('div'); foot.innerHTML = footHtml(); host.appendChild(foot.firstChild); }
    // Kapi never sleeps under a report (Carl, 4 Dec: never on money, scams or reports): the report form keeps the hill only
    if (kind === 'doc' && arg === 'contact' && /[?&]topic=report/.test(location.search) && host.lastChild && host.lastChild.classList) host.lastChild.classList.add('foot-quiet');
    if (kind === 'doc') {
      var P = (window.ECS_PAGES || {})[arg];
      if (!P) { kind = 'missing'; }
      else {
        inner.innerHTML = (window.HostView ? HostView.demoBar() : '') + '<article class="doc doc-' + H.esc(arg) + '">' + (window.HostView && window.ECS && ECS.enabled() && (/[?&]from=keeper/.test(location.search) || H.store.get('ecs-keeper', false)) ? HostView.back('account') : '') + '<h1>' + H.esc(P.title) + '</h1>' + (arg === 'contact' ? '<div class="doc-two"><div class="doc-intro">' + P.html + '</div><div class="doc-form"></div></div>' : P.html) + '</article>';
        // A long page gets a list of its sections beside the text (wide screens), so it can be scanned.
        // (Privacy and Terms in Tagalog keep their English text inside a div[lang]: their headings count too.)
        var docEl = $('.doc', inner), heads = docEl ? $$(':scope > h2, :scope > div[lang] > h2', docEl) : [];
        if (docEl && heads.length >= 4 && !/^(about|help|contact)$/.test(arg)) {
          docEl.classList.add('has-toc');
          docEl.insertAdjacentHTML('beforeend', '<nav class="doc-toc" aria-label="' + H.esc(t('On this page')) + '"><div><p>' + H.esc(t('On this page')) + '</p><ol>' + heads.map(function (h, i) {
            if (!h.id) h.id = 'part-' + (i + 1);
            return '<li><a href="#' + h.id + '">' + H.esc(h.textContent.replace(/^\d+\.\s*/, '')) + '</a></li>';
          }).join('') + '</ol></div></nav>');
          // The list marks the part being read (the last heading that scrolled past the top of the screen).
          if (window.IntersectionObserver) {
            var tocLinks = $$('.doc-toc a', docEl), seen = {};
            if (docSpy) docSpy.disconnect();
            docSpy = new IntersectionObserver(function (en) {
              en.forEach(function (x) { seen[x.target.id] = x.boundingClientRect.top < 140; });
              var cur = heads.filter(function (h) { return h.getBoundingClientRect().top < 140; }).pop() || heads[0];
              tocLinks.forEach(function (a) { if (a.getAttribute('href') === '#' + cur.id) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
            }, { rootMargin: '-120px 0px -60% 0px', threshold: [0, 1] });
            heads.forEach(function (h) { docSpy.observe(h); });
          }
        }
        // the pages' own icons and Kapi (pages.js marks where: <i data-duo="name">, <span data-kapi>)
        $$('[data-duo]', inner).forEach(function (el) { el.outerHTML = H.duo(el.getAttribute('data-duo')); });
        $$('[data-kapi]', inner).forEach(function (el) {
          el.setAttribute('aria-hidden', 'true');
          // Kapi in 3D waves; a tap makes him hop and say a line (Carl, 16 Dec 2026)
          el.innerHTML = window.Kapi3 ? '<span class="k3-box" data-k3-tap data-k3-lines="' + H.esc(['I\'m Kapi. I\'ll help you find a room.', 'Tip: visit the room before you pay.', 'Saving rooms needs no account.'].join('|')) + '"><span class="k3-hop">' + Kapi3.img('wave') + '</span></span>'
            : window.Scene && Scene.kapi ? Scene.kapi(true) : '';
        });
        if (arg === 'contact') HostView.contactForm($('.doc-form', inner));
        docKapi(arg, inner);
        if (/^(about|help|contact|listing-standards)$/.test(arg) && !quietDoc()) inner.insertAdjacentHTML('beforeend', whoBlock());
        var planSlot = $('[data-street-plan]', inner); if (planSlot && window.HomeView && HomeView.streetPlan) planSlot.innerHTML = HomeView.streetPlan();
        meta(P.title, P.description, false);
        var hash = location.hash && document.getElementById(location.hash.slice(1));
        window.scrollTo(0, hash ? hash.getBoundingClientRect().top + window.scrollY - 90 : 0);
        // the blocks rise in one after another as they scroll into view (Carl, 16 Dec 2026, after assistantly.com)
        var RV = { about: '.ab-top > *, .ab-vs, .ab-two > section, .doc-about > h2, .ab-pledge > div, .ab-meet', help: '.doc-help > section', contact: '.doc-contact .doc-intro > *, .doc-contact .doc-form',
          'listing-standards': '.doc-listing-standards > h2, .doc-listing-standards > ul, .doc-listing-standards > p' };
        if (RV[arg] && window.Scene && Scene.reveal) {
          $$(RV[arg] + ', .doc-who .h3-head, .doc-who .h3-wcard', inner).forEach(function (el) { el.setAttribute('data-rv', ''); });
          Scene.reveal(inner);
        }
        return;
      }
    }
    if (kind === 'missing') {
      // Kapi stands on "find" with his map, still looking for the page (Carl 17 Dec 2026: Kapi in 3D on the words)
      var nfT = t('We couldn\'t find that page'), kw3 = window.Kapi3 && Kapi3.word;
      inner.innerHTML = '<div class="nf' + (kw3 ? ' nf-kw' : '') + '">' + (kw3 ? ''
        : window.Scene && Scene.kapi ? '<span class="nf-kapi">' + Scene.kapi(true) + '</span>' : '<img src="/assets/capy/kapi.webp" width="180" height="180" alt="">') +
        '<h1>' + (kw3 ? Kapi3.word(nfT, ['find', 'makita'], 'map', { h: 3.1, at: .5, keep: true, lines: ['Hmm… this street isn\'t on my map.', 'Let\'s find you a room instead.'] }) : H.esc(nfT)) + '</h1><p>' + H.esc(t('The link may be old, or the page has moved. Kapi can help you find a room instead.')) + '</p>' +
        '<div class="nf-btns"><a class="btn btn-primary" href="/rooms" data-link>' + H.esc(t('See all rooms')) + '</a><a class="btn btn-ghost" href="/" data-link data-home>' + H.esc(t('Go to the home page')) + '</a></div></div>';
      meta(t('Page not found'), '', true);
      window.scrollTo(0, 0);
      return;
    }
    window.scrollTo(0, 0);
    meta({ landing: t('List your boarding house'), signin: t('Sign in'), stillfree: t('Is your room still free?'), housephotos: t('Photos of the house'), dashboard: t('Your listings'), editor: t('Your listing'), profile: t('Your details'), review: t('Review listings'), admin: t('Admin'), plans: t('Plans for Keepers'), verify: t('Get the Verified Keeper mark'), messages: t('Messages') }[kind] || 'ECStay',
      kind === 'landing' ? t('List your boarding house, bedspace or rooms in Davao City on ECStay. Add photos, prices and the exact spot on the map. We review every listing.') : '', kind !== 'landing');
    if (kind === 'landing') HostView.landing(inner);
    else if (kind === 'signin') HostView.signin(inner);
    else if (kind === 'stillfree') Flows.stillFreePage(inner, arg);
    else if (kind === 'housephotos') Flows.photoPage(inner, arg);
    else if (kind === 'dashboard') HostView.dashboard(inner);
    else if (kind === 'editor') HostView.editor(inner, arg);
    else if (kind === 'profile') HostView.profile(inner);
    else if (kind === 'review') HostView.review(inner);
    else if (kind === 'plans') HostView.plans(inner);
    else if (kind === 'verify') HostView.verify(inner);
    else if (kind === 'admin') AdminView.render(inner);
    else if (kind === 'messages') MsgView.render(inner, arg);
  }

  function showHome() {
    var fromRoom = view === 'room';
    leavePage();
    view = 'home';
    S = clone(DEFAULTS);
    lastBrowseUrl = '/';
    document.body.classList.remove('map-open');
    $('#view-browse').hidden = true;
    var room = $('#view-room');
    room.hidden = true; RoomView.destroy(); room.innerHTML = '';
    $('#view-home').hidden = false;
    renderHeader();
    renderHome();
    renderNav();
    document.title = t('Boarding houses, bedspaces and rooms for rent in Davao City') + ' · ECStay';   // search engines read it in English: they never have Tagalog switched on
    A.canon('/', false);
    window.scrollTo(0, fromRoom ? homeScroll : 0);
  }

  function renderBrowse() {
    var host = $('#view-browse');
    host.innerHTML =
      '<div class="browse ' + (mode === 'map' ? 'mode-map' : 'mode-list') + '">' +
        '<div id="featured" class="fx-host" hidden></div>' +
        '<section class="results" aria-labelledby="results-title">' +
          '<div class="results-head"><h1 id="results-title"></h1>' +
            '<div class="sort">' + H.duo('arrows-down-up') + '<label for="sort">' + H.esc(t('Sort')) + '</label><select id="sort">' +
              [['rec', 'Recommended'], ['low', 'Lowest price'], ['high', 'Highest price'], ['near', 'Nearest']].map(function (o) {
                return '<option value="' + o[0] + '">' + H.esc(t(o[1])) + '</option>';
              }).join('') +
            '</select></div></div>' +
          '<div id="compare-slot"></div><div id="results-body"></div>' +
          '<div id="sample-slot">' + sampleNote() + '</div>' +
          // The site footer closes the list column: it scrolls with the rooms and is never under the map.
          '<div class="results-foot">' + footHtml() + '</div>' +
        '</section>' +
        '<aside class="map-pane" aria-label="' + H.esc(t('Map')) + '"><div class="map" id="bmap"><div class="map-loading"></div></div>' +
          '<p class="map-count" role="status"><span></span></p></aside>' +
      '</div>';
    $('#sort', host).addEventListener('change', function (e) { S.sort = e.target.value; apply(false); });
    var browse = $('.browse', host);
    browse.addEventListener('mouseover', function (e) {
      var c = e.target.closest('.card'); if (c && bmap) bmap.hover(c.getAttribute('data-id'), true);
    });
    browse.addEventListener('mouseout', function (e) {
      var c = e.target.closest('.card'); if (c && bmap && !c.contains(e.relatedTarget)) bmap.hover(c.getAttribute('data-id'), false);
    });
    if (bmap) { bmap.destroy(); bmap = null; bmapP = null; }
    renderResults();
    if (desktop.matches || mode === 'map') ensureMap();
  }

  function ensureMap() {
    if (bmap || bmapP) return;
    var el = $('#bmap');
    if (!el) return;
    bmapP = HavnMap.browse(el, {
      cardHtml: miniHtml,
      // on a phone the count label sits at the top of the map: pins are fitted below it
      padding: function () { return desktop.matches ? {} : { top: 36 }; },
      onHover: function (id, on) {
        var c = $('.card[data-id="' + id + '"]');
        if (c) c.classList.toggle('pin-hover', on);
      },
      onMove: onMapMove,
    }).then(function (m) {
      bmap = m;
      var ld = $('.map-loading', el); if (ld) ld.remove();
      bmap.set(mapRooms(), false);
      bmap.setPlace(placeSchool(S));
      refitMap();
    }).catch(function () {
      bmapP = null;
      el.innerHTML = '<div class="map-error">' + H.icon('map') + '<p>Map could not load. Check your connection and try again.</p><button type="button" class="btn btn-ghost" data-retry-map>Try again</button></div>';
    });
  }

  /* Apply filter changes: URL, header, results, map. */
  function apply(scrollTop) {
    history.replaceState(null, '', urlFor(S));
    lastBrowseUrl = urlFor(S);
    if (window.ECS && ECS.track && (S.place || S.q)) ECS.track('search', S.place ? placeLabel(S) : S.q);
    renderHeader();
    renderResults();
    renderNav();
    if (scrollTop && !desktop.matches && mode === 'list') window.scrollTo(0, 0);
    if (scrollTop && desktop.matches) window.scrollTo({ top: 0 });
  }
  A.apply = apply;

  /* ---------------- Filters dialog ---------------- */
  function openFilters() {
    var D = clone(S);
    if (!D.max) D.max = PRICE_MAX;
    if (!D.min) D.min = PRICE_MIN;
    var chipBtn = function (label, on, attrs) { return chip(label, on, attrs); };
    function body() {
      var schools = chipBtn(t('Any school'), !D.place || D.place.indexOf('school:') !== 0, 'data-f-place=""') +
        HAVN_SCHOOLS.map(function (s) { return chipBtn(s.short, D.place === 'school:' + s.id, 'data-f-place="school:' + s.id + '"'); }).join('');
      var types = HAVN_ROOM_TYPES.map(function (x) { return chipBtn(t(x), D.types.indexOf(x) !== -1, 'data-f-type="' + x + '"'); }).join('');
      var who = [['', 'Anyone'], ['female', 'Female only'], ['male', 'Male only'], ['mixed', 'Mixed']].map(function (g) {
        return chipBtn(t(g[1]), D.gender === g[0], 'data-f-gender="' + g[0] + '"');
      }).join('');
      var amen = Object.keys(HAVN_AMENITIES).filter(function (k) { return k !== 'shared-cr'; }).map(function (k) {
        return chipBtn(t(HAVN_AMENITIES[k].label), D.amen.indexOf(k) !== -1, 'data-f-amen="' + k + '"');
      }).join('');
      var house = Object.keys(HOUSE).map(function (k) { return chipBtn(t(HOUSE[k][0]), D.house.indexOf(k) !== -1, 'data-f-house="' + k + '"'); }).join('');
      return '<section class="f-sec"><h3>' + H.esc(t('Price per month')) + '</h3>' +
          '<div class="range" style="--a:' + pct(D.min) + '%;--b:' + pct(D.max) + '%">' +
            '<div class="range-track"></div>' +
            '<input type="range" id="f-min" min="' + PRICE_MIN + '" max="' + PRICE_MAX + '" step="' + PRICE_STEP + '" value="' + D.min + '" aria-label="' + H.esc(t('Minimum price')) + '">' +
            '<input type="range" id="f-max" min="' + PRICE_MIN + '" max="' + PRICE_MAX + '" step="' + PRICE_STEP + '" value="' + D.max + '" aria-label="' + H.esc(t('Maximum price')) + '">' +
          '</div><p class="range-out" id="f-range-out">' + rangeText() + '</p></section>' +
        '<label class="f-switch"><span>' + H.esc(t('Only rooms available now')) + '</span><input type="checkbox" id="f-avail"' + (D.avail ? ' checked' : '') + '><i aria-hidden="true"></i></label>' +
        '<section class="f-sec"><h3>' + H.esc(t('Near school')) + '</h3><div class="chip-wrap">' + schools + '</div></section>' +
        '<section class="f-sec"><h3>' + H.esc(t('Room type')) + '</h3><div class="chip-wrap">' + types + '</div></section>' +
        '<section class="f-sec"><h3>' + H.esc(t('Who can stay')) + '</h3><div class="chip-wrap">' + who + '</div></section>' +
        '<section class="f-sec"><h3>' + H.esc(t('Amenities')) + '</h3><div class="chip-wrap">' + amen + '</div></section>' +
        '<section class="f-sec"><h3>' + H.esc(t('Rules and bills')) + '</h3><div class="chip-wrap">' + house + '</div>' +
          '<p class="f-note">' + H.esc(t('Only places whose Keeper answered these questions show here.')) + '</p></section>';
    }
    function pct(v) { return ((v - PRICE_MIN) / (PRICE_MAX - PRICE_MIN)) * 100; }
    function rangeText() { return H.peso(D.min) + ' – ' + H.peso(D.max) + (D.max >= PRICE_MAX ? '+' : ''); }
    function norm(d) {
      var o = clone(d);
      if (o.min <= PRICE_MIN) o.min = 0;
      if (o.max >= PRICE_MAX) o.max = 0;
      return o;
    }
    function countText() {
      var n = results(norm(D)).length;
      return n === 1 ? t('Show 1 room') : t('Show {n} rooms', { n: n });
    }
    var dlg = H.dialog({
      title: t('Filters'),
      className: 'sheet',
      body: '<div id="f-body">' + body() + '</div>',
      foot: '<button type="button" class="btn-link" data-f-clear>' + H.esc(t('Clear all')) + '</button>' +
        '<button type="button" class="btn btn-primary" data-f-apply>' + H.esc(countText()) + '</button>',
      focus: '[data-close]',
    });
    var root = dlg.el;
    function refresh(keepRange) {
      if (!keepRange) { $('#f-body', root).innerHTML = body(); bindRange(); }
      $('[data-f-apply]', root).textContent = countText();
    }
    function bindRange() {
      var mn = $('#f-min', root), mx = $('#f-max', root), box = $('.range', root);
      function upd(e) {
        var a = +mn.value, b = +mx.value;
        if (a > b - PRICE_STEP) { if (e && e.target === mn) a = b - PRICE_STEP; else b = a + PRICE_STEP; }
        a = Math.max(PRICE_MIN, a); b = Math.min(PRICE_MAX, b);
        mn.value = a; mx.value = b; D.min = a; D.max = b;
        box.style.setProperty('--a', pct(a) + '%'); box.style.setProperty('--b', pct(b) + '%');
        $('#f-range-out', root).textContent = rangeText();
        refresh(true);
      }
      mn.addEventListener('input', upd); mx.addEventListener('input', upd);
    }
    bindRange();
    root.addEventListener('change', function (e) { if (e.target.id === 'f-avail') { D.avail = e.target.checked; refresh(true); } });
    root.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-f-place')) { var p = b.getAttribute('data-f-place'); D.place = p; D.q = ''; if (p) D.bbox = null; refresh(); }
      else if (b.hasAttribute('data-f-type')) { var x = b.getAttribute('data-f-type'), i = D.types.indexOf(x); if (i === -1) D.types.push(x); else D.types.splice(i, 1); refresh(); }
      else if (b.hasAttribute('data-f-gender')) { D.gender = b.getAttribute('data-f-gender'); refresh(); }
      else if (b.hasAttribute('data-f-amen')) { var a = b.getAttribute('data-f-amen'), j = D.amen.indexOf(a); if (j === -1) D.amen.push(a); else D.amen.splice(j, 1); refresh(); }
      else if (b.hasAttribute('data-f-house')) { var hk = b.getAttribute('data-f-house'), hj = D.house.indexOf(hk); if (hj === -1) D.house.push(hk); else D.house.splice(hj, 1); refresh(); }
      else if (b.hasAttribute('data-f-clear')) { var keep = { saved: D.saved, sort: D.sort }; D = clone(DEFAULTS); D.saved = keep.saved; D.sort = keep.sort; D.min = PRICE_MIN; D.max = PRICE_MAX; refresh(); }
      else if (b.hasAttribute('data-f-apply')) { S = norm(D); dlg.close(); apply(true); }
    });
  }

  /* ---------------- Room view ---------------- */
  function showRoom(id) {
    var toast = document.getElementById('toast');
    if(toast) toast.classList.remove('show');
    var l = H.byId(id);
    if (view === 'browse') browseScroll = window.scrollY;
    if (view === 'home') homeScroll = window.scrollY;
    view = 'room';
    document.body.classList.remove('map-open');
    leaveHome(); leavePage();
    $('#view-browse').hidden = true;
    var host = $('#view-room');
    host.hidden = false;
    renderHeader();
    renderNav();
    RoomView.render(host, l);
    window.scrollTo(0, 0);
  }

  function showBrowse() {
    var fromRoom = view === 'room';
    readUrl();
    lastBrowseUrl = urlFor(S);
    view = 'browse';
    leaveHome(); leavePage();
    var host = $('#view-room');
    host.hidden = true;
    RoomView.destroy();
    host.innerHTML = '';
    $('#view-browse').hidden = false;
    renderHeader();
    if (!$('#view-browse .browse')) renderBrowse();
    else renderResults();
    setMode(mode);
    if (fromRoom) window.scrollTo(0, browseScroll);
    if (bmap) setTimeout(function () { bmap.resize(); }, 0);
  }

  function route() {
    if (window.ecsRec) window.ecsRec(); // Clarity stops before a private page draws (index.html)
    var m = location.pathname.match(/^\/room\/([\w-]+)\/?$/);
    if (m) showRoom(m[1]);
    else if (/^\/list\/?$/.test(location.pathname)) showPage('landing');
    else if (/^\/signin\/?$/.test(location.pathname)) showPage('signin');
    else if (/^\/host\/?$/.test(location.pathname)) showPage('dashboard');
    else if (/^\/host\/new\/?$/.test(location.pathname)) showPage('editor', null);
    else if ((m = location.pathname.match(/^\/host\/edit\/([\w-]+)\/?$/))) showPage('editor', m[1]);
    else if (/^\/host\/profile\/?$/.test(location.pathname)) showPage('profile');
    else if (/^\/host\/review\/?$/.test(location.pathname)) showPage('review');
    else if (/^\/host\/plans\/?$/.test(location.pathname)) showPage('plans');
    else if (/^\/host\/verify\/?$/.test(location.pathname)) showPage('verify');
    else if ((m = location.pathname.match(/^\/messages(?:\/([\w-]+))?\/?$/))) showPage('messages', m[1] || null);
    else if ((m = location.pathname.match(/^\/(still-free|photos)\/([\w-]+)\/?$/)) && window.Flows) showPage(m[1] === 'photos' ? 'housephotos' : 'stillfree', m[2]);
    else if (PAGE_PATHS.test(location.pathname)) showPage('doc', location.pathname.replace(/^\/|\/$/g, ''));
    else if (/^\/rooms\/?$/.test(location.pathname)) {
      showBrowse();
    } else if (location.pathname === '/' && /[?&][a-z]/i.test(location.search.replace(/[?&]demo=[01]/g, ''))) {
      // Older links put the search on "/" (e.g. /?near=addu): they open the rooms list.
      history.replaceState(null, '', '/rooms' + location.search);
      showBrowse();
    } else if (location.pathname === '/' || location.pathname === '/index.html') {
      if (location.pathname !== '/') history.replaceState(null, '', '/');
      showHome();
    } else if (location.pathname === A.desk()) showPage('admin');
    else deskOrMissing();
  }

  /* The admin workspace has a private address. It is not written anywhere in this code: only its fingerprint is, so
     reading the site's files does not reveal it. (The page is also useless without an admin account: the database
     returns nothing to anyone else.) Once an admin has opened it on a device, that device remembers the address so the
     header can link to it. */
  var DESK = '22496a17a5db4a3bf8604aea105ada4ae3535233c2a8aac71f7b53c58db4cc51', deskPath = null;
  A.desk = function () {
    if (deskPath === null) { try { deskPath = localStorage.getItem('ecs-desk') || ''; } catch (e) { deskPath = ''; } }
    return deskPath;
  };
  // An admin who signs in on a new device gets the address from the database (accounts.js asks; only admins are
  // answered). It is kept only if it matches the fingerprint, then the header is drawn again with the Admin link.
  A.setDesk = function (path) {
    if (!path || path === A.desk() || !(window.crypto && crypto.subtle && window.TextEncoder)) return;
    crypto.subtle.digest('SHA-256', new TextEncoder().encode(path)).then(function (buf) {
      var hex = Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
      if (hex !== DESK) return;
      deskPath = path; try { localStorage.setItem('ecs-desk', path); } catch (e) {}
      document.dispatchEvent(new CustomEvent('ecs:auth'));
    }, function () {});
  };
  function deskOrMissing() {
    var path = location.pathname;
    if (!(window.crypto && crypto.subtle && window.TextEncoder) || !/^\/[a-z0-9]{8,40}$/.test(path)) { showPage('missing'); return; }
    crypto.subtle.digest('SHA-256', new TextEncoder().encode(path)).then(function (buf) {
      if (location.pathname !== path) return;
      var hex = Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
      if (hex !== DESK) { showPage('missing'); return; }
      deskPath = path; try { localStorage.setItem('ecs-desk', path); } catch (e) {}
      showPage('admin');
    }, function () { showPage('missing'); });
  }

  A.go = function (href) {
    if (href === location.pathname + location.search) { route(); return; }
    if (window.ecsRec) window.ecsRec(href.split(/[?#]/)[0]); // Clarity stops before a private address shows (index.html)
    history.pushState({ fromBrowse: view === 'browse' || view === 'home' }, '', href);
    route();
  };
  A.lastBrowseUrl = function () { return lastBrowseUrl; };
  A.placeSchoolId = function () { var s = placeSchool(S); return s && s.id; };

  /* ---------------- Global events ---------------- */
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a[data-link]');
    if (a && !e.defaultPrevented && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
      if (e.target.closest('[data-step], [data-save]')) return;
      e.preventDefault();
      var href = a.getAttribute('href');
      if (a.hasAttribute('data-back') && history.state && history.state.fromBrowse) { history.back(); return; }
      if (a.hasAttribute('data-home')) { S = clone(DEFAULTS); mode = 'list'; }
      A.go(href);
      return;
    }
    var save = e.target.closest('[data-save]');
    if (save) {
      e.preventDefault();
      var id = save.getAttribute('data-save');
      var on = H.saved.toggle(id);
      // Saving gets a short pop of the heart (any heart: a card, a room page's Save); taking it off does not.
      // The first save on this device says where saved rooms go, with Kapi: no account is needed for them.
      if (on && !H.store.get('ecs-first-save', false)) { H.store.set('ecs-first-save', true); H.kapiToast(t('Saved. Your saved rooms wait under Saved, in this browser. No account needed.')); }
      else H.toast(on ? t('Saved') : t('Remove from saved'));
      return;
    }
    if (e.target.closest('[data-sound]')) { if (window.Motion) Motion.setSound(!Motion.soundOn()); return; }
    if (e.target.closest('[data-open-filters]')) { openFilters(); return; }
    if (e.target.closest('[data-find]')) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      setTimeout(function () { var q = $('#view-home #q'); if (q) q.focus({ preventScroll: true }); }, 350);
      return;
    }
    if (e.target.closest('[data-clear-all]')) { var k = { saved: S.saved, sort: S.sort }; S = clone(DEFAULTS); S.saved = k.saved; apply(true); return; }
    if (e.target.closest('[data-clear-map]')) { S.bbox = null; apply(true); return; }
    if (e.target.closest('[data-show-list]')) { setMode('list'); window.scrollTo(0, 0); return; }
    if (e.target.closest('[data-retry-map]')) { $('#bmap').innerHTML = '<div class="map-loading"></div>'; ensureMap(); return; }
    var lb = e.target.closest('[data-lang]');
    if (lb) {
      HAVN_I18N.set(lb.getAttribute('data-lang'));
      renderHeader(); renderNav();
      if (view === 'browse') renderBrowse(); else if (view === 'home') renderHome(); else if (view === 'page') route(); else RoomView.render($('#view-room'), H.byId(location.pathname.split('/')[2]));
    }
  });

  document.addEventListener('havn:saved', function () {
    $$('[data-save]').forEach(function (b) {
      var on = H.saved.has(b.getAttribute('data-save'));
      b.setAttribute('aria-pressed', on);
      if (b.classList.contains('heart')) b.setAttribute('aria-label', on ? t('Remove from saved') : t('Save this room'));
      var lab = b.querySelector('[data-save-label]'); if (lab) lab.textContent = on ? t('Saved') : t('Save');
    });
    var hdrCount = $('.saved-link') || $('.acct-saved');
    if (hdrCount) {
      var n = H.saved.count();
      var c = $('.count', hdrCount);
      if (n && !c) { c = document.createElement('b'); c.className = 'count'; hdrCount.appendChild(c); }
      if (c) { if (n) c.textContent = n; else c.remove(); }
    }
    renderNav();
    if (view === 'browse' && S.saved) renderResults();
  });

  window.addEventListener('popstate', route);
  document.addEventListener('ecs:auth', function () { if (view) { renderHeader(); renderNav(); } });
  // Approved listings arrive from the service after the page loads: show them where they belong.
  document.addEventListener('havn:listings', function () {
    if (view === 'home') renderHome();
    else if (view === 'browse') showBrowse();
    else if (view === 'room') route();
  });
  desktop.addEventListener('change', function () {
    document.body.classList.toggle('map-open', mode === 'map' && !desktop.matches);
    if (view === 'browse' && desktop.matches) ensureMap();
    if (bmap) setTimeout(function () { bmap.resize(); }, 50);
  });

  /* Header height → CSS var (sticky map pane, mobile map padding). */
  var hdrEl = $('#site-header');
  function measure() {
    document.documentElement.style.setProperty('--hdr-h', hdrEl.offsetHeight + 'px');
    var top = $('.hdr', hdrEl);
    document.documentElement.style.setProperty('--hdr-top-h', top ? top.offsetHeight + 'px' : '0px');
  }
  if (window.ResizeObserver) new ResizeObserver(measure).observe(hdrEl);

  /* ---------------- Boot ---------------- */
  $('#main').innerHTML = '<div id="view-home" hidden></div><div id="view-browse" hidden></div><div id="view-room" hidden></div><div id="view-page" hidden></div>';
  HAVN_I18N.set(HAVN_I18N.get());
  route();
  measure();
  Landlord.startAsk();
})();
