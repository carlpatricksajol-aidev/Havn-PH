/* ECStay — room page: photos, details, exact-location map, contact.
 * The Airbnb way (Carl, 10 Dec 2026: "let's just copy how Airbnb is being worked"; goals: stop looking AI-made, easier on
 * phones). White page, black text, plain lists divided by thin lines, line icons, one evergreen button. The root has .rd
 * (new class names throughout, so no older room rule reaches it).
 * Order: the name, the photos (a mosaic of five on a computer; on a phone one photo at a time under round Back, Share and
 * Save buttons), then what it is in one line, the Keeper, three highlights, the description with "Show more", the kinds
 * of room, what you pay, what's included (and what is not, struck through), where it is, ratings, things to know (house
 * rules, the house, before you pay), the Keeper, similar rooms. The price card stays beside it on a computer; on a phone
 * a price bar is fixed at the bottom. "See all photos" opens the photos by part of the house; a photo opens the viewer.
 * Where a Keeper has not answered a question yet, the page says "Ask the Keeper", and that button opens the message
 * with the question already in it (concept round, 4 Dec). Kapi is not on this page. */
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
    if (window.Kapi3) return '<span class="rp-kapi nf-k3" aria-hidden="true"><span class="k3-box" data-k3-tap data-k3-lines="' + H.esc(['Hmm… I can\'t find this room.', 'Let\'s find you another one.'].join('|')) + '">' + Kapi3.bubble(t('Hmm… I can\'t find this room.')) + '<span class="k3-hop">' + Kapi3.img('map', '', true) + '</span></span></span>';
    return window.Scene && Scene.kapi ? '<span class="rp-kapi">' + Scene.kapi(true) + '</span>' : '<img src="/assets/capy/kapi.webp" width="180" height="180" alt="">';
  };
  var nfBtns = function () {
    return '<div class="nf-btns"><a class="xb" href="/rooms" data-link>' + H.esc(t('See all rooms')) + '</a><a class="xb xb-line" href="/" data-link data-home>' + H.esc(t('Go to the home page')) + '</a></div>';
  };

  /* The Keeper's answers (listing form, concept round), in the words a renter reads. */
  var SHARED = ['Bedspace', 'Shared room'];
  var PARTS = ['room', 'bed', 'cr', 'kitchen', 'common', 'outside', 'street'];
  var PART_TXT = { room: 'Room', bed: 'Bed', cr: 'CR', kitchen: 'Kitchen', common: 'Common area', outside: 'Outside and gate', street: 'Street' };
  var BILL = { included: 'Included in rent', meter: 'Own meter', shared: 'Shared, split by tenants' };
  var WIFI = { included: 'Included in rent', extra: 'Extra charge', none: 'No Wi-Fi' };
  var VISIT = { allowed: 'Allowed', daytime: 'Daytime only', none: 'Not allowed' };
  var OVERNIGHT = { no: 'Not allowed', family: 'Family only', yes: 'Allowed' };
  var RULE = { yes: 'Allowed', no: 'Not allowed', outside: 'Outside only' };
  var ONSITE = { keeper: 'The Keeper lives here', caretaker: 'A caretaker lives here', no: 'No one lives in the house' };
  var FLOOD = { no: 'No', street: 'Yes, the street only', inside: 'Yes, water came inside' };
  var ANSWERS = { hour: 'Usually answers within an hour', hours: 'Usually answers within a few hours', day: 'Usually answers within a day' };
  var hour = function (c) { var h = parseInt(c, 10); return isNaN(h) ? null : h; };
  var clock = function (h) { return (h % 12 || 12) + ':00 ' + (h % 24 < 12 ? 'AM' : 'PM'); };

  // The photos in the order of a walk through the place (room, bed, CR, kitchen, common area, outside, street);
  // photos the Keeper did not name keep their order, after the named ones.
  function tour(l) {
    var parts = l.photoParts || [];
    var rank = function (i) { var r = PARTS.indexOf(parts[i]); return r < 0 ? 99 : r; };
    return l.photos.map(function (p, i) { return i; }).sort(function (a, b) { return (rank(a) - rank(b)) || (a - b); });
  }

  // Five stars, filled to the nearest whole star (the number beside them carries the exact value).
  function stars(v) {
    var n = Math.round(Number(v) || 0);
    return '<span class="rp-stars" aria-hidden="true">' + [1, 2, 3, 4, 5].map(function (i) { return '<i' + (i <= n ? ' class="on"' : '') + '>' + D('star') + '</i>'; }).join('') + '</span>';
  }

  // The ratings again, after a renter rated (they come with the listings at first).
  R.refreshRatings = function () {
    return ECS.liveRatings().then(function (rows) {
      var by = {}; rows.forEach(function (r) { by[r.listing_id] = r; });
      HAVN_LISTINGS.forEach(function (x) { if (x.live) x.ratings = by[x.dbId] || null; });
    }).catch(function () {});
  };

  /* ---------- Rate your stay: overall and four parts, a comment if they like. Used here and in Messages. ---------- */
  R.rate = function (stay, done) {
    var old = stay.rating || {};
    var row = function (key, label, big) {
      return '<fieldset class="rt-row' + (big ? ' rt-big' : '') + '" data-k="' + key + '"><legend>' + H.esc(t(label)) + '</legend><div class="rt-stars">' +
        [1, 2, 3, 4, 5].map(function (i) {
          return '<label' + (old[key] >= i ? ' class="on"' : '') + '><input type="radio" name="' + key + '" value="' + i + '"' + (old[key] === i ? ' checked' : '') + '>' +
            '<span class="vh">' + H.esc(i === 1 ? t('1 star') : t('{n} stars', { n: i })) + '</span>' + D('star') + '</label>';
        }).join('') + '</div></fieldset>';
    };
    var dlg = H.dialog({
      title: t('Rate your stay at {name}', { name: stay.listing_name || '' }),
      className: 'sheet rt-sheet',
      body: '<form class="rt-form" novalidate>' + row('overall', 'Overall', true) +
        '<div class="rt-parts">' + ECS.RATING_PARTS.map(function (p) { return row(p[0], p[1]); }).join('') + '</div>' +
        '<label class="field rt-c"><span>' + H.esc(t('Anything renters should know?')) + ' <small>' + H.esc(t('optional')) + '</small></span>' +
          '<textarea name="comment" rows="3" maxlength="600" placeholder="' + H.esc(t('e.g. how the water is in the morning, how quiet it is at night')) + '">' + H.esc(old.comment || '') + '</textarea></label>' +
        '<p class="fine">' + H.esc(t('Your rating shows on the room page without your name, once the place has 3 ratings. The Keeper sees it there too.')) + '</p>' +
        '<p class="field-err" role="alert" hidden></p></form>',
      foot: '<button type="button" class="xb xb-wide" data-rt-send>' + D('star', 'di-3') + '<span>' + H.esc(t(stay.rating ? 'Save my rating' : 'Send my rating')) + '</span></button>',
      focus: 'input[name=overall]',
    });
    var root = dlg.el, f = $('form', root), err = $('.field-err', root), send = $('[data-rt-send]', root);
    // The stars up to the one chosen fill in; the chosen one gives a small pop.
    f.addEventListener('change', function (e) {
      var fs = e.target.closest('.rt-row'); if (!fs || e.target.type !== 'radio') return;
      var v = +e.target.value;
      Array.prototype.forEach.call(fs.querySelectorAll('label'), function (lb, i) { lb.classList.toggle('on', i < v); lb.classList.remove('pop'); });
      var lb = e.target.closest('label'); void lb.offsetWidth; lb.classList.add('pop');
      fs.classList.remove('rt-miss');
      if (!f.querySelector('.rt-miss')) err.hidden = true;
    });
    send.addEventListener('click', function () {
      var vals = { comment: f.comment.value }, miss = [];
      ['overall'].concat(ECS.RATING_PARTS.map(function (p) { return p[0]; })).forEach(function (k) {
        var c = f.querySelector('input[name="' + k + '"]:checked'); vals[k] = c ? +c.value : null;
        if (!c) miss.push(k);
      });
      Array.prototype.forEach.call(f.querySelectorAll('.rt-row'), function (fs) { fs.classList.toggle('rt-miss', miss.indexOf(fs.getAttribute('data-k')) >= 0); });
      if (miss.length) { err.hidden = false; err.textContent = t('Please give stars for each part.'); return; }
      err.hidden = true; send.disabled = true;
      ECS.saveRating(Object.assign({ id: stay.rating && stay.rating.id, inquiry_id: stay.inquiry_id }, vals)).then(function () {
        dlg.close(); H.toast(t('Thank you. Your rating is on the room page.'));
        if (done) done();
      }).catch(function (x) { send.disabled = false; err.hidden = false; err.textContent = x.message; });
    });
  };

  R.render = function (host, l) {
    R.destroy();
    var esc = H.esc;
    if (!l && window.ECS && !ECS.listingsLoaded) {   // still loading: not "removed"
      host.innerHTML = '<article class="rd" aria-busy="true"><div class="rd-skel"></div>' + H.loadingRows(1) + '</article>';
      return;
    }
    if (!l && window.ECS && ECS.listingsFailed) {   // no connection: not "no longer listed"
      host.innerHTML = '<div class="nf room-missing rp-missing">' + H.loadFailed() + '</div>' + (window.App && App.footHtml ? App.footHtml() : '');
      setMeta('ECStay', '', '/');
      return;
    }
    if (!l) {
      host.innerHTML = '<div class="nf room-missing rp-missing">' + missingArt() +
        '<h1>' + esc(t('Room not found')) + '</h1><p>' + esc(t('This room is no longer listed. The Keeper may have filled it or taken it down.')) + '</p>' +
        nfBtns() + '</div>' +
        (window.App && App.footHtml ? App.footHtml() : '');
      setMeta(t('Room not found') + ' · ECStay', '', '/');
      return;
    }
    if (window.ECS && ECS.count) ECS.count(l, 'view');
    var near = H.schoolsByWalk(l);   // nearest on foot first: the walks saved with the listing, else the estimate (H.walkInfo)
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
    var many = kinds.length > 1, first = kinds[0] || { type: l.type, price: l.price };
    var rent = first.price || l.price;
    var hs = l.house || {}, bl = l.billsRaw || {};
    var saved = H.saved.has(l.id);
    var kname = l.host.name === 'ECStay landlord' ? '' : l.host.name;   // a listing saved without a Keeper name
    var gmaps = 'https://www.google.com/maps/search/?api=1&query=' + l.lat + '%2C' + l.lng;
    var full = l.status === 'full';   // nothing free: no message button; tell me when it is free, and rooms that are free now
    var sameArea = HAVN_LISTINGS.filter(function (x) { return x.id !== l.id && x.status !== 'full'; })
      .sort(function (a, b) {
        var fa = a.status === 'full' ? 1 : 0, fb = b.status === 'full' ? 1 : 0;
        return (fa - fb) || (H.km(a, l) - H.km(b, l));
      }).slice(0, 4);
    var day = function (d) { return new Date(d).toLocaleDateString('en-PH', { month: 'long', day: 'numeric', year: 'numeric' }); };
    var report = '/contact?topic=report&room=' + encodeURIComponent(l.id);
    var mine = /[?&]mine=1/.test(location.search);
    var backA = window.HavnBackLink ? window.HavnBackLink() : '';
    var backHref = (backA.match(/href="([^"]*)"/) || [])[1] || '/rooms';
    var contactLabel = t(l.localDemo ? 'Preview only' : l.sample ? 'Ask the ECStay team' : 'Contact Keeper');

    // A question the Keeper has not answered yet: one button, and the message opens with that question in it.
    var ask = function (q) {
      if (full) return '<span>' + esc(t('Not answered yet')) + '</span>';
      return '<button type="button" class="rd-ask" data-contact data-ask="' + esc(t(q)) + '">' + D('chat-circle-dots') + '<span>' + esc(t('Ask the Keeper')) + '</span></button>';
    };
    // One plain line of a list: what it is, then the answer. Every list on the page is made of these.
    var row = function (dt, dd, cls) { return '<div' + (cls ? ' class="' + cls + '"' : '') + '><dt>' + esc(dt) + '</dt><dd>' + dd + '</dd></div>'; };
    // A long list shows its first few lines and a "Show more" (Airbnb's way); the rest are in the page, hidden.
    var firstOf = function (items, n) { return items.map(function (h, i) { return i >= n ? h.replace(/^<(\w+)/, '<$1 hidden') : h; }).join(''); };

    /* ---------- the photos: a mosaic of five on a computer, one photo at a time on a phone ---------- */
    var nPh = l.photos.length;
    var photos = l.photos.map(function (p, i) {
      return '<button type="button" class="rd-ph" data-photo="' + i + '" aria-label="' + esc(t('Photo {i} of {n}', { i: i + 1, n: nPh })) + '">' +
        '<img src="' + H.photo(p, i === 0 ? 1200 : 640) + '" srcset="' + H.photo(p, 640) + ' 640w, ' + H.photo(p, 1200) + ' 1200w" sizes="' + (i === 0 ? '(min-width: 768px) 50vw, 100vw' : '(min-width: 768px) 25vw, 100vw') + '" width="640" height="480" alt="" ' +
        (i === 0 ? 'fetchpriority="high"' : 'loading="lazy"') + ' decoding="async"></button>';
    }).join('');
    var over = '<div class="rd-over">' +
      (mine ? '<a class="rd-o" href="/host?tab=listings" data-link aria-label="' + esc(t('Back to Listings')) + '">'
            : '<a class="rd-o" href="' + backHref + '" data-link data-back aria-label="' + esc(t('Back')) + '">') + H.icon('arrow-left') + '</a>' +
      '<span><button type="button" class="rd-o" data-share aria-label="' + esc(t('Share')) + '">' + D('export') + '</button>' +
      '<button type="button" class="rd-o" data-save="' + l.id + '" aria-pressed="' + saved + '" aria-label="' + esc(t('Save')) + '">' + D('heart') + '</button></span></div>';
    var few = nPh > 1 && nPh < 5;   // two to four photos: a phone shows them all at once, the first one big
    var gallery = '<div class="rd-gal' + (few ? ' fx-few" style="--rest:' + (nPh - 1) + '"' : '"') + ' data-slides data-n="' + Math.min(nPh, 5) + '">' +
      '<div class="slides">' + photos + '</div>' + over +
      '<span class="rd-count" data-count aria-hidden="true">1 / ' + nPh + '</span>' +
      '<button type="button" class="rd-all" data-tour-open>' + D('squares-four') + '<span>' + esc(nPh === 1 ? t('See the photo') : t('See all {n} photos', { n: nPh })) + '</span></button>' +
    '</div>';
    var head = '<div class="rd-head"><h1>' + esc(l.name) + (l.sample ? ' <span class="rd-tag">' + esc(t('Sample')) + '</span>' : '') + '</h1>' +
      '<div class="rd-acts">' +
        '<button type="button" class="rd-act" data-share>' + D('export') + '<span>' + esc(t('Share')) + '</span></button>' +
        '<button type="button" class="rd-act" data-save="' + l.id + '" aria-pressed="' + saved + '">' + D('heart') + '<span data-save-label>' + esc(saved ? t('Saved') : t('Save')) + '</span></button>' +
      '</div></div>';

    /* ---------- who shares what, for one kind of room ---------- */
    var shareOf = function (x) {
      return {
        room: SHARED.indexOf(x.type) < 0 ? t('A room of your own') : x.per_room >= 2 ? t('{n} in a room', { n: x.per_room }) : '',
        cr: x.cr === 'own' ? t('Own CR') : x.cr === 'shared' && x.per_cr >= 2 ? t('{n} share one CR', { n: x.per_cr }) : '',
      };
    };
    // A listing from before the new questions has only "own CR" among its amenities, or not.
    var crBefore = function () {
      return l.bath === 'own' ? esc(t('Own CR')) : '<span>' + esc(t('Shared CR')) + '</span>' + ask('How many people share one CR?');
    };
    var perKind = function (key, q, before) {
      return (kinds.length ? kinds : [first]).map(function (x) {
        var v = shareOf(x)[key], val = v ? esc(v) : before ? before() : ask(q);
        return many ? '<span class="rd-kind"><b>' + esc(t(x.type)) + '</b> <span>' + val + '</span></span>' : val;
      }).join('');
    };

    /* ---------- the first lines: what it is, the facts in one line, the Keeper ---------- */
    var s0 = shareOf(first), facts = [H.genderLabel(l.gender)];
    if (many) kinds.forEach(function (x) { facts.push(t(x.type)); });
    else { if (s0.room) facts.push(s0.room); if (s0.cr) facts.push(s0.cr); else if (l.bath === 'own') facts.push(t('Own CR')); }
    var rt = l.ratings || null, rn = rt ? rt.n : 0, hasAvg = !!(rt && rt.overall != null);
    var oneDec = function (v) { return Number(v).toFixed(1); };
    var intro = '<div class="rd-intro"><h2>' + esc(t('{type} in {area}', { type: t(l.type), area: l.area }) + ', Davao City') + '</h2>' +
      '<p class="rd-facts">' + facts.map(esc).join('<span aria-hidden="true"> · </span>') + '</p>' +
      (hasAvg ? '<button type="button" class="rd-rtop" data-goto="ratings">' + D('star') + '<b class="tnum">' + oneDec(rt.overall) + '</b><span aria-hidden="true">·</span><span>' + esc(t('{n} ratings', { n: rn })) + '</span></button>' : '') +
    '</div>';
    var avatar = function (cls) {
      return l.sample ? '<span class="rd-av rd-av-mark ' + cls + '" aria-hidden="true"><img src="/assets/brand/ecstay-mark-light.svg" width="27" height="18" alt=""></span>'
        : '<span class="rd-av ' + cls + '" aria-hidden="true">' + esc(initials(kname || t('Keeper'))) + '</span>';
    };
    /* The Verified Keeper mark sits by the Keeper's name near the top and on their picture further down, the way
       Airbnb marks a Superhost (Carl, 10 Dec 2026). The seal follows the cards (App.markOn: sample rooms show it as
       examples); the words "Verified Keeper" only show for a real Keeper whose ID check passed. */
    var marked = App.markOn(l), idDone = marked && !l.sample && !!l.checkedAt;
    var seal = function (cls) {   // when the words show next to it, a screen reader hears them once
      return marked ? '<span class="' + cls + '" title="' + esc(t('Verified Keeper')) + '"' + (idDone ? ' aria-hidden="true">' + D('seal-check') : '>' + D('seal-check') + '<span class="x-sr">' + esc(t('Verified Keeper')) + '</span>') + '</span>' : '';
    };
    var keeperName = l.sample ? t('ECStay team') : kname ? t('Keeper: {name}', { name: kname }) : t('Keeper');
    var keeperSub = l.localDemo ? t('This sample room is for preview only.') : l.sample ? t('Sample listing: messages come to us') : l.reviewedAt ? t('Checked by ECStay on {date}', { date: day(l.reviewedAt) }) : t('On ECStay since {year}', { year: l.host.since });
    if (idDone) keeperSub = t('Verified Keeper') + ' · ' + keeperSub;
    var hostRow = '<div class="rd-host">' + avatar('') + '<div><b>' + esc(keeperName) + seal('rd-seal') + '</b><span>' + esc(keeperSub) + '</span></div></div>';

    /* ---------- three highlights: the facts a renter checks first ---------- */
    var amt = Number(bl.electric_amount) || 0, hl = [];
    if (s0.cr) hl.push(['toilet', s0.cr]);
    hl.push(['person-simple-walk', H.nearText(l, App.placeSchoolId(), false), 'data-walk-hl']);   // the walk along the streets replaces it (below)
    var elec = bl.electric === 'meter' ? t('Electricity on its own meter') : bl.electric === 'included' ? t('Electricity included in rent')
      : bl.electric === 'shared' && amt ? t('Electricity about {p} a month', { p: H.peso(amt) }) : '';
    if (elec) hl.push(['lightning', elec]);
    if (bl.wifi === 'included') hl.push(['wifi-high', t('Wi-Fi included in rent')]);
    if (hs.onsite === 'keeper' || hs.onsite === 'caretaker') hl.push(['house-line', t(ONSITE[hs.onsite])]);
    if (!s0.cr) hl.push(['toilet', l.bath === 'own' ? t('Own CR') : t('Shared CR')]);
    var highlights = '<ul class="rd-hl">' + hl.slice(0, 3).map(function (h) {
      return '<li>' + D(h[0]) + '<span' + (h[2] ? ' ' + h[2] : '') + '>' + esc(h[1]) + '</span></li>';
    }).join('') + '</ul>';

    var about = '<section class="rd-sec rd-about"><h2 class="vh">' + esc(t('About this room')) + '</h2><p class="rd-desc">' + esc(l.desc) + '</p>' +
      '<button type="button" class="rd-link" data-more-desc hidden>' + esc(t('Show more')) + '</button></section>';

    /* ---------- the kinds of room, when there is more than one ---------- */
    var roomsHtml = many ? '<section class="rd-sec" id="rooms"><h2>' + esc(t('Rooms and prices')) + '</h2><ul class="rd-types">' + kinds.map(function (x) {
      var a = x.advance != null ? x.advance : adv, d = x.deposit != null ? x.deposit : dep, sh = shareOf(x);
      return '<li><div><b>' + esc(t(x.type)) + '</b>' +
        ((sh.room || sh.cr) ? '<span>' + esc([sh.room, sh.cr].filter(Boolean).join(' · ')) + '</span>' : '') +
        '<span>' + esc([x.count ? countText(x) : '', fromText(x.from)].filter(Boolean).join(' · ')) + '</span>' +
        '<small>' + esc([a ? termText(a, 'advance') : t('No advance'), d ? termText(d, 'deposit') : t('No deposit')].join(' · ')) + '</small></div>' +
        '<p><b class="tnum">' + H.peso(x.price) + '</b><small>' + esc(t(x.type === 'Bedspace' ? 'per person a month' : 'a month')) + '</small></p></li>';
    }).join('') + '</ul></section>' : '';

    /* ---------- what you pay: every month, and on move-in ---------- */
    var billDd = function (k, q) { return BILL[k] ? esc(t(BILL[k])) + (k === 'meter' ? '<small>' + esc(t('You pay what you use')) + '</small>' : '') : ask(q); };
    var elecDd = bl.electric === 'shared' && amt ? esc(t('About {p}', { p: H.peso(amt) })) + '<small>' + esc(t('Shared, split by tenants')) + '</small>' : billDd(bl.electric, 'How is electricity paid?');
    var hadWifi = (l.amenities || []).indexOf('wifi') >= 0;
    var wifiDd = WIFI[bl.wifi] ? esc(t(WIFI[bl.wifi])) : (hadWifi ? '<span>' + esc(t('There is Wi-Fi')) + '</span>' : '') + ask(hadWifi ? 'Is Wi-Fi included in the rent?' : 'Is there Wi-Fi?');
    // The month's total, only when every bill has an answer: an amount, or "+ electricity" for what a meter counts.
    var monthly = (function () {
      var sum = rent, approx = false, plus = [];
      if (bl.electric === 'shared' && amt) { sum += amt; approx = true; } else if (bl.electric === 'meter' || bl.electric === 'shared') plus.push(t('electricity')); else if (bl.electric !== 'included') return '';
      if (bl.water === 'meter' || bl.water === 'shared') plus.push(t('water')); else if (bl.water !== 'included') return '';
      if (bl.wifi === 'extra') plus.push(t('Wi-Fi')); else if (bl.wifi !== 'included' && bl.wifi !== 'none') return '';
      return (approx ? t('About {p}', { p: H.peso(sum) }) : H.peso(sum)) + plus.map(function (x) { return ' + ' + x; }).join('');
    })();
    var moveIn = rent * (adv + dep);
    var money = '<section class="rd-sec" id="money"><h2>' + esc(t('What you pay')) + '</h2>' +
      (many ? '<p class="rd-for">' + esc(t('For the {type}, the lowest price here. Each room type is in the list above.', { type: t(first.type).toLowerCase() })) + '</p>' : '') +
      '<div class="rd-pay">' +
        '<div><h3>' + esc(t('Every month')) + '</h3><dl class="rd-dl tnum">' +
          row(t('Rent'), H.peso(rent) + (first.type === 'Bedspace' ? '<small>' + esc(t('per person')) + '</small>' : '')) +
          row(t('Electricity'), elecDd) + row(t('Water'), billDd(bl.water, 'How is water paid?')) + row(t('Wi-Fi'), wifiDd) +
          (monthly ? row(t('Total'), esc(monthly), 'rd-tot') : '') +
        '</dl></div>' +
        '<div><h3>' + esc(t('On move-in')) + '</h3><dl class="rd-dl tnum">' +
          (adv ? row(termText(adv, 'advance'), H.peso(rent * adv)) : row(t('No advance'), H.peso(0))) +
          (dep ? row(termText(dep, 'deposit'), H.peso(rent * dep)) : row(t('No deposit'), H.peso(0))) +
          row(t('Move-in total'), H.peso(moveIn), 'rd-tot') +
        '</dl><p class="rd-fine">' + esc(t('See the room in person first, and ask for a receipt.')) + '</p></div>' +
      '</div></section>';

    /* ---------- what's included; what is not here is in the same list, struck through (as Airbnb does) ---------- */
    var have = (l.amenities || []).slice();
    if ((bl.wifi === 'included' || bl.wifi === 'extra') && have.indexOf('wifi') < 0) have.unshift('wifi');
    var aIcon = function (k) { return AMEN_DUO[k] ? D(AMEN_DUO[k]) : H.icon(HAVN_AMENITIES[k].icon); };
    var amen = have.filter(function (k) { return HAVN_AMENITIES[k] && k !== 'own-cr'; }).map(function (k) {
      return '<li>' + aIcon(k) + '<span>' + esc(t(HAVN_AMENITIES[k].label)) + '</span></li>';
    });
    // Only the things renters ask about before a visit, so a simple bedspace is not a long list of what it lacks.
    var missing = (l.amenities || []).length ? ['aircon', 'fan', 'shower', 'kitchen', 'laundry', 'cctv', 'guard'].filter(function (k) { return HAVN_AMENITIES[k] && have.indexOf(k) < 0; }) : [];
    var allA = amen.concat(missing.map(function (k) {
      return '<li class="rd-no">' + aIcon(k) + '<span><span class="vh">' + esc(t('Not here:')) + ' </span><s>' + esc(t(HAVN_AMENITIES[k].label)) + '</s></span></li>';
    }));
    var included = amen.length ? '<section class="rd-sec" id="included"><h2>' + esc(t('What\'s included')) + '</h2><ul class="rd-amen">' + firstOf(allA, 10) + '</ul>' +
      (allA.length > 10 ? '<button type="button" class="rd-btn2" data-more-list>' + esc(t('Show all {n} amenities', { n: allA.length })) + '</button>' : '') + '</section>' : '';

    /* ---------- where you will live: the map, the walk to each school, the flood answer ---------- */
    var walk = near.slice(0, 3).map(function (d) {
      return '<li>' + D('graduation-cap') + '<span><b>' + esc(d.school.short) + '</b> <small>' + esc(d.school.name) + '</small></span>' +
        '<em data-walk="' + esc(d.school.id) + '" data-min="' + d.mins.toFixed(1) + '">' + (d.min <= 25 ? esc(t('About {n} min walk', { n: d.min })) : d.km.toFixed(1) + ' km') + '</em></li>';
    }).join('');
    // The note under the list says what the times are. The routing server's rules ask for a link to report a missing
    // path to OpenStreetMap wherever its walks show.
    var streetsNote = esc(t('Walking times follow the streets and paths on OpenStreetMap, at an ordinary walking pace.')) +
      ' <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener">' + esc(t('Missing a path? Fix the map')) + '</a>';
    var walkable = near.slice(0, 3).filter(function (d) { return d.road || d.min <= 30; });
    var where = '<section class="rd-sec" id="where"><h2>' + esc(t('Where you will live')) + '</h2>' +
      '<p class="rd-addr">' + esc([l.street, l.area, 'Davao City'].filter(Boolean).join(', ')) + '</p>' +
      '<div class="rd-map map" id="rmap"><div class="map-loading"></div></div>' +
      '<p class="rd-gm"><a href="' + gmaps + '" target="_blank" rel="noopener">' + esc(t('Open in Google Maps')) + D('arrow-up-right') + '</a></p>' +
      '<h3>' + esc(t('Distance to schools')) + '</h3><ul class="rd-walk">' + walk + '</ul>' +
      '<p class="rd-fine" data-walk-note>' + (walkable.length && walkable.every(function (d) { return d.road; }) ? streetsNote
        : esc(t('Walking times are estimates: the straight distance plus 30% for real streets, at an ordinary walking pace.'))) + '</p>' +
      '<div class="rd-flood"><h3>' + esc(t('Has the street flooded in the last 2 years?')) + '</h3>' +
        (FLOOD[hs.flood] ? '<p><b>' + esc(t(FLOOD[hs.flood])) + '</b> <small>' + esc(t('The Keeper\'s answer')) + '</small></p>' : ask('Has the street flooded in the last 2 years?')) + '</div>' +
    '</section>';

    /* ---------- ratings: only from tenants the Keeper confirmed (Carl, 4 Dec); never invented ---------- */
    var monthOf = function (ym) { return ym ? new Date(ym + '-15').toLocaleDateString('en-PH', { month: 'long', year: 'numeric' }) : ''; };
    var ratings = '<section class="rd-sec rd-rate" id="ratings">' +
      (hasAvg ? '<h2 class="rd-rh">' + D('star') + '<span class="tnum">' + oneDec(rt.overall) + '</span><span aria-hidden="true">·</span><span>' + esc(t('{n} ratings', { n: rn })) + '</span></h2>' : '<h2>' + esc(t('Ratings')) + '</h2>') +
      (!rn
        ? '<p class="rd-none"><b>' + esc(t('No ratings yet.')) + '</b> ' +
            esc(t(l.sample ? 'Sample listings are never rated.' : 'Only renters who lived here can rate: the Keeper confirms they moved in, and they rate after a month.')) + '</p>'
        : (hasAvg
          ? '<dl class="rd-rparts">' + ECS.RATING_PARTS.map(function (p) {
              return '<div><dt>' + esc(t(p[1])) + '</dt><dd><b class="tnum">' + oneDec(rt[p[0]]) + '</b><span class="rd-rbar" aria-hidden="true"><i style="--w:' + Math.round(rt[p[0]] / 5 * 100) + '%"></i></span></dd></div>';
            }).join('') + '</dl>'
          : '<p class="rd-none">' + esc(rn === 1 ? t('1 rating from a tenant so far. The average and comments show from 3.') : t('{n} ratings from tenants so far. The average and comments show from 3.', { n: rn })) + '</p>') +
          (rt.comments.length ? '<ul class="rd-cmts">' + rt.comments.map(function (c, i) {
            return '<li' + (i >= 4 ? ' hidden' : '') + '><p class="rd-chead">' + stars(c.overall) + '<span class="vh">' + esc(t('{n} of 5 stars', { n: c.overall })) + '</span>' +
              (c.stay ? '<span>' + esc(t('Moved in {month}', { month: monthOf(c.stay) })) + '</span>' : '') + '</p><p>' + esc(c.comment) + '</p></li>';
          }).join('') + '</ul>' + (rt.comments.length > 4 ? '<button type="button" class="rd-btn2" data-rt-more>' + esc(t('Show all {n} comments', { n: rt.comments.length })) + '</button>' : '') : '')) +
      '<div class="rd-rate-me" hidden></div></section>';

    /* ---------- things to know: the house rules, the house, before you pay ---------- */
    var curH = hour(hs.curfew), gateH = hour(hs.gate), c = curH === 0 ? 24 : curH, v = hs.visitors, u = hour(hs.until);
    var rules = [];
    if (c != null) rules.push(row(t('Gate locked'), gateH != null ? esc(t('{a} to {b}', { a: clock(c), b: clock(gateH) })) : '<span>' + esc(t('From {time}', { time: clock(c) })) + '</span>' + ask('What time does the gate open?')));
    else rules.push(row(t('Gate'), esc(t('No curfew'))));
    rules.push(row(t('Visitors'), v === 'allowed' ? esc(t('Allowed')) : v === 'daytime' ? (u != null ? esc(t('Daytime, until {time}', { time: clock(u) })) : '<span>' + esc(t('Daytime only')) + '</span>' + ask('Until what time can visitors stay?'))
      : VISIT[v] ? esc(t(VISIT[v])) : ask('Are visitors allowed?')));
    rules.push(row(t('Overnight guests'), OVERNIGHT[hs.overnight] ? esc(t(OVERNIGHT[hs.overnight])) : ask('Are overnight guests allowed?')));
    [['cooking', 'Cooking in the room'], ['pets', 'Pets'], ['smoking', 'Smoking']].forEach(function (r) {
      if (RULE[hs[r[0]]]) rules.push(row(t(r[1]), esc(t(RULE[hs[r[0]]]))));
    });
    if (hs.other) rules.push(row(t('Other rules'), esc(hs.other)));
    var availText = kinds.length === 1 ? [fromText(kinds[0].from) === t('Available now') && kinds[0].count ? '' : fromText(kinds[0].from), kinds[0].count ? countText(kinds[0]) : ''].filter(Boolean).join(' · ') : H.statusLabel(l);
    var house = [
      row(t('Who can stay'), esc(H.genderLabel(l.gender))),
      row(t('In a room'), perKind('room', 'How many people share a room?')),
      row(t('CR'), perKind('cr', '', crBefore)),
      row(t('Available'), '<span class="rd-avail s-' + l.status + '">' + esc(availText) + '</span>'),
    ];
    var know = '<section class="rd-sec rd-know" id="rules"><h2>' + esc(t('Things to know')) + '</h2><div class="rd-k3">' +
      '<div class="rd-k"><h3>' + esc(t('House rules')) + '</h3><dl class="rd-dl2">' + firstOf(rules, 4) + '</dl>' +
        (rules.length > 4 ? '<button type="button" class="rd-link" data-more-list>' + esc(t('Show more')) + '</button>' : '') + '</div>' +
      '<div class="rd-k" id="living"><h3>' + esc(t('The house')) + '</h3><dl class="rd-dl2">' + house.join('') + '</dl></div>' +
      '<div class="rd-k" id="before-you-pay"><h3>' + esc(t('Before you pay')) + '</h3>' +
        '<p><b>' + esc(t('Never pay before you visit.')) + '</b> ' + esc(t('On your visit, look at the CR, turn on the water and try the lock on your door. Ask for a receipt when you pay.')) + '</p>' +
        '<p class="rd-links"><a href="/help#stay-safe" data-link>' + esc(t('Stay safe')) + '</a>' + (l.sample ? '' : '<a href="' + report + '" data-link>' + esc(t('Report this listing')) + '</a>') + '</p></div>' +
    '</div></section>';

    /* ---------- the Keeper ---------- */
    var kf = function (icon, html) { return '<li>' + D(icon) + '<div>' + html + '</div></li>'; };
    var reachHtml = function (cls) {
      return l.plan ? '<div class="rd-reach ' + cls + '"><div class="rd-reach-b"><button type="button" class="rd-btn2" data-reach="tel">' + D('phone') + '<span>' + esc(t('Call')) + '</span></button>' +
        '<button type="button" class="rd-btn2" data-reach="sms">' + D('chat-circle-text') + '<span>' + esc(t('Text')) + '</span></button></div>' +
        '<p class="rd-num" data-reach-num hidden></p></div>' : '';
    };
    var keeper = '<section class="rd-sec rd-kp" id="keeper"><h2>' + esc(t(l.sample ? 'About this listing' : 'Meet your Keeper')) + '</h2><div class="rd-kp2">' +
      '<div class="rd-kcard">' + (marked ? '<span class="rd-av-wrap">' + avatar('rd-av-lg') + seal('rd-av-badge') + '</span>' : avatar('rd-av-lg')) +
        '<b>' + esc(l.sample ? t('ECStay team') : kname || t('Keeper')) + '</b>' + (idDone ? '<span class="rd-ver">' + esc(t('Verified Keeper')) + '</span>' : '') +
        '<span>' + esc(l.sample ? t('Sample listing') : t('On ECStay since {year}', { year: l.host.since })) + '</span></div>' +
      '<div class="rd-kinfo"><ul class="rd-kf">' +
        (l.sample
          ? kf('info', '<b>' + esc(t('Sample listing')) + '</b>' + esc(t('This is not a real room. It shows what a listing looks like while the first boarding houses are being added. The photos are stock photos.'))) +
            kf('chat-circle-dots', '<b>' + esc(t('Your message')) + '</b>' + esc(t('It comes to the ECStay team. We can point you to real rooms like this one.')))
          : kf('house-line', ONSITE[hs.onsite] ? '<b>' + esc(t(ONSITE[hs.onsite])) + '</b>' : '<b>' + esc(t('Who lives in the house?')) + '</b>' + ask('Does someone live in the house?')) +
            // from the Keeper's real replies over 90 days; shown only once there are enough of them to say
            (ANSWERS[l.answersWithin] ? kf('clock', '<b>' + esc(t(ANSWERS[l.answersWithin])) + '</b>' + esc(t('From their replies to renters in the last 90 days.'))) : '') +
            (idDone ? kf('identification-card', '<b>' + esc(t('Verified Keeper')) + '</b>' + esc(t('On {date} ECStay checked the Keeper\'s government ID.', { date: day(l.checkedAt) }))) : '') +
            kf('seal-check', '<b>' + esc(t('Checked by ECStay')) + '</b>' + esc(l.reviewedAt ? t('On {date} we checked the photos, the price with its upfront costs and the pin on the map against our Keeper standards.', { date: day(l.reviewedAt) })
              : t('We checked the photos, the price with its upfront costs and the pin on the map against our Keeper standards before it went live.')) + ' ' +
              esc(t('Our review checks what the Keeper sends us. We have not visited the place.')) + ' <a href="/listing-standards" data-link>' + esc(t('What we check')) + '</a>')) +
        '</ul>' +
        (full ? '' : '<div class="rd-kbtn"><button type="button" class="rd-btn2" data-contact>' + D('chat-circle-dots') + '<span>' + esc(contactLabel) + '</span></button></div>' + reachHtml('rd-r-main')) +
        '<p class="rd-fine rd-shield">' + D('shield-check') + '<span>' + esc(t('ECStay is free for renters. You pay the Keeper directly, only after you see the room.')) + '</span></p>' +
      '</div></div></section>';

    /* ---------- the price card (computer) and the price bar (phone) ---------- */
    var card = '<aside class="rd-side"><div class="rd-card">' +
      '<p class="rd-price"><b class="tnum">' + H.priceText(l) + '</b> <span>' + esc(t('/ month')) + '</span></p>' +
      '<p class="rd-st s-' + l.status + '">' + esc(H.statusLabel(l)) + '</p>' +
      (full ? Flows.tellBtn(l) : '<button type="button" class="rd-cta" data-contact>' + esc(contactLabel) + '</button>' + reachHtml('rd-r-side')) +
      '<p class="rd-free">' + esc(t('ECStay is free for renters. You pay the Keeper directly, only after you see the room.')) + '</p>' +
      '<dl class="rd-sum tnum">' + row(t('Every month'), esc(monthly || t('{p} + bills', { p: H.peso(rent) }))) + row(t('On move-in'), H.peso(moveIn), 'rd-tot') + '</dl>' +
      (many ? '<p class="rd-free">' + esc(t('Costs for the {type}.', { type: t(first.type).toLowerCase() })) + '</p>' : '') +
    '</div>' + (l.sample ? '' : '<p class="rd-report"><a href="' + report + '" data-link>' + D('flag') + '<span>' + esc(t('Report this listing')) + '</span></a></p>') + '</aside>';
    var bar = '<div class="rd-bar">' +
      '<div class="rd-bar-p"><p><b class="tnum">' + (many?esc(t('From'))+' ':'') + H.peso(rent) + '</b> ' + esc(t('/ month')) + '</p><p class="rd-st s-' + l.status + '">' + esc(H.statusLabel(l)) + '</p></div>' +
      '<div class="rd-bar-b">' + (full ? Flows.tellBtn(l) + '</div></div>' : (l.plan ? '<button type="button" class="rd-call" data-reach="tel" aria-label="' + esc(t('Call the Keeper')) + '">' + D('phone') + '</button>' : '') +
      '<button type="button" class="rd-cta" data-contact>' + esc(contactLabel) + '</button></div></div>');
    var similar = sameArea.length ? '<section class="rd-similar"><h2>' + esc(t(full ? 'Free now, nearby' : 'Similar rooms nearby')) + '</h2><div class="rd-track">' +
      sameArea.map(function (x) { return App.cardHtml(x, false); }).join('') + '</div></section>' : '';

    host.innerHTML =
      '<article class="rd">' +
        (mine ? '<p class="rd-mine">' + D('info') + '<span>' + esc(t('This is your listing, as renters see it.')) + '</span><a href="/host?tab=listings" data-link>' + esc(t('Back to Listings')) + '</a></p>'
              : '<div class="rd-back">' + backA + '</div>') +
        head + gallery +
        '<div class="rd-cols"><div class="rd-main">' + intro + (full ? Flows.fullBox(l) : '') +
        '<nav class="room-jump">'+
          [['money','What you pay'],['included',"What's included"],['where','Location'],['keeper',l.sample?'About this listing':'Meet your Keeper']].map(function(x){
            if(x[0]==='included' && !included)return '';
            return '<button data-goto="'+x[0]+'">'+esc(t(x[1]))+'</button>';
          }).join('')+'</nav>'+
        hostRow + (full ? '' : '<button type="button" class="ask-visit" data-contact data-ask="'+esc(t('Can I visit this week?'))+'">'+D('calendar-blank')+esc(t('Ask about a viewing'))+' &rarr;</button>') + Flows.priceBox(l) + Flows.askBox(l) + highlights + roomsHtml + money + about + included + where + '</div>' + card + '</div>' +
        ratings + know + keeper + similar + bar +
      '</article>' + (window.App && App.footHtml ? App.footHtml() : '');

    H.bindSlides(host);
    Flows.leaveRoom(host); Flows.bindRoom(host, l);
    // Back from Google, on the way to write to the Keeper
    if (/[?&]ask=1/.test(location.search) && !full && window.ECS) ECS.session().then(function (s) { if (!s || !/[?&]ask=1/.test(location.search)) return; ECS.user = s.user; history.replaceState(history.state, '', '/room/' + l.id); openContact(l); });
    // "Show more" under the description, only when it is longer than its first lines.
    var desc = $('.rd-desc', host), dm = $('[data-more-desc]', host);
    if (desc && dm) requestAnimationFrame(function () { if (desc.scrollHeight > desc.clientHeight + 4) dm.hidden = false; });
    host.onclick = function (e) {
      var gt = e.target.closest('[data-goto]');
      if (gt) { var to = document.getElementById(gt.getAttribute('data-goto')); if (to) to.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' }); return; }
      var ml = e.target.closest('[data-more-list]');
      if (ml) { var list = ml.previousElementSibling; if (list) Array.prototype.forEach.call(list.children, function (x) { x.hidden = false; }); ml.remove(); return; }
      if (e.target.closest('[data-more-desc]')) { desc.classList.add('open'); dm.remove(); return; }
      if (e.target.closest('[data-rt-more]')) { Array.prototype.forEach.call(host.querySelectorAll('.rd-cmts li[hidden]'), function (li) { li.hidden = false; }); e.target.closest('[data-rt-more]').remove(); return; }
      var rb2 = e.target.closest('[data-rate]');
      if (rb2 && rb2.parentNode._stay) { R.rate(rb2.parentNode._stay, function () { R.refreshRatings().then(function () { if (host.isConnected) R.render(host, H.byId(l.id) || l); }); }); return; }
      if (e.target.closest('[data-tour-open]')) { openTour(l, null); return; }
      var ph = e.target.closest('[data-photo]');
      if (ph) { openTour(l, +ph.getAttribute('data-photo')); return; }
      if (e.target.closest('[data-share]')) { H.share(location.href, l.name + ' · ECStay'); return; }
      var cb = e.target.closest('[data-contact]');
      if (cb) { openContact(l, cb.getAttribute('data-ask') || ''); return; }
      var rb = e.target.closest('[data-reach]');
      if (rb) reach(host, l, rb.getAttribute('data-reach'), rb);
    };

    // A signed-in tenant of this place (the Keeper marked them "moved in"): rate the stay here, from a month after.
    if (window.ECS && ECS.ratingsOn && ECS.user && !l.sample) ECS.myStays().then(function (stays) {
      var s = stays.filter(function (x) { return x.listing_id === (l.dbId || l.id); })[0], box = $('.rd-rate-me', host);
      if (!s || !box || !box.isConnected) return;
      box._stay = s; box.hidden = false;
      var dd = function (d) { return new Date(d).toLocaleDateString('en-PH', { month: 'long', day: 'numeric', year: 'numeric' }); };
      box.innerHTML = ECS.canRate(s.moved_in_at)
        ? '<p>' + D('house-line') + '<span>' + esc(t(s.rating ? 'You rated your stay here. You can change it.' : 'You live here. How is it?')) + '</span></p>' +
          '<button type="button" class="rd-btn2" data-rate>' + D('star') + '<span>' + esc(t(s.rating ? 'Change your rating' : 'Rate your stay')) + '</span></button>'
        : '<p>' + D('house-line') + '<span>' + esc(t('You live here. You can rate your stay from {date}.', { date: dd(ECS.rateFrom(s.moved_in_at)) })) + '</span></p>';
    }).catch(function () {});

    // The walks along the streets. The ones saved with the listing (H.walkInfo) are in the list already, as on the
    // cards; the others are asked now (api/walk.js), not when the map scrolls into view, so the minutes are right by
    // the time it does. Then the list is in walking order, and the map draws the walk to the school nearest on foot.
    // A walk that cannot be had keeps its estimate, and with no walk at all the note still says they are estimates.
    var tried = walkable.filter(function (d) { return !d.road; });
    var nearest = Promise.all(tried.map(function (d) {
      return H.walkTo(l, d.school).then(function (w) {
        var em = host.querySelector('[data-walk="' + d.school.id + '"]');
        if (w && em) { em.textContent = w.min <= 25 ? t('About {n} min walk', { n: w.min }) : (w.m / 1000).toFixed(1) + ' km'; em.setAttribute('data-min', (w.m / 80).toFixed(1)); }
        return w;
      });
    })).then(function (got) {
      var road = walkable.filter(function (d) { return d.road; }).map(function (d) { return { school: d.school, min: d.min, m: Math.round(d.km * 1000) }; });
      got.forEach(function (w, i) { if (w) road.push({ school: tried[i].school, min: w.min, m: w.m, w: w }); });
      var ul = host.querySelector('.rd-walk'), note = host.querySelector('[data-walk-note]');
      if (ul && got.some(Boolean)) [].slice.call(ul.children).sort(function (a, b) {
        var m = function (li) { return +li.querySelector('[data-min]').getAttribute('data-min'); };
        return m(a) - m(b);
      }).forEach(function (li) { ul.appendChild(li); });
      if (note && road.length) note.innerHTML = streetsNote;
      return road.length ? road.sort(function (a, b) { return a.m - b.m; })[0] : null;
    });
    // The highlight at the top says the same: the walk to the place the renter searched for, else to the school that is
    // nearest on foot. A saved walk is there already; with no walk it keeps the estimate (or the landmark, for a room
    // far from every school).
    var place = H.school(App.placeSchoolId() || ''), toPlace = place && H.walkInfo(l, place);
    (!place ? nearest : toPlace.road || toPlace.min > 30 ? Promise.resolve(null)
      : H.walkTo(l, place).then(function (w) { return w ? { school: place, min: w.min, m: w.m } : null; })).then(function (x) {
      var el = host.querySelector('[data-walk-hl]');
      if (x && el) el.textContent = x.min <= 25 ? t('About {n} min walk to {school}', { n: x.min, school: x.school.short }) : t('{km} km to {school}', { km: (x.m / 1000).toFixed(1), school: x.school.short });
    }, function () {});

    var mapEl = $('#rmap', host);
    var start = function () {
      HavnMap.room(mapEl, l, nearest).then(function (m) {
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

    setMeta(l.name + ' · ' + t('{type} for rent in {area}, Davao City', { type: t(l.type), area: l.area }) + ' · ECStay',
      t(l.type) + ' in ' + l.area + ', Davao City. ' + H.priceText(l) + ' a month. ' + l.desc,
      '/room/' + l.id, !!l.sample);
  };

  function initials(name) {
    var w = name.replace(/^(Tita|Tito|Ate|Kuya|Nanay|Nay|Sir|Ms\.|Mr\.|Engr\.|Arch\.|Doc)\s+/i, '').split(/\s+/);
    return (w[0] || '?').charAt(0).toUpperCase();
  }

  /* ---------- All photos, by part of the house (Airbnb's photo tour): a white page over the room. A row of the parts
   * at the top jumps to each one; a photo opens the full-screen viewer. Photos the Keeper did not name come last. ---------- */
  function openTour(l, at) {
    var opener = document.activeElement;
    var order = tour(l), parts = l.photoParts || [], n = order.length, groups = [], by = {};
    order.forEach(function (i) {
      var k = PART_TXT[parts[i]] ? parts[i] : 'other';
      if (!by[k]) { by[k] = []; groups.push(k); }
      by[k].push(i);
    });
    var named = groups.some(function (k) { return k !== 'other'; });
    var title = function (k) { return k === 'other' ? t('More photos') : t(PART_TXT[k]); };
    var label = function (i) { var p = PART_TXT[parts[i]]; return (p ? t(p) + ' · ' : '') + t('Photo {i} of {n}', { i: order.indexOf(i) + 1, n: n }); };
    var wrap = document.createElement('div');
    wrap.className = 'rd-tour';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.setAttribute('aria-label', t('See all {n} photos', { n: n }));
    wrap.innerHTML =
      '<div class="rd-tour-top"><button type="button" class="rd-o" data-x aria-label="' + H.esc(t('Close')) + '">' + H.icon('arrow-left') + '</button><p>' + H.esc(l.name) + '</p></div>' +
      '<div class="rd-tour-in">' +
        (named && groups.length > 1 ? '<div class="rd-tour-nav">' + groups.map(function (k) {
          return '<button type="button" data-jump="' + k + '"><img src="' + H.photo(l.photos[by[k][0]], 640) + '" width="160" height="120" alt="" decoding="async"><span>' + H.esc(title(k)) + '</span></button>';
        }).join('') + '</div>' : '') +
        groups.map(function (k) {
          return '<section class="rd-tour-g" data-g="' + k + '">' + (named ? '<h2>' + H.esc(title(k)) + '</h2>' : '') + '<div class="rd-tour-ph">' + by[k].map(function (i) {
            return '<button type="button" data-v="' + i + '" aria-label="' + H.esc(label(i)) + '"><img src="' + H.photo(l.photos[i], 1200) + '" srcset="' + H.photo(l.photos[i], 640) + ' 640w, ' + H.photo(l.photos[i], 1200) + ' 1200w" sizes="(min-width: 900px) 420px, 100vw" width="1200" height="900" alt="" loading="lazy" decoding="async"></button>';
          }).join('') + '</div></section>';
        }).join('') +
      '</div>';
    document.body.appendChild(wrap);
    H.lockScroll(true);
    var top = $('.rd-tour-top', wrap);
    var goTo = function (el, smooth) { if (el) wrap.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + wrap.scrollTop - top.offsetHeight - 12), behavior: smooth && !reduced() ? 'smooth' : 'auto' }); };
    requestAnimationFrame(function () {
      wrap.classList.add('open');
      if (at != null) goTo($('[data-v="' + at + '"]', wrap), false);
    });
    function close() {
      document.removeEventListener('keydown', key);
      H.lockScroll(false);
      wrap.remove();
      if (opener && opener.focus) opener.focus({ preventScroll: true });
    }
    function key(e) {
      if (document.querySelector('.rp-v')) return;   // the viewer is open over the tour: it takes the keys
      if (e.key === 'Escape') close();
      else if (e.key === 'Tab') H.trap(e, wrap);
    }
    document.addEventListener('keydown', key);
    wrap.addEventListener('click', function (e) {
      if (e.target.closest('[data-x]')) { close(); return; }
      var j = e.target.closest('[data-jump]'); if (j) { goTo($('[data-g="' + j.getAttribute('data-jump') + '"]', wrap), true); return; }
      var v = e.target.closest('[data-v]'); if (v) openViewer(l, +v.getAttribute('data-v'));
    });
    $('[data-x]', wrap).focus();
  }

  /* ---------- Full-screen photo viewer: the photos as a walk through the place, each named by its part ---------- */
  function openViewer(l, start) {
    var opener = document.activeElement;
    var order = tour(l), parts = l.photoParts || [], n = order.length;
    var label = function (k) { var p = PART_TXT[parts[order[k]]]; return (p ? t(p) + ' · ' : '') + t('Photo {i} of {n}', { i: k + 1, n: n }); };
    var wrap = document.createElement('div');
    wrap.className = 'viewer rp-v';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.setAttribute('aria-label', l.name);
    wrap.innerHTML =
      '<div class="viewer-top"><span class="viewer-count" aria-live="polite"></span>' +
      '<button type="button" class="icon-btn icon-btn-dark rp-vb" data-x aria-label="' + H.esc(t('Close')) + '">' + D('x') + '</button></div>' +
      '<div class="viewer-track">' + order.map(function (i) {
        return '<figure><img src="' + H.photo(l.photos[i], 1200) + '" width="1200" height="900" alt="" loading="lazy" decoding="async"></figure>';
      }).join('') + '</div>' +
      (n > 1 ? '<div class="viewer-thumbs">' + order.map(function (i, k) {
        return '<button type="button" data-t="' + k + '" aria-label="' + H.esc(label(k)) + '"><img src="' + H.photo(l.photos[i], 640) + '" width="64" height="48" alt="" decoding="async"></button>';
      }).join('') + '</div>' : '') +
      '<button type="button" class="viewer-nav prev icon-btn icon-btn-dark rp-vb" data-v="-1" aria-label="' + H.esc(t('Previous photo')) + '">' + D('caret-left') + '</button>' +
      '<button type="button" class="viewer-nav next icon-btn icon-btn-dark rp-vb" data-v="1" aria-label="' + H.esc(t('Next photo')) + '">' + D('caret-right') + '</button>';
    document.body.appendChild(wrap);
    H.lockScroll(true);
    var track = $('.viewer-track', wrap), count = $('.viewer-count', wrap);
    var figs = Array.prototype.slice.call(track.children), strip = $('.viewer-thumbs', wrap);
    // Each photo is narrower than the screen, so the one before and the one after show at the sides.
    var step = function () { return n > 1 ? figs[1].offsetLeft - figs[0].offsetLeft : Math.max(1, track.clientWidth); };
    var idx = function () { return Math.max(0, Math.min(n - 1, Math.round(track.scrollLeft / step()))); };
    var paint = function () {
      var i = idx();
      count.textContent = label(i);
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
    requestAnimationFrame(function () { go(Math.max(0, order.indexOf(start)), false); paint(); wrap.classList.add('open'); });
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
  function reach(host, l, kind, btn) {
    if (l.sample) { H.toast(t('This is a sample room. On a real listing, this calls or texts the Keeper.')); return; }
    if (!window.ECS || !ECS.user) { App.go('/signin?next=' + encodeURIComponent(location.pathname)); return; }
    var show = function (n) {
      if (!n) { H.toast(t('The number is not available right now. Send a message instead.')); return; }
      numbers[l.id] = n;
      // The number shows under the buttons that were pressed (the price card, or the Keeper part on a phone).
      var box = btn && btn.closest('.rd-reach');
      var p = box ? $('[data-reach-num]', box) : Array.prototype.filter.call(host.querySelectorAll('[data-reach-num]'), function (x) { return x.parentNode.offsetParent !== null; })[0];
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

  // ask: a question from the page ("Ask the Keeper" beside something not answered yet), already in the message.
  function openContact(l, ask) {
    if(l.localDemo){ H.toast(t('This sample room is for preview only.')); return; }
    if (window.ECS && ECS.enabled() && window.HostView) { HostView.inquire(l, ask); return; }
    var ms = months();
    var near = H.nearName(l);
    var msg = function (m) {
      return t('Hi ECStay! I\'m interested in {name} ({type}, {price}/month) near {near}. Move-in: {month}. Is it still available?',
        { name: l.name, type: t(l.type), price: H.peso(l.price), near: near, month: m }) + (ask ? '\n' + ask : '') + '\n' + HAVN_CONFIG.siteUrl + '/room/' + l.id;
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
