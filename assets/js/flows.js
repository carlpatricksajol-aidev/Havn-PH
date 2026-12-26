/* ECStay — three flows Carl asked for on 25 Dec 2026 (board: design/three-flows; "build it. finish everything", 26 Dec):
 *   Room taken   a Keeper marks a room or bed taken in one tap; a full place leaves the list, the map and Featured;
 *                renters who saved it can ask to be told when it is free; the "Still free?" email's page.
 *   Messages     sign in before writing to a Keeper; insults are stopped before they are sent; Block and Report;
 *                cheaper rooms nearby instead of a joke about the price.
 *   1-2 photos   a camera that says what to shoot and checks the light; live with two photos; renters ask for a missing
 *                one; a link for someone at the house.
 * The pieces are here; the pages call them (host.js, room.js, messages.js, admin.js, app.js). The data is in accounts.js,
 * and each flow waits for its database part (ECS.on, HAVN_CONFIG). Styles: assets/css/flows.css. */
(function () {
  var F = (window.Flows = {});
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (s) { return H.esc(s); };
  function on(k) { return !!(window.ECS && ECS.on && ECS.on(k)); }
  function busy(b, yes) { b.disabled = yes; b.classList.toggle('is-busy', yes); }
  function dialog(title, body, o) { return H.dialog(Object.assign({ title: title, className: 'mb fx-dlg', body: body, focus: '.fx-first' }, o || {})); }
  function btn(attr, label, cls, icon) { return '<button type="button" class="fx-btn' + (cls ? ' ' + cls : '') + '" ' + attr + '>' + (icon ? H.duo(icon) : '') + '<span>' + esc(label) + '</span></button>'; }
  function roomPic(p, w) { return p ? '<img src="' + esc(H.photo(p, w || 640)) + '" alt="" loading="lazy" decoding="async">' : H.duo('buildings'); }

  /* ================= Messages ================= */
  /* Insults and mockery, in English, Tagalog and Bisaya. Asking for a lower price, or saying it is too much, is fine.
   * Two lists: words that are an insult anywhere, and ways people mock a room or its price. Whole words only. */
  var INSULT = 'gago|gaga|bobo|boba|tanga|tangina|tang ina|putangina|putang ina|puta|punyeta|ulol|olol|inutil|tarantado|tarantada|hayop ka|animal ka|leche|lintik|yawa|yawaa|piste|pisti|pisteng yawa|buang ka|buanga|bogo|bugo|amaw|stupid|idiot|moron|dumbass|asshole|bitch|fuck|fucking|fck|bullshit|screw you|shut up';
  var MOCK = 'what a joke|is this a joke|are you kidding|you must be joking|joke ba|joke lang ba|nagpapatawa|nagpapatawa ba|patawa ka|patawa|nakakatawa|kataw ?anan|kinsa may mubayad|kinsa muabang|sino (?:ang |naman ang |ba ang )?magbabayad|sino (?:ang |naman ang )?uupa|ang pangit|pangit ng|pangit naman|napakapangit|kapangit|bati kaayo|bati og|ang bati|basura|garbage|trash|dump|so ugly|ugly room|pang ?hotel ang presyo|holdap|holdaper|mukhang pera|swapang|kawatan|daot';
  var RUDE = new RegExp('(?:^|[^a-z0-9])(?:' + INSULT + '|' + MOCK + ')(?![a-z0-9])', 'i');
  F.rude = function (s) {
    s = String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[@4]/g, function (c, i, all) { return /[a-z]/.test(all.charAt(i - 1) + all.charAt(i + 1)) ? 'a' : c; })
      .replace(/([a-z])[0]([a-z])/g, '$1o$2').replace(/([a-z])1([a-z])/g, '$1i$2')
      .replace(/([a-z])\1{2,}/g, '$1').replace(/[-_*.]+/g, ' ').replace(/\s+/g, ' ');
    return RUDE.test(s);
  };
  // What the writer sees instead of "sent": why, and the two ways on.
  F.rudeNote = function (cheaper) {
    return '<div class="fx-stop" role="alert"><b>' + esc(t('This was not sent')) + '</b><p>' + esc(t('Some words here insult the other person. Asking for a lower price is fine. Please change the message.')) + '</p>' +
      (cheaper ? '<button type="button" class="fx-link" data-fx-cheaper>' + esc(t('See cheaper rooms nearby')) + '</button>' : '') + '</div>';
  };

  /* Rooms that cost less than this one, nearest first, within 3 km, with something free. */
  F.cheaper = function (l) {
    if (typeof l.lat !== 'number') return [];
    return HAVN_LISTINGS.filter(function (x) { return x.id !== l.id && x.status !== 'full' && x.price && x.price < l.price && (x.gender === l.gender || x.gender === 'mixed' || l.gender === 'mixed') && H.km(x, l) <= 3; })
      .sort(function (a, b) { return H.km(a, l) - H.km(b, l); }).slice(0, 5);
  };
  F.showCheaper = function (l) {
    var list = F.cheaper(l);
    dialog(t('Cheaper rooms nearby'), '<p class="fx-sub">' + esc(t('Under {p} a month, nearest first.', { p: H.peso(l.price) })) + '</p>' +
      (list.length ? '<ul class="fx-mini">' + list.map(function (x) {
        var have = [x.bath === 'own' ? t('Own CR') : t('Shared CR'), x.amenities.indexOf('aircon') >= 0 ? t('Aircon') : '', x.amenities.indexOf('wifi') >= 0 ? t('Wi-Fi') : ''].filter(Boolean).join(', ');
        return '<li><a href="/room/' + esc(x.id) + '" data-link data-close><span class="fx-pic">' + roomPic(x.photos[0]) + '</span><span><b>' + esc(t('{type} in {area}', { type: t(x.type), area: x.area })) + '</b><small>' + esc(have) + '</small><strong>' + esc(H.priceText(x)) + '</strong></span></a></li>';
      }).join('') + '</ul>' : '<p>' + esc(t('No cheaper room nearby right now.')) + '</p>') +
      '<a class="fx-btn" href="/rooms?max=' + Math.max(500, l.price - 100) + '" data-link data-close><span>' + esc(t('See all cheaper rooms')) + '</span></a>', { focus: 'a' });
  };

  /* Sign in without leaving the page: Google, or a code by email. o: { title, line, next, then }. After Google the
   * browser comes back to o.next; after a code, o.then runs. */
  F.signin = function (o) {
    var mail = '', dlg = dialog(o.title, '<div class="fx-sign"></div>', { focus: '.fx-first' }), box = $('.fx-sign', dlg.el);
    var err = function (m) { var e = $('.fx-err', box); e.textContent = m || ''; e.hidden = !m; };
    function first() {
      box.innerHTML = '<p class="fx-sub">' + esc(o.line) + '</p>' +
        (ECS.google_on ? '<button type="button" class="fx-btn fx-first" data-g>' + (window.HostView && HostView.googleMark || '') + '<span>' + esc(t('Continue with Google')) + '</span></button><p class="fx-or"><span>' + esc(t('or')) + '</span></p>' : '') +
        '<form novalidate><label class="mb-field"><span>' + esc(t('Email address')) + '</span><input type="email" name="email" autocomplete="email" inputmode="email" value="' + esc(mail) + '"></label>' +
        '<p class="fx-err" role="alert" hidden></p><button type="submit" class="fx-btn fx-main"><span>' + esc(t('Email me a code')) + '</span></button></form>' +
        '<p class="fx-fine">' + t('By continuing, you agree to the {terms} and the {privacy}.', { terms: '<a href="/terms" target="_blank">' + esc(t('Terms of Use')) + '</a>', privacy: '<a href="/privacy" target="_blank">' + esc(t('Privacy Notice')) + '</a>' }) + '</p>';
      var g = $('[data-g]', box), f = $('form', box);
      if (g) g.addEventListener('click', function () { busy(g, true); ECS.google(o.next).then(function (r) { if (r && r.user) done(); }).catch(function (x) { busy(g, false); err(x.message); }); });
      f.addEventListener('submit', function (e) {
        e.preventDefault(); var v = ECS.email(f.email.value), b = $('.fx-main', f);
        if (!v) { err(t('Please enter a valid email address.')); f.email.focus(); return; }
        busy(b, true); ECS.sendCode(v).then(function () { mail = v; second(); }).catch(function (x) { busy(b, false); err(x.message); });
      });
    }
    function second() {
      box.innerHTML = '<p class="fx-sub">' + t('We sent a 6-digit code to {email}. It expires in 10 minutes.', { email: '<b>' + esc(mail) + '</b>' }) + '</p>' +
        (ECS.mode === 'demo' ? '<p class="fx-fine">' + esc(t('Demo mode: the code is {code}.', { code: ECS.DEMO_CODE })) + '</p>' : '') +
        '<form novalidate><label class="mb-field"><span>' + esc(t('6-digit code')) + '</span><input class="fx-code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="7"></label>' +
        '<p class="fx-err" role="alert" hidden></p><button type="submit" class="fx-btn fx-main"><span>' + esc(t('Continue')) + '</span></button></form>' +
        '<button type="button" class="fx-link" data-again>' + esc(t('Use a different email')) + '</button>';
      var f = $('form', box);
      f.code.focus();
      f.code.addEventListener('input', function () { if (f.code.value.replace(/\D/g, '').length === 6) f.requestSubmit(); });
      $('[data-again]', box).addEventListener('click', first);
      f.addEventListener('submit', function (e) {
        e.preventDefault(); var b = $('.fx-main', f); if (b.disabled) return;
        if (f.code.value.replace(/\D/g, '').length !== 6) { err(t('Enter all 6 digits.')); return; }
        busy(b, true); ECS.verifyCode(mail, f.code.value).then(done).catch(function (x) { busy(b, false); err(x.message); f.code.value = ''; f.code.focus(); });
      });
    }
    function done() { dlg.close(); ECS.session().then(function (s) { ECS.user = s && s.user; document.dispatchEvent(new CustomEvent('ecs:auth')); if (o.then) setTimeout(o.then, 240); }); }
    first();
    var ff = $('.fx-first', box); if (ff) ff.focus({ preventScroll: true });
    return dlg;
  };
  // Runs fn once someone is signed in, asking first when they are not.
  F.withUser = function (o, fn) { if (ECS.user) fn(); else F.signin(Object.assign({ then: fn }, o)); };

  /* Block or report a renter, from the conversation. */
  var WHY = [['rude', 'Rude or making fun'], ['spam', 'Spam or selling something'], ['money', 'Asking for money or private details'], ['other', 'Something else']];
  F.block = function (th, report, then) {
    var name = String(th.q.renter_name || t('Renter')).trim().split(/\s+/)[0];
    var dlg = dialog(report ? t('What is wrong?') : t('Block {name}?', { name: name }),
      '<p class="fx-sub">' + esc(report ? t('We block {name} for you, and our team looks at the messages.', { name: name }) : t('{name} cannot reach you on ECStay again. We do not tell them.', { name: name })) + '</p>' +
      '<div class="fx-stack">' + (report ? WHY.map(function (w, i) { return btn('data-why="' + w[0] + '"', t(w[1]), i ? '' : 'fx-first'); }).join('')
        : btn('data-why=""', t('Block'), 'fx-main fx-first') + btn('data-more', t('Block and tell ECStay why'))) + '</div><p class="fx-err" role="alert" hidden></p>');
    dlg.el.addEventListener('click', function (e) {
      if (e.target.closest('[data-more]')) { dlg.close(); setTimeout(function () { F.block(th, true, then); }, 240); return; }
      var b = e.target.closest('[data-why]'); if (!b) return;
      busy(b, true);
      ECS.blockRenter(th.q.id, b.getAttribute('data-why') || null).then(function () { dlg.close(); H.toast(t('{name} is blocked.', { name: name })); then(); })
        .catch(function (x) { busy(b, false); var m = $('.fx-err', dlg.el); m.textContent = x.message; m.hidden = false; });
    });
  };
  // Under a renter's first messages, until the Keeper answers: nobody has to answer a joke.
  F.notSerious = function () {
    return '<li class="fx-ns"><div><b>' + esc(t('Not a serious message?')) + '</b><p>' + esc(t('You do not have to answer.')) + '</p></div><span>' +
      '<button type="button" class="mx-btn2" data-fx-block>' + H.duo('x-circle') + '<span>' + esc(t('Block')) + '</span></button><button type="button" class="mx-btn2" data-fx-report>' + H.duo('flag') + '<span>' + esc(t('Report')) + '</span></button></span></li>';
  };

  /* ================= Room page ================= */
  F.isFull = function (l) { return l.status === 'full'; };
  // "Full right now", in place of the visit button.
  F.fullBox = function (l) {
    return '<div class="fx-full">' + H.duo('door') + '<div><b>' + esc(t('Full right now')) + '</b><p data-fx-fullp>' + esc(on('roomAlerts') && !l.sample ? t('Every room here is taken. We can tell you when one is free again.') : t('Every room here is taken.')) + '</p></div></div>';
  };
  // The button that takes the place of "Contact Keeper" while nothing is free.
  F.tellBtn = function (l) { return on('roomAlerts') && !l.sample ? '<button type="button" class="rd-cta" data-fx-tell>' + H.duo('bell') + '<span>' + esc(t('Tell me when it\'s free')) + '</span></button>' : ''; };
  // The rent, what it already includes, and a way to cheaper rooms (instead of a joke about the price).
  F.priceBox = function (l) {
    var b = l.billsRaw || {}, own = l.bath === 'own' || (l.rooms[0] && l.rooms[0].cr === 'own');
    var inc = [[own, 'shower', 'Own CR'], [l.amenities.indexOf('aircon') >= 0, 'snowflake', 'Aircon'], [b.wifi === 'included', 'wifi-high', 'Wi-Fi'], [b.water === 'included', 'drop', 'Water'], [b.electric === 'included', 'lightning', 'Electricity'], [l.amenities.indexOf('kitchen') >= 0, 'cooking-pot', 'Kitchen']]
      .filter(function (x) { return x[0]; }).slice(0, 5);
    var cheap = F.cheaper(l).length;
    if (!inc.length && !cheap) return '';
    return '<div class="fx-price"><p><b>' + esc(H.priceText(l)) + '</b> ' + esc(t('a month')) + '</p>' +
      (inc.length ? '<p class="fx-inc-t">' + esc(t('The price already includes')) + '</p><ul class="fx-inc">' + inc.map(function (x) { return '<li>' + H.duo(x[1]) + '<span>' + esc(t(x[2])) + '</span></li>'; }).join('') + '</ul>' : '') +
      (cheap ? '<button type="button" class="fx-link" data-fx-cheaper>' + H.duo('coins') + '<span>' + esc(t('Too high for you? See cheaper rooms nearby')) + '</span></button>' : '') + '</div>';
  };
  var ASK = { room: ['door', 'The room, from the door'], cr: ['toilet', 'The CR'], bed: ['bed', 'The bed'], kitchen: ['cooking-pot', 'The kitchen'], outside: ['house', 'The outside and the gate'] };
  // Fewer than five photos: which ones are missing, each with an Ask button.
  F.askBox = function (l) {
    if (!on('twoPhotos') || l.sample || l.photos.length >= 5) return '';
    var miss = ECS.PHOTO_PARTS.filter(function (k) { return (l.photoParts || []).indexOf(k) < 0; });
    if (!miss.length) return '';
    return '<section class="fx-ask"><h2>' + esc(t(l.photos.length === 1 ? '1 photo so far' : '{n} photos so far', { n: l.photos.length })) + '</h2><p>' + esc(t('Ask for what you want to see. Always visit before you pay.')) + '</p><ul>' +
      miss.map(function (k) { return '<li>' + H.duo(ASK[k][0]) + '<span>' + esc(t(ASK[k][1])) + '</span><button type="button" class="fx-btn fx-sm" data-fx-ask="' + k + '" aria-label="' + esc(t('Ask for a photo: {what}', { what: t(ASK[k][1]) })) + '"><span>' + esc(t('Ask')) + '</span></button></li>'; }).join('') + '</ul></section>';
  };
  F.bindRoom = function (host, l) {
    var id = l.dbId || l.id, here = '/room/' + l.id;
    var tells = function () { return host.querySelectorAll('[data-fx-tell]'); }, waiting = false;
    function paint() {
      tells().forEach(function (b) { b.classList.toggle('is-on', waiting); b.innerHTML = H.duo(waiting ? 'check-circle' : 'bell') + '<span>' + esc(waiting ? t('We will tell you') : t('Tell me when it\'s free')) + '</span>'; b.setAttribute('aria-pressed', String(waiting)); });
      var p = $('[data-fx-fullp]', host); if (p && waiting) p.textContent = t('We will email you once, when a room is free. Tap the button again to stop.');
      else if (p && tells().length) p.textContent = t('Every room here is taken. We can tell you when one is free again.');
    }
    if (tells().length && ECS.user) ECS.myAlerts().then(function (ids) { waiting = ids.indexOf(id) >= 0; paint(); }).catch(function () {});
    function tell() {
      F.withUser({ title: t('Sign in so we can tell you'), line: t('We email you once, when a room here is free.'), next: here + '?tell=1' }, function () {
        ECS.alertMe(id, !waiting).then(function (yes) { waiting = yes; paint(); H.toast(yes ? t('We will email you when a room is free.') : t('OK, we will not email you.')); }).catch(function (x) { H.toast(x.message); });
      });
    }
    var asked = {};
    function markAsked(k) { asked[k] = true; var b = $('[data-fx-ask="' + k + '"]', host); if (b) b.outerHTML = '<span class="fx-tag">' + H.icon('check') + esc(t('Asked')) + '</span>'; }
    if ($('.fx-ask', host) && ECS.user) ECS.myPhotoAsks(id).then(function (ks) { ks.forEach(markAsked); }).catch(function () {});
    host.addEventListener('click', F._room = function (e) {
      if (e.target.closest('[data-fx-tell]')) { tell(); return; }
      if (e.target.closest('[data-fx-cheaper]')) { F.showCheaper(l); return; }
      var a = e.target.closest('[data-fx-ask]');
      if (a) F.withUser({ title: t('Sign in to ask for a photo'), line: t('The Keeper sees how many renters asked, not who.'), next: here }, function () {
        var k = a.getAttribute('data-fx-ask');
        ECS.askPhoto(id, k).then(function () { markAsked(k); H.toast(t('Asked. The Keeper sees it on their home page.')); }).catch(function (x) { H.toast(x.message); });
      });
    });
    // Back from Google after "Tell me when it's free": finish what they asked for.
    if (/[?&]tell=1/.test(location.search) && ECS.user && tells().length) { history.replaceState(history.state, '', here); ECS.alertMe(id, true).then(function () { waiting = true; paint(); H.toast(t('We will email you when a room is free.')); }).catch(function (x) { H.toast(x.message); }); }
  };
  F.leaveRoom = function (host) { if (F._room) host.removeEventListener('click', F._room); F._room = null; };

  /* ================= Room taken (Keeper) ================= */
  function kind(type) { return type === 'Bedspace' ? 'bed' : type === 'Studio' ? 'unit' : 'room'; }
  var TAKEN = { bed: 'Bed taken', room: 'Room taken', unit: 'Unit taken' };
  function seen(l) { var o = []; (l.rooms || []).forEach(function (r) { if (r.count > 0) o.push(t(r.count === 1 ? '1 ' + kind(r.type) : '{n} ' + kind(r.type) + 's', { n: r.count })); }); return o.length ? t('Renters now see {what} free.', { what: o.join(', ') }) : ''; }
  F.placeFull = function (l) { return (l.status === 'live' || l.status === 'paused') && (l.rooms || []).length > 0 && !ECS.roomsFree(l.rooms); };
  // One place's rooms: how many are free, one button to take one, the exact number behind a link.
  F.takeCard = function (l, r, i, open) {
    var k = l.id + '|' + i, n = r.count || 0, u = kind(r.type);
    return '<section class="fx-kind' + (n ? '' : ' is-zero') + '" data-kind="' + esc(k) + '"><div class="fx-kind-h"><div><h3>' + esc(t(r.type)) + '</h3><p>' + esc(t('{p} a month', { p: H.peso(r.price) })) + '</p></div>' +
      (n ? '<p class="fx-num"><b>' + n + '</b><span>' + esc(t('free')) + '</span></p>' : '<span class="fx-tag">' + H.icon('check') + esc(t('Taken')) + '</span>') + '</div>' +
      (open ? '<div class="fx-step"><button type="button" data-by="-1" aria-label="' + esc(t('{room}: one fewer free', { room: t(r.type) })) + '"' + (n ? '' : ' disabled') + '>' + H.duo('minus') + '</button><output aria-live="polite">' + n + '</output><button type="button" data-by="1" aria-label="' + esc(t('{room}: one more free', { room: t(r.type) })) + '">' + H.duo('plus') + '</button></div><button type="button" class="fx-link" data-num="">' + esc(t('Done')) + '</button>'
        : n ? btn('data-take', t(TAKEN[u]), 'fx-main fx-big', 'key') + '<button type="button" class="fx-link" data-num="' + esc(k) + '">' + esc(t('Change the number')) + '</button>'
        : '<button type="button" class="fx-link" data-by="1">' + H.duo('door-open') + '<span>' + esc(t('It is free again')) + '</span></button>') + '</section>';
  };
  // The whole screen. s = { ls (the Keeper's places), open (which number is open), full (the place just filled), again (place) }
  F.takenScreen = function (s) {
    var place = function (id) { return s.ls.filter(function (l) { return l.id === id; })[0]; }, l;
    if ((l = place(s.full))) return '<div class="fx-done"><div class="fx-kapi" aria-hidden="true">' + (window.Kapi3 ? Kapi3.img('keys', '', true) : '') + '</div><h2 tabindex="-1">' + esc(t('Your place is full')) + '</h2>' +
      '<p>' + esc(t('Congratulations! We took {name} off search.', { name: l.name || t('your place') })) + '</p><ul>' +
      '<li>' + H.duo('moon') + '<span>' + esc(t('No new renters can write while you are full.')) + '</span></li><li>' + H.duo('images') + '<span>' + esc(t('Your photos, ratings and details stay saved.')) + '</span></li>' +
      (on('roomAlerts') ? '<li>' + H.duo('bell') + '<span>' + esc(t('Renters can ask to be told when a room is free, so you start with people waiting.')) + '</span></li>' : '') + '</ul>' +
      '<button type="button" class="hz-btn hz-btn-main hz-btn-lg hz-wide" data-hzhome>' + esc(t('Done')) + '</button><button type="button" class="fx-link" data-undo>' + esc(t('Undo, one is still free')) + '</button></div>';
    if ((l = place(s.again))) return '<div class="fx-again"><h2 tabindex="-1">' + esc(t('How many are free?')) + '</h2><p>' + esc(t('Same photos, same price. Nothing to fill in again.')) + '</p>' +
      l.rooms.map(function (r, i) { var n = s.counts[i]; return '<section class="fx-kind" data-ag="' + i + '"><h3>' + esc(t(r.type)) + '</h3><div class="fx-step"><button type="button" data-agby="-1" aria-label="' + esc(t('{room}: one fewer free', { room: t(r.type) })) + '"' + (n ? '' : ' disabled') + '>' + H.duo('minus') + '</button><output aria-live="polite">' + n + '</output><button type="button" data-agby="1" aria-label="' + esc(t('{room}: one more free', { room: t(r.type) })) + '">' + H.duo('plus') + '</button></div></section>'; }).join('') +
      '<button type="button" class="hz-btn hz-btn-main hz-btn-lg hz-wide" data-show' + (s.counts.some(Boolean) ? '' : ' disabled') + '>' + esc(t('Show my place again')) + '</button></div>';
    var list = s.ls.filter(function (x) { return x.status === 'live' || x.status === 'paused'; }), later = s.ls.filter(function (x) { return x.status === 'review' || x.status === 'changes'; });
    if (!list.length) return '<p class="hz-none"><span><b>' + esc(t('Nothing to change yet.')) + '</b> ' + esc(t('Free beds and rooms show here once a place is live.')) + '</span></p>';
    return '<p class="hz-note">' + esc(ECS.freeCounts() ? t('When someone moves in, tap the button. Renters see it right away.') : t('For now each change sends the place to our team to check again, up to 1 day.')) + '</p>' +
      list.map(function (x) {
        return '<section class="hz-place" aria-labelledby="fxp-' + esc(x.id) + '"><div class="hz-place-h"><span class="hz-pic">' + roomPic(x.photos && x.photos[0] && x.photos[0].url) + '</span><div><h2 id="fxp-' + esc(x.id) + '">' + esc(x.name || t('Untitled listing')) + '</h2><small>' + esc([F.placeFull(x) ? t('Full, off search') : t(x.status === 'paused' ? 'Paused, not on search' : 'On search'), x.area].filter(Boolean).join(' · ')) + '</small></div></div>' +
          (x.rooms || []).map(function (r, i) { return F.takeCard(x, r, i, s.open === x.id + '|' + i); }).join('') + '</section>';
      }).join('') + later.map(function (x) { return '<p class="hz-mute">' + esc(t('{name} shows here once it is live.', { name: x.name || t('Untitled listing') })) + '</p>'; }).join('');
  };
  F.bindTaken = function (root, d, repaint) {
    var s = d.taken, place = function (id) { return d.ls.filter(function (l) { return l.id === id; })[0]; }, waits = {};
    function save(l, back, say) {
      return ECS.saveListing({ id: l.id, rooms: l.rooms.map(function (x) { return Object.assign({}, x); }) }).then(function (x) {
        if (x && x.status && x.status !== l.status) { l.status = x.status; H.toast(t('Saved. Our team checks it again before renters see it.')); s.full = ''; repaint(); return; }
        if (say) say();
      }).catch(function (x) { back(); repaint(); H.toast(x.message || t('Something went wrong. Please try again.')); });
    }
    function set(l, i, n, undo) {
      var r = l.rooms[i], was = r.count || 0; n = Math.max(0, Math.min(ECS.COUNT_MAX, n)); if (n === was) return;
      r.count = n; s.last = { id: l.id, i: i };
      var emptied = !ECS.roomsFree(l.rooms);
      if (emptied) { s.full = l.id; s.open = ''; }
      clearTimeout(waits[l.id]);
      waits[l.id] = setTimeout(function () {
        save(l, function () { r.count = was; s.full = ''; }, emptied ? null : function () {
          H.toast(t('Saved.') + ' ' + seen(l), undo ? { label: t('Undo'), fn: function () { set(l, i, r.count + 1); } } : null);
        });
      }, undo ? 0 : 450);
      repaint();
      if (emptied) { window.scrollTo(0, 0); var h = $('.fx-done h2', d.host); if (h) h.focus({ preventScroll: true }); }
    }
    root.addEventListener('click', function (e) {
      var b, k = e.target.closest('[data-kind]'), at = k && k.getAttribute('data-kind').split('|'), l = at && place(at[0]);
      if (l && e.target.closest('[data-take]')) set(l, +at[1], (l.rooms[+at[1]].count || 0) - 1, true);
      else if (l && (b = e.target.closest('[data-by]'))) set(l, +at[1], (l.rooms[+at[1]].count || 0) + Number(b.getAttribute('data-by')));
      else if ((b = e.target.closest('[data-num]'))) { s.open = b.getAttribute('data-num'); repaint(); }
      else if (e.target.closest('[data-undo]') && s.last) { var u = place(s.last.id); s.full = ''; set(u, s.last.i, (u.rooms[s.last.i].count || 0) + 1); }
      else if ((b = e.target.closest('[data-agby]'))) { var i = +b.closest('[data-ag]').getAttribute('data-ag'); s.counts[i] = Math.max(0, Math.min(ECS.COUNT_MAX, s.counts[i] + Number(b.getAttribute('data-agby')))); repaint(); }
      else if ((b = e.target.closest('[data-show]'))) {
        var a = place(s.again), old = a.rooms.map(function (r) { return r.count; }), n = d.state[a.id] ? d.state[a.id].waiting : 0; busy(b, true);
        a.rooms.forEach(function (r, i) { r.count = s.counts[i]; });
        var undo = function () { a.rooms.forEach(function (r, i) { r.count = old[i]; }); };
        ECS.saveListing({ id: a.id, rooms: a.rooms }).then(function (x) { return x && x.status === 'paused' ? ECS.setPaused(a.id, false) : x; }).then(function (x) {
          if (x && x.status) a.status = x.status;
          H.toast(a.status === 'review' ? t('Saved. Our team checks it again before renters see it.') : n === 1 ? t('On search again. We told 1 renter who was waiting.') : n ? t('On search again. We told {n} renters who were waiting.', { n: n }) : t('On search again.'));
          s.again = ''; d.goHome();
        }).catch(function (x) { undo(); busy(b, false); H.toast(x.message); });
      }
    });
  };
  // "Jessa moved in": which room or bed did they take? It comes off the free count.
  F.whichTaken = function (l, name, then) {
    var free = (l.rooms || []).map(function (r, i) { return [r, i]; }).filter(function (x) { return x[0].count > 0; });
    if (!free.length) { if (then) then(); return; }
    var dlg = dialog(t('Which one did {name} take?', { name: name }), '<p class="fx-sub">' + esc(t('We take it off your free rooms for you.')) + '</p><div class="fx-stack">' +
      free.map(function (x, k) { return btn('data-w="' + x[1] + '"', t(x[0].type), k ? '' : 'fx-first', kind(x[0].type) === 'bed' ? 'bed' : 'door'); }).join('') + btn('data-w="-1"', t('Not one of these')) + '</div>');
    dlg.el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-w]'); if (!b) return;
      var i = +b.getAttribute('data-w'); if (i < 0) { dlg.close(); return; }
      var rooms = l.rooms.map(function (r, k) { var o = Object.assign({}, r); if (k === i) o.count--; return o; });
      busy(b, true); ECS.saveListing({ id: l.id, rooms: rooms }).then(function (x) {
        l.rooms = rooms; dlg.close();
        H.toast(x && x.status === 'review' ? t('Saved. Our team checks it again before renters see it.') : ECS.roomsFree(rooms) ? t('Saved.') + ' ' + seen(l) : t('Your place is full now, so we took it off search.'));
        if (then) then();
      }).catch(function (x) { busy(b, false); H.toast(x.message); });
    });
  };

  /* What needs the Keeper, above the four jobs on their home: photos from the house, photos renters ask for, a place
   * that is full (or that we hid because nobody answered the "Still free?" emails). */
  F.homeCards = function (d) {
    return d.ls.map(function (l) {
      var x = d.state[l.id] || { waiting: 0, asks: {}, inbox: [] }, name = l.name || t('Your place'), out = '';
      if (x.inbox.length) out += '<section class="fx-card fx-leaf" data-inbox="' + esc(l.id) + '"><b>' + esc(t(x.inbox.length === 1 ? '1 new photo from the house' : '{n} new photos from the house', { n: x.inbox.length })) + '</b><p>' + esc(t('{name}. Look at them first: renters see only what you add.', { name: name })) + '</p>' +
        '<ul class="fx-shots">' + x.inbox.map(function (p) { return '<li class="has"><img src="' + esc(p.url) + '" alt=""><span>' + esc(t(F.PART[p.part].short)) + '</span></li>'; }).join('') + '</ul><div class="fx-row">' + btn('data-inbox-add', t('Add to my listing'), 'fx-main') + btn('data-inbox-no', t('Not these')) + '</div></section>';
      var asks = Object.keys(x.asks || {}).sort(function (a, b) { return x.asks[b] - x.asks[a]; });
      if (asks.length && !x.inbox.length && l.status === 'live') out += '<section class="fx-card fx-brass"><b>' + esc(t(x.asks[asks[0]] === 1 ? '1 renter wants to see {what}' : '{n} renters want to see {what}', { n: x.asks[asks[0]], what: t(F.PART[asks[0]].ask) })) + '</b><p>' + esc(t('A photo that is missing at {name}.', { name: name })) + '</p><div class="fx-row">' +
        '<a class="fx-btn fx-main" href="/host/edit/' + esc(l.id) + '?step=photos&shot=' + asks[0] + '" data-link>' + H.duo('camera') + '<span>' + esc(t('Take it now')) + '</span></a>' + btn('data-fx-link="' + esc(l.id) + '"', t('Ask someone at the house')) + '</div></section>';
      if (F.placeFull(l) || x.quiet) out += '<section class="fx-card fx-ever"><b>' + esc(x.quiet && !F.placeFull(l) ? t('We hid {name}', { name: name }) : t('{name} is full', { name: name })) + '</b><p>' + esc(x.quiet && !F.placeFull(l) ? t('You did not answer our two emails. Is a room still free?') : x.waiting === 1 ? t('1 renter wants to know when a room is free.') : x.waiting ? t('{n} renters want to know when a room is free.', { n: x.waiting }) : t('Off search. Your photos and ratings are saved.')) + '</p>' +
        '<button type="button" class="fx-btn" data-again="' + esc(l.id) + '">' + H.duo('door-open') + '<span>' + esc(t('A room is free')) + '</span></button></section>';
      return out;
    }).join('');
  };
  F.bindHome = function (root, d, reload) {
    var place = function (id) { return d.ls.filter(function (l) { return l.id === id; })[0]; };
    root.addEventListener('click', function (e) {
      var b, box = e.target.closest('[data-inbox]');
      if (box && (b = e.target.closest('[data-inbox-add],[data-inbox-no]'))) {
        var l = place(box.getAttribute('data-inbox')), items = d.state[l.id].inbox, add = b.hasAttribute('data-inbox-add'); busy(b, true);
        var room = Math.max(0, ECS.photoMax(l) - (l.photos || []).length), take = add ? items.slice(0, room) : [];
        (take.length ? ECS.saveListing({ id: l.id, photos: (l.photos || []).concat(take.map(function (p) { return { path: p.path, url: p.url, w: p.w, h: p.h, part: p.part }; })) }) : Promise.resolve())
          .then(function () { return ECS.clearInbox(take.length ? take : items, !add); })
          .then(function () { H.toast(!add ? t('Removed.') : !take.length ? t('Your plan holds {max} photos for this place.', { max: ECS.photoMax(l) }) : l.status === 'live' ? t('Added. Your place stays on search while we check them.') : t('Added.')); reload(); })
          .catch(function (x) { busy(b, false); H.toast(x.message); });
      } else if ((b = e.target.closest('[data-fx-link]'))) F.askHouse(place(b.getAttribute('data-fx-link')));
    });
  };

  /* ================= Photos ================= */
  // The five photos: icon, name on the tile, short name on a picture, "wants to see ...", what the camera says.
  F.PART = {
    room: { icon: 'door', name: 'The room, from the door', short: 'The room', ask: 'the room', say: 'Stand at the door', how: 'Fit the whole room in the picture.' },
    cr: { icon: 'toilet', name: 'The CR', short: 'The CR', ask: 'the CR', say: 'Now the CR', how: 'Turn on the light. Show the sink and the toilet.' },
    bed: { icon: 'bed', name: 'The bed', short: 'The bed', ask: 'the bed', say: 'The bed', how: 'Stand at the foot of the bed.' },
    kitchen: { icon: 'cooking-pot', name: 'The kitchen', short: 'The kitchen', ask: 'the kitchen', say: 'The kitchen', how: 'Show where renters cook and eat.' },
    outside: { icon: 'house', name: 'The outside and the gate', short: 'The outside', ask: 'the outside and the gate', say: 'Go outside', how: 'Stand across the street. Show the gate.' },
  };
  /* Is a photo good enough? Read at 320 px: how bright it is (the middle value and how much of it is near black), and how
   * sharp (the spread of the edges, after Pech-Pacheco's variance of the Laplacian). Kind on purpose: it only speaks up
   * when a renter would not make out the room. */
  F.quality = function (src) {
    return new Promise(function (resolve) {
      var url = typeof src === 'string' ? src : URL.createObjectURL(src), im = new Image();
      im.onerror = function () { if (typeof src !== 'string') URL.revokeObjectURL(url); resolve({}); };
      im.onload = function () {
        var w = im.naturalWidth, h = im.naturalHeight, s = Math.min(1, 320 / Math.max(w, h)), cw = Math.max(8, Math.round(w * s)), ch = Math.max(8, Math.round(h * s));
        var c = document.createElement('canvas'); c.width = cw; c.height = ch; var g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, cw, ch);
        if (typeof src !== 'string') URL.revokeObjectURL(url);
        var px; try { px = g.getImageData(0, 0, cw, ch).data; } catch (e) { resolve({}); return; }
        var Y = new Float32Array(cw * ch), hist = new Uint32Array(256), i, x, y;
        for (i = 0; i < Y.length; i++) { Y[i] = .299 * px[i * 4] + .587 * px[i * 4 + 1] + .114 * px[i * 4 + 2]; hist[Y[i] | 0]++; }
        var mid = 0, run = 0; while (run < Y.length / 2) run += hist[mid++];
        var black = 0; for (i = 0; i < 30; i++) black += hist[i];
        var sum = 0, sq = 0, n = 0;
        for (y = 1; y < ch - 1; y++) for (x = 1; x < cw - 1; x++) { i = y * cw + x; var v = Y[i - 1] + Y[i + 1] + Y[i - cw] + Y[i + cw] - 4 * Y[i]; sum += v; sq += v * v; n++; }
        var edge = sq / n - Math.pow(sum / n, 2);
        resolve({ mid: mid, black: black / Y.length, edge: edge, dark: mid < 42 || black / Y.length > .62, blur: mid >= 42 && edge < 28, small: Math.max(w, h) < 640 });
      };
      im.src = url;
    });
  };
  F.trouble = function (q) { return q.dark ? t('Too dark. Renters will not see much.') : q.blur ? t('A bit blurry. Hold the phone still.') : q.small ? t('This photo is small, so it will look blurry.') : ''; };

  /* The guided camera. o: { parts: [...], add: function (part, blob) -> Promise, done: function () }. On a phone it opens
   * the back camera with what to shoot written above it; with no camera (a computer, or permission refused) each shot asks for a file. */
  F.camera = function (o) {
    var parts = o.parts.slice(), at = 0, stream = null, shot = null, shotUrl = '', opener = document.activeElement, dead = false, sent = 0;
    var el = document.createElement('div'); el.className = 'fx-cam'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', t('Camera')); el.setAttribute('data-clarity-mask', 'true');
    document.body.appendChild(el); H.lockScroll(true);
    var phone = window.matchMedia('(pointer: coarse)').matches || o.live;
    function stop() { if (stream) stream.getTracks().forEach(function (x) { x.stop(); }); stream = null; }
    function close() {
      if (dead) return; dead = true; stop(); document.removeEventListener('keydown', key); H.lockScroll(false); if (shotUrl) URL.revokeObjectURL(shotUrl); el.remove();
      if (opener && opener.focus && document.body.contains(opener)) opener.focus({ preventScroll: true });
      if (o.done) o.done(sent, at >= parts.length);
    }
    function key(e) { if (e.key === 'Escape') { e.preventDefault(); close(); } else if (e.key === 'Tab') H.trap(e, el); }
    document.addEventListener('keydown', key);
    function start() {
      if (!phone || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return Promise.resolve(null);
      return stream ? Promise.resolve(stream) : navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false }).then(function (s) { if (dead) { s.getTracks().forEach(function (x) { x.stop(); }); return null; } stream = s; return s; }).catch(function () { phone = false; return null; });
    }
    function frame(mid, foot) {
      var p = F.PART[parts[at]];
      el.innerHTML = '<div class="fx-cam-top"><div><b tabindex="-1">' + esc(t(p.say)) + '</b><span>' + esc(t(p.how)) + '</span></div><button type="button" data-x aria-label="' + esc(t('Close')) + '">' + H.icon('x') + '</button></div>' + mid + '<div class="fx-cam-foot">' + foot + '</div>';
    }
    function live() {
      if (shotUrl) URL.revokeObjectURL(shotUrl); shotUrl = ''; shot = null;
      start().then(function (s) {
        if (dead) return;
        if (s) {
          frame('<div class="fx-cam-v is-live"><video playsinline muted autoplay></video></div>', (parts.length > 1 ? '<p class="fx-cam-n">' + esc(t('{i} of {n}', { i: at + 1, n: parts.length })) + '</p>' : '') + '<button type="button" class="fx-shutter" data-snap aria-label="' + esc(t('Take the photo')) + '"></button>');
          var v = $('video', el); v.srcObject = s; v.play().catch(function () {});
        } else frame('<label class="fx-cam-v fx-cam-pick">' + H.duo(F.PART[parts[at]].icon) + '<span>' + esc(t('Choose the photo')) + '</span><input type="file" class="vh" accept="image/*"' + (window.matchMedia('(pointer: coarse)').matches ? ' capture="environment"' : '') + '></label>', '<p class="fx-cam-n">' + esc(t('{i} of {n}', { i: at + 1, n: parts.length })) + '</p>');
        var f = $('b', el); if (f) f.focus({ preventScroll: true });
      });
    }
    function look(blob) {
      shot = blob; shotUrl = URL.createObjectURL(blob);
      frame('<div class="fx-cam-v"><img src="' + shotUrl + '" alt="' + esc(t('The photo you took')) + '"></div>', '<p class="fx-cam-q" role="status">' + esc(t('Checking the light')) + '</p>');
      F.quality(blob).then(function (q) {
        if (dead || shot !== blob) return;
        var bad = F.trouble(q);
        $('.fx-cam-foot', el).innerHTML = '<p class="fx-cam-q' + (bad ? ' is-bad' : '') + '" role="status">' + H.duo(bad ? (q.dark ? 'moon' : 'warning-circle') : 'check-circle') + '<span>' + esc(bad || t('Clear and bright')) + '</span></p>' +
          (bad ? btn('data-redo', q.dark ? t('Turn on the light, take it again') : t('Take it again'), 'fx-cream') + btn('data-use', t('Use it anyway'), 'fx-clear') : btn('data-use', t('Use this photo'), 'fx-cream') + btn('data-redo', t('Take it again'), 'fx-clear')) + '<p class="fx-err" role="alert" hidden></p>';
        $('.fx-btn', el).focus({ preventScroll: true });
      });
    }
    el.addEventListener('change', function (e) { if (e.target.files && e.target.files[0]) look(e.target.files[0]); });
    el.addEventListener('click', function (e) {
      if (e.target.closest('[data-x]')) close();
      else if (e.target.closest('[data-snap]')) {
        var v = $('video', el), c = document.createElement('canvas'); if (!v.videoWidth) return;
        c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0); if (navigator.vibrate) navigator.vibrate(15);
        c.toBlob(function (b) { if (b) look(b); }, 'image/jpeg', .9);
      } else if (e.target.closest('[data-redo]')) live();
      else if (e.target.closest('[data-use]')) {
        var b = e.target.closest('[data-use]'); el.querySelectorAll('.fx-cam-foot button').forEach(function (x) { x.disabled = true; }); b.classList.add('is-busy');
        o.add(parts[at], shot).then(function () { sent++; at++; if (at < parts.length) live(); else close(); })
          .catch(function (x) { el.querySelectorAll('.fx-cam-foot button').forEach(function (y) { y.disabled = false; }); b.classList.remove('is-busy'); var m = $('.fx-err', el); m.textContent = x.message; m.hidden = false; });
      }
    });
    live();
  };

  // The tiles of the photo step: what is still missing. The first two are needed to go live.
  F.shotTiles = function (photos) {
    var miss = ECS.photosMissing(photos); if (!miss.length || (photos || []).length >= 5) return '';
    return '<ul class="fx-shots">' + miss.map(function (k) { var need = (k === 'room' || k === 'cr') && (photos || []).length < 5;
      return '<li><button type="button" class="' + (need ? 'need' : '') + '" data-shot="' + k + '">' + H.duo(F.PART[k].icon) + '<b>' + esc(t(F.PART[k].name)) + '</b><small>' + esc(t(need ? 'Needed' : 'When you can')) + '</small></button></li>'; }).join('') + '</ul>';
  };

  /* "Not at the house? Ask someone there": the Keeper sends a link from their own phone. */
  F.askHouse = function (l) {
    var n = ECS.photosMissing(l.photos).length || 1, name = l.name || t('my place');
    var words = function (url) { return t(n === 1 ? 'Hi! Can you take 1 photo of {name} for me? It takes a minute.' : 'Hi! Can you take {n} photos of {name} for me? It takes 2 minutes.', { n: n, name: name }) + (url ? '\n' + url : ''); };
    var dlg = dialog(t('Who is at the house?'), '<p class="fx-sub">' + esc(t('A caretaker, a relative or a tenant can take the photos. They do not need an account.')) + '</p><div class="fx-quote"><small>' + esc(t('They get this message')) + '</small><p>' + esc(words('')) + '</p></div>' +
      '<div class="fx-stack"><a class="fx-btn fx-main fx-first" data-sms href="#" aria-disabled="true">' + H.duo('chat-circle-text') + '<span>' + esc(t('Send it by text')) + '</span></a>' + btn('data-copylink disabled', t('Copy the link'), '', 'copy') + '</div><p class="fx-err" role="alert" hidden></p><p class="fx-fine">' + esc(t('The link works for 3 days. You see the photos before renters do.')) + '</p>');
    ECS.photoLink(l.id).then(function (key) {
      var url = location.origin + '/photos/' + key, a = $('[data-sms]', dlg.el), c = $('[data-copylink]', dlg.el);
      a.href = 'sms:?&body=' + encodeURIComponent(words(url)); a.removeAttribute('aria-disabled'); c.disabled = false;
      c.addEventListener('click', function () { (H.copy ? H.copy(words(url)) : navigator.clipboard.writeText(words(url))).then(function () { H.toast(t('Copied. Paste it in Messenger or a text.')); }); });
    }).catch(function (x) { var m = $('.fx-err', dlg.el); m.textContent = x.message; m.hidden = false; });
  };

  /* ================= Two pages with no account ================= */
  function shell(host, inner, mid) { host.innerHTML = (window.HostView ? HostView.demoBar() : '') + '<div class="fx-page"><div class="fx-page-in' + (mid ? ' is-mid' : '') + '">' + inner + '</div></div>'; }
  function goneHtml() { return '<h1>' + esc(t('This link is no longer working')) + '</h1><p>' + esc(t('It may be too old, or the place was taken down.')) + '</p><a class="fx-btn" href="/" data-link><span>' + esc(t('Go to ECStay')) + '</span></a>'; }

  // /still-free/<key>, from the email. The email's button only opens the page; the tap here is the answer.
  F.stillFreePage = function (host, key) {
    var want = new URLSearchParams(location.search).get('a');
    shell(host, '<p class="fx-load"><span class="spin"></span></p>');
    ECS.stillFree(key).then(function (p) {
      if (!p) { shell(host, goneHtml()); return; }
      var free = p.rooms.filter(function (r) { return r.count > 0; }).map(function (r) { return t(r.count === 1 ? '1 ' + kind(r.type) : '{n} ' + kind(r.type) + 's', { n: r.count }); }).join(', ');
      var hid = p.state === 'hidden', yes = btn('data-ans="yes"', hid ? t('Yes, show it again') : t('Yes, still free'), want === 'full' ? '' : 'fx-main'), full = btn('data-ans="full"', t('It is full now'), want === 'full' ? 'fx-main' : '');
      shell(host, (p.photo ? '<span class="fx-hero">' + roomPic(p.photo) + '</span>' : '') + (p.state === 'full' ? '<h1>' + esc(t('{name} is full', { name: p.name })) + '</h1><p>' + esc(t('It is off search. When a room is free, open your Keeper home and tap "A room is free".')) + '</p><a class="fx-btn fx-main" href="/host" data-link><span>' + esc(t('Go to Keeper home')) + '</span></a>'
        : '<h1>' + esc(t('Is your room still free?')) + '</h1><p>' + esc(hid ? t('We hid {name} because we did not hear from you.', { name: p.name }) : t('Renters see {what} free at {name}.', { what: free, name: p.name })) + '</p><div class="fx-stack">' + (want === 'full' ? full + yes : yes + full) + '</div><p class="fx-err" role="alert" hidden></p><p class="fx-fine">' + esc(t('You do not need to sign in.')) + '</p>'));
      host.querySelectorAll('[data-ans]').forEach(function (b) { b.addEventListener('click', function () {
        busy(b, true); ECS.stillFreeAnswer(key, b.getAttribute('data-ans')).then(function (a) {
          shell(host, '<span class="fx-okc">' + H.duo('check-circle') + '</span><h1 tabindex="-1">' + esc(t('Thank you!')) + '</h1><p>' + esc(a === 'full' ? t('We took {name} off search. No new renters can write while you are full.', { name: p.name }) : t('Renters can find {name}. We will ask again in 2 weeks.', { name: p.name })) + '</p><a class="fx-btn" href="/host" data-link><span>' + esc(t('Go to Keeper home')) + '</span></a>');
          var h = $('h1', host); if (h) h.focus();
        }).catch(function (x) { busy(b, false); var m = $('.fx-err', host); m.textContent = x.message; m.hidden = false; });
      }); });
    }).catch(function (x) { shell(host, '<p>' + esc(x.message) + '</p>'); });
  };

  // /photos/<key>: someone at the house, from the Keeper's text.
  F.photoPage = function (host, key) {
    shell(host, '<p class="fx-load"><span class="spin"></span></p>');
    ECS.linkInfo(key).then(function (p) {
      if (!p) { shell(host, goneHtml()); return; }
      var thanks = function () { shell(host, '<div class="fx-kapi" aria-hidden="true">' + (window.Kapi3 ? Kapi3.img('wave', '', true) : '') + '</div><h1 tabindex="-1">' + esc(t('Thank you!')) + '</h1><p>' + esc(p.keeper ? t('{name} has the photos now. You can close this page.', { name: p.keeper }) : t('The Keeper has the photos now. You can close this page.')) + '</p>', true); var h = $('h1', host); if (h) h.focus(); };
      if (!p.missing.length) { thanks(); return; }
      shell(host, '<h1>' + esc(t('Photos of {name}', { name: p.name || t('the house') })) + '</h1><p>' + esc(p.keeper ? t('{name} asked you for these. No account needed.', { name: p.keeper }) : t('The Keeper asked you for these. No account needed.')) + '</p><ul class="fx-todo">' +
        p.missing.map(function (k) { return '<li>' + H.duo(F.PART[k].icon) + '<span>' + esc(t(F.PART[k].name)) + '</span></li>'; }).join('') + '</ul>' + btn('data-start', t('Start'), 'fx-main fx-big', 'camera') + '<p class="fx-fine">' + esc(t('Photos only of the place, please, with no people in them.')) + '</p>');
      $('[data-start]', host).addEventListener('click', function () {
        F.camera({ parts: p.missing, add: function (part, blob) { return ECS.linkSend(key, part, blob); }, done: function (n, all) { if (all) thanks(); else if (n) F.photoPage(host, key); } });
      });
    }).catch(function (x) { shell(host, '<p>' + esc(x.message) + '</p>'); });
  };
})();
