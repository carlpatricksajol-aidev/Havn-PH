/* ECStay — home page, the organic way (Carl, 16 Dec 2026: "organic, interesting ... animations, actions, highlights
 * ... we need the capybara inside the website ... 80% of our users will be in mobile"; built from the design draft he
 * checked on his phone, design/home/, and the research in the organic-web-design skill):
 *   1. A soft green hero: the keyword headline, and the search card with Kapi sitting on it. He asks "Where do you
 *      study or work?", answers with the real count when a place or budget is picked, and a hand-drawn arrow points
 *      at the box on someone's first visit. Every suggestion, chip and the button say how many rooms they give.
 *   2. Featured rooms (Verified and Premium plans) in an evergreen doorway, the price on top; the rail swaps it.
 *   3. Rooms near each school (tabs + a row of the site's own cards).
 *   4. "No more 'PM is the key'": three true reasons to use the site.
 *   5. Kinds of room, drawn in Kapi's sticker style; renter or Keeper; rent safely (no Kapi near money); places.
 * Kapi is drawn by kapi2.js. HomeView.streetPlan (the street plan with price pins) is kept for the About page. */
(function () {
  var HV = (window.HomeView = {});
  var esc = function (s) { return H.esc(s); };
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  var RM = window.matchMedia('(prefers-reduced-motion: reduce)');

  // The header shell still asks for room-type tabs; the home page has none.
  HV.tabs = function () { return ''; };
  // The home page draws and binds its own search card (app.js skips its own search binding).
  HV.ownSearch = true;

  var BUDGETS = [0, 3500, 5000, 8000];
  var st = { place: '', label: '', max: 0, tab: '' };
  var api = null;

  function placeList() {
    var out = [];
    HAVN_SCHOOLS.forEach(function (p) { out.push({ id: 'school:' + p.id, short: p.short, name: p.name, kind: 'school' }); });
    (window.HAVN_LANDMARKS || []).forEach(function (p) { out.push({ id: 'school:' + p.id, short: p.short, name: p.name, kind: p.kind }); });
    (window.HAVN_AREAS || []).forEach(function (a) { out.push({ id: 'area:' + a, short: a, name: t('Area in Davao City'), kind: 'area' }); });
    return out;
  }
  function want(extra) { var s = {}; if (st.place) s.place = st.place; if (st.max) s.max = st.max; return Object.assign(s, extra || {}); }
  var KIND_ICON = { school: 'graduation-cap', mall: 'shopping-bag-open', hospital: 'hospital', work: 'briefcase', area: 'map-pin' };

  /* ---------------- 1. The hero ---------------- */
  function heroHtml() {
    var n = api.count({});
    var quick = ['school:addu', 'school:um', 'school:usep', 'school:spc', 'school:ddc', 'school:sm-lanang', 'school:abreeza', 'area:Matina', 'area:Poblacion']
      .map(function (id) { return placeList().filter(function (p) { return p.id === id; })[0]; }).filter(Boolean)
      .map(function (p) { var c = api.count({ place: p.id }); return c ? '<button type="button" class="h3-chip" data-place="' + esc(p.id) + '">' + H.duo(KIND_ICON[p.kind] || 'map-pin') + '<span>' + esc(p.short) + '</span><b>' + c + '</b></button>' : ''; }).join('');
    var xmas = new Date().getMonth() === 11;
    return '<section class="h3-hero" aria-labelledby="hm-t">' +
      '<span class="h3-deco h3-leaf" aria-hidden="true">' + Kapi2.leaf() + '</span><span class="h3-deco h3-sprig" aria-hidden="true">' + Kapi2.sprig() + '</span>' +
      '<div class="h3-in">' +
        '<h1 id="hm-t">' + esc(t('Rooms for rent in Davao City')) + '</h1>' +
        '<p class="h3-lead">' + esc(t('Boarding houses, bedspaces and studios near your school or work.')) + '</p>' +
        '<form class="h3-find" id="search" role="search" autocomplete="off">' +
          '<div class="h3-seat" aria-hidden="true"><div class="h3-bubble" id="h3-bubble"><span id="h3-say">' + esc(t('Hi! Where do you study or work?')) + '</span></div>' +
            // Kapi in 3D peeks over the search card, his paws on its edge (assistantly's unicorn, Carl 16 Dec 2026)
            '<div class="h3-kapi" id="h3-kapi">' + (window.Kapi3 ? '<span class="k3-rise"><span class="k3-lean"><span class="k3-hop">' + Kapi3.img('peek') + '</span></span></span>' : Kapi2({ pose: 'loaf', hat: xmas ? 'santa' : '' })) + '</div></div>' +
          '<svg class="h3-doodle" id="h3-doodle" viewBox="0 0 60 70" aria-hidden="true"><path class="d1" d="M44 3 C56 24 48 46 22 62"/><path class="d2" d="M22 62 l2.5 -12 M22 62 l12 -1.5"/></svg>' +
          '<label class="h3-lbl" for="q">' + esc(t('Where')) + '</label>' +
          '<div class="h3-field">' + H.icon('search') +
            '<input id="q" name="q" type="text" inputmode="search" enterkeyhint="search" spellcheck="false" autocapitalize="off" placeholder=" " role="combobox" aria-autocomplete="list" aria-controls="h3-sugg" aria-expanded="false" aria-label="' + esc(t('A school, mall or area')) + '">' +
            '<span class="h3-ghost" id="h3-ghost" aria-hidden="true"></span>' +
            '<button type="button" class="h3-clear" id="h3-clear" aria-label="' + esc(t('Clear')) + '" hidden>' + H.icon('x') + '</button>' +
          '</div>' +
          '<ul class="h3-sugg" id="h3-sugg" role="listbox" hidden></ul>' +
          '<fieldset class="h3-budget"><legend class="h3-lbl">' + esc(t('Budget a month')) + '</legend><div class="h3-seg" id="h3-seg">' +
            BUDGETS.map(function (b, i) { return '<label><input type="radio" name="h3b" value="' + b + '"' + (i === 0 ? ' checked' : '') + '><span>' + (b ? H.peso(b) : esc(t('Any'))) + '</span></label>'; }).join('') +
            '<span class="h3-pill" aria-hidden="true"><i></i></span></div></fieldset>' +
          '<button class="h3-go" type="submit" id="h3-go"><span class="h3-yes">' + esc(t('Show')) + ' <b id="h3-count">' + n + '</b> <span id="h3-noun">' + esc(n === 1 ? t('room') : t('rooms')) + '</span></span><span class="h3-none">' + esc(t('No rooms match yet')) + '</span>' + H.icon('arrow-right') + '</button>' +
        '</form>' +
        (quick ? '<div class="h3-quick" aria-label="' + esc(t('Popular places')) + '"><div class="h3-quick-row" id="h3-quick">' + quick + '</div></div>' : '') +
      '</div>' +
      '<svg class="h3-hills" viewBox="0 0 400 120" preserveAspectRatio="none" aria-hidden="true"><path d="M0 70 C70 30 130 26 200 52 C270 78 330 74 400 40 L400 120 L0 120 Z"/></svg>' +
    '</section>';
  }

  /* ---------------- 2. Featured rooms in the doorway ---------------- */
  var FEAT = [], fi = 0;
  function featList() {
    return api.list({}).filter(function (l) { return l.plan === 'premium' || l.plan === 'verified'; })
      .sort(function (a, b) { return (b.plan === 'premium') - (a.plan === 'premium'); }).slice(0, 8);
  }
  function featHtml() {
    FEAT = featList(); fi = 0;
    if (!FEAT.length) return '';
    return '<section class="h3-sec h3-feat" aria-labelledby="hm-feat"><div class="h3-head"><h2 id="hm-feat">' + esc(t('Featured rooms')) + '</h2>' +
        '<span class="h3-note">' + H.duo('seal-check') + esc(t('Checked by ECStay')) + '</span></div>' +
      '<div class="h3-door" id="h3-door"><div class="h3-arch"><div class="h3-ph" id="h3-ph"></div><span class="h3-price" id="h3-price"></span><div class="h3-thumbs" id="h3-thumbs"></div></div>' +
        '<div class="h3-db"><h3 id="h3-dt"></h3><p class="h3-dh" id="h3-dh"></p><div class="h3-facts" id="h3-df"></div>' +
        '<a class="h3-dgo" id="h3-dgo" href="#" data-link>' + esc(t('See this room')) + H.icon('arrow-right') + '</a></div></div>' +
      '<div class="h3-rail" id="h3-rail" role="tablist" aria-label="' + esc(t('Featured rooms')) + '">' +
        FEAT.map(function (l, i) {
          return '<button type="button" role="tab" aria-selected="' + (i === 0) + '" data-i="' + i + '"><img src="' + esc(H.photo(l.photos[0], 640)) + '" alt="" loading="lazy" decoding="async"><span><b>' + esc(l.name) + '</b><span>' + esc(t('{price} a month', { price: H.priceText(l) })) + '</span></span></button>';
        }).join('') + '</div></section>';
  }
  function facts(l, schoolId) {
    var who = l.gender === 'female' ? ['gender-female', t('Women only')] : l.gender === 'male' ? ['gender-male', t('Men only')] : ['users', t('Anyone')];
    return '<span class="h3-fact h3-walk">' + H.duo('person-simple-walk') + esc(H.nearText(l, schoolId, true)) + '</span>' +
      '<span class="h3-fact">' + H.duo(who[0]) + esc(who[1]) + '</span>' +
      (l.bath === 'own' ? '<span class="h3-fact">' + H.duo('toilet') + esc(t('Own CR')) + '</span>' : '');
  }
  function doorShow(host, l, k, first) {
    var ph = $('#h3-ph', host), img = new Image(), old = $$('img', ph);
    img.src = H.photo(l.photos[k] || l.photos[0], 1200); img.alt = ''; img.decoding = 'async';
    if (!first && !RM.matches) img.className = 'enter';
    img.onload = function () { ph.appendChild(img); setTimeout(function () { old.forEach(function (o) { if (o.parentNode) o.parentNode.removeChild(o); }); }, 560); };
    $$('#h3-thumbs button', host).forEach(function (b, i) { b.setAttribute('aria-pressed', i === k); });
  }
  function doorSet(host, i, first) {
    fi = i; var l = FEAT[i], d = $('#h3-door', host); if (!l || !d) return;
    var fill = function () {
      $('#h3-dt', host).textContent = App.cardTitle(l);
      $('#h3-dh', host).textContent = l.name + (l.host && l.host.name ? ' · ' + t('Keeper {name}', { name: l.host.name }) : '');
      $('#h3-df', host).innerHTML = facts(l);
      $('#h3-price', host).innerHTML = esc(H.peso(H.priceRange(l).lo)) + '<small>' + esc(t('a month')) + '</small>';
      $('#h3-dgo', host).setAttribute('href', '/room/' + l.id);
      $('#h3-thumbs', host).innerHTML = l.photos.slice(0, 3).map(function (p, k) { return '<button type="button" data-k="' + k + '" aria-pressed="' + (k === 0) + '" aria-label="' + esc(t('Photo {n}', { n: k + 1 })) + '"><img src="' + esc(H.photo(p, 640)) + '" alt=""></button>'; }).join('');
      d.classList.remove('swap');
    };
    $$('#h3-rail button', host).forEach(function (b, k) { b.setAttribute('aria-selected', k === i); });
    doorShow(host, l, 0, first);
    if (first || RM.matches) fill(); else { d.classList.add('swap'); setTimeout(fill, 200); }
  }

  /* ---------------- 3. Rooms near each school ---------------- */
  function nearTabs() {
    return HAVN_SCHOOLS.map(function (s) { return { s: s, n: api.count({ place: 'school:' + s.id }) }; }).filter(function (x) { return x.n; });
  }
  function nearHtml() {
    var tabs = nearTabs(); if (!tabs.length) return '';
    if (!st.tab || !tabs.some(function (x) { return x.s.id === st.tab; })) st.tab = tabs[0].s.id;
    return '<section class="h3-sec h3-near" aria-labelledby="hm-near"><div class="h3-head"><h2 id="hm-near">' + esc(t('Rooms near your school')) + '</h2>' +
        '<a class="h3-all" id="h3-all" href="' + api.url({ place: 'school:' + st.tab }) + '" data-link>' + esc(t('See all')) + '</a></div>' +
      '<div class="h3-tabs" id="h3-tabs" role="tablist" aria-label="' + esc(t('Schools')) + '">' +
        tabs.map(function (x) { return '<button type="button" role="tab" data-id="' + x.s.id + '" aria-selected="' + (x.s.id === st.tab) + '">' + esc(x.s.short) + '<span>' + x.n + '</span></button>'; }).join('') + '</div>' +
      '<div class="h3-track-wrap"><div class="h3-track" id="h3-track">' + trackCards() + '</div><div class="h3-bar" aria-hidden="true"><i id="h3-bar"></i></div></div>' +
      api.sampleNote + '</section>';
  }
  function trackCards() {
    var list = api.list({ place: 'school:' + st.tab }).slice(0, 10);
    return list.map(function (l, i) { return '<div class="h3-cardw" style="--i:' + i + '">' + api.card(l, false, { school: st.tab, single: true }) + '</div>'; }).join('');
  }

  /* ---------------- 4-8. The rest ---------------- */
  function whyHtml() {
    var it = function (icon, b, s) { return '<li><span class="h3-wic" aria-hidden="true">' + H.duo(icon) + '</span><b>' + esc(t(b)) + '</b><span>' + esc(t(s)) + '</span></li>'; };
    return '<section class="h3-why" aria-labelledby="hm-why"><div class="h3-why-in"><h2 id="hm-why">' + esc(t('No more “PM is the key”')) + '</h2>' +
      '<p>' + esc(t('Room posts that hide the price waste your day. On ECStay, the price is on every room.')) + '</p><ul>' +
      it('tag', 'Every room shows its price', 'The rent on the card, the deposit and advance on the room page.') +
      it('chat-circle-text', 'Message the Keeper yourself', 'No agent in between, and no fee to ask.') +
      it('shield-check', 'Checked before it goes up', 'We look at every new listing within a day.') + '</ul></div></section>';
  }
  var L = '#5B3A21', B = '#B98B4E', G = '#33624F', W = '#fff', S = '#F1E3CB';
  var ART = {
    'Bedspace': '<svg viewBox="0 0 120 90"><g stroke="' + L + '" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"><rect x="20" y="10" width="7" height="74" rx="3" fill="' + B + '"/><rect x="93" y="10" width="7" height="74" rx="3" fill="' + B + '"/><rect x="27" y="31" width="66" height="8" rx="3" fill="' + B + '"/><rect x="27" y="68" width="66" height="8" rx="3" fill="' + B + '"/><rect x="29" y="21" width="62" height="11" rx="4" fill="' + W + '"/><rect x="29" y="58" width="62" height="11" rx="4" fill="' + W + '"/><rect x="31" y="15" width="16" height="9" rx="4" fill="' + S + '"/><rect x="31" y="52" width="16" height="9" rx="4" fill="' + S + '"/><path d="M50 21h41v11H50z" fill="' + G + '"/><path d="M50 58h41v11H50z" fill="' + B + '"/><path d="M100 30h11M100 46h11M100 62h11M111 24v54" fill="none"/></g></svg>',
    'Shared room': '<svg viewBox="0 0 120 90"><g stroke="' + L + '" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"><rect x="10" y="34" width="10" height="44" rx="3" fill="' + B + '"/><rect x="20" y="52" width="36" height="14" rx="4" fill="' + W + '"/><path d="M30 52h26v14H30z" fill="' + G + '"/><rect x="21" y="46" width="12" height="8" rx="3.5" fill="' + S + '"/><path d="M20 66v12M56 66v12"/><rect x="64" y="34" width="10" height="44" rx="3" fill="' + B + '"/><rect x="74" y="52" width="36" height="14" rx="4" fill="' + W + '"/><path d="M84 52h26v14H84z" fill="' + B + '"/><rect x="75" y="46" width="12" height="8" rx="3.5" fill="' + S + '"/><path d="M74 66v12M110 66v12"/><path d="M48 12h24v16H48z" fill="' + W + '"/><path d="M60 12v16M48 20h24" fill="none"/></g></svg>',
    'Private room': '<svg viewBox="0 0 120 90"><g stroke="' + L + '" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"><path d="M14 12h30v24H14z" fill="' + W + '"/><path d="M29 12v24M14 24h30" fill="none"/><rect x="22" y="40" width="12" height="40" rx="3" fill="' + B + '"/><rect x="34" y="56" width="62" height="16" rx="5" fill="' + W + '"/><path d="M50 56h46v16H50z" fill="' + G + '"/><rect x="36" y="48" width="16" height="10" rx="4" fill="' + S + '"/><path d="M34 72v8M96 72v8"/><path d="M104 80V58"/><path d="M104 60c-8-2-10-10-6-16 6 2 8 9 6 16zM104 64c6-3 12-1 13 4-5 3-11 2-13-4z" fill="' + G + '"/></g></svg>',
    'Studio': '<svg viewBox="0 0 120 90"><g stroke="' + L + '" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"><rect x="8" y="44" width="9" height="36" rx="3" fill="' + B + '"/><rect x="17" y="58" width="44" height="14" rx="5" fill="' + W + '"/><path d="M30 58h31v14H30z" fill="' + B + '"/><rect x="18" y="51" width="12" height="9" rx="3.5" fill="' + S + '"/><path d="M17 72v8M61 72v8"/><rect x="70" y="50" width="42" height="30" rx="3" fill="' + W + '"/><path d="M70 60h42M91 60v20" fill="none"/><path d="M76 50v-6h12v6" fill="' + G + '"/><path d="M74 44h16"/><path d="M98 50c0-6 4-9 7-9" fill="none"/><path d="M78 30c0-4 3-4 3-8M84 30c0-4 3-4 3-8" fill="none" opacity=".55"/></g></svg>'
  };
  var KIND_SAY = { 'Bedspace': 'A bed in a shared room', 'Shared room': 'A room for two to four', 'Private room': 'A room of your own', 'Studio': 'Your own small unit' };
  function kindsHtml() {
    var tiles = HAVN_ROOM_TYPES.map(function (k) {
      var ls = api.list({ types: [k] }); if (!ls.length) return '';
      var ps = []; ls.forEach(function (l) { (l.rooms || []).forEach(function (r) { if (r.type === k && r.price) ps.push(+r.price); }); });
      if (!ps.length) ps = ls.map(function (l) { return l.price; });
      var lo = Math.min.apply(null, ps), hi = Math.max.apply(null, ps);
      return '<a class="h3-kind" href="' + api.url({ types: [k] }) + '" data-link><span class="h3-kart" aria-hidden="true">' + (ART[k] || ART['Private room']) + '</span><b>' + esc(t(k)) + '</b>' +
        '<span class="h3-kp">' + esc(lo === hi ? H.peso(lo) : H.peso(lo) + '–' + H.peso(hi).replace(/^[^0-9]+/, '')) + '</span><span class="h3-kn">' + esc(t(KIND_SAY[k] || k)) + ' · ' + esc(t(ls.length === 1 ? '{n} place' : '{n} places', { n: ls.length })) + '</span></a>';
    }).join('');
    return tiles ? '<section class="h3-sec h3-kinds" aria-labelledby="hm-kinds"><div class="h3-head"><h2 id="hm-kinds">' + esc(t('What kind of room?')) + '</h2></div><div class="h3-kgrid">' + tiles + '</div></section>' : '';
  }
  function whoHtml() {
    return '<section class="h3-sec h3-who" aria-labelledby="hm-who"><div class="h3-head"><h2 id="hm-who">' + esc(t('Which one are you?')) + '</h2></div><div class="h3-wgrid">' +
      '<a class="h3-wcard" href="#search" data-find><span class="h3-wart" aria-hidden="true">' + (window.Kapi3 ? Kapi3.img('student') : Kapi2({ pose: 'sit', hold: 'bag' })) + '</span><b>' + esc(t('I need a room')) + '</b>' +
        '<span>' + esc(t('Search by school, mall or area, save the ones you like and message the Keeper.')) + '</span><span class="h3-wgo">' + esc(t('Find a room')) + '</span></a>' +
      '<a class="h3-wcard h3-keeper" href="/list" data-link><span class="h3-wart" aria-hidden="true">' + (window.Kapi3 ? Kapi3.hold(H.photo('r-191b644f', 640)) : Kapi2({ pose: 'sit', hold: 'keys', eyes: 'happy' })) + '</span><b>' + esc(t('I have rooms to rent')) + '</b>' +
        '<span>' + esc(t('List your boarding house for free. Renters message you, and you answer from your phone.')) + '</span><span class="h3-wgo">' + esc(t('Become a Keeper')) + '</span></a>' +
      '</div></section>';
  }
  function safeHtml() {
    var st3 = function (icon, b, s) { return '<li><span class="h3-sic" aria-hidden="true">' + H.duo(icon) + '</span><b>' + esc(t(b)) + '</b><span>' + esc(t(s)) + '</span></li>'; };
    return '<section class="h3-sec h3-safe" aria-labelledby="hm-safe"><div class="h3-head"><h2 id="hm-safe">' + esc(t('Rent safely')) + '</h2><a class="h3-all" href="/help#stay-safe" data-link>' + esc(t('More ways to stay safe')) + '</a></div><ol>' +
      st3('house-line', 'Visit before you pay', 'See the room and meet the Keeper first. Never pay a reservation fee to someone you haven\'t met.') +
      st3('receipt', 'Ask for a receipt', 'For the deposit and the advance, every time.') +
      st3('flag', 'Report anything off', 'Every room page has a report link. We check each one.') + '</ol></section>';
  }
  function placesHtml() {
    var group = function (h, arr) {
      var links = arr.map(function (p) { var n = api.count({ place: p.id }); return n ? '<a href="' + api.url({ place: p.id }) + '" data-link>' + esc(t('Rooms near {place}', { place: p.short })) + '<span>' + n + '</span></a>' : ''; }).join('');
      return links ? '<div class="h3-pg"><h3>' + esc(t(h)) + '</h3><div class="h3-pl">' + links + '</div></div>' : '';
    };
    var all = placeList();
    return '<nav class="h3-sec h3-places" aria-labelledby="hm-pl"><div class="h3-head"><h2 id="hm-pl">' + esc(t('Browse rooms by place')) + '</h2></div>' +
      group('Schools', all.filter(function (p) { return p.kind === 'school'; })) +
      group('Malls, hospitals and work', all.filter(function (p) { return p.kind !== 'school' && p.kind !== 'area'; })) +
      group('Areas', all.filter(function (p) { return p.kind === 'area'; })) + '</nav>';
  }
  function emptyHtml() {
    var all = api.list({});
    if (!all.length && window.ECS && !ECS.listingsLoaded) return '<div class="h3-sec">' + H.loadingRows(3) + '</div>';
    if (!all.length && window.ECS && ECS.listingsFailed) return '<div class="h3-sec">' + H.loadFailed() + '</div>';
    if (!all.length) return '<section class="h3-sec h3-first"><h2>' + esc(t('The first boarding houses are being added')) + '</h2><p>' + esc(t('We review every listing before it goes live. Have a place to rent out? You can list it now.')) + '</p><a class="h3-dgo" href="/list" data-link>' + esc(t('Become a Keeper')) + '</a></section>';
    return '';
  }

  HV.render = function (host, a) {
    api = a;
    var empty = emptyHtml();
    host.innerHTML = '<div class="hm3">' + heroHtml() + (empty || featHtml() + nearHtml()) + whyHtml() + (empty ? '' : kindsHtml()) + whoHtml() + safeHtml() + (empty ? '' : placesHtml()) + '</div>' + api.foot;
    bindHero(host);
    if (FEAT.length) bindDoor(host);
    reveal(host);
    bindNear(host);
  };

  /* ---------------- Behaviour ---------------- */
  // Each part below the first screen rises in as it scrolls into view, one after another (Carl, 16 Dec 2026, after
  // assistantly.com: "their smooth scrolling on each section is actually good"). Scene.reveal does the watching.
  function reveal(host) {
    if (!(window.Scene && Scene.reveal)) return;
    $$('.h3-feat > *, .h3-near > *, .h3-why-in > *, .h3-kinds .h3-head, .h3-kgrid > *, .h3-who .h3-head, .h3-wgrid > *, .h3-safe .h3-head, .h3-safe ol > li, .h3-places .h3-head, .h3-pg, .h3-first > *', host)
      .forEach(function (el) { el.setAttribute('data-rv', ''); });
    Scene.reveal(host);
  }
  function bindHero(host) {
    var form = $('#search', host); if (!form) return;
    var q = $('#q', form), sugg = $('#h3-sugg', form), ghost = $('#h3-ghost', form), clear = $('#h3-clear', form);
    var kapi = $('#h3-kapi', form), bubble = $('#h3-bubble', form), say = $('#h3-say', form), doodle = $('#h3-doodle', form);
    // he peeks up from behind the card once the page (or the door) is open, and leans toward the pointer
    if (window.Kapi3) { kapi.style.setProperty('--k3-in', document.getElementById('intro') ? '1.5s' : '.35s'); Kapi3.lean($('.k3-lean', kapi), $('.h3-hero', host)); }
    var places = placeList(), shown = api.count({}), sayT = 0, act = -1, list = [];
    var talk = function (html, ms) {
      clearTimeout(sayT); bubble.classList.add('out');
      sayT = setTimeout(function () { say.innerHTML = html; bubble.classList.remove('out'); if (ms) sayT = setTimeout(function () { bubble.classList.add('out'); }, ms); }, RM.matches ? 0 : 140);
    };
    var look = function (x, y) { var g = $('.kp-look', kapi); if (g) { g.style.setProperty('--lx', x + 'px'); g.style.setProperty('--ly', y + 'px'); } };
    var cheer = function () {
      if (RM.matches) return;
      if (window.Kapi3 && $('.k3-hop', kapi)) { Kapi3.hop($('.k3-hop', kapi)); return; }
      kapi.classList.remove('hop', 'happy'); void kapi.offsetWidth; kapi.classList.add('hop', 'happy');
      setTimeout(function () { kapi.classList.remove('hop', 'happy'); }, 1100);
    };
    var setCount = function () {
      var n = api.count(want()), el = $('#h3-count', form), go = $('#h3-go', form);
      $('#h3-noun', form).textContent = n === 1 ? t('room') : t('rooms');
      go.disabled = n === 0;
      if (n === shown) return;
      if (!RM.matches && el.animate) {
        var up = n > shown;
        el.animate([{ transform: 'translateY(0)', opacity: 1 }, { transform: 'translateY(' + (up ? -8 : 8) + 'px)', opacity: 0 }], { duration: 110, easing: 'ease-in' }).onfinish = function () {
          el.textContent = n; el.animate([{ transform: 'translateY(' + (up ? 8 : -8) + 'px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 180, easing: 'cubic-bezier(.23,1,.32,1)' });
        };
      } else el.textContent = n;
      shown = n;
    };
    var react = function () {
      var n = api.count(want()), where = st.place ? (st.place.indexOf('area:') === 0 ? t(' in {place}', { place: st.label }) : t(' near {place}', { place: st.label })) : '';
      var cap = st.max ? t(' up to {amt}', { amt: H.peso(st.max) }) : '';
      if (n) { talk('<b>' + esc(t(n === 1 ? '{n} room' : '{n} rooms', { n: n })) + '</b>' + esc(where + cap) + '!'); cheer(); }
      else talk(esc(t('No rooms{where}{cap} yet. Try a bigger budget?', { where: where, cap: cap })));
    };
    // the arrow: once per browser
    var arrowGone = function () { doodle.classList.add('gone'); H.store.set('ecs-arrow', true); };
    if (H.store.get('ecs-arrow', false)) doodle.classList.add('gone');
    var placeDoodle = function () {
      var f = form.getBoundingClientRect(), bb = bubble.getBoundingClientRect(); if (!f.width) return;
      doodle.style.left = Math.round(bb.left + bb.width * .42 - f.left - 30) + 'px'; doodle.style.top = Math.round(bb.bottom - f.top - 4) + 'px';
    };
    placeDoodle(); if (document.fonts) document.fonts.ready.then(placeDoodle);
    window.addEventListener('resize', placeDoodle);
    ['focusin', 'change', 'click'].forEach(function (ev) { form.addEventListener(ev, arrowGone); });
    // what you could type, typed for you while the box is empty
    var EX = ['AdDU', 'SM Lanang', 'Matina', 'USeP', 'Abreeza', 'Bajada'], gi = 0;
    (function typeGhost() {
      if (!ghost.isConnected) return;
      if (RM.matches) { ghost.textContent = 'AdDU, SM Lanang, Matina…'; return; }
      var word = EX[gi++ % EX.length], i = 0;
      var tick = function () {
        if (!ghost.isConnected) return;
        if (document.activeElement === q || q.value) { setTimeout(tick, 600); return; }
        ghost.textContent = word.slice(0, i);
        if (i < word.length) { i++; setTimeout(tick, 85); } else setTimeout(function () { untype(word.length); }, 1500);
      };
      var untype = function (j) { if (!ghost.isConnected) return; ghost.textContent = word.slice(0, j); if (j > 0) setTimeout(function () { untype(j - 1); }, 40); else setTimeout(typeGhost, 260); };
      tick();
    })();
    var paintSugg = function () {
      var v = q.value.trim().toLowerCase();
      clear.hidden = !q.value;
      list = (v ? places.filter(function (p) { return (p.short + ' ' + p.name).toLowerCase().indexOf(v) !== -1; }) : places.filter(function (p) { return p.kind === 'school'; }).slice(0, 5)).slice(0, 6);
      act = -1;
      if (!list.length) { sugg.hidden = true; q.setAttribute('aria-expanded', 'false'); return; }
      sugg.innerHTML = list.map(function (p, i) {
        var n = api.count({ place: p.id });
        return '<li role="option" id="h3s' + i + '" data-i="' + i + '" aria-selected="false"><span class="h3-sic2">' + H.duo(KIND_ICON[p.kind] || 'map-pin') + '</span><span><b>' + esc(p.short) + '</b><small>' + esc(p.name) + '</small></span><span class="h3-sn">' + esc(n ? t(n === 1 ? '{n} room' : '{n} rooms', { n: n }) : t('None yet')) + '</span></li>';
      }).join('');
      sugg.hidden = false; q.setAttribute('aria-expanded', 'true'); look(-1.4, 2);
    };
    var choose = function (p) {
      st.place = p.id; st.label = p.short; q.value = p.short; sugg.hidden = true; q.setAttribute('aria-expanded', 'false'); clear.hidden = false;
      $$('.h3-chip', host).forEach(function (c) { c.classList.toggle('on', c.getAttribute('data-place') === p.id); });
      setCount(); react(); look(0, 0); arrowGone();
    };
    q.addEventListener('focus', function () { look(-1.6, 1.6); paintSugg(); });
    q.addEventListener('blur', function () { setTimeout(function () { sugg.hidden = true; q.setAttribute('aria-expanded', 'false'); look(0, 0); }, 150); });
    q.addEventListener('input', function () {
      if (st.place && q.value !== st.label) { st.place = ''; st.label = ''; setCount(); $$('.h3-chip', host).forEach(function (c) { c.classList.remove('on'); }); }
      paintSugg();
    });
    q.addEventListener('keydown', function (e) {
      if (sugg.hidden) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault(); act = (act + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length;
        $$('li', sugg).forEach(function (li, i) { li.setAttribute('aria-selected', i === act); }); q.setAttribute('aria-activedescendant', 'h3s' + act);
      } else if (e.key === 'Enter' && act > -1) { e.preventDefault(); choose(list[act]); }
      else if (e.key === 'Escape') sugg.hidden = true;
    });
    sugg.addEventListener('mousedown', function (e) { var li = e.target.closest('li'); if (li) { e.preventDefault(); choose(list[+li.getAttribute('data-i')]); } });
    clear.addEventListener('click', function () { q.value = ''; st.place = ''; st.label = ''; clear.hidden = true; setCount(); $$('.h3-chip', host).forEach(function (c) { c.classList.remove('on'); }); q.focus(); talk(esc(t('Where do you study or work?'))); });
    var quick = $('#h3-quick', host);
    if (quick) quick.addEventListener('click', function (e) { var c = e.target.closest('[data-place]'); if (c) { var id = c.getAttribute('data-place'); choose(places.filter(function (p) { return p.id === id; })[0]); } });
    // the budget: the white pill stretches to the choice
    var seg = $('#h3-seg', form), pill = $('.h3-pill i', seg);
    var segAt = function (i) { if (window.Motion && Motion.stretch) Motion.stretch(pill, Motion.cell(i, 4, pill.parentNode.clientWidth, 0), 11); else pill.style.clipPath = 'inset(0 ' + (3 - i) * 25 + '% 0 ' + i * 25 + '% round 11px)'; };
    segAt(0);
    seg.addEventListener('change', function (e) { var i = $$('input', seg).indexOf(e.target); segAt(i); st.max = +e.target.value; setCount(); react(); });
    window.addEventListener('resize', function () { if (!pill.isConnected) return; pill._at = null; segAt($$('input', seg).findIndex(function (x) { return x.checked; })); });
    // tap Kapi: a short true line
    var LINES = ['I\'m Kapi. I\'ll help you find a room.', 'Tip: visit the room before you pay.', 'Tap a school below to see rooms near it.', 'Saving rooms needs no account.'], li = 0, last = 0;
    kapi.addEventListener('click', function () { if (Date.now() - last < 700) return; last = Date.now(); cheer(); talk(esc(t(LINES[li++ % LINES.length])), 3600); });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!api.count(want())) return;
      var s = want(); if (!st.place && q.value.trim()) s.q = q.value.trim();
      cheer();
      setTimeout(function () { App.go(api.url(s)); }, RM.matches ? 0 : 260);
    });
  }
  function bindDoor(host) {
    doorSet(host, 0, true);
    $('#h3-rail', host).addEventListener('click', function (e) { var b = e.target.closest('button'); if (b && +b.getAttribute('data-i') !== fi) doorSet(host, +b.getAttribute('data-i')); });
    $('#h3-thumbs', host).addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) doorShow(host, FEAT[fi], +b.getAttribute('data-k')); });
  }
  function bindNear(host) {
    var tabs = $('#h3-tabs', host), track = $('#h3-track', host), bar = $('#h3-bar', host); if (!tabs) return;
    var progress = function () {
      var max = track.scrollWidth - track.clientWidth, f = track.clientWidth / Math.max(1, track.scrollWidth);
      bar.style.width = Math.max(12, f * 100) + '%';
      bar.style.transform = 'translateX(' + (max > 0 ? (track.scrollLeft / max) * ((1 - f) / f) * 100 : 0) + '%)';
    };
    track.addEventListener('scroll', progress, { passive: true }); progress();
    tabs.addEventListener('click', function (e) {
      var b = e.target.closest('[data-id]'); if (!b || b.getAttribute('aria-selected') === 'true') return;
      st.tab = b.getAttribute('data-id');
      $$('[data-id]', tabs).forEach(function (x) { x.setAttribute('aria-selected', x === b); });
      track.innerHTML = trackCards(); track.classList.remove('in'); void track.offsetWidth; track.classList.add('in'); track.scrollLeft = 0; progress();
      $('#h3-all', host).setAttribute('href', api.url({ place: 'school:' + st.tab }));
      if (H.bindSlides) H.bindSlides(track);
    });
    if (H.bindSlides) H.bindSlides(host);
  }

  /* Phones: the bottom bar slides away while scrolling down the home page and comes back on the way up. */
  var lastY = 0;
  window.addEventListener('scroll', function () {
    var nav = document.getElementById('bottom-nav'), home = document.getElementById('view-home');
    if (!nav) return;
    if (!home || home.hidden || !home.querySelector('.hm3')) { nav.classList.remove('away'); return; }
    var y = window.scrollY; if (Math.abs(y - lastY) < 6) return;
    nav.classList.toggle('away', y > lastY && y > 240); lastY = y;
  }, { passive: true });

  /* ---------------- The street plan (About page) ----------------
   * /assets/scene/davao-streets.webp: the real streets of central Davao (OpenStreetMap), drawn without labels in the
   * page's own colours, between these corners. Price pins, school marks and walk lines are placed from the same
   * coordinates the listings and schools use, so what it shows is true. A walk line only points to the school nearest
   * on foot (the caption says so); its minutes are the walk along the streets when the listing has its walks saved
   * (H.walkInfo), else the estimate from the straight distance. */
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
      var d = H.schoolsByWalk(l)[0], b = onPlan(d.school), min = d.min;
      var walk = min <= 25 && b.x > 3 && b.x < 97 && b.y > 4 && b.y < 96;
      shown.push({ l: l, a: a, b: b, min: min, road: d.road, school: walk ? d.school : null });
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
      '<figcaption class="plan-cap">' + (lines ? '<span class="plan-est">' + esc(t(shown.every(function (s) { return !s.school || s.road; })
        ? 'Walking times follow the streets. A line points to the nearest school; it is not the route.'
        : 'Walking times are estimates. A line points to the nearest school; it is not the route.')) + '</span>' : '') +
      '<a class="plan-open" href="' + api.url({}) + '" data-link>' + esc(t('Open the full map')) + H.icon('arrow-right') + '</a>' +
      '<a class="plan-credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a></figcaption>' +
    '</figure>';
  }
  HV.streetPlan = function (list) { return plan({ url: function () { return '/rooms'; } }, list || []); };
})();
