/* ECStay — home page (redesign draft, 29 Nov 2026): headline and search, then the rooms as rows beside the street plan,
 * rows of rooms, and the closing cards + place links (the questions live in llms.txt). Line icons from the sprite in index.html. */
(function () {
  var HV = (window.HomeView = {});

  // A line icon in a round badge.
  function ic(name, cls) { return '<span class="' + cls + '" aria-hidden="true">' + H.icon(name) + '</span>'; }

  var KIND_ICON = { mall: 'bag', hospital: 'hospital', work: 'briefcase' };

  /* Room types. On a computer the search has its own "Room type" box, so the header carries no second set (the app
   * shell still asks for one: it gets nothing). On phones and tablets, where that box is not shown, the types are a
   * plain row of links under the search, in the same style as the "Rooms near" places. No icons: the words say it. */
  HV.tabs = function () { return ''; };
  function typeLinks(api) {
    return '<p class="hero-near hero-types"><span>' + H.esc(t('Room type')) + '</span><span class="hp-c">' + HAVN_ROOM_TYPES.map(function (x) {
      return '<a href="' + api.url({ types: [x] }) + '" data-link>' + H.esc(t(x)) + '</a>';
    }).join('') + '</span></p>';
  }

  function rows() {
    var near = function (id) { var p = H.school(id); return { icon: p.kind ? KIND_ICON[p.kind] : 'cap', title: t('Rooms near {place}', { place: p.short }), s: { place: 'school:' + id }, school: id }; };
    return [
      near('gmall'),
      { icon: 'sparkle', title: t('Available now'), s: { avail: true } },
      near('nccc-vp'),
      { icon: 'wallet', title: t('{p} a month and below', { p: H.peso(5000) }), s: { max: 5000, sort: 'low' } },
      near('addu'),
      { icon: 'bath', title: t('With their own CR'), s: { amen: ['own-cr'] } },
    ];
  }

  /* The first screen (redesign, 29 Nov 2026): the keyword headline at a reading size, one line on what the site does,
   * the search and a few well-known places. The rooms themselves start right under it (find()). */
  var HERO_PLACES = ['gmall', 'sm-lanang', 'abreeza', 'addu', 'um', 'usep'];
  function top(api) {
    var near = HERO_PLACES.map(function (id) { return H.school(id); }).filter(function (p) { return p && api.count({ place: 'school:' + p.id }) > 0; });
    return '<section class="top hero uh" aria-labelledby="top-t"><div class="top-in">' +
      '<div class="top-copy">' +
        '<h1 id="top-t">' + H.esc(t('Boarding houses, bedspaces and rooms for rent in Davao City')) + '</h1>' +
        '<p class="hero-sub">' + H.esc(t('Find a place near your school or work, with the walking time, the monthly price and the exact spot on the map.')) + '</p></div>' +
      '<div class="top-search">' + api.searchHtml + '</div>' +
      (near.length ? '<p class="hero-near"><span>' + H.esc(t('Rooms near')) + '</span><span class="hp-c">' + near.map(function (p) {
        return '<a href="' + api.url({ place: 'school:' + p.id }) + '" data-link>' + H.esc(p.short) + '</a>';
      }).join('') + '</span></p>' : '') +
      typeLinks(api) +
    '</div></section>';
  }

  /* The street plan (/assets/scene/davao-streets.webp): the real streets of central Davao (OpenStreetMap), drawn
   * without labels in the page's own colours, between these corners. Price pins, school marks and walk lines are
   * placed from the same coordinates the listings and schools use, so what it shows is true. A walk line is straight
   * because the walking time is worked out from the straight distance (H.walkMin). */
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
    // A room very close to its school: the minutes go above the price and the school's name under its dot, so nothing covers anything.
    var near = function (s) { return Math.sqrt(Math.pow(s.a.x - s.b.x, 2) + Math.pow(s.a.y - s.b.y, 2)) < 11 && s.a.y > 20; }, under = {};
    // ...and when the school is above the room, the price hangs below its point instead of standing on it.
    var down = function (s) { return !!s.school && near(s) && s.b.y < s.a.y - 2 && s.a.y < 86; };
    shown.forEach(function (s) { if (s.school) { walked[s.school.id] = true; if (near(s) && s.b.y >= s.a.y - 2) under[s.school.id] = true; } });
    Object.keys(walked).concat(PLAN_LABELS).forEach(function (id, n, all) {
      if (all.indexOf(id) !== n) return;
      var p = H.school(id); if (!p) return;
      var q = onPlan(p); if (q.x < 4 || q.x > 96 || q.y < 5 || q.y > 95) return;
      for (var i = 0; i < placed.length; i++) if (Math.abs(placed[i].x - q.x) < 14 && Math.abs(placed[i].y - q.y) < 6) return;
      if (!walked[id]) for (var k = 0; k < shown.length; k++) if (Math.abs(shown[k].a.x - q.x) < 12 && Math.abs(shown[k].a.y - q.y) < 8) return;
      placed.push(q);
      pins += '<span class="plan-pin' + (q.x > 82 ? ' flip' : '') + (walked[id] ? ' on' : '') + (under[id] ? ' under' : '') + '" style="left:' + pc(q.x) + ';top:' + pc(q.y) + '"><i></i>' + H.esc(p.short) + '</span>';
    });
    var lines = '', marks = '';
    shown.forEach(function (s) {
      var l = s.l;
      if (s.school) {
        lines += '<line data-for="' + l.id + '" x1="' + s.b.x.toFixed(2) + '" y1="' + s.b.y.toFixed(2) + '" x2="' + s.a.x.toFixed(2) + '" y2="' + s.a.y.toFixed(2) + '" vector-effect="non-scaling-stroke"/>';
        var close = near(s);
        marks += '<span class="plan-walk' + (close ? ' by-pin' : '') + (down(s) ? ' below' : '') + '" data-for="' + l.id + '" style="left:' + pc(close ? s.a.x : (s.a.x + s.b.x) / 2) + ';top:' + pc(close ? s.a.y : (s.a.y + s.b.y) / 2) + '">' + H.icon('walk') + H.esc(t('About {n} min', { n: s.min })) + '</span>';
      }
      marks += '<a class="plan-price' + (down(s) ? ' down' : '') + '" data-for="' + l.id + '" href="/room/' + l.id + '" data-link style="left:' + pc(s.a.x) + ';top:' + pc(s.a.y) + '" aria-label="' + H.esc(App.cardTitle(l) + ', ' + H.peso(l.price) + ' ' + t('/ month')) + '"><b>' + H.peso(l.price) + '</b></a>';
    });
    return '<figure class="plan" aria-label="' + H.esc(t('Street map of central Davao')) + '">' +
      '<div class="plan-map"><img class="plan-img" src="/assets/scene/davao-streets-920.webp" srcset="/assets/scene/davao-streets-920.webp 920w, /assets/scene/davao-streets.webp 1840w" sizes="(min-width: 1024px) 480px, 100vw" width="920" height="780" alt="" loading="lazy" decoding="async">' +
      '<div class="plan-pins" aria-hidden="true">' + pins + '</div>' +
      '<svg class="plan-route" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">' + lines + '</svg>' + marks + '</div>' +
      '<figcaption class="plan-cap">' + (lines ? '<span class="plan-est">' + H.esc(t('Walking times are estimates. A line points to the nearest school; it is not the route.')) + '</span>' : '') +
      '<a class="plan-open" href="' + api.url({}) + '" data-link>' + H.esc(t('Open the full map')) + H.icon('arrow-right') + '</a>' +
      '<a class="plan-credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a></figcaption>' +
    '</figure>';
  }

  HV.streetPlan = function (list) { return plan({ url: function () { return '/rooms'; } }, list || []); };

  /* One room as a row: the photo, what and where, the walk, who can stay, and what it costs to move in. */
  function findRow(l, first) {
    var adv = l.advance == null ? 1 : l.advance, dep = l.deposit == null ? 1 : l.deposit;
    var title = App.cardTitle(l), bath = l.bath === 'own' ? t('Own CR') : t('Shared CR');
    var from = (l.rooms || []).some(function (r) { return r.price && r.price !== l.price; });
    return '<li class="hr' + (l.status === 'full' ? ' is-full' : '') + '" data-id="' + l.id + '"><a href="/room/' + l.id + '" data-link>' +
      '<img src="' + H.photo(l.photos[0], 640) + '" width="640" height="480" alt="" decoding="async" ' + (first ? 'fetchpriority="high"' : 'loading="lazy"') + '>' +
      '<span class="hr-b">' +
        '<span class="hr-t"><b>' + H.esc(title) + '</b>' + (l.sample ? '<span class="tag">' + H.esc(t('Sample')) + '</span>' : '') + '</span>' +
        (title !== l.name ? '<span class="hr-name">' + H.esc(l.name) + '</span>' : '') +
        (l.plan === 'verified' || l.plan === 'premium' ? '<span class="card-ver hr-ver">' + (App.verIcon || '') + '<span>' + H.esc(t('Verified Keeper')) + '</span></span>' : '') +
        '<span class="hr-walk">' + H.icon('walk') + '<span>' + H.esc(H.nearText(l)) + '</span></span>' +
        '<span class="hr-meta">' + H.esc(H.genderLabel(l.gender) + ' · ' + bath) + ' · <em class="st-' + l.status + '">' + H.esc(H.statusLabel(l)) + '</em></span>' +
        (!l.sample && l.reviewedAt ? '<span class="hr-chk">' + H.icon('check') + '<span>' + H.esc(t('Checked by ECStay on {date}', { date: new Date(l.reviewedAt).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' }) })) + '</span></span>' : '') +
        '<span class="hr-price">' + (from ? H.esc(t('From')) + ' ' : '') + '<strong>' + H.peso(l.price) + '</strong> ' + H.esc(t('/ month')) +
          (adv + dep ? '<small>' + H.esc(t('{amt} to move in', { amt: H.peso(l.price * (adv + dep)) })) + '</small>' : '') + '</span>' +
      '</span></a></li>';
  }
  /* Rooms as rows beside the plan that shows where each one is. With only a handful listed, every room once; with
     many, the first few that sit on the plan (`total` is how many are listed in all). */
  function find(api, all, total) {
    return '<section class="hfind" aria-labelledby="hfind-t">' +
      '<div class="h-head"><h2 id="hfind-t">' + H.esc(t('Rooms in Davao City')) + '</h2>' +
        '<p class="hfind-n">' + H.esc(t('{n} listed', { n: total || all.length })) + '</p>' +
        '<a class="hrow-all" href="' + api.url({}) + '" data-link>' + H.esc(t('See all')) + H.icon('arrow-right') + '</a></div>' +
      '<div class="hfind-body"><ul class="hfind-list">' + all.map(function (l, n) { return findRow(l, n === 0); }).join('') + '</ul>' +
      plan(api, all) + '</div></section>';
  }
  // Whether a room's pin lands on the street plan (the same margins plan() keeps).
  function onPlanArea(l) { if (typeof l.lat !== 'number') return false; var a = onPlan(l); return a.x >= 7 && a.x <= 93 && a.y >= 9 && a.y <= 93; }
  // Pointing at a row lights its pin and walk line on the plan, and the other way round.
  function bindFind(host) {
    var sec = host.querySelector('.hfind'); if (!sec) return;
    var set = function (id) {
      Array.prototype.forEach.call(sec.querySelectorAll('[data-for], .hr'), function (el) {
        el.classList.toggle('on', !!id && (el.getAttribute('data-for') || el.getAttribute('data-id')) === id);
      });
      sec.classList.toggle('has-on', !!id);
    };
    var idOf = function (e) { var el = e.target.closest('.hr, .plan-price'); return el ? el.getAttribute('data-id') || el.getAttribute('data-for') : null; };
    sec.addEventListener('pointerover', function (e) { if (e.pointerType === 'mouse') set(idOf(e)); });
    sec.addEventListener('pointerleave', function () { set(null); });
    sec.addEventListener('focusin', function (e) { set(idOf(e)); });
    sec.addEventListener('focusout', function () { set(null); });
    tidyPlan(sec);
  }

  /* With several rooms on the plan, one label can land on another. Where it would cover something, a school name
     that no walk line points to is left off first, then a walk time (the row beside the plan says it too). The
     labels are placed in % of the plan, so this runs again when the plan changes size and once the fonts are in. */
  var tidyNow = null, tidyT = 0;
  window.addEventListener('resize', function () { clearTimeout(tidyT); tidyT = setTimeout(function () { if (tidyNow) tidyNow(); }, 150); });
  function tidyPlan(sec) {
    var plan = sec.querySelector('.plan'); if (!plan) { tidyNow = null; return; }
    var all = function (q) { return Array.prototype.slice.call(plan.querySelectorAll(q)); };
    var walks = all('.plan-walk'), pins = all('.plan-pin'), prices = all('.plan-price');
    var R = function (e) { return e.getBoundingClientRect(); };
    var hit = function (a, b) { return a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1; };
    var shown = function (e) { return e.style.display !== 'none'; };
    var run = function () {
      walks.concat(pins).forEach(function (e) { e.style.display = ''; });
      if (!plan.offsetWidth) return;   // not shown (phones): nothing to measure
      pins.forEach(function (s) {
        if (s.classList.contains('on')) return;
        var r = R(s);
        if (prices.concat(walks).some(function (x) { return hit(r, R(x)); })) s.style.display = 'none';
      });
      walks.forEach(function (w, i) {
        var r = R(w), id = w.getAttribute('data-for');
        if (prices.some(function (p) { return p.getAttribute('data-for') !== id && hit(r, R(p)); }) ||
            pins.some(function (s) { return shown(s) && hit(r, R(s)); }) ||
            walks.slice(0, i).some(function (o) { return shown(o) && hit(r, R(o)); })) w.style.display = 'none';
      });
    };
    tidyNow = run;
    run();
    requestAnimationFrame(function () { if (tidyNow === run) run(); });   // in case the page was not on screen yet
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (tidyNow === run) run(); });
  }

  function rowHtml(api, r, idx, list, few) {
    return '<section class="hrow' + (few ? ' few' : '') + '" aria-labelledby="row-' + idx + '">' +
      '<div class="h-head"><h2 id="row-' + idx + '">' + H.esc(r.title) + '</h2>' +
        '<a class="hrow-all" href="' + api.url(r.s) + '" data-link>' + H.esc(t('See all')) + H.icon('arrow-right') + '</a>' +
      '</div>' +
      '<div class="hrow-body">' +
        '<div class="hrow-nav"><button type="button" class="hrow-btn" data-row-step="-1" aria-label="' + H.esc(t('Previous')) + '">' + H.icon('chev-left') + '</button>' +
        '<button type="button" class="hrow-btn" data-row-step="1" aria-label="' + H.esc(t('Next')) + '">' + H.icon('chev-right') + '</button></div>' +
      '<div class="hrow-track">' + list.map(function (l) { return api.card(l, false, { single: true, school: r.school }); }).join('') + '</div>' +
    '</div></section>';
  }

  /* The rooms. With only a handful listed, one list beside the street plan shows them all once (several rows would
   * repeat the same rooms). With many, the plan still opens the page with the first 6 rooms that sit on it (in the
   * list's own order, so paid plans first), then themed rows. In a row, rooms not shown above come first, so each
   * row opens with something new (a row sorted by price keeps its order); a row with nothing new is left out.
   * With none yet, a short note instead of an empty page. */
  function rooms(api) {
    var all = api.list({});
    if (!all.length && window.ECS && !ECS.listingsLoaded) return '<section class="h-loading">' + H.loadingRows(3) + '</section>';
    if (!all.length && window.ECS && ECS.listingsFailed) return '<section class="h-loading">' + H.loadFailed() + '</section>';
    if (!all.length) {
      return '<section class="h-empty">' + ic('home', 'h-ic') + '<div><h2>' + H.esc(t('The first boarding houses are being added')) + '</h2>' +
        '<p>' + H.esc(t('We review every listing before it goes live. Have a place to rent out? You can list it now.')) + '</p></div>' +
        '<a class="btn btn-primary" href="/list" data-link>' + H.esc(t('Become a Keeper')) + '</a></section>';
    }
    if (all.length <= 8) return find(api, all);
    // The first 6 on the plan whose price pins and walk times do not cover each other (a pin is about 13% of the
    // plan wide and 7% high; the walk time sits beside it).
    var seen = {}, first = [];
    all.filter(onPlanArea).forEach(function (l) {
      if (first.length >= 6) return;
      var a = onPlan(l);
      if (first.some(function (f) { var b = onPlan(f); return Math.abs(a.x - b.x) < 16 && Math.abs(a.y - b.y) < 11; })) return;
      first.push(l);
    });
    first.forEach(function (l) { seen[l.id] = true; });
    return (first.length >= 3 ? find(api, first, all.length) : '') + rows().map(function (r, i) {
      var list = api.list(r.s);
      if (list.length < 2) return '';
      if (!r.s.sort) list = list.filter(function (l) { return !seen[l.id]; }).concat(list.filter(function (l) { return seen[l.id]; }));
      var shown = list.slice(0, 8), fresh = shown.filter(function (l) { return !seen[l.id]; }).length;
      if (!fresh) return '';
      shown.forEach(function (l) { seen[l.id] = true; });
      return rowHtml(api, r, i, list, false);
    }).join('');
  }

  function kapiStill() {
    return '<img class="capy-still" src="/assets/capy/kapi.webp" width="360" height="360" alt="" loading="lazy">';
  }

  /* The close: one band for Keepers (Kapi at an evergreen door: "Open your door."), then a plain list of
   * "Rooms near ..." links (the pattern rental sites end their home pages with; also crawlable). */
  function closing(api) {
    var places = HAVN_SCHOOLS.concat(window.HAVN_LANDMARKS || []);
    var pt = function (text) { return '<li>' + H.icon('check') + '<span>' + H.esc(t(text)) + '</span></li>'; };
    return '<section class="end" aria-label="' + H.esc(t('For Keepers')) + '">' +
      '<div class="end-door">' +
        '<div class="end-copy"><p class="hero-eyebrow">' + H.esc(t('For Keepers')) + '</p>' +
          '<h2>' + H.esc(t('Have a place to rent out?')) + ' <span class="end-open">' + H.esc(t('Open your door.')) + '</span></h2>' +
          '<p>' + H.esc(t('Become a Keeper and open your door to students and young workers in Davao.')) + '</p>' +
          '<ul class="end-points">' + pt('Free to list') + pt('About 10 minutes') + pt('We review every listing') + '</ul>' +
          '<a class="btn btn-primary btn-lg" href="/list" data-link>' + H.esc(t('Become a Keeper')) + '</a></div>' +
        '<div class="end-stage" aria-hidden="true"><span class="hero-arch door"></span>' +
          '<div class="capy end-kapi" data-capy="stand">' + kapiStill() + '</div></div>' +
      '</div>' +
      '<nav class="end-links" aria-labelledby="end-links-t"><h2 id="end-links-t">' + H.esc(t('Browse rooms by place')) + '</h2><ul>' +
        places.map(function (p) {
          return '<li><a href="' + api.url({ place: 'school:' + p.id }) + '" data-link>' + H.esc(t('Rooms near {place}', { place: p.short })) + '</a></li>';
        }).join('') + '</ul></nav>' +
    '</section>';
  }

  HV.render = function (host, api) {
    host.innerHTML = '<div class="home">' + top(api) +
      '<div class="home-wrap">' +
        '<div class="h-rows">' + rooms(api) + api.sampleNote + '</div>' +
      '</div>' +
      closing(api) + api.footScene +
    '</div>';
    bindRows(host);
    bindFind(host);
    startCapy(host);
  };

  /* Kapi the capybara: the painted picture first, then the moving 3D Kapi when the browser can draw it. Since
   * 19 Nov 2026 the 3D Kapi is made from that same picture (Meshy 7, clips Idle / Wave / Talk / Walk), so the two
   * match. The picture stays on data saver, slow connections or without WebGL: it breathes, says hello, and hops
   * when tapped. The one at the top starts when the page is idle; the others when they come near the screen. */
  function startCapy(host) {
    var els = Array.prototype.slice.call(host.querySelectorAll('[data-capy]'));
    if (!els.length) return;
    els.forEach(function (el, i) {
      var hello = function () {
        el.classList.add('talk'); clearTimeout(el.__talkT);
        el.__talkT = setTimeout(function () { el.classList.remove('talk'); }, 2600);
      };
      // The picture's own tap (the 3D Kapi has his own once he is there).
      el.addEventListener('click', function () { if (el.classList.contains('live')) return; el.classList.remove('hop'); void el.offsetWidth; el.classList.add('hop'); hello(); });
      el.addEventListener('animationend', function (e) { if (e.animationName === 'capy-hop') el.classList.remove('hop'); });
    });
    // The 3D model is about 2.5 MB: skip it on data saver or slow connections (the pictures stay).
    var net = navigator.connection;
    if (net && (net.saveData || /(^|-)2g|3g/.test(net.effectiveType || ''))) return;
    var c = document.createElement('canvas');
    var ok = !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
    if (!ok) return;
    var mod = null;
    var mount = function (el) {
      mod = mod || import('/assets/js/capy.js');
      mod.then(function (m) { m.mount(el); }).catch(function () { /* the still picture stays */ });
    };
    var rest = els;
    if (!window.IntersectionObserver) { rest.forEach(mount); return; }
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); mount(e.target); } });
    }, { rootMargin: '400px 0px' });
    rest.forEach(function (el) { io.observe(el); });
  }

  /* Row arrows: scroll a page of cards; disabled at either end, hidden when everything fits. */
  function bindRows(host) {
    Array.prototype.forEach.call(host.querySelectorAll('.hrow'), function (sec) {
      var track = sec.querySelector('.hrow-track'), nav = sec.querySelector('.hrow-nav');
      var prev = sec.querySelector('[data-row-step="-1"]'), next = sec.querySelector('[data-row-step="1"]');
      function paint() {
        var max = track.scrollWidth - track.clientWidth;
        nav.hidden = max < 4;
        prev.disabled = track.scrollLeft < 4;
        next.disabled = track.scrollLeft > max - 4;
        // the arrows sit at the middle of the photos, on the left and right edges
        var media = sec.querySelector('.card-media'), body = sec.querySelector('.hrow-body');
        if (media && body) body.style.setProperty('--mid', (media.getBoundingClientRect().top - body.getBoundingClientRect().top + media.offsetHeight / 2) + 'px');
      }
      sec.addEventListener('click', function (e) {
        var b = e.target.closest('[data-row-step]'); if (!b) return;
        track.scrollBy({ left: +b.getAttribute('data-row-step') * track.clientWidth * 0.9, behavior: 'smooth' });
      });
      track.addEventListener('scroll', paint, { passive: true });
      if (window.ResizeObserver) new ResizeObserver(paint).observe(track);
      paint();
    });
  }
})();
