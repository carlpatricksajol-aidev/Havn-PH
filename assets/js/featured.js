/* ECStay — Featured rooms, the "room postcards" (Carl's own page, design/featured-showcase, 21 Dec 2026: "check this
 * one here. Make this live"). The same section on the home page and on /rooms.
 *
 * Featured = the Premium plan only (Carl, 21 Dec 2026: "featured rooms are actually our top clients... We need to
 * retain them"). The home page shows every Premium room; /rooms shows the ones that match the search, plus a few
 * close matches that say why they are close. No filter on the home page hides one, and each visit starts with a
 * different Keeper.
 *
 * It is drawn inside a shadow root with its own stylesheet (assets/css/featured.css): the design's class names are
 * short ones (.cover, .actions, .primary, .sort) that havn.css also uses. So the page's click handlers do not see
 * inside it: saving, opening a room and the sign-of-life events are done here.
 *
 * Events (bubble out of the box as 'ecstay:featured', detail { kind, id, photo }): impression, tour_open,
 * tour_photo, tour_save_toggle, tour_cost, tour_detail. */
(function () {
  var F = (window.Featured = {});
  var RM = matchMedia('(prefers-reduced-motion: reduce)');
  function $(s, r) { return r.querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call(r.querySelectorAll(s)); }
  function esc(s) { return H.esc(s); }
  function line(path) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + path + '"/></svg>'; }
  var ICON = {
    prev: line('M15 5l-7 7 7 7'),
    next: line('M9 5l7 7-7 7'),
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>',
    play: line('M8 5l11 7-11 7z'),
    open: line('M5 11h10.2l-4-4L13 5.2 20 12l-7 6.8-1.8-1.8 4-4H5z'),
    heart: line('M12 20.5 4.2 12.8a4.9 4.9 0 0 1 7-6.9l.8.8.8-.8a4.9 4.9 0 0 1 7 6.9z'),
    x: line('M6 6l12 12M18 6L6 18'),
    camera: line('M3 6h5l2-3h4l2 3h5v14H3zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0'),
    pin: line('M20 10q0 5-8 12-8-7-8-12a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0'),
    grid: line('M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z'),
    expand: line('M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6')
  };

  /* ---------- the stylesheet: fetched once, then put inside every box ---------- */
  var css = null, cssAsked = null;
  function styles() {
    if (!cssAsked) cssAsked = fetch('/assets/css/featured.css').then(function (r) { if (!r.ok) throw 0; return r.text(); })
      .then(function (text) { css = text; }, function () { cssAsked = null; });   // could not load: asked again next time
    return cssAsked;
  }
  styles();

  /* ---------- which rooms, in what order ---------- */
  // Each visit starts with a different Keeper, and keeps that order on every page of the visit.
  var turn = 0;
  try {
    turn = +sessionStorage.getItem('ecs-feat-turn');
    if (!turn) { turn = 1 + Math.floor(Math.random() * 1e6); sessionStorage.setItem('ecs-feat-turn', turn); }
  } catch (e) { turn = Math.floor(Date.now() / 36e5); }
  F.turns = function (list) { var k = list.length ? turn % list.length : 0; return list.slice(k).concat(list.slice(0, k)); };
  // Premium rooms that can be rented: never a full one, never one without a photo.
  F.premium = function () {
    return HAVN_LISTINGS.filter(function (l) { return l.plan === 'premium' && l.status !== 'full' && l.photos && l.photos.length; });
  };

  function places() {
    return HAVN_SCHOOLS.concat(window.HAVN_LANDMARKS || []).map(function (p) { return { id: p.id, short: p.short, kind: p.kind || 'school', ref: p }; });
  }
  function view(l) {
    var pr = H.priceRange(l), has = function (a) { return (l.amenities || []).indexOf(a) !== -1; };
    return {
      l: l, id: l.id, name: l.name, title: App.cardTitle(l), area: l.area || '', type: l.type, min: pr.lo, range: pr.hi > pr.lo,
      price: H.priceText(l), photos: l.photos.map(function (p) { return H.photo(p, 1200); }), small: l.photos.map(function (p) { return H.photo(p, 640); }),
      sample: !!l.sample, wifi: has('wifi'), aircon: has('aircon'), adv: l.advance, dep: l.deposit
    };
  }

  var destination = '';      // the place the person checks their walk to, kept between the home page and /rooms
  // Pop-ups open right now (the tour, Compare, the walk picker...). They sit in a shadow root, out of sight of
  // document.querySelector, so the Keeper pop-up asks here before it opens (landlord.js canShow).
  var openPops = 0;
  F.busy = function () { return openPops > 0; };

  // Miniature landmarks, drawn on a shared 48-unit baseline.
  var facades = {
    work: '<path class="ink" d="M6 41V18l13-5v28z"/><path class="pine" d="M15 41V9l16-5v37z"/>' +
      '<path class="ink" d="M31 4l7 5v32h-7z"/><path class="trim" d="M15 9l16-5 7 5M9 22v13M12 21v14"/>' +
      '<path class="glass" d="M19 14l8-2m-8 7 8-2m-8 7 8-2m-8 7 8-2m-8 7 8-2"/>' +
      '<path class="brass" d="M28 41V25l9-3 6 4v15z"/><path class="ink" d="M37 22l6 4v15h-6z"/>' +
      '<path class="light" d="M31 28v9m3-10v10"/>',
    mall: '<path class="pine" d="M7 16h34v25H7z"/><path class="ink" d="M9 12h30v5H9z"/>' +
      '<path class="brass" d="M17 12V7h14v5z"/><path class="light" d="M20 9.5h8"/>' +
      '<path class="paper" d="M10 24h12v12H10zM26 24h11v17H26z"/><path class="brass" d="M28 26h7v15h-7z"/>' +
      '<path class="glass" d="M12 31l5-5m-1 7 4-4"/>' +
      '<g class="awning"><path class="paper" d="M8 14h32l4 7q-4 6-8 1-4 5-8 0-4 5-8 0-4 5-8 0-4 5-8-1z"/>' +
      '<path class="brass" d="M8 14h6l-2 8q-4 5-8-1zm13 0h6l1 8q-4 5-8 0zm13 0h6l4 7q-4 6-8 1z"/></g>',
    school: '<path class="trim" d="M24 3v9"/><path class="brass flag" d="M24 3q5-2 10 0v5q-5-2-10 0z"/>' +
      '<path class="pine" d="M7 20h34v18H7z"/><path class="ink" d="M3 19l21-10 21 10v3H3z"/>' +
      '<path class="trim" d="M3 19l21-10 21 10M6 22h36"/><circle class="brass" cx="24" cy="16.5" r="2.6"/>' +
      '<path class="paper" d="M10 23h4v14h-4zM18 23h4v14h-4zM26 23h4v14h-4zM34 23h4v14h-4z"/>' +
      '<path class="brass" d="M6 37h36v3H6z"/><path class="ink" d="M4 40h40v2H4z"/>',
    hospital: '<path class="pine" d="M4 41V18h40v23z"/><path class="ink" d="M13 41V8h22v33z"/>' +
      '<path class="trim" d="M13 8h22M4 18h8m24 0h8"/>' +
      '<path class="glass" d="M7 23h3m-3 5h3m-3 5h3m28-10h3m-3 5h3m-3 5h3"/>' +
      '<path class="brass cross" d="M22 12h4v4h4v4h-4v4h-4v-4h-4v-4h4z"/>' +
      '<path class="paper" d="M18 41V30h12v11z"/><path class="brass" d="M15 28h18v3H15z"/><path class="trim" d="M24 32v9"/>'
  };
  function landmark(kind) {
    return '<svg aria-hidden="true" class="miniPlace ' + kind + '" viewBox="0 0 48 48"><ellipse cx="24" cy="42" rx="21" ry="2.2" fill="#173c331a"/><circle class="sun" cx="35" cy="13" r="9" fill="#f8e8bd"/><g class="building">' + (facades[kind] || facades.school) + '</g><path class="spark" d="M7 4Q7 10 2 10Q7 10 7 16Q7 10 12 10Q7 10 7 4Z"/></svg>';
  }

  /* Draws the section into host. listings: the rooms, in order. o: { sub: a line under the title, place: the school
   * or place of the search (a HAVN_SCHOOLS / HAVN_LANDMARKS entry), close: { id: why this one is a close match },
   * max: the search's monthly budget, type: the one room type searched, near: the walk "near" allows in minutes }.
   * Drawing the same rooms for the same search again keeps the room the person is on. */
  F.mount = function (host, listings, o) {
    o = o || {};
    listings = listings || [];
    var key = JSON.stringify([listings.map(function (l) { return [l.id, l.price, (l.photos || []).length]; }), !!o.results, o.sub || '', o.place ? o.place.id : '', o.close || {}, o.max || 0, o.type || '', HAVN_I18N.get()]);
    if (host.fxKey === key && host.fxStop) return;
    F.unmount(host);
    host.hidden = true;
    if (!listings.length) return;
    host.fxKey = key;
    var live = true;
    host.fxStop = function () { live = false; };
    if (css == null) { styles().then(function () { if (live && css != null) { host.fxKey = null; F.mount(host, listings, o); } }); return; }
    host.hidden = false;
    var root = host.shadowRoot || host.attachShadow({ mode: 'open' });
    var list = listings.map(view);
    root.innerHTML = '<style>' + css + '</style>' + shell(list.length, o.sub);
    var stop = showcase(host, root, list, o);
    host.fxStop = function () { live = false; stop(); };
  };
  F.unmount = function (host) {
    if (!host) return;
    if (host.fxStop) host.fxStop();
    host.fxStop = host.fxKey = null;
    if (host.shadowRoot) host.shadowRoot.innerHTML = '';
  };

  function shell(n, sub) {
    return '<section class="fx" aria-labelledby="fx-t"><header class="fx-title"><div><h2 id="fx-t">' + esc(t('Featured rooms')) + '</h2><small>' + esc(t('Sponsored')) + '</small></div><div>' +
      (n > 1 ? '<button class="all">' + ICON.grid + ' ' + esc(t('See all {n}', { n: n })) + '</button><button class="round prev" aria-label="' + esc(t('Previous room')) + '">' + ICON.prev + '</button><button class="round next" aria-label="' + esc(t('Next room')) + '">' + ICON.next + '</button>' : '') + '</div></header>' +
      (sub ? '<p class="sub">' + esc(sub) + '</p>' : '') + '<div class="postcard"></div><div class="strip"></div><dialog class="album"></dialog><div class="feedback" role="status"></div></section>';
  }

  function showcase(host, root, list, o) {
    var sec = $('.fx', root), album = $('.album', sec), card = $('.postcard', sec), strip = $('.strip', sec);
    var at = function (s) { return $(s, sec); };
    var index = 0, photo = 0, timer, start, mode = 'all', picks = [], sheet = null;
    var all = places();
    var place = function (id) { return all.filter(function (p) { return p.id === id; })[0] || null; };
    var activePlace = o.place ? place(o.place.id) : place(destination);

    function signal(kind, r, extra) {
      host.dispatchEvent(new CustomEvent('ecstay:featured', { bubbles: true, composed: true, detail: Object.assign({ kind: kind, id: r.id }, extra || {}) }));
    }
    // Measure visible rooms individually in search and the active postcard on home.
    var seen = {}, inView = false;
    function impress() { var r = list[index]; if (inView && !seen[r.id]) { seen[r.id] = 1; signal('impression', r); } }
    var watch = new IntersectionObserver(function (es) {
      if (o.results) {
        es.forEach(function (e) {
          var r = list[+e.target.dataset.choice];
          if (e.intersectionRatio >= .5 && !seen[r.id]) { seen[r.id] = 1; signal('impression', r); }
        });
        return;
      }
      inView = es[es.length - 1].intersectionRatio >= .5; impress(); }, { threshold: .5 });
    if (!o.results) watch.observe(host);

    // The page behind does not scroll while a pop-up is open (H.lockScroll counts, so every lock is given back once).
    function show(d) { if (!d.open) d.showModal(); if (!d.fxLock) { d.fxLock = true; openPops++; H.lockScroll(true); } }
    function release(d) { if (d.fxLock) { d.fxLock = false; openPops--; H.lockScroll(false); } }
    function shut(d) { if (d.open) d.close(); release(d); }

    function bath(r) { return t(r.l.bath === 'own' ? 'Own CR' : 'Shared CR'); }
    function from(r) { return r.range ? t('From') + ' ' : ''; }
    function cost(r) { return r.dep == null || r.adv == null ? t('Ask the Keeper') : from(r) + H.peso((Number(r.dep) + Number(r.adv)) * r.min); }
    function distance(r) { return H.nearText(r.l, activePlace ? activePlace.id : null); }
    function closeNote(r) { return o.close && o.close[r.id] ? '<small class="miss">' + esc(o.close[r.id]) + '</small>' : ''; }
    function where(r) { return esc(r.area ? r.area + ' · Davao City' : 'Davao City'); }
    function feedback(text) {
      var el = at('.feedback'); el.innerHTML = '<img src="/assets/kapi/wave.webp" alt="">' + esc(text);
      el.classList.add('visible'); clearTimeout(timer); timer = setTimeout(function () { el.classList.remove('visible'); }, 2100);
    }
    function saveBtn(r) {
      var on = H.saved.has(r.id);
      return '<button class="love" data-save="' + esc(r.id) + '" aria-label="' + esc(t(on ? 'Remove from saved' : 'Save this room')) + '" aria-pressed="' + on + '">' + ICON.heart + '</button>';
    }
    function gallery(r) {
      return '<div class="snap"><button class="cover" aria-label="' + esc(t('Photo tour') + ' ' + r.name) + '" data-tour="' + index + '"><img src="' + esc(r.photos[0]) + '" alt="' + esc(r.title) + '"><span>' + ICON.camera + ' ' + esc(t('Photo tour')) + '</span></button>' + saveBtn(r) +
        (r.photos.length > 1 ? '<button class="print" data-tour="' + index + '" data-photo="1" aria-label="' + esc(t('See more photos')) + '"><img src="' + esc(r.small[1]) + '" alt=""></button>' : '') + '</div>';
    }
    function details(r) {
      return '<div class="caption"><div class="where">' + ICON.pin + where(r) + (r.sample ? ' <small>' + esc(t('Sample')) + '</small>' : '') + '</div>' + closeNote(r) +
        '<h3>' + esc(r.name) + '</h3><p class="facts">' + [t(r.type), bath(r), H.genderLabel(r.l.gender), r.aircon ? t('Aircon') : r.wifi ? t('Wi-Fi') : ''].filter(Boolean).map(esc).join(' &nbsp;·&nbsp; ') + '</p>' +
        '<div class="walk"><img src="/assets/kapi/map.webp" alt="Kapi"><svg class="trail" viewBox="0 0 72 32" aria-hidden="true"><path d="M1 26C16 34 47 0 28 4S38 39 64 10M55 11L66 7 65 18"/></svg><div><b>' + esc(distance(r)) + '</b><button class="destination">' + (activePlace ? landmark(activePlace.kind) : '') + esc(t('Check my walk')) + ' ' + ICON.next + '</button></div></div>' +
        '<div class="rent"><strong>' + esc(r.price) + '</strong> ' + esc(t('/ month')) + '</div><button class="cost">' + esc(t('Move-in estimate')) + ' · ' + esc(cost(r)) + ' ' + ICON.next + '</button>' +
        '<div class="actions"><button class="primary" data-tour="' + index + '">' + esc(t('Explore room')) + ' ' + ICON.open + '</button>' + (list.length > 1 ? '<button class="compare">' + line('M2 5h8v14H2zM14 5h8v14h-8z') + ' ' + esc(t('Compare')) + '</button>' : '') + '</div></div>';
    }
    // Search shows several independently actionable rooms. Keep the tour and comparison dialogs shared.
    var resize;
    function buildResults() {
      sec.classList.add('searchFx');
      card.className = 'roomRail';
      strip.remove();
      card.innerHTML = list.map(function (r, i) {
        return '<article data-choice="' + i + '"><div class="roomShot"><button data-tour="' + i + '" aria-label="' + esc(t('Photo tour') + ' ' + r.name) + '"><img loading="' + (i < 3 ? 'eager' : 'lazy') + '" src="' + esc(r.small[0]) + '" alt=""><span>' + ICON.camera + ' ' + r.photos.length + '</span></button>' + saveBtn(r) + '</div>' +
          '<div class="roomInfo"><button class="roomTitle" data-tour="' + i + '">' + esc(r.name) + '</button><p>' + [t(r.type), r.area].filter(Boolean).map(esc).join(' · ') + '</p>' +
          '<button class="routeLink" title="' + esc(t('Check my walk')) + '">' + ICON.pin + '<span></span>' + ICON.next + '</button>' + closeNote(r) +
          '<button class="roomRate" title="' + esc(t('Move-in estimate')) + '"><strong>' + esc(from(r) + H.peso(r.min)) + '</strong> ' + esc(t('/ mo')) + ' ' + ICON.next + '</button>' +
          (list.length > 1 ? '<button class="pairLink">' + line('M2 5h8v14H2zM14 5h8v14h-8z') + esc(t('Compare')) + '</button>' : '') +
          '</div></article>';
      }).join('');
      if (list.every(function (r) { return r.sample; })) at('.fx-title small').textContent += ' · ' + t('Sample');
      else list.forEach(function (r, i) { if (r.sample) $('.roomInfo p', card.children[i]).textContent += ' · ' + t('Sample'); });
      $$('.roomRail article', sec).forEach(function (el) { watch.observe(el); });
      if (list.length < 2) return;
      var prev = at('.prev'), next = at('.next');
      function controls() {
        var max = card.scrollWidth - card.clientWidth;
        prev.hidden = next.hidden = max < 2;
        prev.disabled = card.scrollLeft < 2;
        next.disabled = card.scrollLeft >= max - 2;
      }
      card.onscroll = controls;
      resize = new ResizeObserver(controls);
      resize.observe(card);
      controls();
    }
    function shiftRail(step) {
      var gap = card.children[1].offsetLeft - card.firstElementChild.offsetLeft;
      card.scrollBy({ left: step * gap, behavior: RM.matches ? 'instant' : 'smooth' });
    }
    function select(i, move) {
      index = (i + list.length) % list.length; var r = list[index];
      if (o.results) {
        $$('.routeLink span', card).forEach(function (el, j) { el.textContent = distance(list[j]); });
        if (move) {
          var item = card.children[index];
          card.scrollTo({ left: item.offsetLeft - card.firstElementChild.offsetLeft, behavior: RM.matches ? 'instant' : 'smooth' });
        }
        return;
      }
      card.innerHTML = gallery(r) + details(r);
      if (!RM.matches && move) card.animate([{ opacity: .42, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'ease-out' });
      Array.prototype.forEach.call(strip.children, function (b, k) { b.setAttribute('aria-pressed', k === index); });
      var b = strip.children[index];
      if (b && move) strip.scrollTo({ left: b.offsetLeft - (strip.clientWidth - b.offsetWidth) / 2, behavior: RM.matches ? 'instant' : 'smooth' });
      impress();
    }
    if (o.results) buildResults();
    else if (list.length > 1) strip.innerHTML = list.map(function (r, i) {
      return '<button data-index="' + i + '"><img src="' + esc(r.small[0]) + '" loading="lazy" alt=""><span><b>' + esc(r.area || r.name) + '</b><small>' + H.peso(r.min) + (r.range ? '+' : '') + '</small></span></button>';
    }).join('');

    function open(title, body, kind) {
      mode = kind; album.className = 'album ' + kind; album.setAttribute('aria-label', title);
      album.innerHTML = '<header><h3>' + esc(title) + '</h3><button class="round close" aria-label="' + esc(t('Close')) + '">' + ICON.x + '</button></header>' + body;
      show(album); album.scrollTop = 0;
    }
    var reactTimer, slideTimer;
    function stopTour() {
      clearTimeout(reactTimer); clearInterval(slideTimer); slideTimer = null;
      album.classList.remove('expanded');
    }
    function reactToSave(yes) {
      var el = at('.kapiNote'); if (!el) return;
      el.innerHTML = '<img alt="" src="/assets/kapi/' + (yes ? 'wave' : 'sit') + '.webp">' + esc(t(yes ? 'Saved for later' : 'Removed from saved'));
      el.hidden = false; clearTimeout(reactTimer); reactTimer = setTimeout(function () { el.hidden = true; }, 2000);
    }
    function switchPhoto(p) {
      var r = list[+album.dataset.index], screen = at('.screenPhoto');
      photo = (p + r.photos.length) % r.photos.length;
      album.classList.remove('magnify');
      screen.style.transformOrigin = 'center';
      at('.studioPhoto').scrollTo(0, 0);
      at('.bigPhoto').setAttribute('aria-label', t(album.classList.contains('expanded') ? 'Zoom in' : 'Expand photo'));
      screen.src = r.photos[photo]; screen.alt = r.name + ', ' + t('{a} of {b}', { a: photo + 1, b: r.photos.length });
      at('.photoPosition').textContent = t('{a} of {b}', { a: photo + 1, b: r.photos.length });
      // The next three photos sit under the big one, however many photos the room has. This is the one layout (Carl, 22 Dec 2026: "remove the focus one").
      var n = r.photos.length;
      $$('[data-shot]', album).forEach(function (b, j) {
        var d = (j - photo + n) % n;
        b.hidden = d < 1 || d > 3;
        b.style.order = d;
        b.setAttribute('aria-pressed', j === photo);
      });
      $$('.positions i', album).forEach(function (el, j) { el.classList.toggle('current', j === photo); });
      if (!RM.matches) screen.animate([{ opacity: .6, transform: 'scale(1.025)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 340, easing: 'ease-out' });
    }
    function tour(i, p) {
      stopTour();
      var r = list[i], shots = r.photos;
      var symbols = [
        [line('M3 19V8m18 11v-6H3m0 3h18M6 13V9h5v4m0 0V8h7q3 0 3 5'), t(r.type)],
        [line('M3 12h18m-17 0V6a3 3 0 0 1 6 0m-3 0h5M4 12v3q0 4 4 4h8q4 0 4-4v-3M7 19v2m10-2v2'), bath(r)],
        [line('M3 20q0-6 6-6t6 6M12.5 7.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M16 5q6 3 0 6m1 4q4 0 4 5'), H.genderLabel(r.l.gender)],
        [line('M2 8q10-9 20 0M5 12q7-6 14 0m-11 4q4-4 8 0m-4 4h.1'), r.wifi ? t('Wi-Fi') : ''],
        [line('M12 2v20M3 7l18 10M3 17 21 7M9 4l3 3 3-3M9 20l3-3 3 3'), r.aircon ? t('Aircon') : '']
      ];
      var amount = function (n) { return n == null ? t('Ask the Keeper') : H.peso(r.min * n); };
      var ticket = '<details class="ticket"><summary><span>' + esc(t('Move-in estimate')) + '</span><b>' + esc(cost(r)) + '</b>' + ICON.next + '</summary><div><p>' + esc(t('Based on {amt} monthly rent', { amt: H.peso(r.min) })) + '</p><p>' + esc(t('Advance')) + ' <b>' + esc(amount(r.adv)) + '</b></p><p>' + esc(t('Deposit')) + ' <b>' + esc(amount(r.dep)) + '</b></p><small>' + esc(t('Confirm fees and utilities with the Keeper.')) + '</small></div></details>';
      var path = '<svg class="mapInk" viewBox="0 0 380 110" preserveAspectRatio="none" aria-hidden="true"><path fill="#e7efde" d="M0 55Q80 5 112 42T230 30T380 14V110H0Z"/><path fill="#d3e5cd" d="M0 96Q33 42 95 77T244 82T380 56V110H0Z"/><path stroke="#638068" stroke-dasharray="4 6" stroke-width="2" fill="none" d="M50 78Q80 105 104 69C126 30 64 51 98 85S260 72 318 88Q360 98 369 52"/></svg>';
      var route = '<div class="kapiRoute">' + path + '<img src="/assets/kapi/map.webp" alt="Kapi"><div><b class="walkValue">' + esc(distance(r)) + '</b><button class="walkPick" aria-haspopup="dialog">' + (activePlace ? landmark(activePlace.kind) : ICON.pin) + esc(t('Change destination')) + ' ' + ICON.next + '</button></div></div>';
      var single = shots.length < 2;
      var preview = '<section class="studioPhoto' + (single ? ' single' : '') + '">' +
        '<div class="galleryBar"><div class="galleryTools"><button class="slidePlay" aria-label="' + esc(t('Play slideshow')) + '">' + ICON.play + '</button><button class="expand" aria-label="' + esc(t('Expand photo')) + '">' + ICON.expand + '</button></div></div>' +
        '<div class="photoPage"><button class="bigPhoto" aria-label="' + esc(t('Expand photo')) + '"><img class="screenPhoto" alt=""></button>' +
        '<div class="film">' + shots.map(function (src, j) { return '<button data-shot="' + j + '" aria-label="' + esc(t('Show photo {n}', { n: j + 1 })) + '"><img src="' + esc(r.small[j]) + '" alt=""></button>'; }).join('') + '</div></div>' +
        '<div class="flip"><button class="step" data-step="-1" aria-label="' + esc(t('Previous photo')) + '">' + ICON.prev + '</button><div class="positions" aria-hidden="true">' + (shots.length > 12 ? '' : shots.map(function () { return '<i></i>'; }).join('')) + '</div><span class="photoPosition" aria-live="polite"></span><button class="step" data-step="1" aria-label="' + esc(t('Next photo')) + '">' + ICON.next + '</button></div></section>';
      var next = list.length > 1 ? '<button class="nextTour">' + esc(t('Next room')) + ' ' + ICON.next + '</button>' : '';
      var action = '<a class="primary" data-room="' + esc(r.id) + '" href="/room/' + esc(r.id) + '">' + esc(t('View listing')) + ' ' + ICON.open + '</a>';
      mode = 'tour'; album.dataset.index = i; album.className = 'album tour'; album.setAttribute('aria-label', r.name);
      album.innerHTML = preview + '<section class="trip"><div class="tripTop"><small>' + esc([t('Sponsored'), r.sample ? t('Sample') : ''].filter(Boolean).join(' · ')) + '</small>' + saveBtn(r) + '<button class="round close" aria-label="' + esc(t('Close')) + '">' + ICON.x + '</button></div><div class="tripInfo"><div class="locality">' + ICON.pin + where(r) + '</div><h3>' + esc(r.name) + '</h3>' + closeNote(r) + '<div class="amenities">' + symbols.filter(function (x) { return x[1]; }).map(function (x) { return '<span>' + x[0] + esc(x[1]) + '</span>'; }).join('') + '</div>' + route + '<div class="tripPrice"><strong>' + esc(r.price) + '</strong> ' + esc(t('/ month')) + '</div>' + ticket + '</div><div class="tripActions">' + action + next + '</div></section><div class="kapiNote" role="status" hidden></div>';
      show(album);
      album.scrollTop = 0; switchPhoto(p); at('.tripTop .close').focus({ preventScroll: true });
      signal('tour_open', r, { photo: photo + 1 });
      var screen = at('.studioPhoto'), play = at('.slidePlay'), zoom = at('.expand'), selectPlace = at('.walkPick');
      function pause() {
        clearInterval(slideTimer); slideTimer = null; play.innerHTML = ICON.play; play.setAttribute('aria-label', t('Play slideshow'));
      }
      play.onclick = function () {
        if (slideTimer) { pause(); return; }
        play.innerHTML = ICON.pause; play.setAttribute('aria-label', t('Pause slideshow'));
        slideTimer = setInterval(function () { if (!document.hidden) switchPhoto(photo + 1); }, 4000);
      };
      screen.onclick = function (e) { if (e.target.closest('[data-shot],[data-step]')) pause(); };
      function toggle() {
        album.classList.remove('magnify');
        var on = album.classList.toggle('expanded');
        zoom.innerHTML = on ? ICON.x : ICON.expand;
        var label = t(on ? 'Return to tour' : 'Expand photo');
        zoom.setAttribute('aria-label', label); at('.bigPhoto').setAttribute('aria-label', on ? t('Zoom in') : label);
        album.scrollTop = 0; zoom.focus({ preventScroll: true });
      }
      var origin = null, swiped = false;
      screen.ontouchstart = function (e) { origin = e.touches[0]; swiped = false; };
      screen.ontouchend = function (e) {
        var end = e.changedTouches[0];
        if (single || !origin || !e.target.closest('.bigPhoto') || Math.abs(end.clientX - origin.clientX) < Math.max(40, Math.abs(end.clientY - origin.clientY) * 1.4)) return;
        swiped = true; pause(); switchPhoto(photo + (end.clientX < origin.clientX ? 1 : -1)); signal('tour_photo', r, { photo: photo + 1 });
      };
      zoom.onclick = toggle;
      at('.ticket').ontoggle = function (e) {
        if (!e.target.open) return;
        e.target.scrollIntoView({ block: 'center', behavior: RM.matches ? 'instant' : 'smooth' });
        signal('tour_cost', r);
      };
      var big = at('.bigPhoto');
      big.onclick = function (e) {
        if (swiped && e.detail) { swiped = false; return; }
        if (!album.classList.contains('expanded')) { toggle(); return; }
        pause();
        var on = album.classList.toggle('magnify');
        big.setAttribute('aria-label', t(on ? 'Zoom out' : 'Zoom in'));
        var rect = big.getBoundingClientRect();
        at('.screenPhoto').style.transformOrigin = e.detail ? ((e.clientX - rect.left) / rect.width * 100) + '% ' + ((e.clientY - rect.top) / rect.height * 100) + '%' : 'center';
      };
      big.onpointermove = function (e) {
        if (!album.classList.contains('magnify') || e.pointerType !== 'mouse') return;
        var rect = big.getBoundingClientRect();
        at('.screenPhoto').style.transformOrigin = ((e.clientX - rect.left) / rect.width * 100) + '% ' + ((e.clientY - rect.top) / rect.height * 100) + '%';
      };
      album.oncancel = function (e) { if (album.classList.contains('expanded')) { e.preventDefault(); toggle(); } };
      selectPlace.onclick = function () { pause(); walks(r, selectPlace); };
      if (next) at('.nextTour').onclick = function () { var j = (i + 1) % list.length; select(j, true); tour(j, 0); };
    }

    function costs(r) {
      open(t('Before you move in'), '<p>' + esc(r.name) + '</p><p>' + esc(t('Based on {amt} monthly rent', { amt: H.peso(r.min) })) + '</p>' +
        [['Advance', r.adv], ['Deposit', r.dep]].map(function (x) { return '<div class="bill">' + esc(t(x[0])) + '<b>' + esc(x[1] == null ? t('Ask the Keeper') : H.peso(x[1] * r.min)) + '</b></div>'; }).join('') +
        '<div class="bill">' + esc(t('Estimated total')) + '<b>' + esc(cost(r)) + '</b></div><p>' + esc(t('Confirm fees and utilities with the Keeper.')) + '</p>', 'receipt');
    }

    // onPick: Compare asks for a place of its own (the place, or null for "Reset destination"); the page's walk stays.
    function walks(r, trigger, onPick) {
      r = r || list[index]; trigger = trigger || at('.destination');
      var inTour = album.open && mode === 'tour';
      var box = document.createElement('dialog');
      var groups = { all: 'All', school: 'Schools', mall: 'Malls', work: 'Work', hospital: 'Hospitals' };
      var searchIcon = line('M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5');
      var steps = line('M15 4a1.4 1.4 0 1 1-2.8 0A1.4 1.4 0 1 1 15 4ZM5 13l2-4 5-2 3 5 4 1M12 7l-2 7 5 3 2 5M10 14l-2 4-4 3');
      var group = 'all';
      box.className = 'walkSheet'; box.setAttribute('aria-labelledby', 'walk-title');
      box.innerHTML = '<div class="walkHeading"><div><h3 id="walk-title">' + esc(t('Where are you headed?')) + '</h3><p>' + esc(t('Walking from {name}', { name: r.name })) + '</p></div><img src="/assets/kapi/student.webp" alt=""><button aria-label="' + esc(t('Close')) + '">' + ICON.x + '</button></div>' +
        '<label class="walkSearch">' + searchIcon + '<input type="search" aria-label="' + esc(t('Search destinations')) + '" placeholder="' + esc(t('Search destinations')) + '"></label>' +
        '<div class="walkKinds" role="group" aria-label="' + esc(t('Destination type')) + '">' + Object.keys(groups).map(function (k) { return '<button data-kind="' + k + '">' + esc(t(groups[k])) + '</button>'; }).join('') + '</div>' +
        '<div class="walkMeta" aria-live="polite"></div><div class="walkResults"></div><footer><button>' + esc(t('Reset destination')) + '</button><span>' + esc(t('Estimated walk times')) + '</span></footer>';
      root.appendChild(box); sheet = box;
      var input = $('input', box), results = $('.walkResults', box);
      var normalize = function (s) { return s.toLowerCase().replace(/[^a-z0-9]/g, ''); };
      // Minutes on foot up to an hour, then the distance of that walk, so the list reads closest first all the way down.
      function far(d) { return d.mins <= 60 ? t('{n} min', { n: d.min }) : (d.mins * .08).toFixed(1) + ' km'; }
      function draw() {
        var term = normalize(input.value);
        var rows = all.filter(function (x) { return (group === 'all' || x.kind === group) && normalize(x.short + ' ' + x.ref.name + ' ' + groups[x.kind] + ' ' + x.id).indexOf(term) !== -1; })
          .map(function (x) { return { x: x, d: H.walkInfo(r.l, x.ref) }; }).sort(function (a, b) { return a.d.mins - b.d.mins; });
        $$('[data-kind]', box).forEach(function (b) { b.setAttribute('aria-pressed', group === b.dataset.kind); });
        $('.walkMeta', box).textContent = t(rows.length === 1 ? '1 place' : '{n} places', { n: rows.length }) + (rows.length > 1 ? ' · ' + t('Closest first') : '');
        results.innerHTML = rows.map(function (row) {
          var now = onPick ? target : activePlace, x = row.x, chosen = !!now && x.id === now.id;
          return '<button data-where="' + esc(x.id) + '" aria-pressed="' + chosen + '"><i>' + landmark(x.kind) + '</i><b>' + esc(x.short) + '</b><span>' + steps + esc(far(row.d)) + '</span>' + (chosen ? line('M4 12l5 5L20 6') : ICON.next) + '</button>';
        }).join('') || '<div class="walkNone">' + esc(t('No places found.')) + '<button>' + esc(t('Clear search and filters')) + '</button></div>';
        results.scrollTop = 0;
      }
      function choose(id) {
        if (onPick) { shut(box); onPick(place(id)); return; }
        destination = id; activePlace = place(id); shut(box); select(index, false);
        if (inTour) {
          at('.walkValue').textContent = distance(r);
          trigger.innerHTML = (activePlace ? landmark(activePlace.kind) : ICON.pin) + esc(t('Change destination')) + ' ' + ICON.next;
        }
        (inTour || o.results ? trigger : at('.destination')).focus({ preventScroll: true });
        var mascot = at(inTour ? '.kapiRoute img' : '.walk img');
        if (mascot && !RM.matches) mascot.animate([{ transform: 'rotate(-8deg)' }, { transform: 'translateY(-6px) rotate(6deg)' }, { transform: 'none' }], { duration: 420 });
      }
      box.onclick = function (e) {
        var b = e.target.closest('button');
        if (!b) {
          var rect = box.getBoundingClientRect();
          if (e.target === box && (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom)) shut(box);
          return;
        }
        if (b.dataset.kind) { group = b.dataset.kind; draw(); }
        else if (b.dataset.where) choose(b.dataset.where);
        else if (b.closest('footer')) choose('');
        else if (b.closest('.walkNone')) { input.value = ''; group = 'all'; draw(); input.focus(); }
        else shut(box);
      };
      input.oninput = draw;
      box.onkeydown = function (e) {
        var items = $$('[data-where]', box), i = items.indexOf(e.target);
        if (!items.length || (i < 0 && e.target !== input)) return;
        if (e.key === 'Enter' && i < 0) { e.preventDefault(); items[0].click(); }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); var next = i + (e.key === 'ArrowDown' ? 1 : -1); (next < 0 ? input : items[Math.min(next, items.length - 1)]).focus(); }
      };
      function align() {
        if (!inTour || innerWidth <= 800) { box.style.removeProperty('left'); box.style.removeProperty('margin-inline'); return; }
        var tr = at('.trip').getBoundingClientRect();
        box.style.marginInline = '0';
        box.style.left = Math.max(12, Math.min(innerWidth - box.offsetWidth - 12, tr.left + (tr.width - box.offsetWidth) / 2)) + 'px';
      }
      box.addEventListener('close', function () { release(box); window.removeEventListener('resize', align); box.remove(); if (sheet === box) sheet = null; });
      box.fxOff = function () { window.removeEventListener('resize', align); };
      draw(); show(box); align(); window.addEventListener('resize', align);
      if (innerWidth > 800) input.focus({ preventScroll: true });
    }

    function collection() {
      open(t('All {n} featured rooms', { n: list.length }),
        '<div class="sort"><small>' + esc([t('Sponsored'), list.some(function (r) { return r.sample; }) ? t('Sample') : ''].filter(Boolean).join(' · ')) + '</small><select aria-label="' + esc(t('Sort rooms')) + '"><option>' + esc(t('Featured order')) + '</option><option>' + esc(t('Lowest rent')) + '</option><option>' + esc(t('Shortest walk')) + '</option><option>' + esc(t('Saved rooms')) + '</option></select></div><div class="tiles"></div>', 'collection');
      var sort = $('select', album);
      function draw() {
        var rooms = list.slice();
        if (sort.selectedIndex === 1) rooms.sort(function (a, b) { return a.min - b.min; });
        if (sort.selectedIndex === 2) {
          var mins = function (r) { return activePlace ? H.walkInfo(r.l, activePlace.ref).mins : H.schoolsByWalk(r.l)[0].mins; };
          rooms.sort(function (a, b) { return mins(a) - mins(b); });
        }
        if (sort.selectedIndex === 3) rooms = rooms.filter(function (r) { return H.saved.has(r.id); });
        $('.tiles', album).innerHTML = rooms.map(function (r) {
          var i = list.indexOf(r);
          return '<article><button data-index="' + i + '"><img loading="lazy" src="' + esc(r.small[0]) + '" alt=""><b>' + esc(r.name) + '</b><small>' + esc(r.title) + '</small><small>' + esc(distance(r)) + '</small>' + closeNote(r) + '<strong>' + esc(r.price) + ' ' + esc(t('/ month')) + '</strong></button>' + saveBtn(r) + '</article>';
        }).join('') || '<p>' + esc(t('Save a room with the heart to find it here.')) + '</p>';
      }
      sort.onchange = draw; draw();
    }

    /* ---------- Compare (Carl's board, 22 Dec 2026): pick a second room, then the two side by side ----------
     * The room on show is "your pick". The other rooms are sorted by what matters most (lowest rent, closest,
     * least upfront), each saying how much it saves. Then the two rooms side by side, the better one marked, and Kapi
     * saying which one wins and what the other one has going for it. Both rooms are measured to one destination
     * and against one monthly limit; on /rooms the search sets the first limit. */
    var limit = o.max || 0, priority = 'rent', target = null, slot = 1, refine = false, likeType = false;
    var CRITERIA = { rent: 'Lower rent', walk: 'Shorter walk', move: 'Less upfront' };
    var SORTS = { rent: 'Lowest rent', walk: 'Closest', move: 'Least upfront' };
    var NEAR = o.near || 30;     // the walk a search near a place allows, in minutes
    var tick = line('M5 12l4 4L19 6');
    function nearest(r) { return place(H.schoolsByWalk(r.l)[0].school.id); }
    function walkOf(r) { return H.walkInfo(r.l, target.ref); }
    function total(r) { return r.adv == null || r.dep == null ? null : r.min * (Number(r.adv) + Number(r.dep)); }
    function measure(r, key) {
      key = key || priority;
      return key === 'walk' ? walkOf(r).min : key === 'move' ? total(r) : r.min;
    }
    // Walks read in minutes up to an hour, then as the distance on foot (as in the walk picker).
    function walkText(r) { var d = walkOf(r); return d.mins <= 60 ? t('~{n} min', { n: d.min }) : t('~{km} km', { km: (d.mins * .08).toFixed(1) }); }
    function walkGap(a, b) {
      var x = walkOf(a), y = walkOf(b);
      return x.mins <= 60 && y.mins <= 60 ? { n: Math.abs(x.min - y.min), km: false } : { n: (Math.abs(x.mins - y.mins) * .08).toFixed(1), km: true };
    }
    // "/ mo" never splits, so a long price range breaks before it, not inside it.
    function perMonth(r) { return r.price + ' ' + t('/ mo').replace(/ /g, '\u00a0'); }
    function toPlace(r) { return t('{walk} to {place}', { walk: walkText(r), place: target.short }); }
    function amount(r, key) { return key === 'walk' ? walkText(r) : key === 'move' ? cost(r) : r.price; }
    function diff(r, ref, key) {
      key = key || priority;
      var a = measure(r, key), b = measure(ref, key);
      if (a == null || b == null) return t('Unknown');
      if (a === b) return t(key === 'walk' ? 'Same walk' : key === 'rent' ? 'Same starting rent' : 'Same move-in cost');
      var less = a < b;
      if (key === 'walk') { var g = walkGap(r, ref); return t(g.km ? (less ? '{n} km closer' : '{n} km farther') : (less ? '{n} min closer' : '{n} min farther'), { n: g.n }); }
      var amt = H.peso(Math.abs(a - b));
      return t(key === 'move' ? (less ? '{amt} less upfront' : '{amt} more upfront') : (less ? '{amt} less / mo' : '{amt} more / mo'), { amt: amt });
    }
    // One room ahead of another, as Kapi says it.
    function ahead(best, other, key) {
      if (key === 'walk') {
        var g = walkGap(best, other), v = { name: best.name, n: g.n, place: target.short };
        return t(g.km ? '{name} is about {n} km closer to {place}.' : g.n === 1 ? '{name} is about 1 minute closer to {place}.' : '{name} is about {n} minutes closer to {place}.', v);
      }
      var amt = H.peso(Math.abs(measure(other, key) - measure(best, key)));
      return t(key === 'move' ? '{name} needs {amt} less upfront.' : '{name} starts {amt} lower per month.', { name: best.name, amt: amt });
    }
    function tooFar(r) { return !!(o.place && target && o.place.id === target.id && walkOf(r).mins > NEAR); }
    function flags(r) {
      var miss = [];
      if (limit) miss.push(r.min > limit ? t('{amt} over budget', { amt: H.peso(r.min - limit) }) : t(r.range ? 'Starts within budget' : 'Within budget'));
      if (tooFar(r)) miss.push(t('Over {n} min away', { n: Math.round(NEAR) }));
      return '<small class="' + ((limit && r.min > limit) || tooFar(r) ? 'tooMuch' : 'within') + '">' + esc(miss.join(' · ')) + '</small>';
    }
    function chips(names, label) {
      return '<div class="cmpChoices" role="group" aria-label="' + esc(t(label)) + '">' + Object.keys(names).map(function (k) {
        return '<button data-priority="' + k + '" aria-pressed="' + (k === priority) + '">' + esc(t(names[k])) + '</button>';
      }).join('') + '</div>';
    }
    function matchFilters() {
      return '<form class="limitField"><span>&#8369;</span><input type="number" min="0" step="1" inputmode="numeric" aria-label="' + esc(t('Monthly rent limit in pesos')) + '" placeholder="' + esc(t('Max rent')) + '" value="' + (limit || '') + '"><button aria-label="' + esc(t('Apply monthly limit')) + '">' + line('M4 12h16m-7-7 7 7-7 7') + '</button></form>' +
        '<button class="cmpPlace" aria-haspopup="dialog">' + ICON.pin + '<span>' + esc(t('Walk to')) + ' <b>' + esc(target.short) + '</b></span>' + ICON.next + '</button>';
    }
    function subtitle() {
      return '<div class="cmpSub">' + esc([t('Sponsored'), list.some(function (r) { return r.sample; }) ? t('Sample rooms') : '', limit ? t('{amt} monthly limit', { amt: H.peso(limit) }) : '', o.type ? t(o.type) : ''].filter(Boolean).join(' · ')) + '</div>';
    }
    function beginMatch() {
      refine = false; likeType = false; picks = [list[index]];
      priority = limit ? 'rent' : activePlace ? 'walk' : 'rent';
      target = activePlace || nearest(picks[0]);
      chooseOther(1);
    }
    function chooseOther(which) {
      slot = which;
      var fixed = picks[1 - slot];
      var options = list.filter(function (r) { return r !== fixed; });
      var similar = options.filter(function (r) { return r.type === fixed.type; });
      if (!similar.length) likeType = false;
      var key = function (r) { var v = priority === 'walk' ? walkOf(r).mins : measure(r); return v == null ? Infinity : v; };
      var candidates = (likeType ? similar : options).slice().sort(function (a, b) { return key(a) - key(b); });
      var selected = '<div class="chosenStay"><img class="pickedCover" src="' + esc(fixed.small[0]) + '" alt=""><div><span>' + tick + ' ' + esc(t('Your pick')) + '</span><h4>' + esc(fixed.name) + '</h4><p>' + esc(t(fixed.type) + ' · ' + (fixed.area || 'Davao City')) + '</p></div>' +
        '<div class="anchorRate"><b>' + esc(perMonth(fixed)) + '</b><p>' + esc(toPlace(fixed)) + '</p>' + flags(fixed) + '</div><img class="friend" src="/assets/kapi/peek.webp" alt=""></div>';
      var cards = candidates.map(function (r) {
        var value = measure(r), base = measure(fixed);
        var perk = value != null && base != null && value < base ? '<span class="perk">' + esc(diff(r, fixed)) + '</span>' : '';
        var rate = priority === 'move' ? (total(r) == null ? t('Ask the Keeper') : t('{amt} upfront', { amt: cost(r) })) : perMonth(r);
        return '<button class="stayChoice" data-candidate="' + list.indexOf(r) + '"><span class="candidatePhoto"><img loading="lazy" src="' + esc(r.small[0]) + '" alt="">' + perk + '</span><strong>' + esc(r.name) + '</strong><span>' + esc(t(r.type) + ' · ' + (r.area || 'Davao City')) + '</span><b>' + esc(rate) + '</b>' +
          '<span class="walkLine">' + ICON.pin + esc(toPlace(r)) + '</span>' + flags(r) + '<span class="chooseAction">' + esc(t('Compare')) + ' ' + ICON.open + '</span></button>';
      }).join('');
      var filtering = line('M3 7h5m4 0h9M3 17h9m4 0h5M12 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M16 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0');
      var tools = '<div class="pickTools">' + chips(SORTS, 'Sort rooms') + '<button class="refine" aria-expanded="' + refine + '" aria-controls="adjustRooms">' + filtering + '<span>' + esc(t('Filters')) + '</span>' + (likeType || limit ? '<i></i>' : '') + '</button></div>';
      var extras = '<div class="adjustRooms" id="adjustRooms"' + (refine ? '' : ' hidden') + '>' + matchFilters() + (similar.length ? '<label><input type="checkbox"' + (likeType ? ' checked' : '') + '> ' + esc(t('Same room type')) + '</label>' : '') + '</div>';
      open(t('Choose a room to compare'), subtitle() + selected + tools + extras + '<div class="stayChoices">' + cards + '</div>', 'match pickMode');
      at('.refine').onclick = function () { refine = !refine; at('.adjustRooms').hidden = !refine; at('.refine').setAttribute('aria-expanded', refine); };
      var same = at('.adjustRooms input[type=checkbox]');
      if (same) same.onchange = function () { likeType = same.checked; chooseOther(which); at('.adjustRooms input[type=checkbox]').focus({ preventScroll: true }); };
    }
    function compareRooms() {
      var values = picks.map(function (r) { return measure(r); });
      var known = values.every(function (v) { return v != null; }), even = values[0] === values[1];
      var winner = even || !known ? -1 : values[0] < values[1] ? 0 : 1;
      var labels = { rent: t('Starting rent'), move: t('Estimated move-in'), walk: t('Walk to') + ' ' + target.short };
      var ties = { rent: 'Both start at the same monthly rent.', move: 'Both have the same move-in estimate.', walk: 'Both have the same estimated walk.' };
      var headline = t(known ? ties[priority] : 'Ask the Keepers for the missing details.'), reason = '';
      if (winner >= 0) {
        var best = picks[winner], other = picks[1 - winner], alt = priority === 'walk' ? 'rent' : 'walk';
        headline = ahead(best, other, priority);
        if (measure(other, alt) < measure(best, alt)) reason = ahead(other, best, alt);
      }
      if (limit && picks.every(function (r) { return r.min > limit; })) reason = t('Both exceed your {amt} monthly limit.', { amt: H.peso(limit) });
      if (!reason) reason = t(priority === 'walk' ? 'Walking times are estimates from each property.' : 'Based on the lowest listed rate at each property.');
      var guide = '<div class="cmpGuide" aria-live="polite"><img src="/assets/kapi/' + (priority === 'walk' ? 'map' : 'sit') + '.webp" alt="Kapi"><div><strong>' + esc(headline) + '</strong><p>' + esc(reason) + '</p></div></div>';
      var cards = picks.map(function (r, i) {
        return '<article class="cmpProperty"><div class="cmpPic"><img src="' + esc(r.small[0]) + '" alt="">' + saveBtn(r) + (winner === i ? '<span>' + tick + esc(t(CRITERIA[priority])) + '</span>' : '') + '</div>' +
          '<div class="cmpName"><h4>' + esc(r.name) + '</h4><button class="cmpSwap" data-slot="' + i + '" aria-label="' + esc(t('Change {name}', { name: r.name })) + '">' + esc(t('Change')) + '</button></div><p>' + esc((r.area || 'Davao City') + ' · ' + H.genderLabel(r.l.gender)) + '</p>' + flags(r) + '</article>';
      }).join('');
      var order = [priority].concat(Object.keys(CRITERIA).filter(function (k) { return k !== priority; }));
      var rows = order.map(function (key) {
        return '<div class="cmpRow">' + picks.map(function (r, i) { return '<div class="' + (key === priority && winner === i ? 'wins' : '') + '"><small>' + esc(labels[key]) + '</small><b>' + esc(amount(r, key)) + '</b></div>'; }).join('') + '</div>';
      }).join('');
      var specs = '<div class="cmpRow specs">' + picks.map(function (r) {
        return '<div><small>' + esc(t('Room & amenities')) + '</small><b>' + esc(t(r.type) + ' · ' + bath(r)) + '</b><p>' + esc([r.wifi ? t('Wi-Fi') : '', r.aircon ? t('Aircon') : ''].filter(Boolean).join(' · ')) + '</p></div>';
      }).join('') + '</div>';
      var actions = '<footer class="cmpRow">' + picks.map(function (r) { return '<button class="cmpTour" data-roomindex="' + list.indexOf(r) + '" aria-label="' + esc(t('Explore {name}', { name: r.name })) + '">' + esc(t('Explore room')) + ' ' + ICON.open + '</button>'; }).join('') + '</footer>';
      open(t('Compare rooms'), subtitle() + '<div class="cmpBar">' + chips(CRITERIA, 'What matters most?') + matchFilters() + '</div>' + guide + '<div class="cmpRow cmpPics">' + cards + '</div>' + rows + specs + actions, 'match resultMode');
      if (!RM.matches) at('.cmpGuide img').animate([{ transform: 'rotate(-6deg) translateY(5px)' }, { transform: 'none' }], { duration: 260 });
    }
    function handleMatch(b) {
      var refresh = function () { if (mode === 'match pickMode') chooseOther(slot); else compareRooms(); };
      if (b.dataset.priority) { priority = b.dataset.priority; refresh(); at('[data-priority="' + priority + '"]').focus({ preventScroll: true }); }
      else if (b.matches('.cmpPlace')) {
        var primary = mode === 'match pickMode' ? picks[1 - slot] : picks[0];
        walks(primary, b, function (p) { target = p || nearest(primary); priority = 'walk'; refresh(); at('.cmpPlace').focus({ preventScroll: true }); });
      } else if (b.dataset.candidate != null) { picks[slot] = list[+b.dataset.candidate]; compareRooms(); at('.cmpChoices [aria-pressed=true]').focus({ preventScroll: true }); }
      else if (b.matches('.cmpSwap')) { chooseOther(+b.dataset.slot); at('.cmpChoices [aria-pressed=true]').focus({ preventScroll: true }); }
      else if (b.matches('.cmpTour')) { var i = +b.dataset.roomindex; activePlace = target; destination = target.id; select(i, false); tour(i, 0); }
    }
    // The monthly limit: Enter or the arrow. Rent then matters most.
    sec.addEventListener('submit', function (e) {
      if (!e.target.matches('.limitField')) return;
      e.preventDefault();
      limit = Number(e.target.querySelector('input').value) || 0;
      priority = 'rent';
      if (mode === 'match pickMode') chooseOther(slot); else compareRooms();
      at('[data-priority=rent]').focus({ preventScroll: true });
    });

    // Hearts: the same saved list as the rest of the site (H.saved, kept in this browser).
    function syncSaves() {
      $$('[data-save]', root).forEach(function (el) {
        var on = H.saved.has(el.dataset.save);
        el.setAttribute('aria-pressed', on); el.setAttribute('aria-label', t(on ? 'Remove from saved' : 'Save this room'));
      });
      if (album.open && mode === 'collection' && $('select', album).selectedIndex === 3) $('select', album).onchange();
    }
    document.addEventListener('havn:saved', syncSaves);

    sec.onclick = function (e) {
      var link = e.target.closest('a[data-room]');
      if (link) {
        signal('tour_detail', list[+album.dataset.index] || list[index], { photo: photo + 1 });
        if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;   // a new tab stays a new tab
        e.preventDefault(); stopTour(); shut(album);
        App.go(link.getAttribute('href'));
        return;
      }
      var b = e.target.closest('button'); if (!b) return;
      var choice = b.closest('[data-choice]');
      if (choice) index = +choice.dataset.choice;
      if (b.matches('.routeLink')) { walks(list[index], b); return; }
      if (b.matches('.pairLink')) { beginMatch(); return; }
      if (o.results && b.matches('.prev,.next')) { shiftRail(b.matches('.next') ? 1 : -1); return; }
      var a = b.dataset, r = list[index];
      if (b.matches('[data-priority],[data-candidate],.cmpPlace,.cmpSwap,.cmpTour')) { handleMatch(b); return; }
      if (a.save) {
        var yes = H.saved.toggle(a.save);
        if (album.open && mode === 'tour') { reactToSave(yes); signal('tour_save_toggle', list[+album.dataset.index]); }
        if (!album.open) feedback(t(yes ? 'Saved for later' : 'Removed from saved'));
      } else if (a.index != null) {
        shut(album); select(+a.index, true); if (o.results) tour(index, 0);
      } else if (a.tour != null) tour(+a.tour, +a.photo || 0);
      else if (a.shot != null || a.step) {
        var i = +album.dataset.index, n = list[i].photos.length;
        switchPhoto(a.shot != null ? +a.shot : (photo + +a.step + n) % n);
        signal('tour_photo', list[i], { photo: photo + 1 });
        $(a.step ? '[data-step="' + a.step + '"]' : '.bigPhoto', album).focus({ preventScroll: true });
      } else if (b.matches('.prev,.next')) select(index + (b.matches('.next') ? 1 : -1), true);
      else if (b.matches('.compare')) beginMatch();
      else if (b.matches('.all')) collection();
      else if (b.matches('.destination')) walks();
      else if (b.matches('.cost,.roomRate')) costs(r);
      else if (b.matches('.close')) shut(album);
    };
    if (!o.results) card.ontouchstart = function (e) { start = e.touches[0]; };
    if (!o.results) card.ontouchend = function (e) {
      var end = e.changedTouches[0];
      if (list.length > 1 && start && Math.abs(end.clientX - start.clientX) > Math.max(55, 1.5 * Math.abs(end.clientY - start.clientY))) select(index + (end.clientX < start.clientX ? 1 : -1), true);
    };
    album.onkeydown = function (e) {
      if (album.open && mode === 'tour' && list[+album.dataset.index].photos.length > 1 && e.target.tagName !== 'SELECT' && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) $('[data-step="' + (e.key === 'ArrowRight' ? 1 : -1) + '"]', album).click();
    };
    // Esc and the backdrop close it too. The event comes a moment later: by then "See all" on /rooms may have opened
    // a tour in the same box, which keeps its lock.
    album.addEventListener('close', function () { if (album.open) return; stopTour(); release(album); });
    select(0, false);

    return function () {
      watch.disconnect();
      if (resize) resize.disconnect();
      document.removeEventListener('havn:saved', syncSaves);
      stopTour(); clearTimeout(timer);
      if (sheet) { sheet.fxOff(); shut(sheet); }
      shut(album);
    };
  }
})();
