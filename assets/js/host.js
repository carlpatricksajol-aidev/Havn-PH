/* ECStay — landlord side and the forms that need an account service:
 *   /list            for landlords: what ECStay does for them, how it works, what they need
 *   /signin          Google, or a 6-digit code sent by email (a new email creates the account)
 *   /host            dashboard: their listings and status, inquiries, (demo) the emails that would be sent
 *   /host/new        the listing editor, six steps, saved as they type
 *   /host/edit/:id
 *   /host/profile    name, mobile, how renters reach them, email updates, sign out
 *   HostView.inquire(listing)   the renter's "Contact landlord" form (room page)
 *   HostView.contactForm(el)    the form on /contact
 * Data goes through accounts.js (window.ECS). When accounts are off, these screens point to the older
 * listing form, so nothing here pretends to work.
 */
(function () {
  var HV = (window.HostView = {});
  var editor = null; // the open editor (map + timers), cleaned up when leaving

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return H.esc(s); }
  function go(href) { App.go(href); }
  function nextParam() { var n = new URLSearchParams(location.search).get('next') || '/'; return /^\/(?!\/)/.test(n) && !/^\/signin/.test(n) ? n : '/'; }
  function err(el, msg) { el.textContent = msg || ''; el.hidden = !msg; }
  function busy(btn, on, label) {
    if (!btn) return;
    if (on) { btn.dataset.label = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<span class="spin" aria-hidden="true"></span><span>' + esc(label || t('Please wait')) + '</span>'; }
    else { btn.disabled = false; if (btn.dataset.label) btn.innerHTML = btn.dataset.label; }
  }
  function chip(type, name, value, label, checked) {
    return '<label class="chip chip-in"><input type="' + type + '" name="' + name + '" value="' + esc(value) + '"' + (checked ? ' checked' : '') + '><span>' + esc(label) + '</span></label>';
  }
  function photoUrl(p) { return p && (p.url || p); }
  function monthsAhead(n) {
    var out = [], d = new Date(); d.setDate(1);
    for (var i = 0; i < n; i++) {
      out.push({ v: d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'), l: i === 0 ? t('Now') : d.toLocaleDateString('en-PH', { month: 'long', year: 'numeric' }) });
      d.setMonth(d.getMonth() + 1);
    }
    return out;
  }
  var GOOGLE_G = '<svg class="g-logo" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';

  HV.leave = function () { if (editor) { editor.destroy(); editor = null; } };

  /* ---------- Demo notice ---------- */
  HV.demoBar = function () {
    if (ECS.mode !== 'demo') return '';
    return '<div class="demo-bar" role="note">' + H.icon('info') + '<span>' + esc(t('Demo mode: nothing you enter here is saved online or sent. The sign-in code is {code}.', { code: ECS.DEMO_CODE })) +
      '</span><a href="?demo=0" data-demo-exit>' + esc(t('Leave demo')) + '</a></div>';
  };
  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-demo-exit]')) { e.preventDefault(); try { sessionStorage.removeItem('ecs-demo'); } catch (x) {} location.href = location.pathname; }
  });

  /* Pages that need an account: off → the older form; signed out → sign in, then come back. */
  function needUser(host, fn) {
    if (!ECS.enabled()) { go('/list'); return; }
    host.innerHTML = HV.demoBar() + '<div class="host-wrap"><div class="host-loading"><span class="spin"></span></div></div>';
    ECS.session().then(function (s) {
      if (!s) { go('/signin?next=' + encodeURIComponent(location.pathname + location.search)); return; }
      fn(s.user);
    }).catch(function () { host.innerHTML = '<div class="host-wrap"><p class="host-error">' + esc(t('Something went wrong. Please try again.')) + '</p></div>'; });
  }

  /* A real room photo with an optional overlay (the painted house belongs to the home page only). */
  var MAX_PHOTOS = 10;   // per listing; the database holds the same limit
  var LIST_PHOTO ='/assets/photos/u-bab0e564-2000.webp';
  function photoPanel(cls, src, overlay) {
    return '<div class="ph-panel ' + cls + '"><img src="' + src + '" alt="" width="2000" height="1500" decoding="async">' + (overlay || '') + '</div>';
  }
  // What their listing will look like to renters (a preview of the product, not a real listing).
  function listingPreview() {
    return '<div class="ph-card" aria-hidden="true"><span class="ph-card-k">' + esc(t('Your listing')) + '</span>' +
      '<b>' + esc(t('Your boarding house')) + '</b>' +
      '<span class="ph-card-near">' + H.icon('walk') + esc(t('About {n} min walk to {school}', { n: 5, school: 'AdDU' })) + '</span>' +
      '<span class="ph-card-row"><strong>' + H.peso(4500) + '</strong> ' + esc(t('/ month')) + '<em><i></i>' + esc(t('Available now')) + '</em></span></div>';
  }

  /* ================= /list: for landlords ================= */
  HV.landing = function (host) {
    var start = ECS.enabled()
      ? '<a class="btn btn-primary btn-lg" href="/signin?next=/host/new" data-link data-start>' + '<span>' + esc(t('List my place for free')) + '</span>' + H.icon('arrow-right') + '</a>'
      : '<button type="button" class="btn btn-primary btn-lg" data-ll-open>' + '<span>' + esc(t('List my place for free')) + '</span>' + H.icon('arrow-right') + '</button>';
    var step = function (n, title, text) { return '<li><span class="lp-n">' + n + '</span><div><h3>' + esc(t(title)) + '</h3><p>' + esc(t(text)) + '</p></div></li>'; };
    host.innerHTML = HV.demoBar() +
      '<div class="lp">' +
        '<section class="lp-hero">' +
          '<div class="lp-copy">' +
            '<p class="lp-kicker">' + esc(t('Become a Keeper')) + '</p>' +
            '<h1>' + esc(t('List your boarding house on ECStay')) + '</h1>' +
            '<p class="lp-lead">' + esc(t('Open your door to students and young workers looking for a room near their school or work. We review every listing before it goes live.')) + '</p>' +
            '<div class="lp-ctas">' + start + '</div>' +
            '<p class="lp-fine">' + esc(t('Free to list. No card needed. About 10 minutes.')) + '</p>' +
          '</div>' +
          photoPanel('lp-photo', LIST_PHOTO, listingPreview()) +
        '</section>' +
        '<ol class="lp-steps">' +
          step(1, 'Create your account', 'Google, or a 6-digit code by email.') +
          step(2, 'Add your place', 'Photos, prices and the exact spot on the map.') +
          step(3, 'We review it, renters reach you', 'Messages come to your email and dashboard.') +
        '</ol>' +
      '</div>';
    var s = $('[data-start]', host);
    if (s) ECS.session().then(function (x) { if (x) s.setAttribute('href', '/host/plans?start=1'); });
  };

  /* Backdrop for the sign-in steps: tilted rows of real room photos, all drifting slowly the same way (bottom left to upper right) behind a soft
   * ivory veil (still when "reduce motion" is on). Decorative only. */
  var BG_PHOTOS = ['r-76fbd04a', 'r-a7ecbd80', 'u-6a9f6d5f', 's-56af3e05', 'r-e2c8eb45', 'u-0d45ed16', 'r-739c2161', 'r-4a0f0f98', 'u-72a75649',
    'r-8f9ec210', 'r-d48d41fc', 's-002abe42', 'r-e9bd5b70', 'u-0eb0c9a3', 'r-69add83d', 'r-62de96e3', 'r-c3f664ea', 'u-bab0e564'];
  function authBg() {
    var rows = [], n = BG_PHOTOS.length;
    for (var k = 0; k < 9; k++) {
      var set = [];
      for (var j = 0; j < 6; j++) set.push(BG_PHOTOS[(k * 2 + j) % n]);
      rows.push('<div class="auth-row"><div class="auth-strip">' + set.concat(set).map(function (id) {
        return '<img src="/assets/photos/' + id + '-640.webp" alt="" loading="lazy">';
      }).join('') + '</div></div>');
    }
    return '<div class="auth-bg" aria-hidden="true"><div class="auth-tilt">' + rows.join('') + '</div></div>';
  }

  /* ================= /signin ================= */
  HV.signin = function (host) {
    if (!ECS.enabled()) { go('/list'); return; }
    var next = nextParam(), email = '', timer = 0;
    host.innerHTML = HV.demoBar() +
      '<div class="auth">' + authBg() +
        '<a href="/" class="auth-logo" data-link data-home aria-label="ECStay, home"><img src="/assets/brand/ecstay-mark.svg" width="54" height="36" alt=""><span class="logo-word">ECStay</span></a>' +
        '<div class="auth-card" aria-live="polite"></div>' +
      '</div>';
    var card = $('.auth-card', host);
    var legal = '<p class="auth-legal">' + t('By continuing, you agree to the {terms} and the {privacy}.', {
      terms: '<a href="/terms" data-link>' + esc(t('Terms of Use')) + '</a>', privacy: '<a href="/privacy" data-link>' + esc(t('Privacy Notice')) + '</a>' }) + '</p>';
    function done() {
      clearInterval(timer);
      // First sign-in: ask for the details renters need, then carry on.
      ECS.profile().then(function (p) {
        var nx = next === '/host/new' ? '/host/plans?start=1' : next;
        go(!p || !p.full_name || !p.mobile ? '/host/profile?welcome=1&next=' + encodeURIComponent(nx) : nx);
      }).catch(function () { go(next); });
    }

    function stepEmail() {
      clearInterval(timer);
      card.innerHTML =
        '<h1>' + esc(t('Log in or sign up')) + '</h1>' +
        (ECS.google_on ? '<button type="button" class="btn btn-google btn-block" data-google>' + GOOGLE_G + '<span>' + esc(t('Continue with Google')) + '</span></button>' +
        '<div class="auth-or"><span>' + esc(t('or')) + '</span></div>' : '') +
        '<form class="auth-form" novalidate>' +
          (ECS.sms_on
            ? '<label class="field"><span class="vh">' + esc(t('Email or mobile number')) + '</span><input type="text" name="email" autocomplete="username" inputmode="email" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="' + esc(t('Email or mobile number')) + '" value="' + esc(/@/.test(email) ? email : ECS.showMobile(email)) + '" required></label>'
            : '<label class="field"><span class="vh">' + esc(t('Email address')) + '</span><input type="email" name="email" autocomplete="email" inputmode="email" placeholder="' + esc(t('Email address')) + '" value="' + esc(email) + '" required></label>') +
          '<p class="field-err" role="alert" hidden></p>' +
          '<button type="submit" class="btn btn-primary btn-block">' + esc(t(ECS.sms_on ? 'Continue' : 'Continue with email')) + '</button>' +
        '</form>' + legal;
      var f = $('form', card), e = $('.field-err', card), input = $('input', f);
      if ($('[data-google]', card)) $('[data-google]', card).addEventListener('click', function () {
        var b = this; busy(b, true, t('Opening Google'));
        ECS.google(next).then(function (r) { if (r && r.user) done(r); }).catch(function (x) { busy(b, false); err(e, x.message); });
      });
      f.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var v = ECS.loginId(input.value);
        if (!v) { input.setAttribute('aria-invalid', 'true'); err(e, t(ECS.sms_on ? 'Please enter a valid email address, or a mobile number like 0917 123 4567.' : 'Please enter a valid email address.')); input.focus(); return; }
        input.removeAttribute('aria-invalid'); err(e, '');
        var b = $('button[type=submit]', f); busy(b, true, t('Sending'));
        ECS.sendCode(v).then(function () { email = v; stepCode(); }).catch(function (x) { busy(b, false); err(e, x.message); });
      });
      if (window.innerWidth >= 1024) input.focus({ preventScroll: true });
    }

    function stepCode() {
      var byText = !/@/.test(email);   // `email` holds what they signed in with: an email, or a mobile number
      card.innerHTML =
        '<button type="button" class="auth-back" data-back-email>' + H.icon('arrow-left') + '<span>' + esc(t(ECS.sms_on ? 'Use a different email or number' : 'Use a different email')) + '</span></button>' +
        '<h1>' + esc(t(byText ? 'Check your phone' : 'Check your email')) + '</h1>' +
        '<p class="auth-sub">' + (byText ? t('We texted a 6-digit code to {mobile}. It expires in 10 minutes.', { mobile: '<b>' + esc(ECS.showMobile(email)) + '</b>' })
          : t('We sent a 6-digit code to {email}. It expires in 10 minutes.', { email: '<b>' + esc(email) + '</b>' })) + '</p>' +
        (ECS.mode === 'demo' ? '<p class="auth-demo">' + esc(t('Demo mode: the code is {code}.', { code: ECS.DEMO_CODE })) + '</p>' : '') +
        '<form class="auth-form" novalidate>' +
          '<fieldset class="otp"><legend class="vh">' + esc(t('6-digit code')) + '</legend>' +
            [0, 1, 2, 3, 4, 5].map(function (i) { return '<input type="text" inputmode="numeric" pattern="[0-9]*" aria-label="' + esc(t('Digit {n}', { n: i + 1 })) + '"' + (i === 0 ? ' autocomplete="one-time-code"' : ' autocomplete="off"') + '>'; }).join('') +
          '</fieldset>' +
          '<p class="field-err" role="alert" hidden></p>' +
          '<button type="submit" class="btn btn-primary btn-block">' + esc(t('Continue')) + '</button>' +
        '</form>' +
        '<p class="auth-resend"><button type="button" class="btn-link" data-resend disabled></button></p>';
      var boxes = $$('.otp input', card), f = $('form', card), e = $('.field-err', card), rs = $('[data-resend]', card);
      var left = 30;
      function tick() { rs.disabled = left > 0; rs.textContent = left > 0 ? t('Send a new code in {n}s', { n: left }) : t('Send a new code'); left--; if (left < -1) clearInterval(timer); }
      clearInterval(timer); timer = setInterval(tick, 1000); tick();
      function code() { return boxes.map(function (b) { return b.value; }).join(''); }
      function fill(s, from) { s = s.replace(/\D/g, ''); for (var i = 0; i < s.length && from + i < 6; i++) boxes[from + i].value = s[i]; var nx = Math.min(5, from + s.length); boxes[nx].focus(); if (code().length === 6) f.requestSubmit(); }
      boxes.forEach(function (b, i) {
        b.addEventListener('input', function () { var v = b.value.replace(/\D/g, ''); if (v.length > 1) { b.value = ''; fill(v, i); return; } b.value = v; if (v && i < 5) boxes[i + 1].focus(); if (code().length === 6) f.requestSubmit(); });
        b.addEventListener('keydown', function (ev) { if (ev.key === 'Backspace' && !b.value && i > 0) { boxes[i - 1].focus(); boxes[i - 1].value = ''; } });
        b.addEventListener('paste', function (ev) { ev.preventDefault(); fill((ev.clipboardData || window.clipboardData).getData('text'), i); });
      });
      f.addEventListener('submit', function (ev) {
        ev.preventDefault();
        if (code().length !== 6) { err(e, t('Enter all 6 digits.')); return; }
        var b = $('button[type=submit]', f); busy(b, true, t('Checking'));
        ECS.verifyCode(email, code()).then(done).catch(function (x) { busy(b, false); err(e, x.message); boxes.forEach(function (bx) { bx.value = ''; }); boxes[0].focus(); });
      });
      rs.addEventListener('click', function () {
        rs.disabled = true;
        ECS.sendCode(email).then(function () { left = 30; clearInterval(timer); timer = setInterval(tick, 1000); tick(); H.toast(t('New code sent.')); }).catch(function (x) { err(e, x.message); rs.disabled = false; });
      });
      $('[data-back-email]', card).addEventListener('click', stepEmail);
      boxes[0].focus();
    }

    ECS.session().then(function (s) { if (s) done(s); else stepEmail(); }).catch(stepEmail);
  };

  /* ================= /host: the Keeper's home =================
   * One page to run a place on ECStay: what needs the Keeper now, every listing with its numbers (views and saves
   * in the last 30 days, renters who wrote), the renters' messages, and the plan. Four tabs, kept in the address
   * (/host?tab=listings). People with no listing (renters) get a short account page instead. */
  var STATUS = {
    draft: { label: 'Draft', cls: 'st-draft' },
    review: { label: 'In review', cls: 'st-review', note: 'We\'re checking your listing and will email you when it\'s live.' },
    changes: { label: 'Needs changes', cls: 'st-changes' },
    live: { label: 'Live', cls: 'st-live', note: 'Renters can find it now.' },
    paused: { label: 'Paused', cls: 'st-paused', note: 'Hidden from search until you turn it back on.' },
    removed: { label: 'Removed', cls: 'st-paused', note: 'This listing was taken down. Contact us if you have questions.' },
  };
  function statusNote(l) {
    if (l.status === 'draft') return t('{n} of 6 steps done', { n: ECS.stepsDone(l) });
    if (l.status === 'changes') return l.review_note || t('Please check your listing and send it again.');
    return STATUS[l.status] && STATUS[l.status].note ? t(STATUS[l.status].note) : '';
  }
  var TABS = ['overview', 'listings', 'messages', 'account'];
  var ORDER = { changes: 0, live: 1, review: 2, paused: 3, removed: 4, draft: 5 };
  var dash = null;

  function shortDate(d) { return new Date(d).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' }); }
  function ago(d) {
    var m = Math.round((Date.now() - new Date(d).getTime()) / 6e4);
    if (m < 2) return t('Just now');
    if (m < 60) return t('{n} min ago', { n: m });
    if (m < 60 * 24) return t('{n} hr ago', { n: Math.round(m / 60) });
    return shortDate(d);
  }
  function initials(n) { return String(n || '?').trim().split(/\s+/).slice(0, 2).map(function (w) { return w.charAt(0).toUpperCase(); }).join(''); }
  function manilaHour() { return new Date(Date.now() + 8 * 36e5).getUTCHours(); }
  function dayKeys(n) { var out = []; for (var k = n - 1; k >= 0; k--) out.push(new Date(Date.now() + 8 * 36e5 - k * 864e5).toISOString().slice(0, 10)); return out; }
  function num(n) { return Number(n || 0).toLocaleString('en-PH'); }

  /* The way back to the Keeper home (for people with no listing: to their account page), the same on every page
   * that is opened from it. `tab` is the tab to land on, and the link is named after it, so it goes where it says. */
  var BACK_TO = { listings: 'Listings', messages: 'Messages', account: 'Account' };
  HV.back = function (tab, always) {
    var keeper = always || H.store.get('ecs-keeper', false) || (ECS.user && ECS.user.role === 'admin');
    // Help opened from the Keeper side starts with the Keepers' answers (the page itself lists the renters' first).
    if (/^\/help\/?$/.test(location.pathname) && /[?&]from=keeper/.test(location.search)) setTimeout(function () {
      var h = $$('.doc section > h2').filter(function (x) { return /keepers/i.test(x.textContent); })[0], sec = h && h.parentNode, first = sec && sec.parentNode.querySelector('section');
      if (sec && first && first !== sec) sec.parentNode.insertBefore(sec, first);
    }, 0);
    var to = keeper && BACK_TO[tab] ? tab : '';
    return '<a class="kh-back" href="/host' + (to ? '?tab=' + to : '') + '" data-link>' + H.icon('arrow-left') + '<span>' + esc(t(!keeper ? 'Your account' : to ? BACK_TO[to] : 'Keeper home')) + '</span></a>';
  };

  /* The side menu can be folded to a strip of icons (wide screens). The choice is kept for next time. */
  HV.navToggle = function () {
    var min = H.store.get('ecs-nav-min', false);
    return '<button type="button" class="nav-tog" data-nav-tog aria-expanded="' + !min + '" aria-label="' + esc(t(min ? 'Open the menu' : 'Fold the menu')) + '" title="' + esc(t(min ? 'Open the menu' : 'Fold the menu')) + '">' + H.icon('chev-left') + '</button>';
  };
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-nav-tog]'); if (!b) return;
    var root = b.closest('.adm, .kh'); if (!root) return;
    var min = !root.classList.contains('nav-min');
    root.classList.toggle('nav-min', min); H.store.set('ecs-nav-min', min);
    b.setAttribute('aria-expanded', String(!min));
    b.setAttribute('aria-label', t(min ? 'Open the menu' : 'Fold the menu')); b.setAttribute('title', t(min ? 'Open the menu' : 'Fold the menu'));
  });

  HV.dashboard = function (host) {
    needUser(host, function (user) { loadDash(host, user); });
  };

  function loadDash(host, user) {
    return Promise.all([ECS.profile().catch(function () { return {}; }), ECS.myListings(), ECS.threads().catch(function () { return []; }), ECS.outbox().catch(function () { return []; }), ECS.replyQuota().catch(function () { return null; }), ECS.keeperStats().catch(function () { return []; })]).then(function (r) {
      var want = new URLSearchParams(location.search).get('tab');
      var d = { host: host, user: user, p: r[0] || {}, ls: r[1] || [], out: r[3] || [], quota: r[4], tab: TABS.indexOf(want) >= 0 ? want : 'overview', filter: dash && dash.host === host ? dash.filter : 'all' };
      var byId = {}; d.ls.forEach(function (l) { byId[l.id] = l; });
      d.keeper = d.ls.length > 0 || d.p.role === 'admin';
      // Conversations about the Keeper's own listings (admins see the team's leads in the admin workspace instead).
      d.kt = (r[2] || []).filter(function (th) { return th.role === 'keeper' && (ECS.mode !== 'live' || byId[th.q.listing_id]); });
      d.rt = (r[2] || []).filter(function (th) { return th.role === 'renter'; });
      d.threads = r[2] || [];   // handed to the Messages tab, so it does not load (and spin) a second time
      d.waiting = d.kt.filter(function (th) { return th.waiting; });
      // Numbers per listing: views and saves by day (last 30 days), renters who wrote in that time, renters waiting.
      d.days = dayKeys(30); d.series = d.days.map(function () { return 0; }); d.per = {}; d.views = 0; d.saves = 0;
      var at = {}; d.days.forEach(function (k, i) { at[k] = i; });
      d.ls.forEach(function (l) { d.per[l.id] = { views: 0, saves: 0, msgs: 0, waiting: 0 }; });
      (r[5] || []).forEach(function (s) {
        var x = d.per[s.listing_id], i = at[String(s.day).slice(0, 10)];
        if (!x || i == null) return;
        x.views += s.views || 0; x.saves += s.saves || 0; d.views += s.views || 0; d.saves += s.saves || 0; d.series[i] += s.views || 0;
      });
      var since = Date.now() - 30 * 864e5;
      d.kt.forEach(function (th) { var x = d.per[th.q.listing_id]; if (!x) return; if (new Date(th.q.created_at).getTime() >= since) x.msgs++; if (th.waiting) x.waiting++; });
      d.main = d.ls.filter(function (l) { return l.status !== 'draft'; }).sort(function (a, b) { return (ORDER[a.status] - ORDER[b.status]) || (a.updated_at < b.updated_at ? 1 : -1); });
      d.drafts = d.ls.filter(function (l) { return l.status === 'draft'; }).sort(function (a, b) { return (ECS.stepsDone(b) - ECS.stepsDone(a)) || (a.updated_at < b.updated_at ? 1 : -1); });
      d.live = d.ls.filter(function (l) { return l.status === 'live'; });
      d.onFree = d.p.role !== 'admin' && d.quota && d.ls.some(function (l) { return (l.status === 'live' || l.status === 'paused') && !ECS.planOn(l); });
      // Signed in to list a place (chosen at sign-up) and nothing added yet: the first-run page, not the renter's.
      // (The demo's example conversation does not make someone a renter.)
      d.firstRun = !d.keeper && d.p.joined_as === 'keeper' && !d.rt.some(function (th) { return !th.q.example; });
      if (!d.keeper && !d.firstRun) d.tab = 'overview';
      var wasK = !!H.store.get('ecs-keeper', false), isK = !!(d.keeper || d.firstRun);
      H.store.set('ecs-keeper', isK);
      if (wasK !== isK) document.dispatchEvent(new CustomEvent('ecs:auth'));
      dash = d;
      paintDash();
    }).catch(function (x) { host.innerHTML = HV.demoBar() + '<div class="host-wrap"><p class="host-error">' + esc(x.message) + '</p></div>'; });
  }

  /* The page. Keepers: their sections in a column on the left (wide screens) or in a bar at the bottom (phones and
   * tablets), and one column of content. Each thing is said once: what needs the Keeper is on Home, conversations
   * are on Messages, the plan is on Account. Someone who came to list a place and has no listing yet gets a
   * first-run page; renters keep their account page. */
  /* The first section is named "Keeper home" in full, here and in the site's own bottom bar (app.js renderNav), so
   * "Home" is only ever the public home page. Someone on the first-run page gets the same sections: the bar on a
   * phone is their way around, and the first-run page is their Keeper home until a listing exists. */
  var NAV = [['overview', 'home', 'Keeper home'], ['listings', 'building', 'Listings'], ['messages', 'message', 'Messages'], ['account', 'user', 'Account']];
  function paintDash() {
    var d = dash;
    if (!d.keeper && !d.firstRun) { paintRenter(); return; }
    var first = d.firstRun && d.tab === 'overview';
    var title = first ? t('Your first listing') : d.tab === 'listings' ? t('Listings') : d.tab === 'messages' ? t('Messages') : d.tab === 'account' ? t('Account') : t('Keeper home');
    var nav = function () {
      return NAV.map(function (o) {
        var n = o[0] === 'messages' ? d.waiting.length : 0;
        return '<button type="button" data-tab="' + o[0] + '"' + (d.tab === o[0] ? ' aria-current="page"' : '') + '>' + H.icon(o[1]) + '<span>' + esc(t(o[2])) + '</span>' +
          (n ? '<b class="kx-n" title="' + esc(n === 1 ? t('1 renter is waiting for your reply.') : t('{n} renters are waiting for your reply.', { n: n })) + '">' + n + '</b>' : '') + '</button>';
      }).join('');
    };
    // One listing per boarding house: a second listing is for another place, so this is a quiet button on Listings
    // only. The main action of a screen is the thing that is waiting (a reply, a draft to finish).
    var add = d.tab === 'listings' && d.ls.length ? '<a class="btn btn-ghost btn-sm kx-add" href="/host/new" data-link>' + H.icon('plus') + '<span>' + esc(t('Add another place')) + '</span></a>' : '';
    var inbox = d.tab === 'messages';
    var body = first ? firstRun() : d.tab === 'listings' ? tabListings() : inbox ? tabMessages() : d.tab === 'account' ? tabAccount() : tabOverview();
    d.host.innerHTML = HV.demoBar() +
      '<div class="kx' + (first ? ' kx-first' : '') + (inbox ? ' kx-msgs' : '') + '">' +
        (first ? '' : '<aside class="kx-side"><nav class="kx-nav" aria-label="' + esc(t('Keeper home')) + '">' + nav() + '</nav>' +
          '<p class="kx-side-foot"><a href="/help?from=keeper" data-link>' + esc(t('Help')) + '</a><span>' + esc(ECS.who(d.user)) + '</span></p></aside>') +
        '<div class="kx-main">' +
          (inbox ? '' : '<header class="kx-head"><h1>' + esc(title) + '</h1>' + add + '</header>') +
          body +
        '</div>' +
        '<nav class="kx-bar" aria-label="' + esc(t('Keeper home')) + '">' + nav() + '</nav>' +
      '</div>';
    bindDash($('.kx', d.host));
    if (inbox && window.MsgView) { MsgView.render($('.kx-inbox', d.host), d.open || null, true, d.threads); d.open = null; }
  }

  /* Renters (people with no listing who did not come to list a place): their account page, as it was. */
  function paintRenter() {
    var d = dash, first = (d.p.full_name || d.user.name || '').split(' ')[0];
    var h = manilaHour(), hello = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
    var title = first ? t(hello + ', {name}', { name: first }) : t(hello);
    var fresh = d.rt.filter(function (th) { return th.waiting; }).length;
    var sum = fresh === 1 ? t('1 Keeper replied to you.') : fresh ? t('{n} Keepers replied to you.', { n: fresh }) :
      d.rt.length ? t('Your rooms, your messages and your details are here.') : t('Find a room, save the ones you like, and message the Keeper.');
    d.host.innerHTML = HV.demoBar() +
      '<div class="host-wrap kh kh-solo' + (H.store.get('ecs-nav-min', false) ? ' nav-min' : '') + '">' +
        '<div class="kh-page" role="tabpanel">' +
          '<header class="kh-head"><div><h1>' + esc(title) + '</h1>' + (sum ? '<p class="kh-sum">' + esc(sum) + '</p>' : '') + '</div></header>' +
          renterHome() +
        '</div>' +
      '</div>';
    bindDash($('.kh', d.host));
  }

  /* ---- First run: signed in to list a place, nothing added yet. One start, the six steps, what to have ready. ---- */
  function firstRun() {
    var what = { place: 'The name, the type of place and who can stay', location: 'The barangay, the street and a pin on the map', rooms: 'Each kind of room with its monthly price, advance and deposit',
      amenities: 'What renters get, the curfew and visitors', photos: 'At least 5 photos of the place', contact: 'Your mobile number, then a last look before you send it' };
    var prep = ['At least 5 recent photos of the rooms, the CR and the outside', 'Monthly price for each room type, plus advance and deposit', 'The exact location, so renters see the walk to school or work', 'A mobile number where renters can reach you'];
    return '<p class="kx-lead">' + esc(t('You have no listing yet. Add your place in six short steps, about 10 minutes. It saves as you type, so you can stop and come back.')) + '</p>' +
      '<a class="btn btn-primary btn-lg kx-start" href="/host/new" data-link>' + H.icon('plus') + '<span>' + esc(t('Add your boarding house')) + '</span></a>' +
      '<div class="kx-two">' +
        '<section class="kx-sec"><h2>' + esc(t('The six steps')) + '</h2><ol class="kx-card kx-steps">' + ECS.STEPS.map(function (s, i) {
          return '<li><span>' + (i + 1) + '</span><div><b>' + esc(t(s.label)) + '</b><small>' + esc(t(what[s.id])) + '</small></div></li>';
        }).join('') + '</ol></section>' +
        '<section class="kx-sec"><h2>' + esc(t('What to have ready')) + '</h2><ul class="kx-card kx-prep">' + prep.map(function (x) { return '<li>' + H.icon('check') + '<span>' + esc(t(x)) + '</span></li>'; }).join('') + '</ul>' +
          '<p class="kx-muted">' + esc(t('We check every listing ourselves before renters see it. This takes up to 1 day.')) + '</p></section>' +
      '</div>' +
      '<section class="kx-sec"><h2>' + esc(t('Your account')) + '</h2>' + linkRows(false) + '</section>' +
      (ECS.mode === 'demo' ? outboxHtml(dash.out, true) : '');
  }

  /* ---- Home: what needs the Keeper now, as one list at the top; then every listing as a row with its figures. ---- */
  function tabOverview() {
    var d = dash, rows = [], named = {};
    var row = function (top, lines, btn) { rows.push('<li class="kx-row"><div class="kx-row-b"><p class="kx-row-t">' + top + '</p>' + lines + '</div>' + btn + '</li>'); };
    // The first thing waiting carries the screen's one dark button; the rest are quiet.
    var tone = function () { return rows.length ? 'btn-ghost' : 'btn-primary'; };
    var go = function (href, label) { return '<a class="btn ' + tone() + ' btn-sm" href="' + esc(href) + '" data-link>' + esc(t(label)) + '</a>'; };
    var nm = function (l) { return l.name || t('Untitled listing'); };
    d.waiting.slice(0, 5).forEach(function (th) {
      var last = th.msgs[th.msgs.length - 1], name = th.q.renter_name || t('Renter');
      row('<b>' + esc(name) + '</b><time>' + esc(ago(last.created_at)) + '</time>',
        '<p class="kx-row-s">' + esc(t('Asked about {room}', { room: th.room.name })) + '</p><p class="kx-row-q">' + esc(last.body || '') + '</p>',
        '<button type="button" class="btn ' + tone() + ' btn-sm" data-thread="' + esc(th.q.id) + '">' + esc(t(th.q.locked ? 'Read' : 'Reply')) + '</button>');
    });
    d.ls.filter(function (l) { return l.status === 'changes'; }).forEach(function (l) {
      named[l.id] = 1;
      row('<b>' + esc(t('{name} needs a few changes', { name: nm(l) })) + '</b>', '<p class="kx-row-q">' + esc(statusNote(l)) + '</p>', go('/host/edit/' + l.id, 'Update listing'));
    });
    d.drafts.filter(function (l) { return ECS.ready(l); }).slice(0, 2).forEach(function (l) {
      named[l.id] = 1;
      row('<b>' + esc(t('{name} is ready to send', { name: nm(l) })) + '</b>', '<p class="kx-row-s">' + esc(t('All 6 steps are done. Send it for review.')) + '</p>', go('/host/edit/' + l.id + '?step=contact', 'Send for review'));
    });
    // A Keeper whose only listing is an unfinished draft: finishing it is the thing to do.
    if (!d.main.length) d.drafts.filter(function (l) { return !ECS.ready(l); }).slice(0, 1).forEach(function (l) {
      named[l.id] = 1;
      row('<b>' + esc(t('Finish {name}', { name: nm(l) })) + '</b>', '<p class="kx-row-s">' + esc(figures(l, true)) + '</p>', go('/host/edit/' + l.id, 'Continue'));
    });
    if (!d.p.mobile) row('<b>' + esc(t('Add your mobile number')) + '</b>', '<p class="kx-row-s">' + esc(t('So we can reach you about your listings.')) + '</p>', go('/host/profile', 'Add'));
    // A listing already named above (a draft to finish, changes to make) is not listed a second time.
    var rest = d.main.concat(d.drafts).filter(function (l) { return !named[l.id]; }), show = rest.slice(0, 5);
    return '<section class="kx-sec"><div class="kx-sec-h"><h2>' + esc(t('Waiting for you')) + '</h2>' +
        (d.kt.length ? '<button type="button" class="kx-more" data-tab="messages">' + esc(t('All messages')) + '</button>' : '') + '</div>' +
        (rows.length ? '<ul class="kx-card kx-rows">' + rows.join('') + '</ul>' +
          (d.waiting.length > 5 ? '<p class="kx-muted">' + esc(t('{n} renters are waiting for your reply.', { n: d.waiting.length })) + '</p>' : '') :
          '<p class="kx-card kx-none">' + H.icon('check') + '<span><b>' + esc(t('No one is waiting.')) + '</b> ' +
            esc(t(d.kt.length ? 'Every renter has your answer.' : 'When a renter asks about your live listing, the message shows here and we email you.')) + '</span></p>') +
      '</section>' +
      (show.length || !d.ls.length ? '<section class="kx-sec"><div class="kx-sec-h"><h2>' + esc(t('Your listings')) + '</h2>' +
        (rest.length > show.length ? '<button type="button" class="kx-more" data-tab="listings">' + esc(t('See all {n}', { n: d.ls.length })) + '</button>' : '') + '</div>' +
        (show.length ? '<ul class="kx-card kl-list">' + show.map(function (l) { return listingRow(l, false); }).join('') + '</ul>' : emptyListings()) +
      '</section>' : '');
  }
  function numf(n) { return Number(n || 0).toLocaleString('en-PH'); }
  function emptyListings() {
    return '<p class="kx-card kx-none"><span>' + esc(t('You have no listing yet.')) + ' <a href="/host/new" data-link>' + esc(t('Add a listing')) + '</a></span></p>';
  }

  /* ---- A listing as a row: photo, name and where it stands. The two screens say different things about it, so a
   * Keeper with one house does not read the same card twice. Home: how it is doing (views, saves and renters who
   * wrote, or that we are checking it). Listings: what it is (area, price) and what can be done with it; the first
   * listing that needs the Keeper carries the dark button. ---- */
  function nextStep(l) { var s = ECS.STEPS.filter(function (x) { return !x.done(l); })[0]; return s ? s.label : ''; }
  function figures(l, full) {
    var x = dash.per[l.id] || {}, one = function (n, a, b) { return n === 1 ? t(a) : t(b, { n: numf(n) }); };
    if (l.status === 'live') return [one(x.views || 0, '1 view', '{n} views'), one(x.saves || 0, '1 save', '{n} saves'), one(x.msgs || 0, '1 renter wrote', '{n} renters wrote'), t('last 30 days')].join(' · ');
    if (l.status === 'draft') return ECS.ready(l) ? t('All 6 steps are done. Send it for review.') : t('{n} of 6 steps done', { n: ECS.stepsDone(l) }) + ' · ' + t('Next step: {step}', { step: t(nextStep(l)) });
    if (l.status === 'review') return t('We are checking it now. You will get an email within 1 day.');
    if (l.status === 'changes') return full ? statusNote(l) : '';   // on Home the note is in "Waiting for you", once
    return statusNote(l);
  }
  function needsKeeper(l) { return l.status === 'draft' || l.status === 'changes'; }
  function listingRow(l, full, lead) {
    var st = STATUS[l.status] || STATUS.draft, cover = l.photos && l.photos[0], price = ECS.priceFrom(l), name = l.name || t('Untitled listing');
    var fig = full ? (needsKeeper(l) || l.status === 'paused' || l.status === 'removed' ? figures(l, true) : '') : figures(l, false);
    var meta = [l.area, price ? t('from {p} a month', { p: H.peso(price) }) : ''].filter(Boolean).join(' · ');
    var href = '/host/edit/' + l.id + (l.status === 'draft' && ECS.ready(l) ? '?step=contact' : '');
    var inner = '<span class="kl-img">' + (cover ? '<img src="' + esc(photoUrl(cover)) + '" alt="" loading="lazy">' : H.icon('image')) + '</span>' +
      '<span class="kl-b"><span class="kl-t"><b>' + esc(name) + '</b><span class="kx-tag ' + st.cls + '">' + esc(t(st.label)) + '</span></span>' +
        (full || !fig ? '<span class="kl-m">' + esc(meta || t('No details yet')) + '</span>' : '') +
        (fig ? '<span class="kl-f">' + esc(fig) + '</span>' : '') + '</span>';
    if (!full) return '<li><a class="kl" href="' + href + '" data-link>' + inner + H.icon('chev-right') + '</a></li>';
    var main = l.status === 'draft' ? (ECS.ready(l) ? 'Send for review' : 'Continue') : l.status === 'changes' ? 'Update listing' : 'Edit';
    var act = function (attr, label) { return '<button type="button" class="kl-do" ' + attr + ' aria-label="' + esc(t(label) + ': ' + name) + '">' + esc(t(label)) + '</button>'; };
    return '<li class="kl-full" data-status="' + esc(l.status || 'draft') + '"><a class="kl" href="' + href + '" data-link>' + inner + '</a>' +
      '<div class="kl-act">' +
        (l.status === 'paused' ? '<button type="button" class="btn btn-ghost btn-sm" data-unpause="' + l.id + '">' + esc(t('Show again')) + '</button><a class="kl-do" href="' + href + '" data-link>' + esc(t('Edit')) + '</a>' :
          '<a class="btn ' + (lead ? 'btn-primary' : 'btn-ghost') + ' btn-sm" href="' + href + '" data-link>' + esc(t(main)) + '</a>') +
        (l.status === 'live' ? act('data-go="/room/' + l.id + '"', 'See it as a renter') + act('data-copy="/room/' + l.id + '"', 'Copy link') + act('data-pause="' + l.id + '"', 'Pause') : '') +
        (l.status === 'draft' ? act('data-del="' + l.id + '"', 'Delete draft') : '') +
      '</div></li>';
  }
  function tabListings() {
    var d = dash, F = [['all', 'All'], ['live', 'Live'], ['review', 'In review'], ['changes', 'Needs changes'], ['paused', 'Paused'], ['draft', 'Drafts']];
    var n = function (k) { return k === 'all' ? d.ls.length : d.ls.filter(function (l) { return l.status === k; }).length; };
    if (d.filter !== 'all' && !n(d.filter)) d.filter = 'all';
    if (!d.ls.length) return '<section class="kx-sec">' + emptyListings() + '</section>';
    var chips = F.filter(function (f) { return f[0] === 'all' || n(f[0]); });
    var list = d.main.concat(d.drafts).filter(function (l) { return d.filter === 'all' || l.status === d.filter; });
    var lead = list.filter(needsKeeper)[0];
    return '<section class="kx-sec">' +
      (chips.length > 2 ? '<div class="kx-chips" role="group" aria-label="' + esc(t('Show')) + '">' + chips.map(function (f) { return '<button type="button" aria-pressed="' + (d.filter === f[0]) + '" data-filter="' + f[0] + '">' + esc(t(f[1])) + ' <span>' + n(f[0]) + '</span></button>'; }).join('') + '</div>' : '') +
      '<ul class="kx-card kl-list">' + list.map(function (l) { return listingRow(l, true, l === lead); }).join('') + '</ul></section>';
  }

  /* ---- Messages: the whole inbox, right here (list, conversation, reply) ---- */
  function tabMessages() { return '<div class="kx-inbox"></div>'; }

  /* ---- Account: the plan, then the Keeper's own pages ---- */
  function planBlock() {
    var d = dash, paid = d.ls.filter(function (l) { return ECS.planOn(l); });
    var used = d.onFree ? Math.min(d.quota.used, d.quota.limit) : 0;
    return '<section class="kx-sec"><h2>' + esc(t('Your plan')) + '</h2><div class="kx-card kx-pad kx-plan">' +
      paid.map(function (l) { return '<p class="kx-plan-row"><b>' + esc(l.name || t('Untitled listing')) + '</b><span>' + esc(t('{plan} plan until {date}', { plan: l.plan.charAt(0).toUpperCase() + l.plan.slice(1), date: new Date(l.plan_until + 'T12:00:00').toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' }) })) + '</span></p>'; }).join('') +
      (d.onFree ? '<p class="kx-plan-name">' + esc(t('Free plan')) + '</p>' +
        '<div class="kx-meter" role="img" aria-label="' + esc(t('{n} of {max} new renters answered this month', { n: used, max: d.quota.limit })) + '"><i style="width:' + Math.round(used / d.quota.limit * 100) + '%"></i></div>' +
        '<p class="kx-muted">' + esc(t('{n} of {max} new renters answered this month', { n: used, max: d.quota.limit })) + '. ' + esc(t('Starts again on {date}.', { date: ECS.quotaResets() })) + '</p>' :
        paid.length ? '' : '<p class="kx-muted">' + esc(t('Plans add the Verified mark, a higher place in search and no limit on answers.')) + '</p>') +
      '<a class="btn btn-ghost btn-sm" href="/host/plans" data-link>' + esc(t('See plans')) + '</a></div></section>';
  }
  function linkRows(keeper) {
    var d = dash, r = function (href, label, sub) { return '<li><a href="' + esc(href) + '" data-link><div><b>' + esc(t(label)) + '</b>' + (sub ? '<small>' + esc(t(sub)) + '</small>' : '') + '</div>' + H.icon('chev-right') + '</a></li>'; };
    return '<ul class="kx-card kx-links">' +
      r('/host/profile', 'Your details', 'Name, mobile number, how renters reach you') +
      (keeper ? '' : r('/messages', 'Messages', 'Every conversation in one inbox')) +
      r('/listing-standards?from=keeper', 'Keeper standards', 'What we check before a listing goes live') +
      r('/help?from=keeper', 'Help', 'Answers and how to reach us') +
      (keeper ? '' : r('/rooms', 'Find a room', 'Near your school or work')) +
      (d.p.role === 'admin' && App.desk() ? r(App.desk(), 'Admin') : '') +
      (d.p.role === 'admin' || ECS.mode === 'demo' ? r('/host/review', ECS.mode === 'demo' ? 'Review queue (try the reviewer side)' : 'Review listings') : '') +
      '<li><button type="button" data-signout><div><b>' + esc(t('Log out')) + '</b></div>' + H.icon('logout') + '</button></li>' +
      '</ul>';
  }
  function tabAccount() {
    return planBlock() + '<section class="kx-sec"><h2>' + esc(t('Your account')) + '</h2>' + linkRows(true) + '</section>' + (ECS.mode === 'demo' ? outboxHtml(dash.out, true) : '');
  }

  /* ---- People with no listing: a short account page ---- */
  /* The renter's account page: the rooms they asked about (with the room's photo and where the conversation
   * stands), the rooms they saved, and their own details. One clear next step when there is nothing yet. */
  function renterHome() {
    var d = dash, name = d.p.full_name || d.user.name || '', saved = H.saved.ids().map(H.byId), fresh = d.rt.filter(function (th) { return th.waiting; }).length;
    var tile = function (href, icon, tone, big, label, hint) {
      return '<a class="kn rh-tile" href="' + esc(href) + '" data-link><span class="kn-ic ' + tone + '">' + H.icon(icon) + '</span><span class="kn-b"><b>' + big + '</b><span>' + esc(label) + '</span>' +
        (hint ? '<small>' + esc(hint) + '</small>' : '') + '</span>' + H.icon('chev-right') + '</a>';
    };
    var asked = d.rt.slice(0, 4).map(function (th) {
      var last = th.msgs[th.msgs.length - 1], mine = last.sender_role === th.role, r = th.room;
      return '<li><a class="ra' + (th.waiting ? ' wait' : '') + '" href="/messages/' + esc(th.q.id) + '" data-link>' +
        '<span class="ra-img">' + (r.photo ? '<img src="' + esc(H.photo(r.photo, 640)) + '" alt="" loading="lazy">' : H.icon('home')) + '</span>' +
        '<span class="ra-b"><span class="ra-top"><b>' + esc(r.name) + '</b><time>' + esc(ago(last.created_at)) + '</time></span>' +
          '<span class="ra-meta">' + esc([r.area, r.price ? t('from {p} a month', { p: H.peso(r.price) }) : ''].filter(Boolean).join(' · ')) + '</span>' +
          '<span class="ra-snip">' + esc((mine ? t('You') + ': ' : '') + (last.body || '')) + '</span>' +
          '<span class="ra-state ' + (th.waiting ? 'new' : '') + '"><i></i>' + esc(t(th.waiting ? 'The Keeper replied' : 'Waiting for the Keeper')) + '</span></span></a></li>';
    }).join('');
    var rooms = saved.slice(0, 3).map(function (r) {
      return '<li><a class="rs" href="/room/' + esc(r.id) + '" data-link><span class="rs-img">' + (r.photos && r.photos[0] ? '<img src="' + esc(H.photo(r.photos[0], 640)) + '" alt="" loading="lazy">' : H.icon('home')) + '</span>' +
        '<b>' + esc(r.name) + '</b><span>' + esc([r.price ? t('from {p} a month', { p: H.peso(r.price) }) : '', r.area].filter(Boolean).join(' · ')) + '</span></a></li>';
    }).join('');
    var row = function (href, icon, label, sub) {
      return '<li><a href="' + esc(href) + '" data-link><span class="rh-ic">' + H.icon(icon) + '</span><div><b>' + esc(t(label)) + '</b><small>' + esc(t(sub)) + '</small></div>' + H.icon('chev-right') + '</a></li>';
    };
    return '<div class="rh">' +
      '<div class="kn-row rh-tiles">' +
        tile('/messages', 'message', fresh ? 'brass' : 'green', numf(d.rt.length), t('Rooms you asked about'), fresh ? (fresh === 1 ? t('1 new reply') : t('{n} new replies', { n: fresh })) : '') +
        tile('/rooms?saved=1', 'heart', 'green', numf(saved.length), t('Saved rooms')) +
        '<a class="kn rh-tile rh-find" href="/rooms" data-link><span class="kn-ic">' + H.icon('search') + '</span><span class="kn-b"><b>' + esc(t('Find a room')) + '</b><span>' + esc(t('Near your school or work')) + '</span></span>' + H.icon('arrow-right') + '</a>' +
      '</div>' +
      '<div class="kh-cols rh-cols"><div class="kh-col">' +
        '<section class="kcard"><div class="kcard-h"><h2>' + esc(t('Rooms you asked about')) + (fresh ? ' <b class="count brass">' + fresh + '</b>' : '') + '</h2>' +
          (d.rt.length ? '<a class="kh-more" href="/messages" data-link>' + esc(t('All messages')) + '</a>' : '') + '</div>' +
          (asked ? '<ul class="ra-list">' + asked + '</ul>' :
            '<div class="rh-empty"><span>' + H.icon('message') + '</span><p><b>' + esc(t('No messages yet.')) + '</b> ' + esc(t('When you ask a Keeper about a room, the conversation shows here.')) + '</p>' +
              '<a class="btn btn-primary" href="/rooms" data-link>' + esc(t('Find a room')) + '</a></div>') +
        '</section>' +
        '<section class="kcard"><div class="kcard-h"><h2>' + esc(t('Saved rooms')) + '</h2>' +
          (saved.length > 3 ? '<a class="kh-more" href="/rooms?saved=1" data-link>' + esc(t('See all {n}', { n: saved.length })) + '</a>' : '') + '</div>' +
          (rooms ? '<ul class="rs-list">' + rooms + '</ul>' :
            '<div class="rh-empty"><span>' + H.icon('heart') + '</span><p><b>' + esc(t('Nothing saved yet.')) + '</b> ' + esc(t('Tap the heart on a room to keep it here and compare later.')) + '</p></div>') +
        '</section>' +
      '</div><div class="kh-col">' +
        '<section class="kcard rh-me"><span class="rh-av">' + esc(initials(name || '?')) + '</span><h2>' + esc(name || t('Your account')) + '</h2>' +
          '<p>' + esc([ECS.showMobile(d.p.mobile || ''), d.user.email].filter(Boolean).join(' · ')) + '</p>' +
          '<ul class="rh-links">' + row('/host/profile', 'user', 'Your details', 'Name and mobile number') + row('/messages', 'message', 'Messages', 'Every conversation in one inbox') + row('/help?from=keeper', 'info', 'Help', 'Answers and how to reach us') +
            (ECS.mode === 'demo' ? row('/host/review', 'check', 'Review queue (try the reviewer side)', 'Demo only') : '') +
            '<li><button type="button" class="rh-out" data-signout><span class="rh-ic">' + H.icon('logout') + '</span><div><b>' + esc(t('Log out')) + '</b></div></button></li>' + '</ul>' +
        '</section>' +
        '<a class="rh-keeper" href="/host/new" data-link><span class="rh-ic">' + H.icon('home') + '</span><b>' + esc(t('Have a place to rent out?')) + '</b>' +
          '<small>' + esc(t('Become a Keeper: add your boarding house in about 10 minutes.')) + '</small><span class="btn btn-brass btn-sm">' + esc(t('Add my place')) + '</span></a>' +
      '</div></div>' +
      (ECS.mode === 'demo' ? outboxHtml(d.out) : '') + '</div>';
  }

  /* Demo only: the emails the service would have sent, openable as they would look. */
  function outboxHtml(out, kx) {
    if (kx) return '<section class="kx-sec"><h2>' + esc(t('Emails in this demo')) + '</h2>' +
      (out.length ? '<p class="kx-muted">' + esc(t('On the real service these go to the inbox. Here you can open them as they would look.')) + '</p><ul class="kx-card kx-links kx-outbox">' + out.map(function (m) {
        return '<li><div><b>' + esc(EMAIL_NAMES[m.template] || m.template) + '</b><small>' + esc(m.to) + ' · ' + esc(new Date(m.at).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' })) + '</small></div>' +
          '<button type="button" class="btn btn-ghost btn-sm" data-email="' + esc(m.id) + '">' + esc(t('Open')) + '</button></li>';
      }).join('') + '</ul>' : '<p class="kx-muted">' + esc(t('None yet.')) + '</p>') + '</section>';
    return '<section class="kh-sec"><h2>' + esc(t('Emails in this demo')) + '</h2>' +
      (out.length ? '<p class="kh-muted">' + esc(t('On the real service these go to the inbox. Here you can open them as they would look.')) + '</p><ul class="outbox">' + out.map(function (m) {
        return '<li><span>' + H.icon('message') + '</span><div><b>' + esc(EMAIL_NAMES[m.template] || m.template) + '</b><small>' + esc(m.to) + ' · ' + esc(new Date(m.at).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' })) + '</small></div>' +
          '<button type="button" class="btn btn-ghost btn-sm" data-email="' + esc(m.id) + '">' + esc(t('Open')) + '</button></li>';
      }).join('') + '</ul>' : '<p class="kh-muted">' + esc(t('None yet.')) + '</p>') + '</section>';
  }
  var EMAIL_NAMES = { 'welcome': 'Welcome to ECStay (Keeper)', 'welcome-renter': 'Welcome to ECStay (renter)', 'listing-submitted': 'We got your listing', 'listing-live': 'Your listing is live', 'listing-needs-changes': 'A few changes needed', 'new-inquiry': 'New inquiry for your listing', 'inquiry-sent': 'Your message was sent (to the renter)', 'finish-your-listing': 'Finish your listing', 'sign-in-code': 'Your sign-in code' };

  // Fill a template from /emails/dist with sample-shaped data and open it in a new tab.
  HV.openEmail = function (m) {
    var win = window.open('', '_blank');
    fetch('/emails/dist/' + m.template).then(function (r) { if (!r.ok) throw new Error(); return r.text(); }).then(function (html) {
      var d = Object.assign({ site_url: location.origin, name: (ECS.user && ECS.user.name) || 'there', unsubscribe_url: location.origin + '/host/profile' }, m.data || {});
      d.listing_url = d.listing_url || location.origin + '/host'; d.edit_url = d.edit_url || location.origin + '/host';
      html = html.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, function (_, k) { return H.esc(d[k] != null ? d[k] : ''); });
      if (win) { win.document.open(); win.document.write(html); win.document.close(); }
    }).catch(function () { if (win) win.close(); H.toast(t('That email preview is not available.')); });
  };

  function bindDash(wrap) {
    var d = dash, again = function () { loadDash(d.host, d.user); };
    // The menu stays in view under the site header.
    var hdr = document.querySelector('.site-header'); if (hdr) { ['--kh', '--kx'].forEach(function (v) { wrap.style.setProperty(v + '-top', hdr.offsetHeight + 'px'); wrap.style.setProperty(v + '-extra', Math.max(0, Math.round(wrap.getBoundingClientRect().top + window.scrollY - hdr.offsetHeight)) + 'px'); }); }
    wrap.addEventListener('click', function (e) {
      var b;
      if ((b = e.target.closest('[data-thread]'))) {
        d.tab = 'messages'; d.open = b.getAttribute('data-thread');
        history.replaceState(history.state, '', '/host?tab=messages'); paintDash(); window.scrollTo(0, 0);
      }
      else if ((b = e.target.closest('[data-tab]'))) {
        var was = d.tab;
        d.tab = b.getAttribute('data-tab');
        history.replaceState(history.state, '', '/host' + (d.tab === 'overview' ? '' : '?tab=' + d.tab));
        // Coming back from Messages: read everything again, so a renter just answered is no longer shown as waiting.
        if (d.keeper && was === 'messages' && d.tab !== 'messages') { again(); window.scrollTo(0, 0); return; }
        paintDash();
        window.scrollTo(0, 0);
        // Keyboard focus stays on the section just chosen, in the menu it was chosen from.
        var menu = b.closest('.kx-nav') ? '.kx-nav' : b.closest('.kx-bar') ? '.kx-bar' : '';
        var on = menu && $(menu + ' [aria-current="page"]', d.host); if (on) on.focus({ preventScroll: true });
      }
      else if ((b = e.target.closest('[data-filter]'))) { d.filter = b.getAttribute('data-filter'); paintDash(); var f = $('.kx-chips [aria-pressed="true"]', d.host); if (f) f.focus(); }
      else if ((b = e.target.closest('[data-go]'))) go(b.getAttribute('data-go'));
      else if ((b = e.target.closest('[data-copy]'))) {
        var url = location.origin + b.getAttribute('data-copy');
        (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(function () { H.toast(t('Link copied')); }).catch(function () { window.prompt(t('Copy link'), url); });
      }
      else if ((b = e.target.closest('[data-pause]'))) ECS.setPaused(b.getAttribute('data-pause'), true).then(function () { H.toast(t('Paused. It no longer shows in search.')); again(); }).catch(function (x) { H.toast(x.message); });
      else if ((b = e.target.closest('[data-unpause]'))) ECS.setPaused(b.getAttribute('data-unpause'), false).then(function () { H.toast(t('Your listing shows in search again.')); again(); }).catch(function (x) { H.toast(x.message); });
      else if ((b = e.target.closest('[data-del]'))) {
        if (!window.confirm(t('Delete this draft? This cannot be undone.'))) return;
        ECS.deleteListing(b.getAttribute('data-del')).then(function () { H.toast(t('Draft deleted.')); again(); }).catch(function (x) { H.toast(x.message); });
      } else if ((b = e.target.closest('[data-email]'))) {
        var id = b.getAttribute('data-email');
        ECS.outbox().then(function (o) { var m = o.filter(function (x) { return x.id === id; })[0]; if (m) HV.openEmail(m); });
      }
    });
  }

  /* ================= /host/profile ================= */
  // First and last name for the form: as saved, else a best guess from the one-line name (Google gives one line).
  // "Juan Dela Cruz" -> Juan / Dela Cruz. They can correct it before saving.
  var NAME_PARTICLES = /^(de|del|dela|delos|de\.|los|la|san|sta\.?|santa|van|von|da|di)$/i;
  function splitName(p, user) {
    if (p.first_name || p.last_name) return [p.first_name || '', p.last_name || ''];
    var w = String(p.full_name || user.name || '').trim().split(/\s+/).filter(Boolean);
    if (w.length < 2) return [w[0] || '', ''];
    var i = w.length - 1;
    while (i > 1 && NAME_PARTICLES.test(w[i - 1])) i--;
    return [w.slice(0, i).join(' '), w.slice(i).join(' ')];
  }
  HV.profile = function (host) {
    needUser(host, function (user) {
      var welcome = /[?&]welcome=1/.test(location.search), next = nextParam();
      ECS.profile().then(function (p) {
        p = p || {};
        // Keeper or renter: on first sign-in, by where they were going (listing a place, or the Keeper home);
        // later, by whether they have listings. It picks the wording and the welcome email.
        var keeper = welcome ? /^\/(host|list)(\/|\?|$)/.test(next) && !/^\/host\/profile/.test(next)
          : !!(H.store.get('ecs-keeper', false) || p.joined_as === 'keeper');
        var nm = splitName(p, user);
        host.innerHTML = HV.demoBar() +
          (welcome ? '<div class="auth">' + authBg() + '<a href="/" class="auth-logo" data-link data-home aria-label="ECStay, home"><img src="/assets/brand/ecstay-mark.svg" width="54" height="36" alt=""><span class="logo-word">ECStay</span></a>' + '<div class="auth-card auth-details">' : '<div class="host-wrap host-narrow kx-sub">') +
            (welcome ? '<h1>' + esc(t('A few details first')) + '</h1><p class="auth-sub">' + esc(keeper ? t('So our team can reach you about your listing. Your mobile number is never shown publicly.') : t('So Keepers and our team can reach you. Your mobile number is never shown publicly.')) + '</p>'
              : HV.back('account') + '<h1>' + esc(t('Your details')) + '</h1>') +
            '<form class="host-form" novalidate>' +
              '<div class="field-pair">' +
                '<label class="field"><span>' + esc(t('First name')) + '</span><input name="first_name" autocomplete="given-name" autocapitalize="words" maxlength="40" value="' + esc(nm[0]) + '" required></label>' +
                '<label class="field"><span>' + esc(t('Last name')) + '</span><input name="last_name" autocomplete="family-name" autocapitalize="words" maxlength="40" value="' + esc(nm[1]) + '" required></label>' +
              '</div>' +
              (welcome || !(p.email || user.email) ? '' : '<label class="field"><span>' + esc(t('Email')) + '</span><input value="' + esc(p.email || user.email || '') + '" disabled></label>') +
              '<label class="field"><span>' + esc(t('Mobile number')) + '</span><input name="mobile" type="tel" inputmode="tel" autocomplete="tel" maxlength="16" placeholder="0917 123 4567" value="' + esc(ECS.showMobile(p.mobile || user.phone || '')) + '" required></label>' +
              '<fieldset class="field"><legend>' + esc(t(keeper ? 'How should renters and our team reach you?' : 'How should Keepers and our team reach you?')) + '</legend><div class="chip-wrap">' +
                chip('radio', 'contact_pref', 'text', t('Text me'), p.contact_pref === 'text') + chip('radio', 'contact_pref', 'call', t('Call me'), p.contact_pref === 'call') + chip('radio', 'contact_pref', 'either', t('Either'), !p.contact_pref || p.contact_pref === 'either') +
              '</div></fieldset>' +
              (keeper ? '<label class="check"><input type="checkbox" name="marketing_ok"' + (p.marketing_ok !== false ? ' checked' : '') + '><span>' + esc(t('Send me tips and reminders about my listings by email. I can turn this off anytime.')) + '</span></label>' : '') +
              '<p class="field-err" role="alert" hidden></p>' +
              '<button type="submit" class="btn btn-primary ' + (welcome ? 'btn-block' : 'btn-lg') + '">' + esc(t(welcome ? 'Continue' : 'Save')) + '</button>' +
            '</form>' +
            (welcome ? '<p class="auth-legal">' + esc(t('Signed in as {email}', { email: p.email || ECS.who(user) })) + '</p></div>' : '') +
            (welcome ? '' : '<section class="host-sec"><h2>' + esc(t('Account')) + '</h2>' +
              '<button type="button" class="btn btn-ghost" data-signout>' + H.icon('logout') + '<span>' + esc(t('Log out')) + '</span></button>' +
              '<p class="host-muted">' + t('To delete your account and listings, {link}. We\'ll confirm by email.', { link: '<a href="/contact?topic=privacy" data-link>' + esc(t('send us a request')) + '</a>' }) + '</p></section>') +
          '</div>';
        var f = $('form', host), e = $('.field-err', f);
        f.addEventListener('submit', function (ev) {
          ev.preventDefault();
          var tidy = function (v) { return v.trim().replace(/\s+/g, ' '); };
          var first = tidy(f.first_name.value), last = tidy(f.last_name.value), mob = ECS.mobile(f.mobile.value);
          if (!first) { err(e, t('Please enter your first name.')); f.first_name.focus(); return; }
          if (!last) { err(e, t('Please enter your last name.')); f.last_name.focus(); return; }
          if (!mob) { err(e, t('Please enter a mobile number like 0917 123 4567.')); f.mobile.focus(); return; }
          err(e, '');
          var b = $('button[type=submit]', f); busy(b, true, t('Saving'));
          var row = { first_name: first, last_name: last, full_name: (first + ' ' + last).slice(0, 80), mobile: mob, contact_pref: (f.querySelector('[name=contact_pref]:checked') || {}).value || 'either' };
          if (f.marketing_ok) row.marketing_ok = f.marketing_ok.checked;
          if (welcome && !p.joined_as) row.joined_as = keeper ? 'keeper' : 'renter';
          ECS.saveProfile(row)
            .then(function () { if (ECS.user) ECS.user.name = row.full_name; document.dispatchEvent(new CustomEvent('ecs:auth')); if (welcome) go(next); else { busy(b, false); H.toast(t('Saved')); } })
            .catch(function (x) { busy(b, false); err(e, x.message); });
        });
      });
    });
  };

  /* ================= /host/new, /host/edit/:id: the listing editor ================= */
  var PLACE_TYPES = ['Boarding house', 'Dormitory', 'Apartment', 'House'];
  var GENDERS = [['female', 'Female only'], ['male', 'Male only'], ['mixed', 'Mixed']];
  var BILLS = [['included', 'Included in rent'], ['meter', 'Own meter'], ['shared', 'Shared, split by tenants']];
  var CURFEW = ['', '21:00', '22:00', '23:00', '00:00'];
  var VISITORS = [['allowed', 'Allowed'], ['daytime', 'Daytime only'], ['none', 'Not allowed']];
  var YESNO = [['yes', 'Allowed'], ['no', 'Not allowed']];
  // Roughly the middle of each area in the list (lat, lng): only to bring the map there before a pin exists. It places nothing.
  /* Area centres for the pin step. The seven below are set by hand; the rest (about 1,900 barangays, districts and
   * subdivisions of Davao City, from OpenStreetMap) load only when a Keeper opens the location step. */
  var AREAS = null, areasAsked = null;
  function areaKey(v) { return String(v || '').toLowerCase().replace(/\u00f1/g, 'n').replace(/\b(barangay|brgy|bgy)\b\.?/g, ' ').replace(/[^a-z0-9]+/g, ''); }
  function loadAreas() {
    if (!areasAsked) areasAsked = fetch('/assets/data/davao-areas.json').then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { AREAS = (j && j.at) || {}; }).catch(function () { AREAS = {}; });
    return areasAsked;
  }
  function areaAt(v) {
    var one = function (x) { var k = areaKey(x); return k.length < 3 ? null : AREA_HAND[k] || (AREAS && AREAS[k]) || null; };
    // part of a name ("Catalunan" for Catalunan Grande): the shortest name that starts with what was typed
    var part = function (x) {
      var k = areaKey(x), best = ''; if (k.length < 5 || !AREAS) return null;
      for (var n in AREAS) if (n.lastIndexOf(k, 0) === 0 && (!best || n.length < best.length)) best = n;
      return best ? AREAS[best] : null;
    };
    return one(v) || one(String(v || '').split(',')[0]) || part(String(v || '').split(',')[0]);
  }
  var AREA_AT = { 'poblacion': [7.0700, 125.6090], 'bajada': [7.0880, 125.6120], 'obrero': [7.0840, 125.6150], 'matina': [7.0600, 125.5900], 'ma-a': [7.0890, 125.5830], 'mintal': [7.0910, 125.5020], 'buhangin': [7.1110, 125.6150] };
  var AREA_HAND = {}; Object.keys(AREA_AT).forEach(function (k) { AREA_HAND[areaKey(k)] = AREA_AT[k]; });

  /* Streets for the pin step: where each named street of Davao City is (about 3,800 names from OpenStreetMap, built
   * by tools/r5b_streets.py into assets/data/davao-streets.json). Loaded only when a Keeper opens the location step.
   * Typing the street address brings the map to that street; it never places the pin. Nothing typed leaves the
   * browser: the address is looked up in this file. streetKey() must stay the same as norm() in the build script. */
  var STREETS = null, streetsAsked = null;
  function loadStreets() {
    if (!streetsAsked) streetsAsked = fetch('/assets/data/davao-streets.json').then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { STREETS = (j && j.at) || {}; }).catch(function () { STREETS = {}; });
    return streetsAsked;
  }
  var ST_WORD = { st: 'street', str: 'street', ave: 'avenue', av: 'avenue', rd: 'road', dr: 'drive', drv: 'drive', blvd: 'boulevard', ext: 'extension', extn: 'extension', hwy: 'highway', hiway: 'highway', ln: 'lane',
    sto: 'santo', sta: 'santa', gen: 'general', gov: 'governor', pres: 'president', sen: 'senator', mt: 'mount' };
  var ST_KIND = { street: 1, avenue: 1, road: 1, drive: 1, boulevard: 1, lane: 1 };
  function streetWords(v) {
    var x = String(v || '').toLowerCase().replace(/\u00f1/g, 'n');
    if (x.normalize) x = x.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
    return x.replace(/[.'\u2019`]/g, '').replace(/\(.*?\)/g, ' ').split(/[^a-z0-9]+/).filter(Boolean);
  }
  function streetKey(v) {
    var tok = (typeof v === 'string' ? streetWords(v) : v).map(function (x, i) { return i === 0 && x === 'st' ? 'saint' : i === 0 && x === 'dr' ? 'doctor' : ST_WORD.hasOwnProperty(x) ? ST_WORD[x] : x; });
    var bare = tok.filter(function (x) { return !ST_KIND.hasOwnProperty(x); }).join('');
    return bare.length >= 3 && !/^\d+$/.test(bare) ? bare : tok.join('');
  }
  // The street named in an address, as [lat, lng], or null. `near` is the centre of the area the Keeper chose: when
  // several streets share the name, the nearest one counts, and one far from that area is not theirs.
  var HOUSE_WORD = /^(blk|block|lot|lt|phase|ph|purok|prk|door|unit|rm|room|bldg|building|km|no|zone|sitio)$/;
  function streetAt(v, near) {
    if (!STREETS) return null;
    var found = null;
    var pick = function (words) {
      var k = words.length ? streetKey(words) : '', pts = k.length >= 3 && STREETS.hasOwnProperty(k) ? STREETS[k] : null, best = null, bd = Infinity, i;
      if (k.length < 3) return null;
      if (near) {
        var scan = function (p, within) {
          for (var j = 0; j < p.length; j += 2) { var dkm = H.km({ lat: near[0], lng: near[1] }, { lat: p[j], lng: p[j + 1] }); if (dkm <= within && dkm < bd) { bd = dkm; best = [p[j], p[j + 1]]; } }
        };
        if (pts) scan(pts, 6);
        // People leave out the initials ("Mabini St" for A. Mabini Street, "Recto" for C.M. Recto Street): a name
        // that ends with what was typed, after at most three letters, close to the chosen area. It counts when the
        // street of exactly that name is not within 2 km.
        if (bd > 2 && k.length >= 4) for (var n in STREETS) if (n.length > k.length && n.length <= k.length + 3 && n.slice(-k.length) === k) scan(STREETS[n], 3);
        return best;
      }
      if (!pts) return null;
      // no area yet: only a street that is in one place
      for (i = 2; i < pts.length; i += 2) if (H.km({ lat: pts[0], lng: pts[1] }, { lat: pts[i], lng: pts[i + 1] }) > 1.5) return null;
      return [pts[0], pts[1]];
    };
    String(v || '').split(/,|;|\bcorner\b|\bcor\b\.?|\bkanto\b|\bnear\b/i).some(function (part) {
      var w = streetWords(part);
      // the house number and "Blk 4 Lot 12", "Purok 5", "Door 3" in front of the street name
      for (;;) {
        if (w.length && /^\d+[a-z]?$/.test(w[0])) w.shift();
        else if (w.length > 1 && HOUSE_WORD.test(w[0]) && /^\d+[a-z]?$|^[a-z]$/.test(w[1])) w.splice(0, 2);
        else break;
      }
      if (!w.length) return false;
      found = pick(w);
      // a name followed by "St", "Ave", "Road"... inside a longer line ("near Mabini St")
      for (var j = 1; !found && j < w.length; j++) {
        var kind = ST_WORD.hasOwnProperty(w[j]) ? ST_WORD[w[j]] : w[j];
        if (!ST_KIND.hasOwnProperty(kind) && kind !== 'extension' && kind !== 'highway') continue;
        for (var i = Math.max(0, j - 4); !found && i < j; i++) found = pick(w.slice(i, j + 1));
      }
      return !!found;
    });
    return found;
  }

  HV.editor = function (host, id) {
    HV.leave();
    needUser(host, function () {
      // "Add a listing" opens a draft nobody has typed in yet, if there is one, instead of making one more blank listing.
      var fresh = function () { return ECS.saveListing({ rooms: [], amenities: [], photos: [], rules: {} }); };
      var blank = function (x) { return (!x.status || x.status === 'draft') && !String(x.name || '').trim() && !String(x.area || '').trim() && !String(x.description || '').trim() && !(x.rooms || []).length && !(x.photos || []).length && typeof x.lat !== 'number'; };
      var p = id ? ECS.listing(id) : ECS.myListings().then(function (ls) { var b = (ls || []).filter(blank)[0]; return b ? ECS.listing(b.id) : fresh(); }, fresh);
      Promise.all([p, ECS.profile().catch(function () { return {}; })]).then(function (r) {
        var l = r[0], prof = r[1] || {};
        if (!id) { history.replaceState(null, '', '/host/edit/' + l.id); }
        // The profile mobile is this listing's contact number unless they change it (saved, not just shown).
        openEditor(host, l, !l.contact_mobile && prof.mobile ? { contact_mobile: prof.mobile } : null);
      }).catch(function (x) { host.innerHTML = HV.demoBar() + '<div class="host-wrap"><p class="host-error">' + esc(x.message) + '</p>' + HV.back('listings') + '</div>'; });
    });
  };

  /* A field marks itself (red or green) when it is left. When that happens because a button or chip is being pressed,
   * the mark waits until the press is over: a red message appearing first would move the button away from the
   * pointer, and the click would be lost. */
  var ptrDown = false, ptrLater = null;
  document.addEventListener('pointerdown', function () { ptrDown = true; }, true);
  document.addEventListener('pointerup', function () { ptrDown = false; if (ptrLater) { var fn = ptrLater; ptrLater = null; setTimeout(fn, 0); } }, true);
  document.addEventListener('pointercancel', function () { ptrDown = false; ptrLater = null; }, true);
  function afterPress(fn) { if (ptrDown) ptrLater = fn; else fn(); }

  function openEditor(host, l, prefill) {
    var steps = ECS.STEPS, cur = 0, saveT = 0, pending = {}, picker = null, saving = null, seen = {}, visited = {}, leaveStep = null;
    // Each room type has its own advance, deposit and move-in month (since 19 Nov 2026). Older listings had one set
    // for the whole place: it is copied into each room here, and saved the next time the rooms change.
    l.rooms = (l.rooms || []).map(function (r) {
      return Object.assign({ advance: l.advance_months != null ? l.advance_months : null, deposit: l.deposit_months != null ? l.deposit_months : null, from: l.available_from || null }, r);
    });
    var want = new URLSearchParams(location.search).get('step');
    steps.forEach(function (s, i) { if (s.id === want) cur = i; });
    if (!want) { for (var i = 0; i < steps.length; i++) { if (!steps[i].done(l)) { cur = i; break; } } }
    editor = { destroy: function () { clearTimeout(saveT); if (leaveStep) { leaveStep(); leaveStep = null; } if (picker) picker.destroy(); flush(); } };

    function flush() {
      clearTimeout(saveT);
      var patch = pending; pending = {};
      if (!Object.keys(patch).length) return saving || Promise.resolve(l);
      patch.id = l.id;
      setSaved('saving');
      saving = ECS.saveListing(patch).then(function (x) {
        Object.keys(x).forEach(function (k) { if (!(k in pending)) l[k] = x[k]; });
        setSaved('saved'); paintNav(); return l;
      }).catch(function (x) { setSaved('error', x.message); throw x; });
      return saving;
    }
    function set(k, v) { l[k] = v; pending[k] = v; clearTimeout(saveT); saveT = setTimeout(flush, 700); setSaved('dirty'); paintNav(); }
    function setSaved(state, msg) {
      var el = $('.ed-saved', host); if (!el) return;
      el.className = 'ed-saved is-' + state;
      el.textContent = state === 'saving' ? t('Saving…') : state === 'saved' ? t('Saved') : state === 'error' ? (msg || t('Not saved. Check your connection.')) : '';
    }

    /* The editor page: the six steps listed on the left (wide screens) or behind one bar at the top (phones:
     * "2 of 6 · Location", which opens the same list), the form, and on wide screens the listing as renters will
     * see it. Progress is shown one way: the step list. */
    function stepsOpen(on) {
      var ed = $('.ex', host), b = $('[data-steps]', host); if (!ed || !b) return;
      ed.classList.toggle('steps-open', on); b.setAttribute('aria-expanded', String(on));
    }
    function shell() {
      host.innerHTML = HV.demoBar() +
        '<div class="ex">' +
          '<header class="ex-top">' +
            '<a class="ex-close" href="/host?tab=listings" data-link aria-label="' + esc(t('Listings')) + '">' + H.icon('arrow-left') + '</a>' +
            '<button type="button" class="ex-where" data-steps aria-expanded="false" aria-controls="ex-steps"><span></span>' + H.icon('chev-down') + '</button>' +
          '</header>' +
          '<aside class="ex-side" id="ex-steps">' + HV.back('listings', true) +
            '<p class="ex-kind">' + esc(t(l.status === 'draft' || !l.status ? 'New listing' : 'Your listing')) + '</p>' +
            '<p class="ex-name"></p><ol class="ex-steps" aria-label="' + esc(t('The six steps')) + '"></ol>' +
            '<p class="ex-auto">' + H.icon('check') + '<span>' + esc(t('Saved as you type. You can leave and come back.')) + '</span></p></aside>' +
          '<div class="ex-main"><form class="ed-form" novalidate></form>' +
            '<div class="ex-foot"><button type="button" class="btn btn-ghost" data-prev>' + esc(t('Back')) + '</button><span class="ed-saved" aria-live="polite"></span>' +
            '<button type="button" class="btn btn-primary" data-next></button></div></div>' +
          '<aside class="ex-live" aria-label="' + esc(t('How renters will see it')) + '"></aside>' +
        '</div>';
      // The step column stays in view under the site header (and under the demo bar when there is one).
      var hdr = document.querySelector('.site-header'), ed = $('.ex', host), hh = hdr ? hdr.offsetHeight : 81;
      ed.style.setProperty('--ex-top', hh + 'px'); ed.style.setProperty('--ex-extra', Math.max(0, Math.round(ed.getBoundingClientRect().top + window.scrollY - hh)) + 'px');
      $('.ex-steps', host).addEventListener('click', function (e) { var b = e.target.closest('[data-step]'); if (b) show(+b.getAttribute('data-step')); });
      $('[data-steps]', host).addEventListener('click', function () { stepsOpen(!ed.classList.contains('steps-open')); });
      ed.addEventListener('click', function (e) { if (ed.classList.contains('steps-open') && !e.target.closest('.ex-side, .ex-top')) stepsOpen(false); });
      ed.addEventListener('keydown', function (e) { if (e.key === 'Escape' && ed.classList.contains('steps-open')) { stepsOpen(false); $('[data-steps]', host).focus(); } });
      $('[data-prev]', host).addEventListener('click', function () { if (cur > 0) show(cur - 1); else go('/host?tab=listings'); });
      $('[data-next]', host).addEventListener('click', function () {
        if (cur < steps.length - 1) { if (!validate(true)) return; show(cur + 1); }
        else submit(this);
      });
    }
    function paintNav() {
      var nav = $('.ex-steps', host); if (!nav) return;
      nav.innerHTML = steps.map(function (s, i) {
        var done = s.done(l), todo = !done && visited[s.id] && i !== cur;
        return '<li><button type="button" data-step="' + i + '"' + (i === cur ? ' aria-current="step"' : '') + ' class="' + (done ? 'is-done' : todo ? 'is-todo' : '') + '">' +
          '<span class="ex-n">' + (done ? H.icon('check') : i + 1) + '</span><span class="ex-l">' + esc(t(s.label)) + '</span>' +
          (done ? '<span class="vh">' + esc(t('(done)')) + '</span>' : todo ? '<span class="ex-todo">' + esc(t('Not finished')) + '</span>' : '') + '</button></li>';
      }).join('');
      $('.ex-name', host).textContent = l.name || '';
      $('.ex-where span', host).innerHTML = '<b>' + esc(t('{n} of {m}', { n: cur + 1, m: steps.length })) + '</b> · ' + esc(t(steps[cur].label));
      // The listing as renters will see it, filled in as the Keeper types. Nothing to show yet: no panel.
      var cover = l.photos && l.photos[0], price = ECS.priceFrom(l), nph = (l.photos || []).length;
      var line = [l.area, l.place_type ? t(l.place_type) : '', l.gender ? H.genderLabel(l.gender) : ''].filter(Boolean).join(' · ');
      var live = $('.ex-live', host), html = !(cover || l.name || price || line) ? '' : '<p class="ex-live-h">' + esc(t('How renters will see it')) + '</p>' +
        '<div class="ex-lv"><div class="ex-lv-img' + (cover ? '' : ' none') + '">' + (cover ? '<img src="' + esc(photoUrl(cover)) + '" alt="">' : '<span>' + H.icon('image') + '<small>' + esc(t('Your cover photo')) + '</small></span>') +
          (nph > 1 ? '<i>' + esc(t('{n} photos', { n: nph })) + '</i>' : '') + '</div>' +
        '<div class="ex-lv-b"><b class="' + (l.name ? '' : 'ghost') + '">' + esc(l.name || t('The name of your place')) + '</b>' +
          '<span class="' + (line ? '' : 'ghost') + '">' + esc(line || t('Area, type of place, who can stay')) + '</span>' +
          '<p class="' + (price ? '' : 'ghost') + '">' + (price ? '<b>' + esc(H.peso(price)) + '</b> ' + esc(t('/ month')) : esc(t('Your monthly price'))) + '</p></div></div>' +
        '<p class="ex-live-n">' + esc(t('This fills in as you go. Renters see it only after we approve the listing.')) + '</p>';
      if (live.getAttribute('data-html') !== html) { live.innerHTML = html; live.setAttribute('data-html', html); }
      var nx = $('[data-next]', host);
      nx.textContent = cur < steps.length - 1 ? t('Save and continue') : (l.status === 'live' || l.status === 'paused' || l.status === 'review' ? t('Save changes') : t('Send for review'));
    }
    function show(i) {
      if (leaveStep) { leaveStep(); leaveStep = null; }
      if (picker) { picker.destroy(); picker = null; }
      if (steps[cur]) visited[steps[cur].id] = true;
      cur = i; seen = {};
      stepsOpen(false);
      history.replaceState(null, '', '/host/edit/' + l.id + '?step=' + steps[i].id);
      // A fresh form per step, so one step's listeners never act on another step's fields.
      var old = $('.ed-form', host), f = old.cloneNode(false);
      old.parentNode.replaceChild(f, old);
      f.setAttribute('data-step-id', steps[i].id);
      f.innerHTML = FORMS[steps[i].id]();
      f.onsubmit = function (e) { e.preventDefault(); };
      BIND[steps[i].id] && BIND[steps[i].id](f);
      // A field shows if it is right or wrong once the Keeper has been in it (or tried to continue).
      f.addEventListener('focusout', function (e) { var el = e.target.closest('[data-f]'); if (el) { seen[fkey(el)] = true; afterPress(mark); } });
      f.addEventListener('change', function (e) { var el = e.target.closest('[data-f]'); if (el) seen[fkey(el)] = true; mark(); });
      f.addEventListener('input', function () { mark(); });
      $$('textarea', f).forEach(grow);
      paintNav();
      window.scrollTo(0, 0);
      var first = f.querySelector('input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]), textarea'); if (first && window.innerWidth >= 1024) first.focus({ preventScroll: true });
    }
    function curfewText(c) { return c ? t('Gate closes at {time}', { time: c === '00:00' ? '12:00 AM' : (parseInt(c, 10) - 12) + ':00 PM' }) : t('No curfew'); }
    // The schools and places within 3 km of the pin, nearest first (what the room page will say).
    function nearText() {
      if (typeof l.lat !== 'number') return '';
      var list = HAVN_SCHOOLS.concat(window.HAVN_LANDMARKS || []).map(function (s) { return { s: s, km: H.km(l, s) }; }).filter(function (x) { return x.km <= 3; }).sort(function (a, b) { return a.km - b.km; }).slice(0, 3);
      return list.length ? t('Near {places}', { places: list.map(function (x) { return x.s.short + ' (' + t('about {n} min walk', { n: H.walkMin(x.km) }) + ')'; }).join(', ') }) : '';
    }
    function fromLabel(v) { var ms = monthsAhead(13), m = ms.filter(function (x) { return x.v === v; })[0]; return m ? m.l : ms[0].l; }
    /* The last step: everything the Keeper entered, step by step, each with a way back to change it. */
    function reviewHtml() {
      var rules = l.rules || {}, am = l.amenities || [], ph = l.photos || [], bills = l.bills || {};
      var none = '<span class="rvw-none">' + esc(t('Not added yet')) + '</span>';
      var lab = function (list, v) { var o = list.filter(function (x) { return x[0] === v; })[0]; return o ? t(o[1]) : ''; };
      var row = function (k, v, cls) { return '<div' + (cls ? ' class="' + cls + '"' : '') + '><dt>' + esc(t(k)) + '</dt><dd>' + (v || none) + '</dd></div>'; };
      var sec = function (i, rows) {
        var s = steps[i], ok = s.done(l);
        return '<section class="rvw' + (ok ? '' : ' is-todo') + '"><div class="rvw-h"><h3>' + esc(t(s.label)) + '</h3>' + (ok ? '' : '<span class="rvw-flag">' + esc(t('Not finished')) + '</span>') +
          '<button type="button" class="rvw-edit" data-step-go="' + i + '" aria-label="' + esc(t(ok ? 'Edit' : 'Finish') + ': ' + t(s.label)) + '">' + esc(t(ok ? 'Edit' : 'Finish')) + '</button></div><dl>' + rows + '</dl></section>';
      };
      var rooms = (l.rooms || []).map(function (r) {
        var pay = moveIn(r);
        return '<div><dt>' + esc(t(r.type)) + '</dt><dd>' + (r.price >= 500 ? '<b>' + esc(t('{p} a month', { p: H.peso(r.price) })) + '</b>' : none) +
          (r.count >= 1 ? ' · ' + esc(t('{n} available', { n: r.count })) : '') + ' · ' + esc(fromLabel(r.from) === monthsAhead(1)[0].l ? t('Available now') : t('Available from') + ' ' + fromLabel(r.from)) +
          (pay ? '<small>' + esc(pay) + '</small>' : '') + '</dd></div>';
      }).join('');
      var house = [curfewText(rules.curfew || ''), rules.visitors ? t('Visitors') + ': ' + lab(VISITORS, rules.visitors) : '', rules.cooking ? t('Cooking in the room') + ': ' + lab(YESNO, rules.cooking) : '',
        rules.pets ? t('Pets') + ': ' + lab(YESNO, rules.pets) : '', rules.smoking ? t('Smoking') + ': ' + lab([['no', 'Not allowed'], ['outside', 'Outside only']], rules.smoking) : ''].filter(Boolean);
      return '<div class="rvw-all"><h2 class="ed-sub">' + esc(t('Check your listing')) + '</h2><p class="ed-help">' + esc(t('This is what renters will read. Tap Edit to change anything.')) + '</p>' +
        sec(0, row('Listing name', esc(l.name || '')) + row('Type of place', esc(l.place_type ? t(l.place_type) : '')) + row('Who can stay', esc(l.gender ? H.genderLabel(l.gender) : '')) +
          row('Description', esc((l.description || '').trim()), 'rvw-long')) +
        sec(1, row('Area or barangay', esc(l.area || '')) + row('Street address', esc(l.address || '')) +
          row('Pin on the map', typeof l.lat === 'number' ? '<div class="rvw-map" role="img" aria-label="' + esc(t('Map with your pin, as renters will see it')) + '"><span class="rvw-map-off">' + esc(t('Placed on the map')) + '</span></div>' +
            (nearText() ? '<small>' + esc(nearText()) + '</small>' : '') : '', 'rvw-pin')) +
        sec(2, (rooms || row('What do you rent out?', '')) +
          row('Bills', esc([bills.electric ? t('Electricity') + ': ' + lab(BILLS, bills.electric) : '', bills.water ? t('Water') + ': ' + lab(BILLS, bills.water) : ''].filter(Boolean).join(' · '))) ) +
        sec(3, row('What renters get', esc(am.map(function (k) { return HAVN_AMENITIES[k] ? t(HAVN_AMENITIES[k].label) : k; }).join(', '))) +
          row('House rules', rules.visitors ? esc(house.join(' · ')) : '') + (rules.other ? row('Other rules', esc(rules.other), 'rvw-long') : '')) +
        sec(4, '<div class="rvw-long"><dt>' + esc(ph.length === 1 ? t('1 photo') : t('{n} photos', { n: ph.length })) + '</dt><dd>' +
          (ph.length ? '<span class="rvw-ph">' + ph.map(function (p) { return '<img src="' + esc(photoUrl(p)) + '" alt="" loading="lazy">'; }).join('') + '</span>' : none) +
          (ph.length && ph.length < 5 ? '<small>' + esc(5 - ph.length === 1 ? t('Add 1 more photo (at least 5).') : t('Add {n} more photos (at least 5).', { n: 5 - ph.length })) + '</small>' : '') + '</dd></div>') +
      '</div>';
    }
    function validate(show) {
      var s = steps[cur]; if (s.done(l)) return true;
      if (!show) return false;
      var bad = mark(true), e = $('.ed-form > .field-err', host);
      if (e) err(e, !bad.length ? t(HINT[s.id]) : bad.length === 1 ? t('One thing still needs your attention. It is marked in red.') : t('{n} things still need your attention. They are marked in red.', { n: bad.length }));
      if (bad[0]) {
        bad[0].scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
        var x = bad[0].querySelector('input:not([type=hidden]):not([type=file]), textarea, select');
        if (x) setTimeout(function () { x.focus({ preventScroll: true }); }, 380);
      }
      return false;
    }
    // Which field a mark belongs to (room fields are per room type).
    function fkey(el) { var r = el.closest('.ed-room'); return (r ? r.getAttribute('data-type') + ':' : '') + el.getAttribute('data-f'); }
    function roomOf(type) { return (l.rooms || []).filter(function (x) { return x.type === type; })[0] || {}; }
    // Red with the reason when a field is missing or wrong, a green check when it is fine. `all` marks every field
    // (after a try to continue); otherwise only the fields the Keeper has been in. Returns the wrong ones.
    function mark(all) {
      var f = $('.ed-form', host), bad = [];
      if (!f || !CHECKS[steps[cur].id]) return bad;
      CHECKS[steps[cur].id]().forEach(function (c) {
        var el = f.querySelector(c[0]); if (!el) return;
        var k = fkey(el); if (all) seen[k] = true;
        var on = !!seen[k], ok = !!c[1](), m = el.querySelector(':scope > .f-msg');
        el.classList.toggle('is-bad', on && !ok); el.classList.toggle('is-ok', on && ok);
        if (on && !ok) {
          if (!m) { m = document.createElement('p'); m.className = 'f-msg'; el.appendChild(m); }
          m.innerHTML = H.icon('info') + '<span>' + esc(typeof c[2] === 'function' ? c[2]() : t(c[2])) + '</span>';
          bad.push(el);
        } else if (m) m.remove();
        $$('input:not([type=checkbox]):not([type=radio]), textarea, select', el).forEach(function (x) { if (on && !ok) x.setAttribute('aria-invalid', 'true'); else x.removeAttribute('aria-invalid'); });
      });
      var e = $('.ed-form > .field-err', host);
      if (e && !e.hidden && !f.querySelector('.is-bad') && steps[cur].done(l)) err(e, '');
      return bad;
    }
    // A text box that grows with what is typed (no dragging, no scroll inside it).
    function grow(ta) {
      var fit = function () { ta.style.height = 'auto'; ta.style.height = (ta.scrollHeight + 2) + 'px'; };
      ta.addEventListener('input', fit); requestAnimationFrame(fit);
    }
    var TYPE_HELP = {
      'Bedspace': 'One bed in a room shared with others. Priced per person.',
      'Shared room': 'A room for 2 or more people who share it. Priced per room.',
      'Private room': 'A room for one person or a couple. Priced per room.',
      'Studio': 'A small unit with its own CR and kitchen area. Priced per unit.',
    };
    function months(n, what) { return n === 1 ? t('1 month ' + what) : t('{n} months ' + what, { n: n }); }
    // What a renter pays to move in, as the room page shows it.
    function moveIn(r) {
      if (!(r.price >= 500) || r.advance == null || r.deposit == null) return '';
      var n = r.advance + r.deposit;
      if (!n) return t('No advance or deposit: renters pay only the monthly rent.');
      return t('To move in, a renter pays {total}: {parts}.', { total: H.peso(r.price * n), parts: [r.advance ? months(r.advance, 'advance') : '', r.deposit ? months(r.deposit, 'deposit') : ''].filter(Boolean).join(' + ') });
    }
    function roomCard(r) {
      var bed = r.type === 'Bedspace', studio = r.type === 'Studio';
      var terms = [['', 'Choose'], [0, 'None'], [1, '1 month'], [2, '2 months'], [3, '3 months']];
      var sel = function (k, val) { return '<select data-k="' + k + '">' + terms.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] !== '' && val != null && String(val) === String(o[0]) ? ' selected' : '') + '>' + esc(t(o[1])) + '</option>'; }).join('') + '</select>'; };
      return '<section class="ed-room" data-type="' + esc(r.type) + '">' +
        '<div class="ed-room-h"><h3>' + esc(t(r.type)) + '</h3><button type="button" class="ed-room-x" data-remove-type="' + esc(r.type) + '">' + H.icon('trash') + '<span>' + esc(t('Remove')) + '</span></button></div>' +
        '<div class="ed-grid">' +
          '<label class="field" data-f="price"><span>' + esc(t(bed ? 'Price per person a month (₱)' : studio ? 'Price per unit a month (₱)' : 'Price per room a month (₱)')) + '</span><input type="number" inputmode="numeric" min="500" step="50" data-k="price" value="' + (r.price || '') + '" placeholder="' + esc(t('e.g. {n}', { n: bed ? '2500' : '6000' })) + '"></label>' +
          '<label class="field" data-f="count"><span>' + esc(t(bed ? 'Beds available' : studio ? 'Units available' : 'Rooms available')) + '</span><input type="number" inputmode="numeric" min="1" max="200" data-k="count" value="' + (r.count || '') + '" placeholder="' + esc(t('e.g. {n}', { n: 1 })) + '"></label>' +
          '<label class="field" data-f="advance"><span>' + esc(t('Advance')) + '</span>' + sel('advance', r.advance) + '</label>' +
          '<label class="field" data-f="deposit"><span>' + esc(t('Deposit')) + '</span>' + sel('deposit', r.deposit) + '</label>' +
          '<label class="field ed-wide" data-f="from"><span>' + esc(t('Available from')) + '</span><select data-k="from">' + monthsAhead(13).map(function (m, i) { return '<option value="' + m.v + '"' + (r.from === m.v || (i === 0 && (!r.from || r.from < m.v)) ? ' selected' : '') + '>' + esc(m.l) + '</option>'; }).join('') + '</select></label>' +
        '</div><p class="ed-room-sum" data-sum>' + esc(moveIn(r)) + '</p></section>';
    }
    // What each step needs, field by field: [the field, is it right?, what to tell the Keeper when it is not].
    var CHECKS = {
      place: function () { return [
        ['[data-f=name]', function () { return (l.name || '').trim().length >= 4; }, 'Add the name of your place (at least 4 letters).'],
        ['[data-f=place_type]', function () { return !!l.place_type; }, 'Pick the type of place.'],
        ['[data-f=gender]', function () { return !!l.gender; }, 'Pick who can stay.'],
        ['[data-f=description]', function () { return (l.description || '').trim().length >= 40; }, function () { return t('Write {n} more characters (at least 40), so renters can picture the place.', { n: 40 - (l.description || '').trim().length }); }],
      ]; },
      location: function () { return [
        ['[data-f=area]', function () { return !!(l.area || '').trim(); }, 'Add the area or barangay.'],
        ['[data-f=address]', function () { return !!(l.address || '').trim(); }, 'Add the street address.'],
        ['[data-f=pin]', function () { return typeof l.lat === 'number' && typeof l.lng === 'number'; }, 'Tap the map where your house stands to place the pin.'],
      ]; },
      rooms: function () {
        var c = [['[data-f=types]', function () { return (l.rooms || []).length > 0; }, 'Pick at least one kind of room you rent out.']];
        (l.rooms || []).forEach(function (r) {
          var at = '.ed-room[data-type="' + r.type + '"] ';
          c.push([at + '[data-f=price]', function () { return roomOf(r.type).price >= 500; }, 'Add the monthly price (at least ₱500).'],
            [at + '[data-f=count]', function () { return roomOf(r.type).count >= 1; }, 'How many are available? At least 1.'],
            [at + '[data-f=advance]', function () { return roomOf(r.type).advance != null; }, 'Choose the advance, or None.'],
            [at + '[data-f=deposit]', function () { return roomOf(r.type).deposit != null; }, 'Choose the deposit, or None.']);
        });
        return c;
      },
      amenities: function () { return [
        ['[data-f=amenities]', function () { return (l.amenities || []).length >= 1; }, 'Pick at least one thing renters get.'],
        ['[data-f=visitors]', function () { return !!(l.rules && l.rules.visitors); }, 'Say whether visitors are allowed.'],
      ]; },
      photos: function () { return [
        ['[data-f=photos]', function () { return (l.photos || []).length >= 5; }, function () { var n = 5 - (l.photos || []).length; return n === 1 ? t('Add 1 more photo (at least 5).') : t('Add {n} more photos (at least 5).', { n: n }); }],
      ]; },
      contact: function () { return [
        ['[data-f=mobile]', function () { return !!ECS.mobile(l.contact_mobile); }, 'Add a mobile number like 0917 123 4567.'],
        ['[data-f=confirmed]', function () { return !!l.confirmed; }, 'Tick the box to confirm.'],
      ]; },
    };
    var HINT = {
      place: 'Add a name, the type of place, who can stay, and a description of at least 40 characters.',
      location: 'Add the area and street, then tap the map to place the pin on the house.',
      rooms: 'Add at least one room type with its monthly price and how many are available, plus the advance and deposit.',
      amenities: 'Pick at least one amenity and say whether visitors are allowed.',
      photos: 'Add at least 5 photos.',
      contact: 'Add a mobile number and tick the box to confirm.',
    };

    /* ---- Step forms ---- */
    function radios(name, opts, val) { return '<div class="chip-wrap">' + opts.map(function (o) { return chip('radio', name, o[0], t(o[1]), val === o[0]); }).join('') + '</div>'; }
    var FORMS = {
      place: function () {
        return '<h1>' + esc(t('Tell us about your place')) + '</h1>' +
          '<label class="field" data-f="name"><span>' + esc(t('Listing name')) + ' <small>' + esc(t('what renters see first, e.g. Bajada Ladies\' Boarding House')) + '</small></span><input name="name" maxlength="70" value="' + esc(l.name || '') + '"></label>' +
          '<fieldset class="field" data-f="place_type"><legend>' + esc(t('Type of place')) + '</legend>' + radios('place_type', PLACE_TYPES.map(function (x) { return [x, x]; }), l.place_type) + '</fieldset>' +
          '<fieldset class="field" data-f="gender"><legend>' + esc(t('Who can stay')) + '</legend>' + radios('gender', GENDERS, l.gender) + '</fieldset>' +
          '<label class="field" data-f="description"><span>' + esc(t('Description')) + ' <small>' + esc(t('at least 40 characters. What is it like to live here? What is nearby?')) + '</small></span><textarea name="description" class="ed-grow" maxlength="800" rows="5">' + esc(l.description || '') + '</textarea><small class="ed-count"></small></label>' +
          '<p class="field-err" role="alert" hidden></p>';
      },
      location: function () {
        return '<h1>' + esc(t('Where is it?')) + '</h1>' +
          '<label class="field" data-f="area"><span>' + esc(t('Area or barangay')) + '</span><input name="area" list="ed-areas" value="' + esc(l.area || '') + '" placeholder="' + esc(t('e.g. Bajada')) + '"><datalist id="ed-areas">' + HAVN_AREAS.map(function (a) { return '<option value="' + esc(a) + '">'; }).join('') + '</datalist></label>' +
          '<label class="field" data-f="address"><span>' + esc(t('Street address')) + ' <small>' + esc(t('shown to renters only after they contact you')) + '</small></span><input name="address" value="' + esc(l.address || '') + '" placeholder="' + esc(t('House number, street, barangay')) + '"></label>' +
          '<div class="field ex-pin" data-f="pin"><span>' + esc(t('Pin the exact spot')) + '</span>' +
            '<button type="button" class="btn ex-locate ed-locate">' + H.icon('pin') + '<span>' + esc(t('Use my current location')) + '</span></button>' +
            '<p class="ex-or">' + esc(t('The most exact way, if you are at the house now. Or zoom in until you see your street name, then tap where your house stands. You can drag the pin to fix it.')) + '</p>' +
            '<div class="ed-map"><div class="map-loading"></div></div>' +
            '<p class="ed-near"></p></div>' +
          '<p class="field-err" role="alert" hidden></p>';
      },
      rooms: function () {
        return '<h1>' + esc(t('Rooms and prices')) + '</h1>' +
          '<p class="ed-help">' + esc(t('Pick the kinds of room you rent out. Each one gets its own price, advance and deposit, so rooms with different terms are fine.')) + '</p>' +
          '<fieldset class="field" data-f="types"><legend>' + esc(t('What do you rent out?')) + ' <small>' + esc(t('pick all that you have')) + '</small></legend>' +
            '<div class="ed-types">' + HAVN_ROOM_TYPES.map(function (type) {
              return '<button type="button" class="ed-type" data-add-type="' + esc(type) + '" aria-pressed="false"><span class="ed-type-ic" aria-hidden="true">' + H.icon('plus') + H.icon('check') + '</span>' +
                '<b>' + esc(t(type)) + '</b><small>' + esc(t(TYPE_HELP[type])) + '</small></button>';
            }).join('') + '</div></fieldset>' +
          '<div class="ed-rooms"></div>' +
          '<h2 class="ed-sub">' + esc(t('Bills')) + ' <small>' + esc(t('for the whole place')) + '</small></h2>' +
          '<div class="ed-grid">' +
            '<label class="field"><span>' + esc(t('Electricity')) + '</span><select name="bill_electric">' + BILLS.map(function (o) { return '<option value="' + o[0] + '"' + ((l.bills || {}).electric === o[0] ? ' selected' : '') + '>' + esc(t(o[1])) + '</option>'; }).join('') + '</select></label>' +
            '<label class="field"><span>' + esc(t('Water')) + '</span><select name="bill_water">' + BILLS.map(function (o) { return '<option value="' + o[0] + '"' + ((l.bills || {}).water === o[0] ? ' selected' : '') + '>' + esc(t(o[1])) + '</option>'; }).join('') + '</select></label>' +
          '</div><p class="field-err" role="alert" hidden></p>';
      },
      amenities: function () {
        var rules = l.rules || {}, am = l.amenities || [], opt = ' <small>' + esc(t('optional')) + '</small>';
        return '<h1>' + esc(t('Amenities and house rules')) + '</h1>' +
          '<fieldset class="field" data-f="amenities"><legend>' + esc(t('What renters get')) + '</legend><div class="chip-wrap">' +
            Object.keys(HAVN_AMENITIES).map(function (k) { return chip('checkbox', 'amenities', k, t(HAVN_AMENITIES[k].label), am.indexOf(k) >= 0); }).join('') + '</div></fieldset>' +
          '<div class="ed-grid">' +
            '<label class="field"><span>' + esc(t('Curfew')) + '</span><select name="curfew">' + CURFEW.map(function (c) { return '<option value="' + c + '"' + ((rules.curfew || '') === c ? ' selected' : '') + '>' + esc(c ? t('Gate closes at {time}', { time: c === '00:00' ? '12:00 AM' : (parseInt(c, 10) - 12) + ':00 PM' }) : t('No curfew')) + '</option>'; }).join('') + '</select></label>' +
          '</div>' +
          '<fieldset class="field" data-f="visitors"><legend>' + esc(t('Visitors')) + '</legend>' + radios('visitors', VISITORS, rules.visitors) + '</fieldset>' +
          '<fieldset class="field"><legend>' + esc(t('Cooking in the room')) + opt + '</legend>' + radios('cooking', YESNO, rules.cooking) + '</fieldset>' +
          '<fieldset class="field"><legend>' + esc(t('Pets')) + opt + '</legend>' + radios('pets', YESNO, rules.pets) + '</fieldset>' +
          '<fieldset class="field"><legend>' + esc(t('Smoking')) + opt + '</legend>' + radios('smoking', [['no', 'Not allowed'], ['outside', 'Outside only']], rules.smoking) + '</fieldset>' +
          '<label class="field"><span>' + esc(t('Other rules')) + opt + '</span><textarea name="rules_other" rows="3" maxlength="400">' + esc(rules.other || '') + '</textarea></label>' +
          '<p class="field-err" role="alert" hidden></p>';
      },
      photos: function () {
        var shot = function (icon, label) { return '<li>' + H.icon(icon) + '<span>' + esc(t(label)) + '</span></li>'; };
        return '<h1>' + esc(t('Photos')) + '</h1><p class="ed-help">' + esc(t('Add 5 to 10 recent photos, taken in daylight. The first photo is the cover renters see in search.')) + '</p>' +
          '<div class="ex-shots"><p>' + esc(t('Renters look for these four:')) + '</p><ul>' +
            shot('door', 'The room, seen from the door') + shot('bed', 'The bed') + shot('bath', 'The CR') + shot('home', 'The outside and the gate') + '</ul></div>' +
          '<div class="field ed-ph-field" data-f="photos"><label class="ed-drop"><input type="file" class="vh" accept="image/*" multiple>' + H.icon('image') + '<span>' + esc(t('Add photos')) + '</span><small>' + esc(t('Choose them from your phone or computer. JPG or PNG, we resize them for you.')) + '</small></label>' +
          '<div class="ed-ph-bar" hidden><p class="ed-photo-n"></p><p class="ed-undo" role="status" hidden></p></div><ul class="ed-photos"></ul></div><p class="field-err" role="alert" hidden></p>';
      },
      contact: function () {
        return '<h1>' + esc(t('Contact and review')) + '</h1>' +
          (l.status === 'changes' && l.review_note ? '<p class="ed-note">' + H.icon('info') + '<span><b>' + esc(t('Our note:')) + '</b> ' + esc(l.review_note) + '</span></p>' : '') +
          '<label class="field" data-f="mobile"><span>' + esc(t('Mobile number for this listing')) + ' <small>' + esc(t('we send renters\' messages here by email too; it is not shown on the listing')) + '</small></span><input name="contact_mobile" type="tel" inputmode="tel" value="' + esc(ECS.showMobile(l.contact_mobile || '')) + '" placeholder="0917 123 4567"></label>' +
          reviewHtml() +
          '<label class="check ed-confirm" data-f="confirmed"><input type="checkbox" name="confirmed"' + (l.confirmed ? ' checked' : '') + '><span>' + t('These details are true, the photos are of this place, and I have the right to rent it out. I have read the {link}.', { link: '<a href="/listing-standards" target="_blank">' + esc(t('Keeper standards')) + '</a>' }) + '</span></label>' +
          (l.status === 'live' || l.status === 'paused' ? '<p class="ed-help">' + esc(t('Changes to a live listing are checked again before they show.')) + '</p>' : '') +
          '<p class="field-err" role="alert" hidden></p>';
      },
    };

    var BIND = {
      place: function (f) {
        var cnt = $('.ed-count', f), ta = f.description;
        var count = function () { cnt.textContent = t('{n} of 800 characters', { n: ta.value.length }); };
        count();
        f.addEventListener('input', function (e) {
          var n = e.target.name;
          if (n === 'name') set('name', e.target.value);
          if (n === 'description') { set('description', e.target.value); count(); }
        });
        f.addEventListener('change', function (e) { if (e.target.name === 'place_type' || e.target.name === 'gender') set(e.target.name, e.target.value); });
      },
      location: function (f) {
        var near = $('.ed-near', f);
        var paintNear = function () { var s = nearText(); near.innerHTML = s ? H.icon('walk') + '<span>' + esc(s) + '</span>' : ''; };
        paintNear();
        // Until there is a pin, the map moves to the area the Keeper names, and closer, to the street once the street
        // address names one we know, so the house is close by when they look. It only moves the map.
        var lastAt = '', areaT = 0;
        var spot = function () { var a = areaAt(l.area), st = streetAt(l.address, a); return st ? { at: st, zoom: 16.5 } : a ? { at: a, zoom: 14.5 } : null; };
        var toPlace = function (jump) {
          var p = spot(), k = p ? p.at.join() + '@' + p.zoom : '';
          if (k === lastAt) return; lastAt = k;
          if (!p || !picker || !picker.map || typeof l.lat === 'number') return;
          if (jump) picker.map.jumpTo({ center: [p.at[1], p.at[0]], zoom: p.zoom });
          else picker.map.flyTo({ center: [p.at[1], p.at[0]], zoom: p.zoom, duration: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 600 });
        };
        f.addEventListener('input', function (e) {
          if (e.target.name !== 'area' && e.target.name !== 'address') return;
          set(e.target.name, e.target.value);
          clearTimeout(areaT); areaT = setTimeout(toPlace, e.target.name === 'area' ? 350 : 600);
        });
        leaveStep = function () { clearTimeout(areaT); };
        Promise.all([loadAreas(), loadStreets()]).then(function () { if (document.body.contains(f)) { lastAt = ''; toPlace(); } });
        var hint = null;
        HavnMap.pick($('.ed-map', f), l, function (lat, lng) { set('lat', lat); set('lng', lng); paintNear(); if (hint) { hint.remove(); hint = null; } seen.pin = true; mark(); })
          .then(function (pk) {
            picker = pk; $('.ed-map .map-loading', f) && $('.ed-map .map-loading', f).remove();
            if (typeof l.lat !== 'number') {
              hint = document.createElement('p'); hint.className = 'ed-map-hint'; hint.innerHTML = H.icon('pin') + '<span>' + esc(t('Tap where your house stands')) + '</span>'; $('.ed-map', f).appendChild(hint);
              lastAt = ''; toPlace(true);
            }
          })
          .catch(function () { $('.ed-map', f).innerHTML = '<p class="map-fail">' + esc(t('The map could not load. Check your connection and open this step again.')) + '</p>'; });
        $('.ed-locate', f).addEventListener('click', function () {
          var b = this;
          if (!navigator.geolocation) { H.toast(t('Your browser cannot share your location.')); return; }
          busy(b, true, t('Finding your location'));
          navigator.geolocation.getCurrentPosition(function (pos) { busy(b, false); if (picker) picker.set(+pos.coords.latitude.toFixed(6), +pos.coords.longitude.toFixed(6)); },
            function () { busy(b, false); H.toast(t('Location not shared. Tap the map instead.')); }, { enableHighAccuracy: true, timeout: 10000 });
        });
      },
      rooms: function (f) {
        var wrap = $('.ed-rooms', f);
        var order = function (a, b) { return HAVN_ROOM_TYPES.indexOf(a.type) - HAVN_ROOM_TYPES.indexOf(b.type); };
        function paintRooms() {
          wrap.innerHTML = (l.rooms || []).map(roomCard).join('');
          $$('[data-add-type]', f).forEach(function (b) { var on = !!roomOf(b.getAttribute('data-add-type')).type; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
          mark();
        }
        // Rooms are saved as they are; the listing-wide advance and deposit follow the cheapest room (what search
        // and the price box show first) and "available from" is the earliest month of any room.
        function save(rooms) {
          rooms.sort(order); set('rooms', rooms);
          var base = rooms.filter(function (x) { return x.price; }).sort(function (a, b) { return a.price - b.price; })[0] || rooms[0];
          if (base && base.advance != null) set('advance_months', base.advance);
          if (base && base.deposit != null) set('deposit_months', base.deposit);
          var froms = rooms.map(function (x) { return x.from; }).filter(Boolean).sort();
          if (froms[0]) set('available_from', froms[0]);
        }
        function read() {
          save($$('.ed-room', f).map(function (card) {
            var g = function (k) { return card.querySelector('[data-k=' + k + ']').value; };
            return { type: card.getAttribute('data-type'), price: parseInt(g('price'), 10) || 0, count: parseInt(g('count'), 10) || 0,
              advance: g('advance') === '' ? null : +g('advance'), deposit: g('deposit') === '' ? null : +g('deposit'), from: g('from') };
          }));
          $$('.ed-room', f).forEach(function (card) { $('[data-sum]', card).textContent = moveIn(roomOf(card.getAttribute('data-type'))); });
        }
        function toggle(type) {
          var rooms = (l.rooms || []).slice(), at = rooms.map(function (x) { return x.type; }).indexOf(type);
          if (at >= 0) {
            var r = rooms[at];
            if ((r.price || r.count) && !window.confirm(t('Remove {type} and its price?', { type: t(type) }))) return;
            rooms.splice(at, 1);
          } else {
            // A new room type starts with the terms of the first one, so the Keeper only changes what differs.
            var like = rooms[0] || {};
            rooms.push({ type: type, price: 0, count: 0, advance: like.advance != null ? like.advance : null, deposit: like.deposit != null ? like.deposit : null, from: like.from || monthsAhead(1)[0].v });
          }
          seen.types = true; save(rooms); paintRooms();
          if (at < 0) { var card = f.querySelector('.ed-room[data-type="' + type + '"]'); if (card) { card.scrollIntoView({ block: 'nearest' }); card.querySelector('[data-k=price]').focus({ preventScroll: true }); } }
        }
        f.addEventListener('click', function (e) {
          var b = e.target.closest('[data-add-type], [data-remove-type]');
          if (b) toggle(b.getAttribute('data-add-type') || b.getAttribute('data-remove-type'));
        });
        f.addEventListener('input', function (e) { if (e.target.closest('.ed-room')) read(); });
        f.addEventListener('change', function (e) {
          if (e.target.closest('.ed-room')) { read(); return; }
          if (e.target.name === 'bill_electric' || e.target.name === 'bill_water') set('bills', { electric: f.bill_electric.value, water: f.bill_water.value });
        });
        paintRooms();
        if (!l.bills) set('bills', { electric: f.bill_electric.value, water: f.bill_water.value });
      },
      amenities: function (f) {
        function rules() { var r = Object.assign({}, l.rules || {}); ['visitors', 'cooking', 'pets', 'smoking'].forEach(function (k) { var c = f.querySelector('[name=' + k + ']:checked'); if (c) r[k] = c.value; }); r.curfew = f.curfew.value; r.other = f.rules_other.value; return r; }
        f.addEventListener('change', function (e) {
          if (e.target.name === 'amenities') set('amenities', $$('[name=amenities]:checked', f).map(function (x) { return x.value; }));
          else set('rules', rules());
        });
        f.addEventListener('input', function (e) { if (e.target.name === 'rules_other') set('rules', rules()); });
      },
      photos: function (f) {
        var list = $('.ed-photos', f), drop = $('.ed-drop', f), input = $('input[type=file]', f), n = $('.ed-photo-n', f), e = $('.field-err', f);
        // Each photo is a tile with its own row of controls under the picture (never on top of it). The first is the cover.
        function paint() {
          var ph = l.photos || [];
          list.innerHTML = ph.map(function (p, i) {
            return '<li><img src="' + esc(photoUrl(p)) + '" alt="' + esc(t('Photo {i} of {n}', { i: i + 1, n: ph.length })) + '">' +
              '<div class="ex-ph-act">' + (i === 0 ? '<span class="ex-cover">' + H.icon('check') + '<span>' + esc(t('Cover')) + '</span></span>' : '<button type="button" data-cover="' + i + '">' + esc(t('Make cover')) + '</button>') +
              '<button type="button" data-remove="' + i + '" aria-label="' + esc(t('Remove photo') + ' ' + (i + 1)) + '">' + esc(t('Remove')) + '</button></div></li>';
          }).join('');
          n.textContent = ph.length >= 5 ? t('{n} of {max} photos', { n: ph.length, max: MAX_PHOTOS }) : ph.length === 1 ? t('1 photo') : ph.length ? t('{n} photos', { n: ph.length }) : '';
          bar();
          drop.hidden = ph.length >= MAX_PHOTOS;
        }
        paint();
        /* Remove can be undone for a few seconds. The photo leaves the listing at once (and that is saved); its file
         * is deleted only when the Undo line goes away: after 8 seconds, on the next change to the photos, or when the
         * Keeper leaves this step. Undo puts it back where it was. */
        var gone = null, goneT = 0, undoEl = $('.ed-undo', f);
        function bar() { var u = $('.ed-undo', f); $('.ed-ph-bar', f).hidden = !(l.photos || []).length && (!u || u.hidden); }
        function forget() {
          clearTimeout(goneT);
          if (gone && gone.photo && gone.photo.path) ECS.removePhoto(gone.photo.path).catch(function () {});
          gone = null; undoEl.hidden = true; undoEl.innerHTML = ''; bar();
        }
        leaveStep = forget;
        function add(picked) {
          forget();
          picked = Array.prototype.slice.call(picked || []).filter(function (x) { return /^image\//.test(x.type || 'image/'); });
          var files = picked.slice(0, Math.max(0, MAX_PHOTOS - (l.photos || []).length));
          if (!files.length) return;
          err(e, picked.length > files.length ? t('A listing holds up to {max} photos, so only the first {n} were added.', { max: MAX_PHOTOS, n: files.length }) : '');
          var holder = files.map(function () { var li = document.createElement('li'); li.className = 'is-up'; li.innerHTML = '<span class="spin"></span>'; list.appendChild(li); return li; });
          files.reduce(function (pr, file, i) {
            return pr.then(function () {
              return ECS.uploadPhoto(l.id, file).then(function (ph) { set('photos', (l.photos || []).concat([ph])); }).catch(function (x) { err(e, x.message); }).then(function () { holder[i].remove(); });
            });
          }, Promise.resolve()).then(function () { paint(); flush(); input.value = ''; seen.photos = true; mark(); });
        }
        input.addEventListener('change', function () { add(input.files); });
        // Photos can also be dragged onto the box (computers).
        drop.addEventListener('dragover', function (ev) { ev.preventDefault(); drop.classList.add('is-over'); });
        drop.addEventListener('dragleave', function () { drop.classList.remove('is-over'); });
        drop.addEventListener('drop', function (ev) { ev.preventDefault(); drop.classList.remove('is-over'); if (ev.dataTransfer) add(ev.dataTransfer.files); });
        list.addEventListener('click', function (ev) {
          var b, ph = (l.photos || []).slice();
          if ((b = ev.target.closest('[data-cover]'))) { forget(); var k = +b.getAttribute('data-cover'); ph.unshift(ph.splice(k, 1)[0]); set('photos', ph); paint(); }
          else if ((b = ev.target.closest('[data-remove]'))) {
            forget();
            var j = +b.getAttribute('data-remove'); gone = { photo: ph.splice(j, 1)[0], at: j };
            set('photos', ph); paint(); seen.photos = true; mark();
            undoEl.innerHTML = '<span>' + esc(t('Photo removed.')) + '</span><button type="button" data-undo>' + esc(t('Undo')) + '</button>'; undoEl.hidden = false; bar();
            goneT = setTimeout(forget, 8000);
          }
        });
        undoEl.addEventListener('click', function (ev) {
          if (!ev.target.closest('[data-undo]') || !gone) return;
          var ph = (l.photos || []).slice(), back = gone; gone = null; forget();
          ph.splice(Math.min(back.at, ph.length), 0, back.photo);
          set('photos', ph); paint(); seen.photos = true; mark();
          var again = list.querySelector('li:nth-child(' + (Math.min(back.at, ph.length - 1) + 1) + ') [data-remove]'); if (again) again.focus();
        });
      },
      contact: function (f) {
        f.addEventListener('input', function (e) { if (e.target.name === 'contact_mobile') set('contact_mobile', ECS.mobile(e.target.value) || e.target.value.trim()); });
        f.addEventListener('change', function (e) { if (e.target.name === 'confirmed') set('confirmed', e.target.checked); });
        f.addEventListener('click', function (e) { var b = e.target.closest('[data-step-go]'); if (b) show(+b.getAttribute('data-step-go')); });
        // Where renters will see the place: a still picture of the map with the pin (the words stay if the map cannot load).
        var mp = $('.rvw-map', f);
        if (mp && typeof l.lat === 'number') HavnMap.still(mp, l).then(function (m) {
          if (!document.body.contains(mp)) { m.destroy(); return; }
          picker = m; mp.classList.add('is-on');
        }).catch(function () {});
      },
    };

    function submit(btn) {
      if (!ECS.ready(l)) {
        if (!steps[cur].done(l)) { validate(true); return; }
        var left = steps.filter(function (s) { return !s.done(l); }).map(function (s) { return t(s.label); });
        err($('.ed-form > .field-err', host), t('Finish these steps first: {steps}. They are marked in the list above.', { steps: left.join(', ') }));
        return;
      }
      busy(btn, true, t('Sending'));
      var fresh = !(l.status === 'live' || l.status === 'paused' || l.status === 'review');
      flush().then(function () {
        if (!fresh) return l; // the service sends edits back to review
        return ECS.submitListing(l.id);
      }).then(function () {
        HV.leave();
        if (!fresh) { H.toast(t('Sent for review. We\'ll email you when it\'s live.')); go('/host'); return; }
        busy(btn, false);
        thanks();
      }).catch(function (x) { busy(btn, false); var e = $('.ed-form .field-err', host); if (e) err(e, x.message); });
    }

    // A new listing was sent: thank the Keeper on the same page, say when to expect our email and how to reach us.
    function thanks() {
      var C = window.HAVN_CONFIG || {}, tel = (C.phone || '').replace(/[^\d+]/g, '');
      var mail = (ECS.user && ECS.user.email) || '';
      var ways =
        (tel ? '<a class="btn" href="tel:' + esc(tel) + '">' + H.icon('phone') + '<span>' + esc(t('Call')) + ' ' + esc(C.phone) + '</span></a>' +
               '<a class="btn" href="sms:' + esc(tel) + '">' + H.icon('message') + '<span>' + esc(t('Text us')) + '</span></a>' : '') +
        (C.email ? '<a class="btn" href="mailto:' + esc(C.email) + '">' + H.icon('message') + '<span>' + esc(C.email) + '</span></a>' : '') +
        (!tel && !C.email ? '<a class="btn" href="/contact" data-link data-close>' + H.icon('message') + '<span>' + esc(t('Contact us')) + '</span></a>' : '');
      var stops = [];
      var dlg = H.dialog({
        className: 'cele',
        title: t('Listing sent'),
        body: '<div class="cele-body">' +
          '<div class="cele-coin" aria-hidden="true"><span class="cele-coin-still">' + H.icon('check') + '</span></div>' +
          '<h3>' + esc(t('Thank you. Your listing is with us.')) + '</h3>' +
          '<p>' + esc(t('We check every listing ourselves before renters see it. This takes up to 1 day.')) + '</p>' +
          '<p>' + (mail ? t('We will email you at {email} as soon as it is live, or if we need a change.', { email: '<b>' + esc(mail) + '</b>' }) : esc(t('We will email you as soon as it is live, or if we need a change.'))) + '</p>' +
          '<div class="cele-ask"><p>' + esc(t('Any question while you wait?')) + '</p><div class="cele-ways">' + ways + '</div></div></div>',
        foot: '<button type="button" class="btn btn-primary btn-block" data-close>' + esc(t('Go to my listings')) + '</button>',
        focus: '.dlg-foot button',
        onClose: function () { stops.forEach(function (f) { try { f(); } catch (e) {} }); go('/host'); },
      });
      // The 3D medallion and the confetti load on their own; if they cannot, the plain mark stays.
      import('/assets/js/celebrate.js').then(function (m) {
        var coin = dlg.el.querySelector('.cele-coin'); if (!coin || !document.body.contains(coin)) return;
        stops.push(m.medallion(coin));
        var r = coin.getBoundingClientRect(), w = dlg.el.getBoundingClientRect();
        setTimeout(function () { if (document.body.contains(dlg.el)) stops.push(m.confetti(dlg.el, { x: r.left + r.width / 2 - w.left, y: r.top + r.height / 2 - w.top })); }, 650);
      }).catch(function () {});
    }

    shell();
    if (prefill) Object.keys(prefill).forEach(function (k) { set(k, prefill[k]); });
    show(cur);
  }

  /* ================= Renter inquiry (room page) ================= */
  HV.inquire = function (l) {
    var ms = monthsAhead(6).slice(1).map(function (m) { return m.l; });
    var dlg = H.dialog({
      title: t('Ask about {name}', { name: l.name }),
      className: 'sheet contact inquire',
      body:
        (l.sample ? '<p class="note-box">' + H.icon('info') + '<span>' + esc(t('This is a sample listing. Your message goes to the ECStay team, who can point you to real rooms like it.')) + '</span></p>' : '') +
        (!l.sample && l.host && l.host.name && l.host.name !== 'ECStay landlord' ? '<p class="inq-to"><span class="avatar" aria-hidden="true">' + esc(l.host.name.replace(/^(Tita|Tito|Ate|Kuya|Nanay|Nay|Sir|Ms\.|Mr\.|Engr\.|Arch\.|Doc)\s+/i, '').charAt(0).toUpperCase()) + '</span>' +
          '<span>' + t('Your message goes to {name}, the Keeper.', { name: '<b>' + esc(l.host.name) + '</b>' }) + '</span></p>' : '') +
        '<form class="inq-form" novalidate>' +
          '<label class="field"><span>' + esc(t('Your name')) + '</span><input name="renter_name" autocomplete="name" maxlength="80" required></label>' +
          '<label class="field"><span>' + esc(t('Mobile number')) + '</span><input name="renter_mobile" type="tel" inputmode="tel" autocomplete="tel" placeholder="0917 123 4567" required></label>' +
          '<label class="field"><span>' + esc(t('Email')) + ' <small>' + esc(t('optional, for a copy of your message')) + '</small></span><input name="renter_email" type="email" autocomplete="email" inputmode="email"></label>' +
          '<label class="field"><span>' + esc(t('Move-in month')) + '</span><select name="move_in">' + ms.map(function (m, i) { return '<option' + (i === 0 ? ' selected' : '') + '>' + esc(m) + '</option>'; }).join('') + '<option value="">' + esc(t('Not sure yet')) + '</option></select></label>' +
          '<label class="field"><span>' + esc(t('Your message')) + '</span><textarea name="message" rows="4" maxlength="1000">' + esc(t('Hi! Is this still available? I\'d like to see the room.')) + '</textarea></label>' +
          '<p class="field-err" role="alert" hidden></p>' +
          '<p class="fine">' + t(l.sample ? 'The ECStay team gets your name, mobile and message. See our {privacy}. Never pay before you\'ve seen the room.' : 'The Keeper gets your name, mobile and message. See our {privacy}. Never pay before you\'ve seen the room.', { privacy: '<a href="/privacy" target="_blank">' + esc(t('Privacy Notice')) + '</a>' }) + '</p>' +
        '</form>',
      foot: '<button type="button" class="btn btn-primary btn-block" data-inq-send>' + H.icon('message') + '<span>' + esc(t('Send message')) + '</span></button>',
      focus: '[name=renter_name]',
    });
    var root = dlg.el, f = $('form', root), e = $('.field-err', root), btn = $('[data-inq-send]', root);
    function send() {
      var name = f.renter_name.value.trim(), mob = ECS.mobile(f.renter_mobile.value), mail = f.renter_email.value.trim();
      if (name.length < 2) { err(e, t('Please enter your name.')); f.renter_name.focus(); return; }
      if (!mob) { err(e, t('Please enter a mobile number like 0917 123 4567.')); f.renter_mobile.focus(); return; }
      if (mail && !ECS.email(mail)) { err(e, t('Please enter a valid email address, or leave it empty.')); f.renter_email.focus(); return; }
      err(e, ''); busy(btn, true, t('Sending'));
      ECS.sendInquiry({
        listing_ref: l.id, listing_id: l.dbId || null, listing_name: l.name,
        renter_name: name, renter_mobile: mob, renter_email: ECS.email(mail) || null,
        move_in: f.move_in.value || null, message: f.message.value.trim().slice(0, 1000),
      }).then(function () {
        $('.dlg-body', root).innerHTML = '<div class="inq-done"><img src="/assets/capy/kapi.webp" width="120" height="120" alt="">' +
          '<h3>' + esc(t('Message sent')) + '</h3><p>' + esc(l.sample ? t('The ECStay team will reply here in Messages, or by text.') : t('The Keeper can reply here in Messages, or by text or call.')) + '</p>' +
          '<p class="fine">' + esc(t('Stay safe: see the room in person before paying anything, and get a receipt.')) + '</p></div>';
        $('.dlg-foot', root).innerHTML = (ECS.user ? '<a class="btn btn-primary btn-block" href="/messages" data-link data-close>' + esc(t('See the conversation')) + '</a>' : '') + '<button type="button" class="btn btn-ghost btn-block" data-close>' + esc(t('Done')) + '</button>';
      }).catch(function (x) { busy(btn, false); err(e, x.message); });
    }
    btn.addEventListener('click', send);
    f.addEventListener('submit', function (ev) { ev.preventDefault(); send(); });
  };

  /* ================= /contact form ================= */
  var TOPICS = [['question', 'A question'], ['report', 'Report a listing'], ['privacy', 'A privacy request'], ['partner', 'Partnership'], ['other', 'Something else']];
  HV.contactForm = function (el) {
    if (!ECS.enabled()) {
      el.innerHTML = '<p class="doc-note">' + esc(t('Our contact form opens soon. For now, message us on Messenger.')) + '</p>' +
        '<a class="btn btn-primary" target="_blank" rel="noopener" href="https://m.me/' + esc(HAVN_CONFIG.messenger) + '">' + H.icon('message') + '<span>' + esc(t('Message us')) + '</span></a>';
      return;
    }
    var topic = new URLSearchParams(location.search).get('topic') || 'question';
    el.innerHTML = '<form class="contact-form" novalidate>' +
      '<label class="field"><span>' + esc(t('Your name')) + '</span><input name="name" autocomplete="name" maxlength="80"></label>' +
      '<label class="field"><span>' + esc(t('Email')) + ' <small>' + esc(t('we reply here')) + '</small></span><input name="email" type="email" autocomplete="email" inputmode="email" value="' + esc((ECS.user && ECS.user.email) || '') + '"></label>' +
      '<label class="field"><span>' + esc(t('What is it about?')) + '</span><select name="topic">' + TOPICS.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === topic ? ' selected' : '') + '>' + esc(t(o[1])) + '</option>'; }).join('') + '</select></label>' +
      '<label class="field"><span>' + esc(t('Message')) + '</span><textarea name="message" rows="6" maxlength="3000"></textarea></label>' +
      '<p class="field-err" role="alert" hidden></p>' +
      '<button type="submit" class="btn btn-primary btn-lg">' + esc(t('Send')) + '</button></form>';
    var f = $('form', el), e = $('.field-err', el);
    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var name = f.name.value.trim(), mail = ECS.email(f.email.value), msg = f.message.value.trim();
      if (name.length < 2) { err(e, t('Please enter your name.')); f.name.focus(); return; }
      if (!mail) { err(e, t('Please enter a valid email address.')); f.email.focus(); return; }
      if (msg.length < 5) { err(e, t('Please write your message.')); f.message.focus(); return; }
      err(e, ''); var b = $('button', f); busy(b, true, t('Sending'));
      ECS.sendContact({ name: name, email: mail, topic: f.topic.value, message: msg }).then(function () {
        el.innerHTML = '<div class="inq-done"><img src="/assets/capy/kapi.webp" width="120" height="120" alt=""><h3>' + esc(t('Thanks, we got your message')) + '</h3><p>' + esc(t('We\'ll reply to {email}.', { email: mail })) + '</p></div>';
      }).catch(function (x) { busy(b, false); err(e, x.message); });
    });
  };

  /* ================= /host/plans: what the paid plans cost. For Keepers (and people starting a listing); renters are never sent here. ================= */
  var PLAN_PRICES = { basic: { 3: 1350, 6: 2400, 12: 4200 }, verified: { 3: 2160, 6: 3840, 12: 6720 }, premium: { 3: 3240, 6: 5760, 12: 10080 } };
  var PLAN_CARDS = [
    { id: 'basic', name: 'Basic', line: 'Never leave a renter unanswered.', cta: 'Answer every renter', above: 'Everything in Free, plus',
      points: ['Unlimited replies to renters', 'Call and Text buttons on your listing', 'Shown above free listings'] },
    { id: 'verified', name: 'Verified', line: 'Show renters your place is the real thing.', cta: 'Get the Verified mark', above: 'Everything in Basic, plus', flag: 'Recommended',
      points: ['The Verified Keeper mark on your listing', 'Shown above Basic listings', '1 video of your place', 'Views and saves for each room'] },
    { id: 'premium', name: 'Premium', line: 'Be the first place renters see.', cta: 'Put my place on top', above: 'Everything in Verified, plus',
      points: ['Featured rooms: on top of every search', 'A brass pin on the map', 'Featured in ECStay ads and Facebook posts', 'An ECStay visit every 3 months'] },
  ];
  HV.plans = function (host) {
    var start = /[?&]start=1/.test(location.search);
    needUser(host, function (user) {
      Promise.all([ECS.profile().catch(function () { return {}; }), ECS.myListings().catch(function () { return []; })]).then(function (r) {
        var p = r[0] || {}, ls = r[1] || [], term = 6;
        if (!start && !ls.length && p.role !== 'admin') { go('/host'); return; }
        var CHECK = H.icon('check');
        var Y = '<span class="pl-yes">' + esc(t('Yes')) + '</span>', N = '<span class="pl-no">' + esc(t('No')) + '</span>';
        // Each cell carries its plan's name, so on a phone the table can read as one short list per feature.
        var PLAN_COLS = ['Free', 'Basic', 'Verified', 'Premium'];
        var row = function (label, cells) { return '<tr><th scope="row">' + esc(t(label)) + '</th>' + cells.map(function (c, i) { return '<td data-plan="' + esc(t(PLAN_COLS[i])) + '">' + (c === true ? Y : c === false ? N : esc(t(c))) + '</td>'; }).join('') + '</tr>'; };
        var group = function (label) { return '<tr class="pl-group"><th colspan="5">' + esc(t(label)) + '</th></tr>'; };
        var head = function (cols) { return '<thead><tr>' + cols.map(function (c) { return '<th>' + esc(t(c)) + '</th>'; }).join('') + '</tr></thead>'; };
        var card = function (c) {
          return '<article class="pp-card pp-' + c.id + (c.flag ? ' pp-pick' : '') + '">' +
            (c.flag ? '<span class="pp-flag">' + esc(t(c.flag)) + '</span>' : '') +
            '<h2>' + esc(t(c.name)) + '</h2><p class="pp-line">' + esc(t(c.line)) + '</p>' +
            '<p class="pp-price"><b data-price="' + c.id + '"></b><span>' + esc(t('a month')) + '</span></p>' +
            '<p class="pp-total" data-total="' + c.id + '"></p>' +
            '<button type="button" class="btn ' + (c.flag ? 'btn-brass' : 'btn-primary') + ' btn-block" data-choose="' + c.id + '"><span>' + esc(t(c.cta)) + '</span>' + H.icon('arrow-right') + '</button>' +
            '<p class="pp-above">' + esc(t(c.above)) + '</p>' +
            '<ul class="pp-points">' + c.points.map(function (x) { return '<li>' + CHECK + '<span>' + esc(t(x)) + '</span></li>'; }).join('') + '</ul>' +
          '</article>';
        };
        var faq = function (q, a) { return '<details class="pp-q"><summary>' + esc(t(q)) + H.icon('chev-right') + '</summary><p>' + esc(t(a)) + '</p></details>'; };
        var rank = function (n, cls, title, text, plan) {
          return '<li class="pp-rank-' + cls + '"><i>' + n + '</i><div><b>' + esc(t(title)) + '</b><small>' + esc(t(text)) + '</small></div><em>' + esc(t(plan)) + '</em></li>';
        };

        host.innerHTML = HV.demoBar() +
          '<div class="pp">' +
            '<header class="pp-top">' +
              (start ? '<ol class="pp-steps"><li class="done">' + CHECK + '<span>' + esc(t('Your details')) + '</span></li><li class="on"><i>2</i><span>' + esc(t('Choose a plan')) + '</span></li><li><i>3</i><span>' + esc(t('Add your place')) + '</span></li></ol>'
                     : HV.back('account')) +
              '<h1>' + esc(t('Listing is free. Pay only to be seen first.')) + '</h1>' +
              '<p class="pp-lede">' + esc(t('Start free today. Move up any time to answer every renter and show higher in search.')) + '</p>' +
            '</header>' +

            '<div class="pp-pick-term"><span>' + esc(t('Pay for')) + '</span>' +
              '<div class="pp-term" role="group" aria-label="' + esc(t('How long')) + '">' +
                [[3, '3 months', ''], [6, '6 months', 'Save 11%'], [12, '12 months', 'Save 22%']].map(function (o) {
                  return '<button type="button" data-term="' + o[0] + '" aria-pressed="' + (o[0] === term) + '">' + esc(t(o[1])) + (o[2] ? '<em>' + esc(t(o[2])) + '</em>' : '') + '</button>';
                }).join('') + '</div></div>' +

            '<div class="pp-cards">' + PLAN_CARDS.map(card).join('') + '</div>' +

            '<div class="pp-free"><div><h2>' + esc(t('Free')) + ' <span>' + H.peso(0) + ' ' + esc(t('always')) + '</span></h2>' +
              '<p>' + esc(t('Your place listed and searchable, up to 10 photos, and replies to 5 new renters a month. No payment, no time limit.')) + '</p></div>' +
              '<button type="button" class="btn btn-ghost" data-choose="free"><span>' + esc(start ? t('Start free') : t('Stay on Free')) + '</span>' + H.icon('arrow-right') + '</button></div>' +

            '<p class="pp-soon">' + H.icon('info') + '<span>' + esc(t('Paid plans open soon. Choosing one now costs nothing: we will message you before any payment. Prices are per location, for up to 3 rooms, paid once by GCash or Maya.')) + '</span></p>' +

            '<section class="pp-sec"><h2>' + esc(t('Where renters see you')) + '</h2>' +
            '<p class="pp-sub">' + esc(t('Search results show rooms in this order, top to bottom.')) + '</p>' +
            '<ol class="pp-rank">' +
              rank(1, 'premium', 'Featured rooms', 'On top of every search, with a brass pin on the map', 'Premium') +
              rank(2, 'verified', 'Verified Keepers', 'Next in line, with the Verified Keeper mark', 'Verified') +
              rank(3, 'basic', 'Basic listings', 'Above every free listing', 'Basic') +
              rank(4, 'free', 'Free listings', 'Listed and searchable, after the paid plans', 'Free') +
            '</ol></section>' +

            '<section class="pp-sec"><h2>' + esc(t('Extras')) + '</h2>' +
            '<p class="pp-sub">' + esc(t('One-time add-ons, on any plan.')) + '</p>' +
            '<div class="pp-extras">' +
              [['Photo shoot', 500, 'one time', 'We photograph up to 5 rooms and the shared areas. ₱100 for each extra room. Davao City only.'],
               ['Photo and video shoot', 1000, 'one time', 'The photos, plus a short walk-through video. ₱150 for each extra room. The video shows on Verified and Premium.'],
               ['Full-house renewal', 450, 'for 3 months', 'For when all your rooms are taken at the end of a term. Your listing stays up marked "Full" and keeps its place in search.']].map(function (x) {
                return '<article class="pp-extra"><div><h3>' + esc(t(x[0])) + '</h3><p>' + esc(t(x[3])) + '</p></div><p class="pp-xprice"><b>' + H.peso(x[1]) + '</b><span>' + esc(t(x[2])) + '</span></p></article>';
              }).join('') + '</div></section>' +

            '<section class="pp-sec"><details class="pp-compare"><summary><span>' + esc(t('Compare every feature')) + '</span>' + H.icon('chev-right') + '</summary>' +
            '<div class="tbl-wrap"><table class="tbl pl-tbl">' + head(['', 'Free', 'Basic', 'Verified', 'Premium']) + '<tbody>' +
              group('Talking to renters') +
              row('Replies to new renters', ['5 a month', 'Unlimited', 'Unlimited', 'Unlimited']) +
              row('Call and Text buttons on your listing', [false, true, true, true]) +
              group('Where your listing shows') +
              row('Place in search', ['Normal', 'Above free listings', 'Above Basic', 'Featured rooms, on top of every search']) +
              row('Verified Keeper mark', [false, false, 'After an ID and permit check', true]) +
              row('Brass pin on the map', [false, false, false, true]) +
              row('Featured in ECStay ads and Facebook posts', [false, false, false, true]) +
              row('ECStay visit every 3 months', [false, false, false, 'With an "Availability checked" date on your listing']) +
              group('What your listing can hold') +
              row('Photos', ['Up to 10', 'Up to 10', 'Up to 10', 'Up to 10']) +
              row('Videos', ['None', 'None', '1 per location', 'Unlimited']) +
              group('What you see') +
              row('How long each renter plans to stay', [true, true, true, true]) +
              row('Views and saves for each room', [false, false, true, true]) +
            '</tbody></table></div></details></section>' +

            '<section class="pp-sec pp-faq"><h2>' + esc(t('Questions Keepers ask')) + '</h2>' +
              faq('Is listing really free?', 'Yes. The Free plan has no payment and no time limit. Your place stays listed whether or not you ever buy a plan.') +
              faq('How do I pay?', 'Once, at the start of your term, by GCash or Maya. After you choose a plan we message you the details. Nothing is charged automatically.') +
              faq('What happens when my term ends?', 'Your listing goes back to the Free plan and stays on ECStay. You can start a new term whenever you like.') +
              faq('I have more than 3 rooms. What do I pay?', 'Each room after the third adds ₱100 for every month of your term. A second location is a separate plan.') +
            '</section>' +
          '</div>';

        var paint = function () {
          $$('[data-term]', host).forEach(function (b) { b.setAttribute('aria-pressed', String(+b.getAttribute('data-term') === term)); });
          Object.keys(PLAN_PRICES).forEach(function (id) {
            var total = PLAN_PRICES[id][term];
            $('[data-price="' + id + '"]', host).textContent = H.peso(total / term);
            $('[data-total="' + id + '"]', host).textContent = t('{amt} for {n} months, paid once', { amt: H.peso(total), n: term });
          });
        };
        paint();
        host.addEventListener('click', function (e) {
          var b = e.target.closest('[data-term]');
          if (b) { term = +b.getAttribute('data-term'); paint(); return; }
          b = e.target.closest('[data-choose]'); if (!b) return;
          var id = b.getAttribute('data-choose');
          if (id === 'free') { go(start ? '/host/new' : '/host'); return; }
          var name = id.charAt(0).toUpperCase() + id.slice(1);
          b.disabled = true;
          ECS.sendContact({ name: (p.full_name || user.name || 'Keeper').slice(0, 80), email: user.email || null, mobile: ECS.mobile(p.mobile || user.phone) || null, topic: 'partner',
            message: 'Plan request: ' + name + ', ' + term + ' months (' + H.peso(PLAN_PRICES[id][term]) + '). Sent from the plans page' + (p.mobile ? '. Mobile: ' + p.mobile : '') + '.' })
            .then(function () {
              H.toast(t('Got it. We will message you about the {plan} plan.', { plan: t(name) }));
              if (start) go('/host/new'); else { b.textContent = t('Request sent'); }
            }).catch(function (x) { b.disabled = false; H.toast(x.message || t('Something went wrong. Please try again.')); });
        });
      }).catch(function () { host.innerHTML = '<div class="host-wrap"><p class="host-error">' + esc(t('Something went wrong. Please try again.')) + '</p></div>'; });
    });
  };
  var STAR = '<svg class="star" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.6l2.8 6 6.6.8-4.9 4.5 1.3 6.5L12 17.2 6.2 20.4l1.3-6.5L2.6 9.4l6.6-.8z"/></svg>';

  /* ================= /host/review: approve listings (admins; anyone in the demo) ================= */
  HV.review = function (host) {
    needUser(host, function () {
      Promise.all([ECS.profile().catch(function () { return {}; }), ECS.reviewQueue()]).then(function (r) {
        var p = r[0] || {}, q = r[1] || [];
        if (ECS.mode === 'live' && p.role !== 'admin') { go('/host'); return; }
        if (ECS.mode === 'live' && App.desk()) { go(App.desk() + '?tab=review'); return; }
        host.innerHTML = HV.demoBar() + '<div class="host-wrap">' +
          HV.back('account') +
          '<h1>' + esc(t('Review listings')) + '</h1><p class="host-muted">' + esc(t('Check the photos, price and pin against the Keeper standards. Approve it, or ask for changes with a short note; the Keeper gets an email either way.')) + '</p>' +
          (q.length ? '<ul class="rv-list">' + q.map(function (l) {
            var o = l.owner || {}, rules = l.rules || {};
            return '<li class="rv" data-id="' + esc(l.id) + '">' +
              '<div class="rv-photos">' + (l.photos || []).slice(0, 6).map(function (ph) { return '<img src="' + esc(photoUrl(ph)) + '" alt="" loading="lazy">'; }).join('') + '</div>' +
              '<div class="rv-b"><h2>' + esc(l.name) + '</h2>' +
                '<p class="hl-meta">' + esc([l.place_type, l.gender ? H.genderLabel(l.gender) : '', l.area].filter(Boolean).join(' · ')) + '</p>' +
                '<p class="rv-rooms">' + esc((l.rooms || []).map(function (x) { return t(x.type) + ': ' + H.peso(x.price) + ' × ' + x.count; }).join(' · ')) + '</p>' +
                '<p class="rv-desc">' + esc(l.description || '') + '</p>' +
                '<dl class="rv-dl"><div><dt>' + esc(t('Address')) + '</dt><dd>' + esc(l.address || '') + ' <a target="_blank" rel="noopener" href="https://www.openstreetmap.org/?mlat=' + l.lat + '&mlon=' + l.lng + '#map=18/' + l.lat + '/' + l.lng + '">' + esc(t('Check the pin')) + '</a></dd></div>' +
                  '<div><dt>' + esc(t('Keeper')) + '</dt><dd>' + esc([o.full_name, o.email, ECS.showMobile(l.contact_mobile || o.mobile || '')].filter(Boolean).join(' · ')) + '</dd></div>' +
                  '<div><dt>' + esc(t('Rules')) + '</dt><dd>' + esc(['visitors', 'cooking', 'pets', 'smoking'].map(function (k) { return rules[k] ? k + ': ' + rules[k] : ''; }).filter(Boolean).join(', ') + (rules.curfew ? ', curfew ' + rules.curfew : '')) + '</dd></div></dl>' +
                '<label class="field"><span>' + esc(t('Note to the Keeper')) + ' <small>' + esc(t('needed when asking for changes')) + '</small></span><textarea rows="2" maxlength="500" data-note></textarea></label>' +
                '<div class="rv-act"><button type="button" class="btn btn-primary" data-approve>' + esc(t('Approve and publish')) + '</button>' +
                '<button type="button" class="btn btn-ghost" data-changes>' + esc(t('Ask for changes')) + '</button></div>' +
              '</div></li>';
          }).join('') + '</ul>' : '<p class="host-empty-line">' + esc(t('Nothing to review right now.')) + '</p>') +
        '</div>';
        Array.prototype.forEach.call(host.querySelectorAll('.rv'), function (li) {
          var id = li.getAttribute('data-id'), note = li.querySelector('[data-note]');
          li.addEventListener('click', function (e) {
            var a = e.target.closest('[data-approve]'), c = e.target.closest('[data-changes]');
            if (!a && !c) return;
            if (c && note.value.trim().length < 5) { note.focus(); H.toast(t('Write a short note so the Keeper knows what to change.')); return; }
            busy(a || c, true);
            ECS.review(id, a ? 'live' : 'changes', c ? note.value.trim() : null).then(function () {
              H.toast(a ? t('Published. The Keeper has been emailed.') : t('Sent back with your note.'));
              HV.review(host);
            }).catch(function (x) { busy(a || c, false); H.toast(x.message); });
          });
        });
      }).catch(function (x) { host.innerHTML = '<div class="host-wrap"><p class="host-error">' + esc(x.message) + '</p></div>'; });
    });
  };

  document.addEventListener('ecs:changed', function () { if (/^\/host\/?$/.test(location.pathname)) HV.dashboard(document.getElementById('view-page')); });
})();
