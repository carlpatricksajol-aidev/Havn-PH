/* ECStay — room page: gallery, details, exact-location map, contact.
 * Redesign, Dec 2026 (round 10): the same page and the same rules, in the new look: a rounded photo mosaic, the
 * deciding facts as four tiles with two-tone icons, room types, amenities and house rules as tiles, the walk to each
 * school as a short bar, a receipt-like price card. Class names the older checks use stay; the root has .rp. */
(function () {
  var R = (window.RoomView = {});
  var roomMap = null, io = null;

  function $(sel, root) { return (root || document).querySelector(sel); }

  R.destroy = function () {
    if (io) { io.disconnect(); io = null; }
    if (roomMap) { roomMap.destroy(); roomMap = null; }
  };

  function setMeta(title, desc, path, noindex) {
    document.title = title;
    var r = document.querySelector('meta[name="robots"]');
    if (noindex && !r) { r = document.createElement('meta'); r.name = 'robots'; document.head.appendChild(r); }
    if (r) r.setAttribute('content', noindex ? 'noindex' : 'index, follow');
    var m = document.querySelector('meta[name="description"]'); if (m) m.setAttribute('content', desc);
    var c = document.querySelector('link[rel="canonical"]'); if (c) c.setAttribute('href', HAVN_CONFIG.siteUrl + path);
  }

  // Two-tone icons for the page (H.duo); a line icon where the sprite has nothing that fits.
  var D = function (name, cls) { return H.duo ? H.duo(name, cls) : H.icon(name, cls); };
  var AMEN_DUO = { wifi: 'wifi-high', aircon: 'snowflake', fan: 'fan', 'shared-cr': 'toilet', 'own-cr': 'toilet', shower: 'shower', kitchen: 'cooking-pot',
    laundry: 'washing-machine', desk: 'desk', lockers: 'lockers', fridge: 'thermometer-cold', water: 'drop', cctv: 'security-camera', guard: 'shield-check',
    parking: 'car', meals: 'fork-knife' };
  var TYPE_DUO = { Bedspace: 'bunk', 'Shared room': 'users', 'Private room': 'door', Studio: 'couch' };
  var reduced = function () { return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; };
  var missingArt = function () {
    return window.Scene && Scene.kapi ? '<span class="rp-kapi">' + Scene.kapi(true) + '</span>' : '<img src="/assets/capy/kapi.webp" width="180" height="180" alt="">';
  };
  var nfBtns = function () {
    return '<div class="nf-btns"><a class="xb" href="/rooms" data-link>' + H.esc(t('See all rooms')) + '</a><a class="xb xb-line" href="/" data-link data-home>' + H.esc(t('Go to the home page')) + '</a></div>';
  };

  R.render = function (host, l) {
    R.destroy();
    if (!l && window.ECS && !ECS.listingsLoaded) {   // still loading: not "removed"
      host.innerHTML = '<article class="room rp" aria-busy="true"><div class="rl-photo rp-skel"></div>' + H.loadingRows(1) + '</article>';
      return;
    }
    if (!l && window.ECS && ECS.listingsFailed) {   // no connection: not "no longer listed"
      host.innerHTML = '<div class="nf room-missing rp-missing">' + H.loadFailed() + '</div>' + (window.App && App.footHtml ? App.footHtml() : '');
      setMeta('ECStay', '', '/');
      return;
    }
    if (!l) {
      host.innerHTML = '<div class="nf room-missing rp-missing">' + missingArt() +
        '<h1>' + H.esc(t('Room not found')) + '</h1><p>' + H.esc(t('This room is no longer listed. The Keeper may have filled it or taken it down.')) + '</p>' +
        nfBtns() + '</div>' +
        (window.App && App.footHtml ? App.footHtml() : '');
      setMeta(t('Room not found') + ' · ECStay', '', '/');
      return;
    }
    if (window.ECS && ECS.count) ECS.count(l, 'view');
    var near = H.schoolsByDistance(l);
    var adv = l.advance == null ? 1 : l.advance, dep = l.deposit == null ? 1 : l.deposit;
    var termText = function (n, what) { return n === 1 ? t('1 month ' + what) : t('{n} months ' + what, { n: n }); };
    // Every room type with its own price and terms (cheapest first).
    var nowM = new Date().toISOString().slice(0, 7);
    var fromText = function (v) { return !v || v <= nowM ? t('Available now') : t('From {month}', { month: new Date(v + '-15').toLocaleDateString('en-PH', { month: 'long', year: 'numeric' }) }); };
    var countText = function (x) {
      var one = x.count === 1, k = x.type === 'Bedspace' ? 'bed' : x.type === 'Studio' ? 'unit' : 'room';
      return one ? t('1 ' + k + ' available') : t('{n} ' + k + 's available', { n: x.count });
    };
    var kinds = (l.rooms || []).filter(function (x) { return x.price; });
    var roomsHtml = kinds.length > 1 ? '<section class="room-sec" id="rooms"><h2>' + H.esc(t('Rooms and prices')) + '</h2><ul class="rtypes rp-types">' + kinds.map(function (x) {
      var a = x.advance != null ? x.advance : adv, d = x.deposit != null ? x.deposit : dep;
      return '<li><span class="rp-ti" aria-hidden="true">' + D(TYPE_DUO[x.type] || 'bed') + '</span>' +
        '<div class="rt-main"><b>' + H.esc(t(x.type)) + '</b>' +
        '<span>' + H.esc([x.count ? countText(x) : '', fromText(x.from)].filter(Boolean).join(' · ')) + '</span>' +
        '<small>' + H.esc([a ? termText(a, 'advance') : t('No advance'), d ? termText(d, 'deposit') : t('No deposit')].join(' · ')) + '</small></div>' +
        '<div class="rt-price"><b class="tnum">' + H.peso(x.price) + '</b><small>' + H.esc(t(x.type === 'Bedspace' ? 'per person a month' : 'a month')) + '</small></div></li>';
    }).join('') + '</ul></section>' : '';
    var saved = H.saved.has(l.id);
    var kname = l.host.name === 'ECStay landlord' ? '' : l.host.name;   // a listing saved without a Keeper name
    var bath = l.bath === 'own' ? t('Own CR') : t('Shared CR');
    var gmaps = 'https://www.google.com/maps/search/?api=1&query=' + l.lat + '%2C' + l.lng;
    var sameArea = HAVN_LISTINGS.filter(function (x) { return x.id !== l.id; })
      .sort(function (a, b) {
        var fa = a.status === 'full' ? 1 : 0, fb = b.status === 'full' ? 1 : 0;
        return (fa - fb) || (H.km(a, l) - H.km(b, l));
      }).slice(0, 3);

    var nPh = l.photos.length;
    var photos = l.photos.map(function (p, i) {
      return '<button type="button" class="g-item rp-ph" data-photo="' + i + '" aria-label="' + H.esc(t('Photo {i} of {n}', { i: i + 1, n: nPh })) + '">' +
        '<img src="' + H.photo(p, i === 0 ? 1200 : 640) + '" srcset="' + H.photo(p, 640) + ' 640w, ' + H.photo(p, 1200) + ' 1200w" sizes="' + (i === 0 ? '(min-width: 1024px) 50vw, 100vw' : '(min-width: 1024px) 25vw, 100vw') + '" width="640" height="480" alt="" ' +
        (i === 0 ? 'fetchpriority="high"' : 'loading="lazy"') + ' decoding="async"></button>';
    }).join('');

    var amen = l.amenities.map(function (k) {
      var a = HAVN_AMENITIES[k]; if (!a || k === 'own-cr') return '';
      return '<li><span class="rp-ai" aria-hidden="true">' + (AMEN_DUO[k] ? D(AMEN_DUO[k]) : H.icon(a.icon)) + '</span><span>' + H.esc(t(a.label)) + '</span></li>';
    }).join('');

    var day = function (d) { return new Date(d).toLocaleDateString('en-PH', { month: 'long', day: 'numeric', year: 'numeric' }); };
    var report = '/contact?topic=report&room=' + encodeURIComponent(l.id);
    var tr = function (icon, dt, dd) { return '<div><dt><span class="rp-tri" aria-hidden="true">' + D(icon) + '</span>' + dt + '</dt><dd>' + dd + '</dd></div>'; };
    var trust = '<section class="room-sec room-trust" id="listing"><h2>' + H.esc(t('About this listing')) + '</h2><dl class="trust rp-trust">' +
      (l.sample
        ? tr('info', H.esc(t('Sample listing')), H.esc(t('This is not a real room. It shows what a listing looks like while the first boarding houses are being added. The photos are stock photos.'))) +
          tr('chat-circle-dots', H.esc(t('Your message')), H.esc(t('It comes to the ECStay team. We can point you to real rooms like this one.')))
        : tr('user-circle', H.esc(t('Listed by')), H.esc(kname ? t('{name}, the Keeper. On ECStay since {year}.', { name: kname, year: l.host.since }) : t('The Keeper. On ECStay since {year}.', { year: l.host.since }))) +
          tr('seal-check', H.esc(t('Checked by ECStay')), H.esc(l.reviewedAt ? t('On {date} we checked the photos, the price with its upfront costs and the pin on the map against our Keeper standards.', { date: day(l.reviewedAt) })
              : t('We checked the photos, the price with its upfront costs and the pin on the map against our Keeper standards before it went live.')) + ' ' +
            H.esc(t('Our review checks what the Keeper sends us. We have not visited the place.')) + '<span class="trust-links"><a href="/listing-standards" data-link>' + H.esc(t('What we check')) + '</a></span>') +
          (App.markOn(l) && l.checkedAt ? tr('identification-card', H.esc(t('Verified Keeper')), H.esc(t('On {date} ECStay checked the Keeper\'s government ID.', { date: day(l.checkedAt) }))) : '')) +
        tr('hand-coins', H.esc(t('Before you pay')), H.esc(t('See the room in person first, and ask for a receipt.')) + '<span class="trust-links"><a href="/help#stay-safe" data-link>' + D('shield-check') + H.esc(t('Stay safe')) + '</a>' +
          (l.sample ? '' : '<a href="' + report + '" data-link>' + D('flag') + H.esc(t('Report this listing')) + '</a>') + '</span>') +
      '</dl></section>';
    // Bills: the same words in the chosen language when they come in parts, each with its own icon.
    var bills = l.billsKey
      ? '<span>' + D('lightning') + '<span>' + H.esc(t('Electricity') + ': ' + t(l.billsKey.electric)) + '</span></span><span>' + D('drop') + '<span>' + H.esc(t('Water') + ': ' + t(l.billsKey.water)) + '</span></span>'
      : '<span>' + D('receipt') + '<span><b>' + H.esc(t('Bills')) + ':</b> ' + H.esc(l.bills) + '</span></span>';

    // The walk to the nearest schools: minutes, and a bar as long as the walk (25 minutes and more fill it).
    var dist = near.slice(0, 3).map(function (d) {
      var min = H.walkMin(d.km), w = min <= 25 ? Math.max(8, Math.round(min / 25 * 100)) : 100;
      return '<li' + (min > 25 ? ' class="far"' : '') + '><span class="rp-wi" aria-hidden="true">' + D('graduation-cap') + '</span>' +
        '<span><b>' + H.esc(d.school.short) + '</b> <small>' + H.esc(d.school.name) + '</small></span>' +
        '<em>' + (min <= 25 ? H.esc(t('About {n} min walk', { n: min })) : d.km.toFixed(1) + ' km') + '</em>' +
        '<span class="rp-bar" aria-hidden="true" style="--w:' + w + '%"><i></i></span></li>';
    }).join('');

    var gIcon = l.gender === 'female' ? 'gender-female' : l.gender === 'male' ? 'gender-male' : 'users';
    var fact = function (cls, icon, dt, dd) { return '<div' + (cls ? ' class="' + cls + '"' : '') + '><dt><span class="rp-fi" aria-hidden="true">' + D(icon) + '</span>' + H.esc(dt) + '</dt><dd>' + dd + '</dd></div>'; };
    var availText = kinds.length === 1 ? [fromText(kinds[0].from) === t('Available now') && kinds[0].count ? '' : fromText(kinds[0].from), kinds[0].count ? countText(kinds[0]) : ''].filter(Boolean).join(' · ') : H.statusLabel(l);
    var contactLabel = t(l.sample ? 'Ask the ECStay team' : 'Contact Keeper');

    host.innerHTML =
      '<article class="room rp">' +
        (/[?&]mine=1/.test(location.search)
          ? '<p class="room-mine">' + D('info') + '<span>' + H.esc(t('This is your listing, as renters see it.')) + '</span><a href="/host?tab=listings" data-link>' + H.esc(t('Back to Listings')) + '</a></p>'
          : (window.HavnBackLink ? window.HavnBackLink() : '')) +
        '<div class="room-head">' +
          '<div><h1>' + H.esc(l.name) + (l.sample ? ' <span class="tag xt">' + H.esc(t('Sample')) + '</span>' : '') + '</h1>' +
          '<p class="room-sub">' + D('map-pin') + '<span>' + H.esc(t('{type} in {area}', { type: t(l.type), area: l.area }) + ' · ' + [l.street, 'Davao City'].filter(Boolean).join(', ')) + '</span></p></div>' +
          '<div class="room-actions">' +
            '<button type="button" class="rp-act" data-share>' + D('export') + '<span>' + H.esc(t('Share')) + '</span></button>' +
            '<button type="button" class="rp-act save-btn" data-save="' + l.id + '" aria-pressed="' + saved + '">' + H.jg('heart', { variant: 'duotone', sound: true, fb: D('heart') }) + '<span data-save-label>' + H.esc(saved ? t('Saved') : t('Save')) + '</span></button>' +
          '</div>' +
        '</div>' +
        '<div class="gallery rp-gal" data-slides data-n="' + Math.min(nPh, 5) + '">' +
          '<div class="slides">' + photos + '</div>' +
          '<span class="g-count" data-count aria-hidden="true">1 / ' + nPh + '</span>' +
          '<button type="button" class="g-all" data-photo="0">' + D('frame-corners') + '<span>' + H.esc(t('See all {n} photos', { n: nPh })) + '</span></button>' +
        '</div>' +
        '<div class="room-cols">' +
          '<div class="room-main">' +
            '<section class="room-intro"><dl class="facts rp-facts">' +
              fact('f-walk', 'person-simple-walk', t('Walk'), H.esc(H.nearText(l, App.placeSchoolId(), true))) +
              fact('', gIcon, t('Who can stay'), H.esc(H.genderLabel(l.gender))) +
              fact('', 'toilet', t('Bathroom'), H.esc(bath + (l.size ? ' · ' + l.size + ' m²' : ''))) +
              fact('f-avail s-' + l.status, 'calendar-check', t('Available'), '<i aria-hidden="true"></i>' + H.esc(availText)) +
            '</dl></section>' +
            '<section class="room-sec"><h2>' + H.esc(t('About this room')) + '</h2><p class="room-desc">' + H.esc(l.desc) + '</p></section>' +
            roomsHtml +
            (amen ? '<section class="room-sec"><h2>' + H.esc(t('What\'s included')) + '</h2><ul class="amenities rp-amen">' + amen + '</ul></section>' : '') +
            '<section class="room-sec"><h2>' + H.esc(t('House rules')) + '</h2><dl class="rules rp-rules">' +
              '<div><dt><span class="rp-ri" aria-hidden="true">' + D('clock') + '</span>' + H.esc(t('Curfew')) + '</dt><dd>' + H.esc(l.rules.curfew || t('No curfew')) + '</dd></div>' +
              '<div><dt><span class="rp-ri" aria-hidden="true">' + D('door') + '</span>' + H.esc(t('Visitors')) + '</dt><dd>' + H.esc(t(l.rules.visitors || '')) + '</dd></div>' +
              '<div><dt><span class="rp-ri" aria-hidden="true">' + D('cooking-pot') + '</span>' + H.esc(t('Cooking')) + '</dt><dd>' + H.esc(t(l.rules.cooking || '')) + '</dd></div>' +
            '</dl></section>' +
            trust +
            '<section class="room-sec" id="where"><h2>' + H.esc(t('Where you will live')) + '</h2>' +
              '<p class="room-addr">' + D('map-pin-line') + '<span>' + H.esc([l.street, l.area, 'Davao City'].filter(Boolean).join(', ')) + '</span></p>' +
              '<div class="room-map map" id="rmap"><div class="map-loading"></div></div>' +
              '<a class="ext-link" href="' + gmaps + '" target="_blank" rel="noopener">' + D('map-trifold') + '<span>' + H.esc(t('Open in Google Maps')) + '</span>' + D('arrow-up-right', 'rp-out') + '</a>' +
              '<h3>' + H.esc(t('Distance to schools')) + '</h3><ul class="dist rp-walk">' + dist + '</ul>' +
              '<p class="dist-note">' + H.esc(t('Walking times are estimates: the straight distance plus 30% for real streets, at an ordinary walking pace. The dotted line shows the direction, not the route.')) + '</p>' +
            '</section>' +
          '</div>' +
          '<aside class="room-side"><div class="price-card rp-pc">' +
            '<p class="pc-price">' + (kinds.length > 1 ? '<small>' + H.esc(t('From')) + '</small> ' : '') + '<b class="tnum">' + H.peso(l.price) + '</b> <span>' + H.esc(t('/ month')) + '</span></p>' +
            '<p class="rp-st s-' + l.status + '"><i aria-hidden="true"></i>' + H.esc(H.statusLabel(l)) + '</p>' +
            (kinds.length > 1 ? '<p class="pc-for">' + H.esc(t('Move-in costs below are for the {type}.', { type: t(l.type).toLowerCase() })) + '</p>' : '') +
            '<dl class="pc-costs tnum">' +
              (adv ? '<div><dt>' + H.esc(termText(adv, 'advance')) + '</dt><dd>' + H.peso(l.price * adv) + '</dd></div>' : '') +
              (dep ? '<div><dt>' + H.esc(termText(dep, 'deposit')) + '</dt><dd>' + H.peso(l.price * dep) + '</dd></div>' : '') +
              '<div class="total"><dt>' + H.esc(t('Move-in total')) + '</dt><dd>' + H.peso(l.price * (adv + dep)) + '</dd></div>' +
            '</dl>' +
            '<p class="pc-bills">' + bills + '</p>' +
            (l.sample
              ? '<div class="pc-keeper"><span class="avatar rp-av-mark" aria-hidden="true"><img src="/assets/brand/ecstay-mark-light.svg" width="27" height="18" alt=""></span>' +
                '<div><b>' + H.esc(t('ECStay team')) + '</b><span>' + H.esc(t('Sample listing: messages come to us')) + '</span></div></div>'
              : '<div class="pc-keeper"><span class="avatar" aria-hidden="true">' + H.esc(initials(kname || t('Keeper'))) + '</span>' +
                '<div><b>' + H.esc(kname || t('Keeper')) + '</b><span>' + H.esc((kname ? t('Keeper') + ' · ' : '') + (l.reviewedAt ? t('Checked by ECStay on {date}', { date: day(l.reviewedAt) }) : t('On ECStay since {year}', { year: l.host.since }))) + '</span></div></div>') +
            '<button type="button" class="xb xb-wide xb-shine" data-contact>' + H.jg('message', { sound: true, fb: D('chat-circle-dots', 'di-3') }) + '<span>' + H.esc(contactLabel) + '</span></button>' +
            (l.plan ? '<div class="pc-reach"><button type="button" class="xb xb-line" data-reach="tel">' + H.jg('phone', { sound: true, fb: D('phone') }) + '<span>' + H.esc(t('Call')) + '</span></button>' +
              '<button type="button" class="xb xb-line" data-reach="sms">' + H.jg('send', { sound: true, fb: D('chat-circle-text') }) + '<span>' + H.esc(t('Text')) + '</span></button></div>' +
              '<p class="pc-num" data-reach-num hidden></p>' : '') +
            '<p class="pc-note">' + H.esc(t('ECStay is free for renters. You pay the Keeper directly, only after you see the room.')) + '</p>' +
          '</div></aside>' +
        '</div>' +
        '<section class="similar rp-similar"><h2>' + H.esc(t('Similar rooms nearby')) + '</h2><div class="grid">' +
          sameArea.map(function (x) { return App.cardHtml(x, false); }).join('') + '</div></section>' +
        '<div class="contact-bar rp-bar">' +
          '<div class="rp-bar-p"><b class="tnum">' + H.peso(l.price) + '</b> ' + H.esc(t('/ month')) + '<span class="cb-status s-' + l.status + '">' + H.esc(H.statusLabel(l)) + '</span></div>' +
          '<div class="cb-act">' + (l.plan ? '<button type="button" class="xb xb-line cb-call" data-reach="tel" aria-label="' + H.esc(t('Call the Keeper')) + '">' + H.jg('phone', { sound: true, fb: D('phone') }) + '</button>' : '') +
          '<button type="button" class="xb" data-contact>' + H.jg('message', { sound: true, fb: D('chat-circle-dots', 'di-3') }) + '<span>' + H.esc(contactLabel) + '</span></button></div>' +
        '</div>' +
      '</article>' + (window.App && App.footHtml ? App.footHtml() : '');

    H.bindSlides(host);
    host.onclick = function (e) {
      var ph = e.target.closest('[data-photo]');
      if (ph) { openViewer(l, +ph.getAttribute('data-photo')); return; }
      if (e.target.closest('[data-share]')) { H.share(location.href, l.name + ' · ECStay'); return; }
      if (e.target.closest('[data-contact]')) { openContact(l); return; }
      var rb = e.target.closest('[data-reach]');
      if (rb) reach(host, l, rb.getAttribute('data-reach'));
    };

    // The walk bars grow once, when they come into view (they are drawn full when that cannot be watched).
    var walk = $('.rp-walk', host);
    if (walk && window.Scene && Scene.onSeen && !reduced() && walk.getBoundingClientRect().top > window.innerHeight) {
      walk.classList.add('rp-grow');
      Scene.onSeen(walk, function () { walk.classList.add('on'); }, '0px');
    }

    var mapEl = $('#rmap', host);
    var start = function () {
      HavnMap.room(mapEl, l).then(function (m) {
        roomMap = m;
        var ld = $('.map-loading', mapEl); if (ld) ld.remove();
      }).catch(function () {
        mapEl.innerHTML = '<div class="map-error">' + H.icon('map') + '<p>Map could not load. Check your connection.</p></div>';
      });
    };
    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver(function (en) {
        if (en[0].isIntersecting) { io.disconnect(); io = null; start(); }
      }, { rootMargin: '400px 0px' });
      io.observe(mapEl);
    } else start();

    var nearName = near[0].school.short;
    setMeta(l.name + ' · ' + t('{type} for rent in {area}, Davao City', { type: t(l.type), area: l.area }) + ' · ECStay',
      t(l.type) + ' in ' + l.area + ', Davao City. ' + H.peso(l.price) + ' a month. ' + l.desc,
      '/room/' + l.id, !!l.sample);
  };

  function initials(name) {
    var w = name.replace(/^(Tita|Tito|Ate|Kuya|Nanay|Nay|Sir|Ms\.|Mr\.|Engr\.|Arch\.|Doc)\s+/i, '').split(/\s+/);
    return (w[0] || '?').charAt(0).toUpperCase();
  }

  /* ---------- Full-screen photo viewer ---------- */
  function openViewer(l, start) {
    var opener = document.activeElement;
    var wrap = document.createElement('div');
    wrap.className = 'viewer rp-v';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.setAttribute('aria-label', l.name);
    wrap.innerHTML =
      '<div class="viewer-top"><span class="viewer-count" aria-live="polite"></span>' +
      '<button type="button" class="icon-btn icon-btn-dark rp-vb" data-x aria-label="' + H.esc(t('Close')) + '">' + D('x') + '</button></div>' +
      '<div class="viewer-track">' + l.photos.map(function (p) {
        return '<figure><img src="' + H.photo(p, 1200) + '" width="1200" height="900" alt="" loading="lazy" decoding="async"></figure>';
      }).join('') + '</div>' +
      (l.photos.length > 1 ? '<div class="viewer-thumbs">' + l.photos.map(function (p, i) {
        return '<button type="button" data-t="' + i + '" aria-label="' + H.esc(t('Photo {i} of {n}', { i: i + 1, n: l.photos.length })) + '"><img src="' + H.photo(p, 640) + '" width="64" height="48" alt="" decoding="async"></button>';
      }).join('') + '</div>' : '') +
      '<button type="button" class="viewer-nav prev icon-btn icon-btn-dark rp-vb" data-v="-1" aria-label="' + H.esc(t('Previous photo')) + '">' + D('caret-left') + '</button>' +
      '<button type="button" class="viewer-nav next icon-btn icon-btn-dark rp-vb" data-v="1" aria-label="' + H.esc(t('Next photo')) + '">' + D('caret-right') + '</button>';
    document.body.appendChild(wrap);
    H.lockScroll(true);
    var track = $('.viewer-track', wrap), count = $('.viewer-count', wrap), n = l.photos.length;
    var figs = Array.prototype.slice.call(track.children), strip = $('.viewer-thumbs', wrap);
    // Each photo is narrower than the screen, so the one before and the one after show at the sides.
    var step = function () { return n > 1 ? figs[1].offsetLeft - figs[0].offsetLeft : Math.max(1, track.clientWidth); };
    var idx = function () { return Math.max(0, Math.min(n - 1, Math.round(track.scrollLeft / step()))); };
    var paint = function () {
      var i = idx();
      count.textContent = t('Photo {i} of {n}', { i: i + 1, n: n });
      figs.forEach(function (f, k) { f.classList.toggle('on', k === i); });
      if (strip && strip.children[i] && !strip.children[i].hasAttribute('aria-current')) {
        Array.prototype.forEach.call(strip.children, function (b, k) { if (k === i) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
        var th = strip.children[i];   // keep the current small photo in view when the row is wider than the screen
        strip.scrollTo({ left: th.offsetLeft - (strip.clientWidth - th.offsetWidth) / 2, behavior: 'smooth' });
      }
      $('.viewer-nav.prev', wrap).disabled = i === 0;
      $('.viewer-nav.next', wrap).disabled = i === n - 1;
    };
    var go = function (i, smooth) { track.scrollTo({ left: Math.max(0, Math.min(n - 1, i)) * step(), behavior: smooth ? 'smooth' : 'auto' }); };
    requestAnimationFrame(function () { go(start, false); paint(); wrap.classList.add('open'); });
    track.addEventListener('scroll', function () { requestAnimationFrame(paint); }, { passive: true });
    function close() {
      document.removeEventListener('keydown', key);
      H.lockScroll(false);
      wrap.remove();
      if (opener && opener.focus) opener.focus({ preventScroll: true });
    }
    function key(e) {
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowRight') go(idx() + 1, true);
      else if (e.key === 'ArrowLeft') go(idx() - 1, true);
      else if (e.key === 'Tab') H.trap(e, wrap);
    }
    document.addEventListener('keydown', key);
    wrap.addEventListener('click', function (e) {
      if (e.target.closest('[data-x]')) { close(); return; }
      var v = e.target.closest('[data-v]'); if (v) { go(idx() + Number(v.getAttribute('data-v')), true); return; }
      // A photo at the side comes to the middle; a click on the empty space around the photos closes the viewer.
      var img = e.target.closest('.viewer-track img');
      if (img) { var k = figs.indexOf(img.parentNode); if (k !== idx()) go(k, true); return; }
      var th = e.target.closest('[data-t]'); if (th) { go(+th.getAttribute('data-t'), true); return; }
      if (!e.target.closest('.viewer-top, .viewer-thumbs')) close();
    });
    $('[data-x]', wrap).focus();
  }

  /* ---------- Call and Text: on listings with a paid plan, for signed-in renters ---------- */
  var numbers = {};
  function reach(host, l, kind) {
    if (l.sample) { H.toast(t('This is a sample room. On a real listing, this calls or texts the Keeper.')); return; }
    if (!window.ECS || !ECS.user) { App.go('/signin?next=' + encodeURIComponent(location.pathname)); return; }
    var show = function (n) {
      if (!n) { H.toast(t('The number is not available right now. Send a message instead.')); return; }
      numbers[l.id] = n;
      var p = $('[data-reach-num]', host);
      if (p) { p.hidden = false; p.innerHTML = H.esc(t('Keeper number')) + ': <a href="tel:' + H.esc(n) + '">' + H.esc(ECS.showMobile(n)) + '</a>'; }
      // Phones open the dialer or the text app; on a computer the number simply shows.
      if (window.matchMedia('(pointer: coarse)').matches) location.href = kind + ':' + n;
    };
    if (numbers[l.id]) { show(numbers[l.id]); return; }
    ECS.listingContact(l.dbId || l.id).then(show).catch(function (x) { H.toast(x.message); });
  }

  /* ---------- Contact Landlord ---------- */
  function months() {
    var out = [], d = new Date();
    d.setDate(1);
    for (var i = 0; i < 5; i++) {
      out.push(d.toLocaleDateString('en-PH', { month: 'long', year: 'numeric' }));
      d.setMonth(d.getMonth() + 1);
    }
    return out;
  }

  function openContact(l) {
    if (window.ECS && ECS.enabled() && window.HostView) { HostView.inquire(l); return; }
    var ms = months();
    var near = H.nearName(l);
    var msg = function (m) {
      return t('Hi ECStay! I\'m interested in {name} ({type}, {price}/month) near {near}. Move-in: {month}. Is it still available?',
        { name: l.name, type: t(l.type), price: H.peso(l.price), near: near, month: m }) + '\n' + HAVN_CONFIG.siteUrl + '/room/' + l.id;
    };
    var first = ms[1];
    var dlg = H.dialog({
      title: t('Ask about {name}', { name: l.name }),
      className: 'sheet contact',
      body:
        (l.sample ? '<p class="note-box">' + H.icon('info') + '<span>' + H.esc(t('This is a sample listing. Your message goes to the ECStay team, who can point you to real rooms like it.')) + '</span></p>' : '') +
        '<label class="field"><span>' + H.esc(t('Move-in month')) + '</span><select id="c-month">' +
          ms.map(function (m, i) { return '<option' + (i === 1 ? ' selected' : '') + '>' + H.esc(m) + '</option>'; }).join('') +
          '<option value="">' + H.esc(t('Not sure yet')) + '</option></select></label>' +
        '<label class="field"><span>' + H.esc(t('Your message')) + '</span><textarea id="c-msg" rows="5">' + H.esc(msg(first)) + '</textarea></label>' +
        '<p class="fine">' + H.esc(t('This opens Messenger with your message copied. Nothing is sent until you press send there.')) + '</p>',
      foot:
        '<button type="button" class="btn btn-ghost" data-c-copy aria-label="' + H.esc(t('Copy message')) + '">' + H.icon('copy') + '<span class="copy-lbl">' + H.esc(t('Copy message')) + '</span></button>' +
        '<a class="btn btn-primary" data-c-send target="_blank" rel="noopener" href="' + H.esc(H.messengerUrl(msg(first))) + '">' + H.icon('message') + '<span>' + H.esc(t('Send on Messenger')) + '</span></a>',
      focus: '#c-month',
    });
    var root = dlg.el, ta = $('#c-msg', root), send = $('[data-c-send]', root), edited = false;
    var sync = function () { send.href = H.messengerUrl(ta.value); };
    ta.addEventListener('input', function () { edited = true; sync(); });
    $('#c-month', root).addEventListener('change', function (e) {
      if (!edited) { ta.value = msg(e.target.value || t('Not sure yet')); sync(); }
    });
    $('[data-c-copy]', root).addEventListener('click', function () {
      H.copy(ta.value).then(function () { H.toast(t('Message copied. Paste it in Messenger.')); });
    });
    send.addEventListener('click', function () {
      H.copy(ta.value).then(function () { H.toast(t('Message copied. Paste it in Messenger.')); });
    });
  }
})();
