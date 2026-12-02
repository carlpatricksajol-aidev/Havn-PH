/* ECStay — home page (redesign, Dec 2026). Carl, 2 Dec: "a product, not a website".
 *   1. Davao, painted in code (scene.js): day, or night after 6 pm Davao time. Three listed rooms stand on the
 *      houses as price pins. Over it: the keyword headline (one word changes: bedspaces, boarding houses, rooms,
 *      studios), the search, and a few one-tap starts (a school, a mall, a budget, women only).
 *   2. Open rooms near schools and work, with a row of kinds that filters them in place.
 *   3. Near your school or work: the places with the most rooms around them, and how close the nearest one is.
 *   4. For Keepers: the boarding house that builds itself, and "List my place".
 *   5. Every place as a link (also what search engines read), then the footer.
 * HomeView.streetPlan (the street plan with price pins and walk lines) is kept for the About page. */
(function () {
  var HV = (window.HomeView = {});
  var esc = function (s) { return H.esc(s); };
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }

  // The header shell still asks for room-type tabs; the home page has its own row of kinds instead.
  HV.tabs = function () { return ''; };

  var KIND_ICON = { 'Bedspace': 'bunk', 'Shared room': 'users', 'Private room': 'door', 'Studio': 'couch' };
  function placeIcon(p) { return p.kind === 'mall' ? 'storefront' : p.kind === 'hospital' ? 'hospital' : p.kind === 'work' ? 'briefcase' : 'graduation-cap'; }
  var ROT = ['Bedspaces', 'Boarding houses', 'Rooms', 'Studios'];

  /* ---------------- 1. The painted first screen ---------------- */
  var HERO_PLACES = ['addu', 'um-matina', 'sm-lanang', 'abreeza', 'gmall', 'usep', 'um'];
  function hero(api) {
    var n = api.count({});
    var line = t('{kind} for rent in Davao City', { kind: '\u0001' }).split('\u0001');
    var rot = '<span class="hm-rot" id="hm-rot">' + ROT.map(function (w) { return '<span>' + esc(t(w)) + '</span>'; }).join('') + '</span>';
    var chips = [];
    HERO_PLACES.forEach(function (id) {
      var p = H.school(id); if (!p || chips.length >= 3 || !api.count({ place: 'school:' + id })) return;
      chips.push('<a class="xc xc-glass" href="' + api.url({ place: 'school:' + id }) + '" data-link>' + H.duo(placeIcon(p)) + esc(t('Near {place}', { place: p.short })) + '</a>');
    });
    if (api.count({ max: 5000 })) chips.push('<a class="xc xc-glass" href="' + api.url({ max: 5000 }) + '" data-link>' + H.duo('coins') + esc(t('Up to {p}', { p: H.peso(5000) })) + '</a>');
    if (api.count({ gender: 'female' })) chips.push('<a class="xc xc-glass" href="' + api.url({ gender: 'female' }) + '" data-link>' + H.duo('gender-female') + esc(t('Female only')) + '</a>');
    return '<section class="hm-hero" id="hm-hero" aria-labelledby="hm-t"><div class="x-shell hm-in">' +
      (n ? '<p class="hm-kick"><span class="hm-dot" aria-hidden="true"></span>' + esc(n === 1 ? t('1 place listed in Davao City') : t('{n} places listed in Davao City', { n: n })) + '</p>' : '') +
      '<h1 id="hm-t" class="hm-h1"><span class="x-sr">' + esc(t('Boarding houses, bedspaces and rooms for rent in Davao City')) + '</span>' +
        '<span class="hm-h1v" aria-hidden="true">' + esc(line[0]) + rot + '<br>' + esc((line[1] || '').trim()) + '</span></h1>' +
      '<div class="hm-search">' + api.searchHtml + '</div>' +
      (chips.length ? '<nav class="hm-chips" aria-label="' + esc(t('Quick starts')) + '">' + chips.join('') + '</nav>' : '') +
    '</div></section>';
  }

  /* Three listed rooms on the three houses: a Featured (Premium) room in the middle, in brass, and two others
     beside it. Full rooms are left out. Each pin opens its room; pointing at it shows the photo first. */
  function pinsFor(api) {
    var list = api.list({ avail: true });
    var prem = list.filter(function (l) { return l.plan === 'premium'; })[0];
    // beside it, rooms that are not Featured first (so the one brass pin means Featured), then any other
    var rest = list.filter(function (l) { return l.plan !== 'premium'; }).concat(list.filter(function (l) { return l.plan === 'premium' && l !== prem; }));
    var picks = prem ? [rest[0], prem, rest[1]] : rest.slice(0, 3);
    return picks.map(function (l, i) {
      if (!l) return null;
      var title = App.cardTitle(l);
      return { house: i, href: '/room/' + l.id, tag: H.peso(l.price), brass: l.plan === 'premium',
        label: title + ', ' + H.peso(l.price) + ' ' + t('/ month'),
        card: '<img src="' + H.photo(l.photos[0], 640) + '" alt="" width="640" height="400" loading="lazy" decoding="async"><span><b>' + esc(title) + '</b><em>' + esc(H.nearText(l)) + '</em>' +
          (l.sample ? '<span class="xt">' + esc(t('Sample')) + '</span>' : '') + '</span>' };
    }).filter(Boolean);
  }

  /* ---------------- 2. Open rooms, filtered by kind in place ---------------- */
  var kindNow = '';
  function openList(api) { return api.list(kindNow ? { avail: true, types: [kindNow] } : { avail: true }); }
  function gridHtml(api) {
    return openList(api).slice(0, 8).map(function (l, i) { return api.card(l, i < 4, {}); }).join('');
  }
  function seeAll(api) {
    var s = kindNow ? { avail: true, types: [kindNow] } : { avail: true }, n = api.count(s);
    return '<a class="x-see hm-see" href="' + api.url(s) + '" data-link>' + esc(t('See all {n}', { n: n })) + H.icon('arrow-right') + '</a>';
  }
  function openSec(api) {
    var all = api.list({});
    var head = function (inner) { return '<section class="hm-sec hm-open" aria-labelledby="hm-open-t">' + inner + '</section>'; };
    if (!all.length && window.ECS && !ECS.listingsLoaded) return head('<h2 id="hm-open-t" class="x-h2">' + esc(t('Open now near schools and work')) + '</h2><div class="hm-wait">' + H.loadingRows(3) + '</div>');
    if (!all.length && window.ECS && ECS.listingsFailed) return head('<h2 id="hm-open-t" class="x-h2">' + esc(t('Open now near schools and work')) + '</h2>' + H.loadFailed());
    if (!all.length) {
      return head('<div class="hm-empty">' + H.duo('house-line', 'di-2') + '<div><h2 id="hm-open-t" class="x-h2">' + esc(t('The first boarding houses are being added')) + '</h2>' +
        '<p>' + esc(t('We review every listing before it goes live. Have a place to rent out? You can list it now.')) + '</p></div>' +
        '<a class="xb" href="/list" data-link>' + esc(t('Become a Keeper')) + '</a></div>');
    }
    if (kindNow && !api.count({ avail: true, types: [kindNow] })) kindNow = '';
    var kinds = HAVN_ROOM_TYPES.filter(function (k) { return api.count({ avail: true, types: [k] }) > 0; });
    var chip = function (k, label, icon) {
      var on = kindNow === k;
      return '<button type="button" class="hm-kchip' + (on ? ' on' : '') + '" data-kind="' + esc(k) + '" aria-pressed="' + on + '"><i>' + H.duo(icon) + '</i>' + esc(label) + '</button>';
    };
    return head(
      '<div class="hm-head"><div><h2 id="hm-open-t" class="x-h2">' + esc(t('Open now near schools and work')) + '</h2>' +
        '<p class="x-small">' + esc(t('Walking times are estimates, from the pin to the school.')) + '</p></div>' + seeAll(api) + '</div>' +
      (kinds.length > 1 ? '<div class="hm-kinds" role="group" aria-label="' + esc(t('Kind of room')) + '">' + chip('', t('Every kind'), 'buildings') +
        kinds.map(function (k) { return chip(k, t(k), KIND_ICON[k] || 'bed'); }).join('') + '</div>' : '') +
      '<div class="hm-grid" id="hm-grid" aria-live="polite">' + gridHtml(api) + '</div>' + api.sampleNote);
  }

  /* ---------------- 3. Near your school or work ---------------- */
  function nearSec(api) {
    var places = HAVN_SCHOOLS.concat(window.HAVN_LANDMARKS || []).map(function (p) {
      var list = api.list({ place: 'school:' + p.id });
      if (!list.length) return null;
      var close = Math.min.apply(null, list.map(function (l) { return H.walkMin(H.km(l, p)); }));
      return { p: p, n: list.length, close: close };
    }).filter(Boolean).sort(function (a, b) { return b.n - a.n || a.close - b.close; }).slice(0, 6);
    if (places.length < 2) return '';
    var max = places[0].n;
    return '<section class="hm-sec" aria-labelledby="hm-near-t"><div class="hm-head"><div><h2 id="hm-near-t" class="x-h2">' + esc(t('Near your school or work')) + '</h2>' +
      '<p class="x-small">' + esc(t('Rooms within 2 km, and how close the nearest one is.')) + '</p></div></div>' +
      '<div class="hm-near">' + places.map(function (x) {
        return '<a class="hm-np" href="' + api.url({ place: 'school:' + x.p.id }) + '" data-link data-rv>' + H.duo(placeIcon(x.p)) +
          '<b>' + esc(x.p.short) + '</b><span>' + esc(x.n === 1 ? t('1 room nearby') : t('{n} rooms nearby', { n: x.n })) + '</span>' +
          (x.close <= 25 ? '<span class="hm-np-w">' + H.duo('person-simple-walk') + esc(t('Nearest: about {n} min walk', { n: x.close })) + '</span>' : '') +
          '<span class="hm-bar" aria-hidden="true"><i style="--w:' + Math.max(12, Math.round(x.n / max * 100)) + '%"></i></span></a>';
      }).join('') + '</div></section>';
  }

  /* ---------------- 4. For Keepers ---------------- */
  function kband() {
    return '<section class="hm-kband x-grain" aria-labelledby="hm-kb-t" data-rv><span class="hm-glow" aria-hidden="true"></span><div class="hm-kband-in">' +
      '<div class="hm-kb-copy"><span class="xt hm-kb-tag">' + H.duo('key') + esc(t('For Keepers')) + '</span>' +
        '<h2 id="hm-kb-t" class="x-h2">' + esc(t('Have rooms to rent? List them free.')) + '</h2>' +
        '<p>' + esc(t('Renters near your place find you, save you and message you. We check every listing within a day.')) + '</p>' +
        '<a class="xb xb-brass xb-lg xb-shine" href="/list" data-link>' + esc(t('List my place')) + H.duo('arrow-right', 'go') + '</a></div>' +
      '<div class="hm-kb-art hx-house" id="hm-house" data-step="0" aria-hidden="true"></div>' +
    '</div></section>';
  }

  /* ---------------- 5. Every place, as plain links ---------------- */
  function placesNav(api) {
    var places = HAVN_SCHOOLS.concat(window.HAVN_LANDMARKS || []);
    return '<nav class="hm-places" aria-labelledby="hm-pl-t"><h2 id="hm-pl-t">' + esc(t('Browse rooms by place')) + '</h2><ul>' +
      places.map(function (p) { return '<li><a href="' + api.url({ place: 'school:' + p.id }) + '" data-link>' + esc(t('Rooms near {place}', { place: p.short })) + '</a></li>'; }).join('') +
      '</ul></nav>';
  }

  var scene = null;
  HV.render = function (host, api) {
    if (scene) { scene.destroy(); scene = null; }
    host.innerHTML = '<div class="hm">' + hero(api) +
      '<div class="x-shell hm-body">' + openSec(api) + nearSec(api) + kband() + placesNav(api) + '</div>' +
      api.footScene + '</div>';
    var heroEl = $('#hm-hero', host);
    if (window.Scene) {
      scene = Scene.mount(heroEl, { toggle: true, seed: 11, landMaxNarrow: 230, housesWide: [.705, .815, .925], palmsWide: [.655, .76, .87, .985, .42, .07], pins: pinsFor(api) });
      Scene.rotate($('#hm-rot', host));
      var house = $('#hm-house', host);
      if (house) {
        var photos = api.list({}).slice(0, 5).map(function (l) { return H.photo(l.photos[0], 640); });
        house.innerHTML = Scene.house({ night: true, photos: photos, price: H.peso(3500) + t('/mo'), bubbles: false });
        Scene.onSeen(house, function () { Scene.build(house, 4, 420); }, '0px 0px -20% 0px');
      }
      Scene.reveal(host);
    }
    bindKinds(host, api);
  };

  /* The row of kinds filters the rooms in place: the grid fades out, the new rooms rise in one after another. */
  function bindKinds(host, api) {
    var row = $('.hm-kinds', host), grid = $('#hm-grid', host);
    if (!row || !grid) return;
    row.addEventListener('click', function (e) {
      var b = e.target.closest('[data-kind]'); if (!b || b.classList.contains('on')) return;
      kindNow = b.getAttribute('data-kind');
      $$('[data-kind]', row).forEach(function (x) { var on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
      var see = $('.hm-see', host); if (see) see.outerHTML = seeAll(api);
      var draw = function () {
        grid.innerHTML = gridHtml(api);
        if (!(window.Scene && Scene.RM)) $$('.card', grid).forEach(function (c, i) { c.style.setProperty('--cd', (i * 55) + 'ms'); c.classList.add('hm-in'); });
        grid.classList.remove('swap');
      };
      if (window.Scene && Scene.RM) return draw();
      grid.classList.add('swap'); setTimeout(draw, 130);
    });
  }

  /* Phones: the bottom bar slides away while scrolling down the home page and comes back on the way up. */
  var lastY = 0;
  window.addEventListener('scroll', function () {
    var nav = document.getElementById('bottom-nav'), home = document.getElementById('view-home');
    if (!nav) return;
    if (!home || home.hidden || !home.querySelector('.hm')) { nav.classList.remove('away'); return; }
    var y = window.scrollY; if (Math.abs(y - lastY) < 6) return;
    nav.classList.toggle('away', y > lastY && y > 240); lastY = y;
  }, { passive: true });

  /* ---------------- The street plan (About page) ----------------
   * /assets/scene/davao-streets.webp: the real streets of central Davao (OpenStreetMap), drawn without labels in the
   * page's own colours, between these corners. Price pins, school marks and walk lines are placed from the same
   * coordinates the listings and schools use, so what it shows is true. A walk line is straight because the walking
   * time is worked out from the straight distance (H.walkMin). */
  var PLAN = { w: 125.59006277473048, s: 7.06030449360577, e: 125.63093722526759, n: 7.094694865678051 };
  var PLAN_LABELS = ['usep', 'addu', 'um', 'ddc', 'spc', 'nccc-vp', 'city-hall'];
  function mercY(lat) { return Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)); }
  function onPlan(p) {
    return { x: (p.lng - PLAN.w) / (PLAN.e - PLAN.w) * 100, y: (mercY(PLAN.n) - mercY(p.lat)) / (mercY(PLAN.n) - mercY(PLAN.s)) * 100 };
  }
  function plan(api, list) {
    var pc = function (n) { return n.toFixed(2) + '%'; }, shown = [];
    list.forEach(function (l) {
      if (typeof l.lat !== 'number') return;
      var a = onPlan(l); if (a.x < 7 || a.x > 93 || a.y < 9 || a.y > 93) return;
      var d = H.schoolsByDistance(l)[0], b = onPlan(d.school), min = H.walkMin(d.km);
      var walk = min <= 25 && b.x > 3 && b.x < 97 && b.y > 4 && b.y < 96;
      shown.push({ l: l, a: a, b: b, min: min, school: walk ? d.school : null });
    });
    var placed = [], pins = '', walked = {};
    var near = function (s) { return Math.sqrt(Math.pow(s.a.x - s.b.x, 2) + Math.pow(s.a.y - s.b.y, 2)) < 11 && s.a.y > 20; }, under = {};
    var down = function (s) { return !!s.school && near(s) && s.b.y < s.a.y - 2 && s.a.y < 86; };
    shown.forEach(function (s) { if (s.school) { walked[s.school.id] = true; if (near(s) && s.b.y >= s.a.y - 2) under[s.school.id] = true; } });
    Object.keys(walked).concat(PLAN_LABELS).forEach(function (id, n, all) {
      if (all.indexOf(id) !== n) return;
      var p = H.school(id); if (!p) return;
      var q = onPlan(p); if (q.x < 4 || q.x > 96 || q.y < 5 || q.y > 95) return;
      for (var i = 0; i < placed.length; i++) if (Math.abs(placed[i].x - q.x) < 14 && Math.abs(placed[i].y - q.y) < 6) return;
      if (!walked[id]) for (var k = 0; k < shown.length; k++) if (Math.abs(shown[k].a.x - q.x) < 12 && Math.abs(shown[k].a.y - q.y) < 8) return;
      placed.push(q);
      pins += '<span class="plan-pin' + (q.x > 82 ? ' flip' : '') + (walked[id] ? ' on' : '') + (under[id] ? ' under' : '') + '" style="left:' + pc(q.x) + ';top:' + pc(q.y) + '"><i></i>' + esc(p.short) + '</span>';
    });
    var lines = '', marks = '';
    shown.forEach(function (s) {
      var l = s.l;
      if (s.school) {
        lines += '<line data-for="' + l.id + '" x1="' + s.b.x.toFixed(2) + '" y1="' + s.b.y.toFixed(2) + '" x2="' + s.a.x.toFixed(2) + '" y2="' + s.a.y.toFixed(2) + '" vector-effect="non-scaling-stroke"/>';
        var close = near(s);
        marks += '<span class="plan-walk' + (close ? ' by-pin' : '') + (down(s) ? ' below' : '') + '" data-for="' + l.id + '" style="left:' + pc(close ? s.a.x : (s.a.x + s.b.x) / 2) + ';top:' + pc(close ? s.a.y : (s.a.y + s.b.y) / 2) + '">' + H.icon('walk') + esc(t('About {n} min', { n: s.min })) + '</span>';
      }
      marks += '<a class="plan-price' + (down(s) ? ' down' : '') + '" data-for="' + l.id + '" href="/room/' + l.id + '" data-link style="left:' + pc(s.a.x) + ';top:' + pc(s.a.y) + '" aria-label="' + esc(App.cardTitle(l) + ', ' + H.peso(l.price) + ' ' + t('/ month')) + '"><b>' + H.peso(l.price) + '</b></a>';
    });
    return '<figure class="plan" aria-label="' + esc(t('Street map of central Davao')) + '">' +
      '<div class="plan-map"><img class="plan-img" src="/assets/scene/davao-streets-920.webp" srcset="/assets/scene/davao-streets-920.webp 920w, /assets/scene/davao-streets.webp 1840w" sizes="(min-width: 1024px) 480px, 100vw" width="920" height="780" alt="" loading="lazy" decoding="async">' +
      '<div class="plan-pins" aria-hidden="true">' + pins + '</div>' +
      '<svg class="plan-route" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">' + lines + '</svg>' + marks + '</div>' +
      '<figcaption class="plan-cap">' + (lines ? '<span class="plan-est">' + esc(t('Walking times are estimates. A line points to the nearest school; it is not the route.')) + '</span>' : '') +
      '<a class="plan-open" href="' + api.url({}) + '" data-link>' + esc(t('Open the full map')) + H.icon('arrow-right') + '</a>' +
      '<a class="plan-credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a></figcaption>' +
    '</figure>';
  }
  HV.streetPlan = function (list) { return plan({ url: function () { return '/rooms'; } }, list || []); };
})();
