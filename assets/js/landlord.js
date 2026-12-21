/* ECStay — the Keeper pop-up: "Do you have a room or bedspace for rent?"
 *
 * Carl, 16 Dec 2026: "highlight the capybara doing something and holds images of rooms or showing examples of it ...
 * we need to have leads in pop up too ... good design and good decision why it's there". Kapi's moves follow the
 * unicorn on assistantly.com (Carl's reference the same day): he rises in, bobs, shows the rooms one after another,
 * hops and talks when tapped, peeks over the form and rises as it fills in, and waves with confetti once it is sent.
 *
 * WHY it pops up: ECStay needs rooms before it opens, and Keepers are few among its visitors; they rarely go looking
 * for "List your place". One question sorts the visitor. A renter is let go in one tap and not asked again for 90
 * days; a Keeper leaves a name and a number right here, lighter than the listing form (which needs an account).
 * WHEN: a first visit, after 15 seconds on a renter page; never while someone types, never on the Keeper side,
 * sign-in or messages, never for Keepers or admins; 14 days' rest after closing it, never again after sending.
 * WHERE the lead goes: contact_messages (topic 'partner', the mobile number): the team gets the email the contact
 * form already sends, and the admin desk lists it with a Call button. No database change. With accounts off the
 * details go to Messenger instead (it never pretends to send).
 *
 * Kapi's pictures: /assets/kapi/hold.webp (the photo window is cut out, so a real room photo sits behind his print),
 * peek.webp, wave.webp. Example rooms: photos of the sample listings, at their prices, labelled "Example rooms".
 */
(function () {
  var L = (window.Landlord = {});
  var C = window.HAVN_CONFIG || {};
  var PHONE = String(C.phone || '').trim();
  var ASK_KEY = 'havn-landlord-ask', SENT_KEY = 'havn-landlord-sent';
  var ASK_DELAY = 15000;                   // first visit: ask after 15 seconds
  var REST_CLOSED = 14, REST_RENTER = 90;  // days before asking again (closed / "I'm looking for a room")
  var KAPI = '/assets/kapi/';
  // The print's photo window and its bottom border, in % of hold.webp (scratchpad popup/kapi3d/process.py)
  var WIN = [21.091, 49.901, 58.182, 27.723], CAP = [17, 77.822, 66, 4.554];
  // One example of each kind of room (sample listings' photos and prices)
  var ROOMS = [['Bedspace', 3200, 'r-191b644f'], ['Shared room', 4200, 'r-8f9ec210'], ['Private room', 6800, 'r-76fbd04a'], ['Studio', 10500, 'r-69add83d']];
  // What Kapi says when he is tapped (every line is something the site does today)
  var LINES = ['Psst… listing one place is free.', 'Students look for rooms by school here.', 'Renters message you. You answer from your phone.', 'Your rooms could be in my paws next!'];
  var RM = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var el = null, opener = null, timer = 0, show = 0, line = 0, sayT = 0, ex = 0, sending = false;

  function $(s, r) { return (r || document).querySelector(s); }
  function esc(s) { return H.esc(s); }
  function telHref() {
    var d = PHONE.replace(/[^\d+]/g, '');
    return d.charAt(0) === '0' ? '+63' + d.slice(1) : d;
  }
  // A Philippine mobile number (09..., +639..., 639..., 9...) as 09XXXXXXXXX, or '' (the database takes only that form)
  function cleanMobile(v) {
    var d = String(v).replace(/[^\d]/g, '');
    if (/^639\d{9}$/.test(d)) d = '0' + d.slice(2);
    if (/^9\d{9}$/.test(d)) d = '0' + d;
    return /^09\d{9}$/.test(d) ? d : '';
  }
  function showPhone(d) { return /^09\d{9}$/.test(d) ? d.slice(0, 4) + ' ' + d.slice(4, 7) + ' ' + d.slice(7) : d; }
  function photo(id) { return H.photo(id, 640); }

  /* ---------------- When to ask ---------------- */
  // Someone signed in who already has a listing (a Keeper), or an admin, never gets the pop-up.
  var keeper = false, keeperFor = '';
  function checkKeeper() {
    var E = window.ECS, u = E && E.user;
    if (!u) { keeper = false; keeperFor = ''; return; }
    if (u.role === 'admin' || H.store.get('ecs-keeper', false)) { keeper = true; close(0, true); return; }
    if (keeperFor === u.id || !E.myListings) return;
    keeperFor = u.id;
    E.myListings().then(function (ls) {
      if (E.user && E.user.id === u.id && ls && ls.length) { keeper = true; close(0, true); }
    }).catch(function () {});
  }
  document.addEventListener('ecs:auth', checkKeeper);
  function due() {
    if (keeper || H.store.get(SENT_KEY, false) || H.store.get('ecs-keeper', false)) return false;
    return Date.now() > H.store.get(ASK_KEY, 0);
  }
  // Never on the Keeper side, sign-in or messages: those people are busy, or already Keepers.
  function onKeeperSide() { return /^\/(host|list|signin|messages)(\/|$)/.test(location.pathname); }
  function rest(days) { H.store.set(ASK_KEY, Date.now() + days * 864e5); }
  function canShow() {
    if (onKeeperSide() || document.querySelector('.dlg-wrap, .viewer, dialog[open]')) return false;
    if (window.Featured && Featured.busy && Featured.busy()) return false;   // a Featured pop-up (tour, Compare) is open
    var a = document.activeElement;
    return !(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)); // never interrupt someone typing
  }

  /* ---------------- The pop-up ---------------- */
  function print(cls, r) {
    return '<span class="ka-pr ' + cls + '"><img src="' + esc(photo(r[2])) + '" alt="" decoding="async"></span>';
  }
  function capHtml(r) { return '<b>' + esc(t(r[0])) + '</b><span>' + esc(H.peso(r[1])) + ' ' + esc(t('/ month')) + '</span>'; }
  function stageHtml() {
    var pos = function (b) { return 'left:' + b[0] + '%;top:' + b[1] + '%;width:' + b[2] + '%;height:' + b[3] + '%'; };
    return '<div class="ka-stage" aria-hidden="true">' +
        '<span class="ka-glow"></span>' +
        print('ka-pr1', ROOMS[1]) + print('ka-pr2', ROOMS[3]) +
        // Kapi holding the print: the photo sits BEHIND his picture, framed by the window cut out of it
        '<span class="ka-k ka-hold"><span class="ka-bob"><span class="ka-hop" data-ka-poke>' +
          '<span class="ka-win" style="' + pos(WIN) + '"><img class="ka-ph" src="' + esc(photo(ROOMS[0][2])) + '" alt="" decoding="async"></span>' +
          '<img class="ka-img" src="' + KAPI + 'hold.webp" width="479" height="880" alt="" decoding="async">' +
          '<span class="ka-cap" style="' + pos(CAP) + '">' + capHtml(ROOMS[0]) + '</span>' +
        '</span></span><span class="ka-floor"></span></span>' +
        '<span class="ka-k ka-peek"><span class="ka-up"><span class="ka-hop" data-ka-poke><img class="ka-img" src="' + KAPI + 'peek.webp" width="419" height="480" alt="" decoding="async"></span></span></span>' +
        '<span class="ka-k ka-wave"><span class="ka-bob"><span class="ka-hop" data-ka-poke><img class="ka-img" src="' + KAPI + 'wave.webp" width="408" height="720" alt="" decoding="async"></span></span><span class="ka-floor"></span></span>' +
        '<span class="ka-say"></span>' +
        '<span class="ka-ex">' + esc(t('Example rooms')) + '</span>' +
        '<span class="ka-cf"></span>' +
      '</div>';
  }
  function askHtml() {
    return '<h2 id="ka-t" class="ka-bub" tabindex="-1">' + esc(t('Hi po! Do you have a room or bedspace for rent?')) + '</h2>' +
      '<p class="ka-lead">' + esc(t('I show rooms like these to students and workers looking near you. Free to list, and we help you set it up.')) + '</p>' +
      '<div class="ka-btns">' +
        '<button type="button" class="xb xb-wide ka-yes" data-ka-yes><span>' + esc(t('Yes, I have rooms')) + '</span>' + H.icon('arrow-right', 'go') + '</button>' +
        '<button type="button" class="ka-no" data-ka-close="' + REST_RENTER + '">' + esc(t('No, I\'m looking for a room')) + '</button>' +
      '</div>' +
      (PHONE ? '<p class="ka-call">' + esc(t('Prefer to talk?')) + ' <a href="tel:' + esc(telHref()) + '">' + H.icon('phone') + '<span>' + esc(t('Call or text {phone}', { phone: PHONE })) + '</span></a></p>' : '');
  }
  function field(id, label, input) {
    return '<div class="ka-f"><label for="' + id + '">' + esc(label) + '</label>' + input + '<p class="ka-fe" id="' + id + '-err" hidden></p></div>';
  }
  function formHtml(p) {
    p = p || {};
    var on = !!(window.ECS && ECS.enabled());
    return '<h2 id="ka-t" class="ka-bub" tabindex="-1">' + esc(t('Great! Where can we reach you?')) + '</h2>' +
      '<form class="ka-form" novalidate>' +
        field('ka-name', t('Your name'), '<input id="ka-name" type="text" autocomplete="name" maxlength="80" required aria-describedby="ka-name-err" value="' + esc(p.name || '') + '">') +
        field('ka-mobile', t('Mobile number'), '<input id="ka-mobile" type="tel" inputmode="tel" autocomplete="tel" maxlength="20" placeholder="0917 123 4567" required aria-describedby="ka-mobile-err" value="' + esc(p.mobile ? showPhone(p.mobile) : '') + '">') +
        field('ka-where', t('Where is your place?'), '<input id="ka-where" type="text" maxlength="140" placeholder="' + esc(t('e.g. Bajada, near AdDU')) + '" required aria-describedby="ka-where-err">') +
        '<fieldset class="ka-f ka-types"><legend>' + esc(t('What do you rent out?')) + ' <small>' + esc(t('optional')) + '</small></legend><div class="ka-chips">' +
          HAVN_ROOM_TYPES.map(function (x) { return '<label class="ka-chip"><input type="checkbox" name="types" value="' + esc(x) + '"><span>' + esc(t(x)) + '</span></label>'; }).join('') +
        '</div></fieldset>' +
        '<input type="checkbox" name="botcheck" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true">' +
        '<p class="ka-err" role="alert" hidden></p>' +
        '<button type="submit" class="xb xb-wide ka-send">' + (on ? '<span>' + esc(t('Send')) + '</span>' + H.icon('arrow-right', 'go') : H.icon('message') + '<span>' + esc(t('Send on Messenger')) + '</span>') + '</button>' +
        '<p class="ka-fine">' + esc(t('We only use your details to contact you about listing your place.')) + '</p>' +
        '<button type="button" class="ka-no ka-back" data-ka-back>' + esc(t('Back')) + '</button>' +
      '</form>';
  }
  function doneHtml(v) {
    return '<h2 id="ka-t" class="ka-bub" tabindex="-1">' + esc(t('Thanks, {name}!', { name: v.name.split(/\s+/)[0] })) + '</h2>' +
      '<p class="ka-lead">' + esc(t('We got your details. We\'ll get in touch soon at {phone}.', { phone: showPhone(v.mobile).replace(/ /g, '\u00a0') })) + '</p>' +
      '<div class="ka-btns">' +
        '<button type="button" class="xb xb-wide" data-ka-close="0">' + esc(t('Done')) + '</button>' +
        '<a class="ka-no ka-self" href="/list" data-ka-list>' + esc(t('Can\'t wait? List it yourself now')) + '</a>' +
      '</div>';
  }

  function step(name, html, focus) {
    if (!el) return;
    el.setAttribute('data-step', name);
    var said = $('.ka-say', el); if (said) said.classList.remove('on');
    var body = $('.ka-body', el);
    body.innerHTML = html;
    body.classList.remove('ka-in'); body.getBoundingClientRect(); body.classList.add('ka-in');
    var f = focus ? $(focus, el) : $('#ka-t', el);
    if (f) f.focus({ preventScroll: true });
    body.scrollTop = 0;
  }

  function open(first) {
    if (el) return;
    clearTimeout(timer);
    opener = document.activeElement;
    el = document.createElement('div');
    el.className = 'ka';
    el.setAttribute('data-step', 'ask');
    el.setAttribute('data-clarity-mask', 'true'); // the Keeper's name and number: hidden in Clarity replays
    el.innerHTML =
      '<div class="ka-backdrop" data-ka-close="' + REST_CLOSED + '"></div>' +
      '<div class="ka-card" role="dialog" aria-modal="true" aria-labelledby="ka-t" tabindex="-1">' +
        '<button type="button" class="ka-x" data-ka-close="' + REST_CLOSED + '" aria-label="' + esc(t('Close')) + '">' + H.icon('x') + '</button>' +
        stageHtml() + '<div class="ka-body"></div>' +
      '</div>';
    document.body.appendChild(el);
    H.lockScroll(true);
    document.addEventListener('keydown', onKey);
    el.getBoundingClientRect(); // start from the closed state so the entrance plays
    if (first === 'form') toForm(); else step('ask', askHtml());
    requestAnimationFrame(function () { if (el) el.classList.add('open'); });
    if (first !== 'form') $('.ka-card', el).focus({ preventScroll: true });
    startShow();
    // the other two pictures, so the next steps never wait for them
    ['peek', 'wave'].forEach(function (k) { new Image().src = KAPI + k + '.webp'; });
  }

  /* Kapi shows the example rooms one after another (every 3.2 s; a gentle fade with reduced motion) */
  function startShow() {
    clearInterval(show);
    ROOMS.forEach(function (r) { new Image().src = photo(r[2]); });
    show = setInterval(function () {
      if (!el || el.getAttribute('data-step') !== 'ask' || document.hidden) return;
      ex = (ex + 1) % ROOMS.length;
      var r = ROOMS[ex], win = $('.ka-win', el), cur = $('.ka-ph', win), cap = $('.ka-cap', el);
      var nx = document.createElement('img');
      nx.className = 'ka-ph ka-ph-in'; nx.alt = ''; nx.decoding = 'async'; nx.src = photo(r[2]);
      win.appendChild(nx);
      nx.getBoundingClientRect();           // from the right edge of the window...
      nx.classList.remove('ka-ph-in');      // ...into place, while the last room slides out to the left
      cur.classList.add('ka-ph-out');
      cap.classList.add('ka-cap-out');
      setTimeout(function () { cap.innerHTML = capHtml(r); cap.classList.remove('ka-cap-out'); }, 220);
      setTimeout(function () { if (cur.parentNode) cur.remove(); }, 650);
    }, 3200);
  }

  function say(text) {
    var s = el && $('.ka-say', el); if (!s) return;
    s.textContent = text;
    s.classList.remove('on'); s.getBoundingClientRect(); s.classList.add('on');
    clearTimeout(sayT); sayT = setTimeout(function () { s.classList.remove('on'); }, 2600);
  }
  function hop(k) {
    if (RM || !k) return;
    k.classList.remove('hopping'); k.getBoundingClientRect(); k.classList.add('hopping');
  }
  // A burst of confetti in ECStay's colours from where Kapi stands (the one celebration: a Keeper reached us)
  function confetti(n) {
    var box = el && $('.ka-cf', el); if (!box || RM) return;
    var cols = ['#1D3F35', '#B98B4E', '#E2B04B', '#33624F', '#9EBFAF', '#F2A08C'], h = '';
    for (var i = 0; i < n; i++) {
      var a = (Math.random() * 300 - 150) * Math.PI / 180, d = 90 + Math.random() * 120;
      h += '<i style="--x:' + Math.round(Math.sin(a) * d) + 'px;--y:' + Math.round(-Math.abs(Math.cos(a)) * d * .9 - 20) + 'px;--r:' + Math.round(Math.random() * 540 - 270) + 'deg;' +
        'background:' + cols[i % cols.length] + ';animation-delay:' + (Math.random() * .12).toFixed(2) + 's' + (i % 3 ? '' : ';border-radius:50%') + '"></i>';
    }
    box.innerHTML = h;
    setTimeout(function () { if (box) box.innerHTML = ''; }, 1900);
  }

  function toForm() {
    var E = window.ECS;
    step('form', formHtml(), '#ka-name');
    $('.ka-peek', el).style.setProperty('--p', 0);
    if (E && E.user && E.profile) E.profile().then(function (p) {
      if (!el || !p) return;
      var n = $('#ka-name', el), m = $('#ka-mobile', el);
      if (n && !n.value && p.full_name) n.value = p.full_name;
      if (m && !m.value && p.mobile) m.value = showPhone(p.mobile);
      progress();
    }).catch(function () {});
    var form = $('.ka-form', el);
    form.addEventListener('input', function (e) {
      if (e.target.getAttribute('aria-invalid') === 'true') setErr(e.target.id, '');
      progress();
    });
    form.addEventListener('submit', submit);
  }
  // Kapi rises over the form as the three answers come in (assistantly's quiz does this with its unicorn)
  function progress() {
    if (!el) return;
    var v = values(), n = (v.name.length >= 2) + !!v.mobile + (v.where.length >= 2);
    $('.ka-peek', el).style.setProperty('--p', n / 3);
  }
  function values() {
    var f = $('.ka-form', el);
    return {
      name: $('#ka-name', f).value.trim().replace(/\s+/g, ' '),
      mobile: cleanMobile($('#ka-mobile', f).value),
      where: $('#ka-where', f).value.trim(),
      types: Array.prototype.map.call(f.querySelectorAll('input[name="types"]:checked'), function (i) { return i.value; }),
      bot: $('.hp', f).checked,
    };
  }
  function setErr(id, msg) {
    var input = $('#' + id, el), err = $('#' + id + '-err', el);
    if (!input || !err) return;
    input.setAttribute('aria-invalid', msg ? 'true' : 'false');
    err.textContent = msg || '';
    err.hidden = !msg;
  }
  function lead(v) {
    return 'Keeper lead from the pop-up on ' + location.pathname + '.\nWhere: ' + v.where +
      (v.types.length ? '\nRents out: ' + v.types.join(', ') : '') + '\nSite language: ' + (window.HAVN_I18N ? HAVN_I18N.get() : 'en');
  }
  function submit(e) {
    e.preventDefault();
    if (sending) return;
    var v = values(), err = $('.ka-err', el), btn = $('.ka-send', el), bad = [];
    err.hidden = true;
    setErr('ka-name', v.name.length >= 2 ? '' : t('Please enter your name.')); if (v.name.length < 2) bad.push('ka-name');
    setErr('ka-mobile', v.mobile ? '' : t('Please enter a mobile number like 0917 123 4567.')); if (!v.mobile) bad.push('ka-mobile');
    setErr('ka-where', v.where.length >= 2 ? '' : t('Please tell us where your place is.')); if (v.where.length < 2) bad.push('ka-where');
    if (bad.length) { $('#' + bad[0], el).focus(); hop($('.ka-peek .ka-hop', el)); return; }
    if (v.bot) { done(v); return; }
    var E = window.ECS;
    if (!(E && E.enabled())) {
      // Accounts are off: hand the details to Messenger, honestly.
      var text = t('Hi ECStay! I\'d like to list my boarding house.') + '\nName: ' + v.name + '\nMobile: ' + showPhone(v.mobile) + '\n' + lead(v);
      H.copy(text);
      window.open(H.messengerUrl(text), '_blank', 'noopener');
      H.toast(t('Message copied. Paste it in Messenger.'));
      close(REST_RENTER);
      return;
    }
    sending = true;
    btn.disabled = true; btn.setAttribute('aria-busy', 'true');
    $('span', btn).textContent = t('Sending…');
    E.sendContact({ name: v.name.slice(0, 80), email: null, mobile: v.mobile, topic: 'partner', message: lead(v).slice(0, 3000) })
      .then(function () { sending = false; done(v); }, function () {
        sending = false;
        if (!el) return;
        btn.disabled = false; btn.removeAttribute('aria-busy');
        $('span', btn).textContent = t('Send');
        err.textContent = t('Could not send. Check your connection and try again.') + (PHONE ? ' ' + t('You can also call or text us at {phone}.', { phone: PHONE }) : '');
        err.hidden = false;
      });
  }
  function done(v) {
    H.store.set(SENT_KEY, true);
    step('done', doneHtml(v));
    setTimeout(function () { confetti(34); }, RM ? 0 : 260);
  }

  function onKey(e) {
    if (!el) return;
    var card = $('.ka-card', el);
    if (e.key === 'Escape') { e.preventDefault(); close(REST_CLOSED); }
    else if (e.key === 'Tab' && document.activeElement === card) {
      e.preventDefault();
      var f = card.querySelectorAll('a[href], button:not([disabled]), input:not(.hp)');
      f[e.shiftKey ? f.length - 1 : 0].focus();
    } else if (e.key === 'Tab') H.trap(e, card);
  }
  function close(days, keepFocus) {
    clearTimeout(timer); clearInterval(show); clearTimeout(sayT);
    if (days) rest(days);
    if (!el) return;
    var x = el; el = null; sending = false;
    document.removeEventListener('keydown', onKey);
    H.lockScroll(false);
    x.classList.add('closing');
    x.classList.remove('open');
    setTimeout(function () { x.remove(); }, 240);
    if (!keepFocus && opener && opener.focus) opener.focus({ preventScroll: true });
  }

  L.showAsk = function () { open('ask'); };
  // The form straight away (a "List your place" button when accounts are off)
  L.open = function () { open('form'); };
  L.startAsk = function () {
    checkKeeper();
    if (!due()) return;
    // Fetch Kapi and the first room early so nothing lands empty.
    setTimeout(function () { if (due()) { new Image().src = KAPI + 'hold.webp'; new Image().src = photo(ROOMS[0][2]); } }, Math.max(0, ASK_DELAY - 6000));
    timer = setTimeout(function tick() {
      if (!due()) return;
      if (canShow()) open('ask'); else timer = setTimeout(tick, 3000);
    }, ASK_DELAY);
  };

  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-ll-open]') && !e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) { e.preventDefault(); L.open(); return; }
    if (!el || !el.contains(e.target)) return;
    if (e.target.closest('[data-ka-yes]')) { toForm(); return; }
    if (e.target.closest('[data-ka-back]')) { step('ask', askHtml()); return; }
    var go = e.target.closest('[data-ka-list]');
    if (go && !e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) { e.preventDefault(); close(0, true); App.go('/list'); return; }
    var k = e.target.closest('[data-ka-poke]');
    if (k) { hop(k); say(t(LINES[line++ % LINES.length])); return; }
    var x = e.target.closest('[data-ka-close]');
    if (x) close(+x.getAttribute('data-ka-close'));
  });
})();
