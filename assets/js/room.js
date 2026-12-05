/* ECStay — room page: gallery, details, exact-location map, contact.
 * Redesign, Dec 2026 (round 10): a rounded photo mosaic, two-tone icons, a receipt-like price card. The root has .rp.
 * Concept round (Carl, 4 Dec: "go"): the page follows the order a Davao renter decides in. Three highlights under the
 * photos; living here (who can stay, people per room and per CR, curfew, overnight guests); what you pay in two
 * straight blocks, every month and on move-in; a day in the house as one 24-hour bar; photos by part of the house;
 * the Keeper's flood answer; the Keeper. Where a Keeper has not answered one of the new questions yet, the page says
 * "Ask the Keeper", and that button opens the message with the question already in it.
 * Soft where you browse, straight where you pay: the money, the day's rules, the flood answer and "Before you pay"
 * have 8px corners and ruled lines, and Kapi is never on them. No "send to a parent" part (Carl, 4 Dec). */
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
    var many = kinds.length > 1, first = kinds[0] || { type: l.type, price: l.price };
    var rent = first.price || l.price;
    var hs = l.house || {}, bl = l.billsRaw || {};
    var roomsHtml = many ? '<section class="room-sec" id="rooms"><h2>' + H.esc(t('Rooms and prices')) + '</h2><ul class="rtypes rp-types">' + kinds.map(function (x) {
      var a = x.advance != null ? x.advance : adv, d = x.deposit != null ? x.deposit : dep;
      return '<li><span class="rp-ti" aria-hidden="true">' + D(TYPE_DUO[x.type] || 'bed') + '</span>' +
        '<div class="rt-main"><b>' + H.esc(t(x.type)) + '</b>' +
        '<span>' + H.esc([x.count ? countText(x) : '', fromText(x.from)].filter(Boolean).join(' · ')) + '</span>' +
        '<small>' + H.esc([a ? termText(a, 'advance') : t('No advance'), d ? termText(d, 'deposit') : t('No deposit')].join(' · ')) + '</small></div>' +
        '<div class="rt-price"><b class="tnum">' + H.peso(x.price) + '</b><small>' + H.esc(t(x.type === 'Bedspace' ? 'per person a month' : 'a month')) + '</small></div></li>';
    }).join('') + '</ul></section>' : '';
    var saved = H.saved.has(l.id);
    var kname = l.host.name === 'ECStay landlord' ? '' : l.host.name;   // a listing saved without a Keeper name
    var gmaps = 'https://www.google.com/maps/search/?api=1&query=' + l.lat + '%2C' + l.lng;
    var sameArea = HAVN_LISTINGS.filter(function (x) { return x.id !== l.id; })
      .sort(function (a, b) {
        var fa = a.status === 'full' ? 1 : 0, fb = b.status === 'full' ? 1 : 0;
        return (fa - fb) || (H.km(a, l) - H.km(b, l));
      }).slice(0, 3);
    var day = function (d) { return new Date(d).toLocaleDateString('en-PH', { month: 'long', day: 'numeric', year: 'numeric' }); };
    var report = '/contact?topic=report&room=' + encodeURIComponent(l.id);

    // A question the Keeper has not answered yet: one button, and the message opens with that question in it.
    var ask = function (q) {
      return '<button type="button" class="rp-ask" data-contact data-ask="' + H.esc(t(q)) + '">' + D('chat-circle-dots') + '<span>' + H.esc(t('Ask the Keeper')) + '</span></button>';
    };

    /* ---------- photos: the mosaic, and the parts of the house they show ---------- */
    var nPh = l.photos.length;
    var photos = l.photos.map(function (p, i) {
      return '<button type="button" class="g-item rp-ph" data-photo="' + i + '" aria-label="' + H.esc(t('Photo {i} of {n}', { i: i + 1, n: nPh })) + '">' +
        '<img src="' + H.photo(p, i === 0 ? 1200 : 640) + '" srcset="' + H.photo(p, 640) + ' 640w, ' + H.photo(p, 1200) + ' 1200w" sizes="' + (i === 0 ? '(min-width: 1024px) 50vw, 100vw' : '(min-width: 1024px) 25vw, 100vw') + '" width="640" height="480" alt="" ' +
        (i === 0 ? 'fetchpriority="high"' : 'loading="lazy"') + ' decoding="async"></button>';
    }).join('');
    var parts = l.photoParts || [], perPart = {};
    parts.forEach(function (p) { if (PART_TXT[p]) perPart[p] = (perPart[p] || 0) + 1; });
    var partsHtml = Object.keys(perPart).length ? '<div class="rp-parts" role="group" aria-label="' + H.esc(t('Photos by part of the house')) + '">' + PARTS.filter(function (k) { return perPart[k]; }).map(function (k) {
      return '<button type="button" class="xc rp-pt" data-tour="' + k + '"><span>' + H.esc(t(PART_TXT[k])) + '</span><small class="tnum" aria-label="' + H.esc(perPart[k] === 1 ? t('1 photo') : t('{n} photos', { n: perPart[k] })) + '">' + perPart[k] + '</small></button>';
    }).join('') + '</div>' : '';

    /* ---------- who shares what, for one kind of room ---------- */
    var shareOf = function (x) {
      return {
        room: SHARED.indexOf(x.type) < 0 ? t('A room of your own') : x.per_room >= 2 ? t('{n} in a room', { n: x.per_room }) : '',
        cr: x.cr === 'own' ? t('Own CR') : x.cr === 'shared' && x.per_cr >= 2 ? t('{n} share one CR', { n: x.per_cr }) : '',
      };
    };
    // A listing from before the new questions has only "own CR" among its amenities, or not.
    var crBefore = function () {
      return l.bath === 'own' ? H.esc(t('Own CR')) : '<span>' + H.esc(t('Shared CR')) + '</span>' + ask('How many people share one CR?');
    };
    var perKind = function (key, q, before) {
      return (kinds.length ? kinds : [first]).map(function (x) {
        var v = shareOf(x)[key], val = v ? H.esc(v) : before ? before() : ask(q);
        return many ? '<span class="rp-kind"><b>' + H.esc(t(x.type)) + '</b><span>' + val + '</span></span>' : val;
      }).join('');
    };

    /* ---------- three highlights: the facts a renter checks first ---------- */
    var amt = Number(bl.electric_amount) || 0, s0 = shareOf(first), hl = [];
    if (s0.cr) hl.push(['toilet', s0.cr]);
    hl.push(['person-simple-walk', H.nearText(l, App.placeSchoolId(), false)]);
    var elec = bl.electric === 'meter' ? t('Electricity on its own meter') : bl.electric === 'included' ? t('Electricity included in rent')
      : bl.electric === 'shared' && amt ? t('Electricity about {p} a month', { p: H.peso(amt) }) : '';
    if (elec) hl.push(['lightning', elec]);
    if (bl.wifi === 'included') hl.push(['wifi-high', t('Wi-Fi included in rent')]);
    if (hs.onsite === 'keeper' || hs.onsite === 'caretaker') hl.push(['house-line', t(ONSITE[hs.onsite])]);
    if (!s0.cr) hl.push(['toilet', l.bath === 'own' ? t('Own CR') : t('Shared CR')]);
    var highlights = '<ul class="rp-hl">' + hl.slice(0, 3).map(function (h) {
      return '<li><span class="rp-hi" aria-hidden="true">' + D(h[0]) + '</span><span>' + H.esc(h[1]) + '</span></li>';
    }).join('') + '</ul>';

    /* ---------- living here ---------- */
    var gIcon = l.gender === 'female' ? 'gender-female' : l.gender === 'male' ? 'gender-male' : 'users';
    var cell = function (cls, icon, dt, dd) { return '<div' + (cls ? ' class="' + cls + '"' : '') + '><dt><span class="rp-fi" aria-hidden="true">' + D(icon) + '</span>' + H.esc(dt) + '</dt><dd>' + dd + '</dd></div>'; };
    var availText = kinds.length === 1 ? [fromText(kinds[0].from) === t('Available now') && kinds[0].count ? '' : fromText(kinds[0].from), kinds[0].count ? countText(kinds[0]) : ''].filter(Boolean).join(' · ') : H.statusLabel(l);
    var curH = hour(hs.curfew), gateH = hour(hs.gate);
    var living = '<section class="room-sec rp-live" id="living"><h2>' + H.esc(t('Living here')) + '</h2><dl class="rp-lv">' +
      cell('', gIcon, t('Who can stay'), H.esc(H.genderLabel(l.gender))) +
      cell('', 'bunk', t('In a room'), perKind('room', 'How many people share a room?')) +
      cell('', 'toilet', t('CR'), perKind('cr', '', crBefore)) +
      cell('', 'moon-stars', t('Curfew'), H.esc(curH == null ? t('No curfew') : clock(curH))) +
      cell('', 'moon', t('Overnight guests'), OVERNIGHT[hs.overnight] ? H.esc(t(OVERNIGHT[hs.overnight])) : ask('Are overnight guests allowed?')) +
      cell('f-avail s-' + l.status, 'calendar-check', t('Available'), '<span class="rp-av"><i aria-hidden="true"></i>' + H.esc(availText) + '</span>') +
    '</dl></section>';

    /* ---------- what you pay: every month, and on move-in (straight: 8px corners, ruled lines, no Kapi) ---------- */
    var mrow = function (icon, label, dd, cls) { return '<div' + (cls ? ' class="' + cls + '"' : '') + '><dt>' + (icon ? D(icon) : '') + '<span>' + H.esc(label) + '</span></dt><dd>' + dd + '</dd></div>'; };
    var billDd = function (k, q) { return BILL[k] ? H.esc(t(BILL[k])) + (k === 'meter' ? '<small>' + H.esc(t('You pay what you use')) + '</small>' : '') : ask(q); };
    var elecDd = bl.electric === 'shared' && amt ? H.esc(t('About {p}', { p: H.peso(amt) })) + '<small>' + H.esc(t('Shared, split by tenants')) + '</small>' : billDd(bl.electric, 'How is electricity paid?');
    var hadWifi = (l.amenities || []).indexOf('wifi') >= 0;
    var wifiDd = WIFI[bl.wifi] ? H.esc(t(WIFI[bl.wifi])) : (hadWifi ? '<span>' + H.esc(t('There is Wi-Fi')) + '</span>' : '') + ask(hadWifi ? 'Is Wi-Fi included in the rent?' : 'Is there Wi-Fi?');
    // The month's total, only when every bill has an answer: an amount, or "+ electricity" for what a meter counts.
    var monthly = (function () {
      var sum = rent, about = false, plus = [];
      if (bl.electric === 'shared' && amt) { sum += amt; about = true; } else if (bl.electric === 'meter' || bl.electric === 'shared') plus.push(t('electricity')); else if (bl.electric !== 'included') return '';
      if (bl.water === 'meter' || bl.water === 'shared') plus.push(t('water')); else if (bl.water !== 'included') return '';
      if (bl.wifi === 'extra') plus.push(t('Wi-Fi')); else if (bl.wifi !== 'included' && bl.wifi !== 'none') return '';
      return (about ? t('About {p}', { p: H.peso(sum) }) : H.peso(sum)) + plus.map(function (x) { return ' + ' + x; }).join('');
    })();
    var moveIn = rent * (adv + dep);
    var money = '<section class="room-sec rp-money" id="money"><h2>' + H.esc(t('What you pay')) + '</h2>' +
      (many ? '<p class="rp-for">' + H.esc(t('For the {type}, the lowest price here. Each room type is in the list above.', { type: t(first.type).toLowerCase() })) + '</p>' : '') +
      '<div class="rp-mbs">' +
        '<div class="rp-mb"><h3>' + D('calendar-blank') + '<span>' + H.esc(t('Every month')) + '</span></h3><dl class="tnum">' +
          mrow('house', t('Rent'), H.peso(rent) + (first.type === 'Bedspace' ? '<small>' + H.esc(t('per person')) + '</small>' : '')) +
          mrow('lightning', t('Electricity'), elecDd) +
          mrow('drop', t('Water'), billDd(bl.water, 'How is water paid?')) +
          mrow('wifi-high', t('Wi-Fi'), wifiDd) +
          (monthly ? mrow('', t('Total'), H.esc(monthly), 'total') : '') +
        '</dl></div>' +
        '<div class="rp-mb"><h3>' + D('key') + '<span>' + H.esc(t('On move-in')) + '</span></h3><dl class="tnum">' +
          (adv ? mrow('', termText(adv, 'advance'), H.peso(rent * adv)) : mrow('', t('No advance'), H.peso(0))) +
          (dep ? mrow('', termText(dep, 'deposit'), H.peso(rent * dep)) : mrow('', t('No deposit'), H.peso(0))) +
          mrow('', t('Move-in total'), H.peso(moveIn), 'total') +
        '</dl><p class="rp-mnote">' + D('hand-coins') + '<span>' + H.esc(t('See the room in person first, and ask for a receipt.')) + '</span></p></div>' +
      '</div></section>';

    /* ---------- what's included, and what is not here ---------- */
    var have = (l.amenities || []).slice();
    if ((bl.wifi === 'included' || bl.wifi === 'extra') && have.indexOf('wifi') < 0) have.unshift('wifi');
    var amen = have.map(function (k) {
      var a = HAVN_AMENITIES[k]; if (!a || k === 'own-cr') return '';
      return '<li><span class="rp-ai" aria-hidden="true">' + (AMEN_DUO[k] ? D(AMEN_DUO[k]) : H.icon(a.icon)) + '</span><span>' + H.esc(t(a.label)) + '</span></li>';
    }).join('');
    // Said plainly, as Airbnb's "not included" does: a renter trusts a page that also says what is missing. Only the
    // things renters ask about before a visit, so a simple bedspace is not a long list of what it lacks.
    var missing = (l.amenities || []).length ? ['aircon', 'fan', 'shower', 'kitchen', 'laundry', 'cctv', 'guard'].filter(function (k) { return HAVN_AMENITIES[k] && have.indexOf(k) < 0; }) : [];
    var included = amen ? '<section class="room-sec"><h2>' + H.esc(t('What\'s included')) + '</h2><ul class="amenities rp-amen">' + amen + '</ul>' +
      (missing.length ? '<p class="rp-not"><b>' + H.esc(t('Not here:')) + '</b> ' + missing.map(function (k) { return '<span>' + H.esc(t(HAVN_AMENITIES[k].label)) + '</span>'; }).join('') + '</p>' : '') + '</section>' : '';

    /* ---------- a day in the house: the rules are about time, so they read as one day ---------- */
    var dayHtml = (function () {
      var segs = [], key = [];
      var c = curH === 0 ? 24 : curH, g = gateH;
      var sw = function (cls) { return '<span class="rp-sw ' + cls + '" aria-hidden="true"></span>'; };
      var krow = function (lead, label, dd) { return '<div><dt>' + lead + '<span>' + H.esc(label) + '</span></dt><dd>' + dd + '</dd></div>'; };
      if (c != null) {
        segs.push(['d-lock', c, 24]);
        if (g != null) segs.push(['d-lock', 0, g]); else segs.push(['d-unk', 0, 6]);
        key.push(krow(sw('d-lock'), t('Gate locked'), g != null ? H.esc(t('{a} to {b}', { a: clock(c), b: clock(g) })) : '<span>' + H.esc(t('From {time}', { time: clock(c) })) + '</span>' + ask('What time does the gate open?')));
      } else key.push(krow(sw('d-open'), t('Gate'), H.esc(t('No curfew'))));
      var v = hs.visitors, u = hour(hs.until);
      if (v === 'allowed') {
        if (c != null) segs.unshift(['d-vis', g != null ? g : 6, c]); else segs.unshift(['d-vis', 0, 24]);
        key.push(krow(sw('d-vis'), t('Visitors'), H.esc(t('Allowed'))));
      } else if (v === 'daytime') {
        segs.unshift(['d-vis', 6, u != null ? u : 18]);
        key.push(krow(sw('d-vis'), t('Visitors'), u != null ? H.esc(t('Daytime, until {time}', { time: clock(u) })) : '<span>' + H.esc(t('Daytime only')) + '</span>' + ask('Until what time can visitors stay?')));
      } else key.push(krow(D('users'), t('Visitors'), VISIT[v] ? H.esc(t(VISIT[v])) : ask('Are visitors allowed?')));
      [['cooking', 'cooking-pot', 'Cooking in the room'], ['pets', 'paw-print', 'Pets'], ['smoking', 'cigarette-slash', 'Smoking']].forEach(function (r) {
        if (RULE[hs[r[0]]]) key.push(krow(D(r[1]), t(r[2]), H.esc(t(RULE[hs[r[0]]]))));
      });
      if (hs.other) key.push(krow(D('list-checks'), t('Other rules'), H.esc(hs.other)));
      var bar = '<div class="rp-dbar" aria-hidden="true">' + segs.map(function (s) {
        return '<i class="' + s[0] + '" style="--a:' + (s[1] / 24 * 100).toFixed(3) + '%;--w:' + ((s[2] - s[1]) / 24 * 100).toFixed(3) + '%"></i>';
      }).join('') + '</div><div class="rp-dlab" aria-hidden="true">' + [0, 6, 12, 18, 24].map(function (h) {
        return '<span style="--a:' + (h / 24 * 100) + '%">' + clock(h).replace(':00', '') + '</span>';
      }).join('') + '</div>';
      return '<section class="room-sec rp-daysec" id="rules"><h2>' + H.esc(t('A day in the house')) + '</h2><div class="rp-day">' + bar + '<dl class="rp-dkey">' + key.join('') + '</dl></div></section>';
    })();

    /* ---------- where you will live: the map, the flood answer, the walk to each school ---------- */
    // The walk to the nearest schools: minutes, and a bar as long as the walk (25 minutes and more fill it).
    var dist = near.slice(0, 3).map(function (d) {
      var min = H.walkMin(d.km), w = min <= 25 ? Math.max(8, Math.round(min / 25 * 100)) : 100;
      return '<li' + (min > 25 ? ' class="far"' : '') + '><span class="rp-wi" aria-hidden="true">' + D('graduation-cap') + '</span>' +
        '<span><b>' + H.esc(d.school.short) + '</b> <small>' + H.esc(d.school.name) + '</small></span>' +
        '<em>' + (min <= 25 ? H.esc(t('About {n} min walk', { n: min })) : d.km.toFixed(1) + ' km') + '</em>' +
        '<span class="rp-bar" aria-hidden="true" style="--w:' + w + '%"><i></i></span></li>';
    }).join('');
    var flood = '<div class="rp-flood"><span class="rp-fl-i" aria-hidden="true">' + D('cloud') + '</span><div><b>' + H.esc(t('Has the street flooded in the last 2 years?')) + '</b>' +
      (FLOOD[hs.flood] ? '<span class="rp-fl-a">' + H.esc(t(FLOOD[hs.flood])) + ' <small>' + H.esc(t('The Keeper\'s answer')) + '</small></span>' : ask('Has the street flooded in the last 2 years?')) + '</div></div>';

    /* ---------- ratings: only from tenants the Keeper confirmed (Carl, 4 Dec); never invented ---------- */
    var rt = l.ratings || null, rn = rt ? rt.n : 0, hasAvg = !!(rt && rt.overall != null);
    var oneDec = function (v) { return Number(v).toFixed(1); };
    var monthOf = function (ym) { return ym ? new Date(ym + '-15').toLocaleDateString('en-PH', { month: 'long', year: 'numeric' }) : ''; };
    var ratings = '<section class="room-sec rp-rate" id="ratings"><h2>' + H.esc(t('Ratings')) + '</h2>' +
      (!rn
        ? '<div class="rp-rt-none">' + D('star') + '<p><b>' + H.esc(t('No ratings yet.')) + '</b> ' +
            H.esc(t(l.sample ? 'Sample listings are never rated.' : 'Only renters who lived here can rate: the Keeper confirms they moved in, and they rate after a month.')) + '</p></div>'
        : (hasAvg
          ? '<div class="rp-rt-sum"><div class="rp-rt-big"><b class="tnum">' + oneDec(rt.overall) + '</b>' + stars(rt.overall) +
              '<span>' + H.esc(t('{n} ratings from tenants', { n: rn })) + '</span></div>' +
            '<dl class="rp-rt-parts">' + ECS.RATING_PARTS.map(function (p) {
              return '<div><dt>' + H.esc(t(p[1])) + '</dt><dd><span class="rp-rt-bar" aria-hidden="true"><i style="--w:' + Math.round(rt[p[0]] / 5 * 100) + '%"></i></span><b class="tnum">' + oneDec(rt[p[0]]) + '</b></dd></div>';
            }).join('') + '</dl></div>'
          : '<p class="rp-rt-few">' + H.esc(rn === 1 ? t('1 rating from a tenant so far. The average and comments show from 3.') : t('{n} ratings from tenants so far. The average and comments show from 3.', { n: rn })) + '</p>') +
          (rt.comments.length ? '<ul class="rp-rt-list">' + rt.comments.map(function (c, i) {
            return '<li' + (i >= 3 ? ' hidden' : '') + '><p class="rp-rt-head">' + stars(c.overall) + '<span class="vh">' + H.esc(t('{n} of 5 stars', { n: c.overall })) + '</span>' +
              (c.stay ? '<span>' + H.esc(t('Moved in {month}', { month: monthOf(c.stay) })) + '</span>' : '') + '</p><p class="rp-rt-text">' + H.esc(c.comment) + '</p></li>';
          }).join('') + '</ul>' + (rt.comments.length > 3 ? '<button type="button" class="xb xb-line rp-rt-more" data-rt-more>' + H.esc(t('Show all {n} comments', { n: rt.comments.length })) + '</button>' : '') : '')) +
      '<div class="rp-rate-me" hidden></div></section>';
    var ratedTop = hasAvg ? '<button type="button" class="rp-rt-top" data-goto="ratings">' + D('star') + '<b class="tnum">' + oneDec(rt.overall) + '</b><span>' + H.esc(t('{n} ratings', { n: rn })) + '</span></button>' : '';

    /* ---------- the Keeper, and before you pay ---------- */
    var kf = function (icon, html) { return '<li><span class="rp-kfi" aria-hidden="true">' + D(icon) + '</span><div>' + html + '</div></li>'; };
    var reachHtml = function (cls) {
      return l.plan ? '<div class="rp-reach ' + cls + '"><div class="pc-reach"><button type="button" class="xb xb-line" data-reach="tel">' + D('phone') + '<span>' + H.esc(t('Call')) + '</span></button>' +
        '<button type="button" class="xb xb-line" data-reach="sms">' + D('chat-circle-text') + '<span>' + H.esc(t('Text')) + '</span></button></div>' +
        '<p class="pc-num" data-reach-num hidden></p></div>' : '';
    };
    var keeper = '<section class="room-sec rp-kp" id="keeper"><h2>' + H.esc(t(l.sample ? 'About this listing' : 'The Keeper')) + '</h2>' +
      (l.sample
        ? '<div class="rp-kp-p"><span class="avatar rp-av-mark" aria-hidden="true"><img src="/assets/brand/ecstay-mark-light.svg" width="27" height="18" alt=""></span>' +
            '<div><b>' + H.esc(t('ECStay team')) + '</b><span>' + H.esc(t('Sample listing: messages come to us')) + '</span></div></div>' +
          '<ul class="rp-kf">' + kf('info', '<b>' + H.esc(t('Sample listing')) + '</b>' + H.esc(t('This is not a real room. It shows what a listing looks like while the first boarding houses are being added. The photos are stock photos.'))) +
            kf('chat-circle-dots', '<b>' + H.esc(t('Your message')) + '</b>' + H.esc(t('It comes to the ECStay team. We can point you to real rooms like this one.'))) + '</ul>'
        : '<div class="rp-kp-p"><span class="avatar" aria-hidden="true">' + H.esc(initials(kname || t('Keeper'))) + '</span>' +
            '<div><b>' + H.esc(kname || t('Keeper')) + '</b><span>' + H.esc(t('On ECStay since {year}', { year: l.host.since })) + '</span></div></div>' +
          '<ul class="rp-kf">' +
            kf('house-line', ONSITE[hs.onsite] ? '<b>' + H.esc(t(ONSITE[hs.onsite])) + '</b>' : '<b>' + H.esc(t('Who lives in the house?')) + '</b>' + ask('Does someone live in the house?')) +
            // from the Keeper's real replies over 90 days; shown only once there are enough of them to say
            (ANSWERS[l.answersWithin] ? kf('clock', '<b>' + H.esc(t(ANSWERS[l.answersWithin])) + '</b>' + H.esc(t('From their replies to renters in the last 90 days.'))) : '') +
            (App.markOn(l) && l.checkedAt ? kf('identification-card', '<b>' + H.esc(t('Verified Keeper')) + '</b>' + H.esc(t('On {date} ECStay checked the Keeper\'s government ID.', { date: day(l.checkedAt) }))) : '') +
            kf('seal-check', '<b>' + H.esc(t('Checked by ECStay')) + '</b>' + H.esc(l.reviewedAt ? t('On {date} we checked the photos, the price with its upfront costs and the pin on the map against our Keeper standards.', { date: day(l.reviewedAt) })
              : t('We checked the photos, the price with its upfront costs and the pin on the map against our Keeper standards before it went live.')) + ' ' +
              H.esc(t('Our review checks what the Keeper sends us. We have not visited the place.')) + ' <a href="/listing-standards" data-link>' + H.esc(t('What we check')) + '</a>') +
          '</ul>') +
      reachHtml('rp-r-main') + '</section>';
    var safe = '<section class="room-sec rp-safe" id="before-you-pay"><h2>' + H.esc(t('Before you pay')) + '</h2><div class="rp-sf">' +
      '<p class="rp-sf-lead">' + D('hand-coins') + '<b>' + H.esc(t('Never pay before you visit.')) + '</b></p>' +
      '<p>' + H.esc(t('On your visit, look at the CR, turn on the water and try the lock on your door. Ask for a receipt when you pay.')) + '</p>' +
      '<p class="trust-links"><a href="/help#stay-safe" data-link>' + D('shield-check') + H.esc(t('Stay safe')) + '</a>' +
        (l.sample ? '' : '<a href="' + report + '" data-link>' + D('flag') + H.esc(t('Report this listing')) + '</a>') + '</p></div></section>';
    var contactLabel = t(l.sample ? 'Ask the ECStay team' : 'Contact Keeper');

    host.innerHTML =
      '<article class="room rp">' +
        (/[?&]mine=1/.test(location.search)
          ? '<p class="room-mine">' + D('info') + '<span>' + H.esc(t('This is your listing, as renters see it.')) + '</span><a href="/host?tab=listings" data-link>' + H.esc(t('Back to Listings')) + '</a></p>'
          : (window.HavnBackLink ? window.HavnBackLink() : '')) +
        '<div class="room-head">' +
          '<div><h1>' + H.esc(l.name) + (l.sample ? ' <span class="tag xt">' + H.esc(t('Sample')) + '</span>' : '') + '</h1>' +
          '<p class="room-sub">' + D('map-pin') + '<span>' + H.esc(t('{type} in {area}', { type: t(l.type), area: l.area }) + ' · ' + [l.street, 'Davao City'].filter(Boolean).join(', ')) + '</span></p>' + ratedTop + '</div>' +
          '<div class="room-actions">' +
            '<button type="button" class="rp-act" data-share>' + D('export') + '<span>' + H.esc(t('Share')) + '</span></button>' +
            '<button type="button" class="rp-act save-btn" data-save="' + l.id + '" aria-pressed="' + saved + '">' + D('heart') + '<span data-save-label>' + H.esc(saved ? t('Saved') : t('Save')) + '</span></button>' +
          '</div>' +
        '</div>' +
        '<div class="gallery rp-gal" data-slides data-n="' + Math.min(nPh, 5) + '">' +
          '<div class="slides">' + photos + '</div>' +
          '<span class="g-count" data-count aria-hidden="true">1 / ' + nPh + '</span>' +
          '<button type="button" class="g-all" data-photo="0">' + D('frame-corners') + '<span>' + H.esc(t('See all {n} photos', { n: nPh })) + '</span></button>' +
        '</div>' + partsHtml +
        '<div class="room-cols">' +
          '<div class="room-main">' +
            highlights +
            '<section class="room-sec"><h2>' + H.esc(t('About this room')) + '</h2><p class="room-desc">' + H.esc(l.desc) + '</p></section>' +
            living + roomsHtml + money + included + dayHtml + ratings +
            '<section class="room-sec" id="where"><h2>' + H.esc(t('Where you will live')) + '</h2>' +
              '<p class="room-addr">' + D('map-pin-line') + '<span>' + H.esc([l.street, l.area, 'Davao City'].filter(Boolean).join(', ')) + '</span></p>' +
              '<div class="room-map map" id="rmap"><div class="map-loading"></div></div>' +
              '<a class="ext-link" href="' + gmaps + '" target="_blank" rel="noopener">' + D('map-trifold') + '<span>' + H.esc(t('Open in Google Maps')) + '</span>' + D('arrow-up-right', 'rp-out') + '</a>' +
              flood +
              '<h3>' + H.esc(t('Distance to schools')) + '</h3><ul class="dist rp-walk">' + dist + '</ul>' +
              '<p class="dist-note">' + H.esc(t('Walking times are estimates: the straight distance plus 30% for real streets, at an ordinary walking pace. The dotted line shows the direction, not the route.')) + '</p>' +
            '</section>' +
            keeper + safe +
          '</div>' +
          '<aside class="room-side"><div class="price-card rp-pc">' +
            '<p class="pc-price"><b class="tnum' + (H.priceRange(l).hi > H.priceRange(l).lo ? ' rg' : '') + '">' + H.priceText(l) + '</b> <span>' + H.esc(t('/ month')) + '</span></p>' +
            '<p class="rp-st s-' + l.status + '"><i aria-hidden="true"></i>' + H.esc(H.statusLabel(l)) + '</p>' +
            '<dl class="pc-costs tnum">' +
              '<div><dt>' + H.esc(t('Every month')) + '</dt><dd>' + H.esc(monthly || t('{p} + bills', { p: H.peso(rent) })) + '</dd></div>' +
              '<div class="total"><dt>' + H.esc(t('On move-in')) + '</dt><dd>' + H.peso(moveIn) + '</dd></div>' +
            '</dl>' +
            (many ? '<p class="pc-for">' + H.esc(t('Costs for the {type}.', { type: t(first.type).toLowerCase() })) + '</p>' : '') +
            (l.sample
              ? '<div class="pc-keeper"><span class="avatar rp-av-mark" aria-hidden="true"><img src="/assets/brand/ecstay-mark-light.svg" width="27" height="18" alt=""></span>' +
                '<div><b>' + H.esc(t('ECStay team')) + '</b><span>' + H.esc(t('Sample listing: messages come to us')) + '</span></div></div>'
              : '<div class="pc-keeper"><span class="avatar" aria-hidden="true">' + H.esc(initials(kname || t('Keeper'))) + '</span>' +
                '<div><b>' + H.esc(kname || t('Keeper')) + '</b><span>' + H.esc((kname ? t('Keeper') + ' · ' : '') + (l.reviewedAt ? t('Checked by ECStay on {date}', { date: day(l.reviewedAt) }) : t('On ECStay since {year}', { year: l.host.since }))) + '</span></div></div>') +
            '<button type="button" class="xb xb-wide xb-shine" data-contact>' + D('chat-circle-dots', 'di-3') + '<span>' + H.esc(contactLabel) + '</span></button>' +
            reachHtml('rp-r-side') +
            '<p class="pc-note">' + H.esc(t('ECStay is free for renters. You pay the Keeper directly, only after you see the room.')) + '</p>' +
          '</div></aside>' +
        '</div>' +
        '<section class="similar rp-similar"><h2>' + H.esc(t('Similar rooms nearby')) + '</h2><div class="grid">' +
          sameArea.map(function (x) { return App.cardHtml(x, false); }).join('') + '</div></section>' +
        '<div class="contact-bar rp-bar">' +
          '<div class="rp-bar-p"><b class="tnum' + (H.priceRange(l).hi > H.priceRange(l).lo ? ' rg' : '') + '">' + H.priceText(l) + '</b> ' + H.esc(t('/mo')) + '<span class="cb-status s-' + l.status + '">' + H.esc(H.statusLabel(l)) + '</span></div>' +
          '<div class="cb-act">' + (l.plan ? '<button type="button" class="xb xb-line cb-call" data-reach="tel" aria-label="' + H.esc(t('Call the Keeper')) + '">' + D('phone') + '</button>' : '') +
          '<button type="button" class="xb" data-contact>' + D('chat-circle-dots', 'di-3') + '<span>' + H.esc(contactLabel) + '</span></button></div>' +
        '</div>' +
      '</article>' + (window.App && App.footHtml ? App.footHtml() : '');

    H.bindSlides(host);
    host.onclick = function (e) {
      var gt = e.target.closest('[data-goto]');
      if (gt) { var to = document.getElementById(gt.getAttribute('data-goto')); if (to) to.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' }); return; }
      if (e.target.closest('[data-rt-more]')) { Array.prototype.forEach.call(host.querySelectorAll('.rp-rt-list li[hidden]'), function (li) { li.hidden = false; }); e.target.closest('[data-rt-more]').remove(); return; }
      var rb2 = e.target.closest('[data-rate]');
      if (rb2 && rb2.parentNode._stay) { R.rate(rb2.parentNode._stay, function () { R.refreshRatings().then(function () { if (host.isConnected) R.render(host, H.byId(l.id) || l); }); }); return; }
      var pt = e.target.closest('[data-tour]');
      if (pt) { var k = parts.indexOf(pt.getAttribute('data-tour')); if (k >= 0) openViewer(l, k); return; }
      var ph = e.target.closest('[data-photo]');
      if (ph) { openViewer(l, +ph.getAttribute('data-photo')); return; }
      if (e.target.closest('[data-share]')) { H.share(location.href, l.name + ' · ECStay'); return; }
      var cb = e.target.closest('[data-contact]');
      if (cb) { openContact(l, cb.getAttribute('data-ask') || ''); return; }
      var rb = e.target.closest('[data-reach]');
      if (rb) reach(host, l, rb.getAttribute('data-reach'), rb);
    };

    // A signed-in tenant of this place (the Keeper marked them "moved in"): rate the stay here, from a month after.
    if (window.ECS && ECS.ratingsOn && ECS.user && !l.sample) ECS.myStays().then(function (stays) {
      var s = stays.filter(function (x) { return x.listing_id === (l.dbId || l.id); })[0], box = $('.rp-rate-me', host);
      if (!s || !box || !box.isConnected) return;
      box._stay = s; box.hidden = false;
      var dd = function (d) { return new Date(d).toLocaleDateString('en-PH', { month: 'long', day: 'numeric', year: 'numeric' }); };
      box.innerHTML = ECS.canRate(s.moved_in_at)
        ? '<p>' + D('house-line') + '<span>' + H.esc(t(s.rating ? 'You rated your stay here. You can change it.' : 'You live here. How is it?')) + '</span></p>' +
          '<button type="button" class="xb" data-rate>' + D('star', 'di-3') + '<span>' + H.esc(t(s.rating ? 'Change your rating' : 'Rate your stay')) + '</span></button>'
        : '<p>' + D('house-line') + '<span>' + H.esc(t('You live here. You can rate your stay from {date}.', { date: dd(ECS.rateFrom(s.moved_in_at)) })) + '</span></p>';
    }).catch(function () {});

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

    setMeta(l.name + ' · ' + t('{type} for rent in {area}, Davao City', { type: t(l.type), area: l.area }) + ' · ECStay',
      t(l.type) + ' in ' + l.area + ', Davao City. ' + H.priceText(l) + ' a month. ' + l.desc,
      '/room/' + l.id, !!l.sample);
  };

  function initials(name) {
    var w = name.replace(/^(Tita|Tito|Ate|Kuya|Nanay|Nay|Sir|Ms\.|Mr\.|Engr\.|Arch\.|Doc)\s+/i, '').split(/\s+/);
    return (w[0] || '?').charAt(0).toUpperCase();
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
      var box = btn && btn.closest('.rp-reach');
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
