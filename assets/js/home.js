/* ECStay — home page, the Airbnb way (Carl, 10 Dec 2026: "let's just copy how Airbnb is being worked"; goals: stop
 * looking AI-made, easier on phones). Search first, then real rooms straight away:
 *   1. The keyword headline (small, it is a title, not a poster), the search, and one row of room kinds that filters
 *      everything below in place.
 *   2. One row of rooms per school or place with the most rooms open near it ("Rooms near AdDU" →), each card's walk
 *      worked out to that place. Rows scroll sideways (arrows on a computer, a swipe on a phone).
 *   3. Two plain lines: how to rent safely (the Facebook-group scam is a reservation fee for a room that is not real),
 *      and for Keepers, list your place free.
 *   4. Every place as a link (also what search engines read), then the footer.
 * No painted scene, no Kapi on this page (he stays on About and the page-not-found screen).
 * HomeView.streetPlan (the street plan with price pins and walk lines) is kept for the About page. */
(function () {
  var HV = (window.HomeView = {});
  var esc = function (s) { return H.esc(s); };
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }

  // The header shell still asks for room-type tabs; the home page has its own row of kinds instead.
  HV.tabs = function () { return ''; };

  var KIND_ICON = { 'Bedspace': 'bunk', 'Shared room': 'users', 'Private room': 'door', 'Studio': 'couch' };
  var kindNow = '';
  function want(extra) { var s = { avail: true }; if (kindNow) s.types = [kindNow]; return Object.assign(s, extra || {}); }

  /* The places with the most open rooms near them, most first: schools, then malls, hospitals and offices. */
  function rowPlaces(api) {
    return HAVN_SCHOOLS.concat(window.HAVN_LANDMARKS || []).map(function (p, i) {
      var n = api.count(want({ place: 'school:' + p.id }));
      return n ? { p: p, n: n, i: i } : null;
    }).filter(Boolean).sort(function (a, b) { return b.n - a.n || a.i - b.i; }).slice(0, 6);
  }
  function rowHtml(api, x) {
    var list = api.list(want({ place: 'school:' + x.p.id })).slice(0, 10), id = 'hrow-' + x.p.id;
    return '<section class="hrow" aria-labelledby="' + id + '"><div class="hrow-head">' +
        '<h2 id="' + id + '"><a href="' + api.url(want({ place: 'school:' + x.p.id })) + '" data-link>' + esc(t('Rooms near {place}', { place: x.p.short })) + H.duo('caret-right') + '</a></h2>' +
        '<div class="hrow-arrows"><button type="button" data-hr="-1" aria-label="' + esc(t('Previous rooms')) + '" disabled>' + H.duo('caret-left') + '</button>' +
          '<button type="button" data-hr="1" aria-label="' + esc(t('More rooms')) + '">' + H.duo('caret-right') + '</button></div></div>' +
      '<div class="hrow-track">' + list.map(function (l, i) { return api.card(l, i < 2, { school: x.p.id, single: true }); }).join('') + '</div></section>';
  }
  function rowsHtml(api) {
    var all = api.list({});
    if (!all.length && window.ECS && !ECS.listingsLoaded) return '<div class="hm2-wait">' + H.loadingRows(3) + '</div>';
    if (!all.length && window.ECS && ECS.listingsFailed) return H.loadFailed();
    if (!all.length) {
      return '<div class="hm2-empty"><h2>' + esc(t('The first boarding houses are being added')) + '</h2>' +
        '<p>' + esc(t('We review every listing before it goes live. Have a place to rent out? You can list it now.')) + '</p>' +
        '<a class="hm2-btn" href="/list" data-link>' + esc(t('Become a Keeper')) + '</a></div>';
    }
    var rows = rowPlaces(api);
    if (!rows.length) return '<p class="hm2-none">' + esc(t('No rooms of this kind are open right now.')) + ' <a href="' + api.url({}) + '" data-link>' + esc(t('See all rooms')) + '</a></p>';
    return rows.map(function (x) { return rowHtml(api, x); }).join('');
  }
  function kindsHtml(api) {
    var kinds = HAVN_ROOM_TYPES.filter(function (k) { return api.count({ avail: true, types: [k] }) > 0; });
    if (kinds.length < 2) return '';
    var chip = function (k, label, icon) {
      var on = kindNow === k;
      return '<button type="button" class="hk2' + (on ? ' on' : '') + '" data-kind="' + esc(k) + '" aria-pressed="' + on + '">' + H.duo(icon) + '<span>' + esc(label) + '</span></button>';
    };
    return '<div class="hm2-kinds" role="group" aria-label="' + esc(t('Kind of room')) + '">' + chip('', t('Every kind'), 'buildings') +
      kinds.map(function (k) { return chip(k, t(k), KIND_ICON[k] || 'bed'); }).join('') + '</div>';
  }

  /* Every place, as plain links (and what search engines read) */
  function placesNav(api) {
    var places = HAVN_SCHOOLS.concat(window.HAVN_LANDMARKS || []);
    return '<nav class="hm2-places" aria-labelledby="hm-pl-t"><h2 id="hm-pl-t">' + esc(t('Browse rooms by place')) + '</h2><ul>' +
      places.map(function (p) { return '<li><a href="' + api.url({ place: 'school:' + p.id }) + '" data-link>' + esc(t('Rooms near {place}', { place: p.short })) + '</a></li>'; }).join('') +
      '</ul></nav>';
  }

  HV.render = function (host, api) {
    if (kindNow && !api.count({ avail: true, types: [kindNow] })) kindNow = '';
    host.innerHTML = '<div class="hm2">' +
      '<section class="hm2-top" aria-labelledby="hm-t"><div class="x-shell">' +
        '<h1 id="hm-t" class="hm2-h1">' + esc(t('Boarding houses, bedspaces and rooms for rent in Davao City')) + '</h1>' +
        '<div class="hm-search hm2-search">' + api.searchHtml + '</div>' +
        kindsHtml(api) +
      '</div></section>' +
      '<div class="x-shell">' +
        '<div class="hm2-rows" id="hm2-rows" aria-live="polite">' + rowsHtml(api) + '</div>' + api.sampleNote +
        '<section class="hm2-line" aria-labelledby="hm-safe-t"><div><h2 id="hm-safe-t">' + esc(t('Rent safely')) + '</h2>' +
          '<p>' + esc(t('See the room before you pay anything. Never pay a reservation fee to someone you haven\'t met. ECStay never asks you for payment.')) + '</p></div>' +
          '<a class="hm2-link" href="/help#stay-safe" data-link>' + esc(t('More ways to stay safe')) + '</a></section>' +
        '<section class="hm2-line" aria-labelledby="hm-kb-t"><div><h2 id="hm-kb-t">' + esc(t('Have rooms to rent? List them free.')) + '</h2>' +
          '<p>' + esc(t('Renters near your place find you, save you and message you. We check every listing within a day.')) + '</p></div>' +
          '<a class="hm2-btn" href="/list" data-link>' + esc(t('List your place')) + '</a></section>' +
        placesNav(api) +
      '</div>' + api.foot + '</div>';
    bindRows(host);
    bindKinds(host, api);
  };

  /* Rows: the arrows move a row by about its width, and say when there is nothing more that way. */
  function bindRows(host) {
    $$('.hrow', host).forEach(function (row) {
      var tr = $('.hrow-track', row), prev = $('[data-hr="-1"]', row), next = $('[data-hr="1"]', row);
      var sync = function () { prev.disabled = tr.scrollLeft < 4; next.disabled = tr.scrollLeft + tr.clientWidth >= tr.scrollWidth - 4; };
      row.addEventListener('click', function (e) {
        var b = e.target.closest('[data-hr]'); if (!b) return;
        tr.scrollBy({ left: +b.getAttribute('data-hr') * tr.clientWidth * .9, behavior: window.Scene && Scene.RM ? 'auto' : 'smooth' });
      });
      tr.addEventListener('scroll', sync, { passive: true }); sync();
    });
    if (window.H && H.bindSlides) H.bindSlides(host);
  }
  /* The row of kinds filters every row in place. */
  function bindKinds(host, api) {
    var row = $('.hm2-kinds', host), box = $('#hm2-rows', host);
    if (!row || !box) return;
    row.addEventListener('click', function (e) {
      var b = e.target.closest('[data-kind]'); if (!b || b.classList.contains('on')) return;
      kindNow = b.getAttribute('data-kind');
      $$('[data-kind]', row).forEach(function (x) { var on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
      box.innerHTML = rowsHtml(api);
      bindRows(host);
    });
  }

  /* Phones: the bottom bar slides away while scrolling down the home page and comes back on the way up. */
  var lastY = 0;
  window.addEventListener('scroll', function () {
    var nav = document.getElementById('bottom-nav'), home = document.getElementById('view-home');
    if (!nav) return;
    if (!home || home.hidden || !home.querySelector('.hm2')) { nav.classList.remove('away'); return; }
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
