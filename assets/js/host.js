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

  HV.googleMark = GOOGLE_G;

  HV.leave = function () { if (editor) { editor.destroy(); editor = null; } document.body.classList.remove('is-kz', 'is-kb', 'is-hzjob'); };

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


  /* One way to show a wrong field, the same as in the listing editor: the field turns red with the reason under it.
   * `checks` is a list of [the field's element, is it fine?, what to say]. Every wrong field is marked at once and
   * the first one gets the cursor. Returns the first wrong field, or null when all are fine. */
  function markFields(checks) {
    var first = null;
    checks.forEach(function (c) {
      var el = c[0]; if (!el) return;
      var m = el.querySelector(':scope > .f-msg'), bad = !c[1];
      el.classList.toggle('is-bad', bad);
      $$('input:not([type=checkbox]):not([type=radio]), textarea, select', el).forEach(function (x) { if (bad) x.setAttribute('aria-invalid', 'true'); else x.removeAttribute('aria-invalid'); });
      if (bad) {
        if (!m) { m = document.createElement('p'); m.className = 'f-msg'; m.setAttribute('role', 'alert'); el.insertBefore(m, el.querySelector(':scope > .field-hint')); }   // right under the box, above any hint
        m.innerHTML = H.icon('info') + '<span>' + esc(c[2]) + '</span>';
        first = first || el;
      } else if (m) m.remove();
    });
    if (first) { var x = first.querySelector('input:not([type=hidden]), textarea, select'); if (x) x.focus(); }
    return first;
  }

  /* ================= /list: for Keepers (Carl, 10 Dec 2026: "like Airbnb") =================
   * Built the way Airbnb's host page works: one clear promise and one button first, beside a map; then three short
   * reasons, how it works, the plans in one line, the questions, and the button again. Plain on purpose: white
   * surfaces, black text, thin icons, no drawings or moving cards (Carl: stop looking AI-made, easy on phones).
   * Airbnb's hook is an earnings estimate; ECStay has no honest number for that, so its hook is what it really does:
   * pick a school and the map shows the 15-minute walk around it, the walk renters see on every card.
   * Numbers come from the plan rules (ECS.PLAN_LIMITS); every claim is what the site does today. */
  function startCta(cls, label) {
    var inner = '<span>' + esc(t(label || 'Get started')) + '</span>';
    return ECS.enabled()
      ? '<a class="kb-btn ' + (cls || '') + '" href="/signin?next=/host/new" data-link data-start>' + inner + '</a>'
      : '<button type="button" class="kb-btn ' + (cls || '') + '" data-ll-open>' + inner + '</button>';
  }
  HV.landing = function (host) {
    document.body.classList.add('is-kb');
    var L = (window.ECS && ECS.PLAN_LIMITS) || { free: { places: 1, photos: 5 }, basic: { places: 2, photos: 10 }, verified: { places: 3, photos: 15 }, premium: { places: 5, photos: 20 } };
    var lim = function (k) { return t(L[k].places === 1 ? '1 place · {p} photos' : '{n} places · {p} photos', { n: L[k].places, p: L[k].photos }); };
    var why = function (icon, title, text) { return '<li><span class="kb-ic" aria-hidden="true">' + H.duo(icon) + '</span><h3>' + esc(t(title)) + '</h3><p>' + esc(text) + '</p></li>'; };
    var step = function (n, title, text) { return '<li><span class="kb-n">' + n + '</span><div><h3>' + esc(t(title)) + '</h3><p>' + esc(t(text)) + '</p></div></li>'; };
    var qa = function (q, a) {
      return '<div class="kb-qa"><button type="button" aria-expanded="false"><span>' + esc(t(q)) + '</span>' + H.duo('caret-down') + '</button><div class="kb-ans"><div><p>' + a + '</p></div></div></div>';
    };
    host.innerHTML = HV.demoBar() +
      '<div class="kb">' +
        '<section class="kb-hero"><div class="x-shell kb-hero-in">' +
          '<div class="kb-copy">' +
            '<h1 class="kb-h1"><span class="x-sr">' + esc(t('List your boarding house, bedspace or rooms in Davao City')) + '</span>' +
              '<span aria-hidden="true">' + esc(t('List your boarding house.')) + ' <em>' + esc(t('Free.')) + '</em>' + '</span></h1>' +
            '<p class="kb-lead">' + esc(t('Students and workers near your place find you, message you, and move in.')) + '</p>' +
            startCta('kb-btn-lg') +
            '<p class="kb-fine">' + esc(t('Free to list. No card needed. About 10 minutes.')) + '</p>' +
            kapiSays(t('Free to list. The rent is all yours.'), { pose: 'sit', hold: 'keys', eyes: 'happy', flip: true, k3: 'hold', photo: H.photo('r-8f9ec210', 640), k3line: '',
              lines: ['Free to list. The rent is all yours.', 'Your rooms could be in my paws next!', 'We check every listing within a day.'] }) +
          '</div>' +
          '<div class="kb-mapcard">' +
            '<label class="kb-pick"><span>' + esc(t('Where do renters look?')) + '</span>' +
              '<select id="kb-school">' + HAVN_SCHOOLS.map(function (s, i) { return '<option value="' + i + '">' + esc(t('Near {school}', { school: s.short })) + '</option>'; }).join('') + '</select></label>' +
            '<div class="kb-map" id="kb-map" role="img" aria-label="' + esc(t('Map of Davao City with the schools')) + '"></div>' +
            '<p class="kb-maptxt" id="kb-maptxt" aria-live="polite"></p>' +
          '</div>' +
        '</div></section>' +
        '<section class="x-shell kb-sec" aria-labelledby="kb-why-t"><h2 id="kb-why-t" class="kb-h2">' + esc(t('It\'s easy to list on ECStay')) + '</h2>' +
          '<ul class="kb-why">' +
            why('coins', 'Free to list', t('One place, {p} photos, no time limit.', { p: L.free.photos }) + ' ' + t('Renters pay you directly.')) +
            why('shield-check', 'Checked by people', t('Our team looks at every listing before renters see it.')) +
            why('chat-circle-dots', 'One inbox', t('Every renter\'s question in one place.')) +
          '</ul></section>' +
        '<section class="x-shell kb-sec" aria-labelledby="kb-how-t"><h2 id="kb-how-t" class="kb-h2">' + esc(t('How it works')) + '</h2>' +
          '<ol class="kb-steps">' +
            step(1, 'Tell us about your place', 'Tap the type of place and who can stay. Give it a name.') +
            step(2, 'Show the rooms', 'Add photos from your phone: the rooms, the CR and the outside.') +
            step(3, 'Set your price', 'Monthly price, advance and deposit for each kind of room.') +
            step(4, 'Renters message you', 'We check your listing within a day. Then renters near you can find it, save it and ask.') +
          '</ol></section>' +
        '<section class="x-shell kb-sec" aria-labelledby="kb-plans-t"><div class="kb-plans">' +
          '<div><h2 id="kb-plans-t" class="kb-h2">' + esc(t('Start free. Grow when you want.')) + '</h2>' +
            '<p>' + esc(t('Paid plans put your place higher in search and add more places and photos.')) + '</p>' +
            '<a class="kb-link" href="/host/plans" data-link>' + esc(t('Compare the plans')) + '</a></div>' +
          '<dl class="kb-pl">' +
            '<div><dt>Free</dt><dd>' + esc(lim('free')) + '</dd></div>' +
            '<div><dt>Basic</dt><dd>' + esc(lim('basic')) + ' · ' + esc(t('above Free in search')) + '</dd></div>' +
            '<div><dt>Verified</dt><dd>' + esc(lim('verified')) + ' · ' + esc(t('the Verified Keeper mark')) + '</dd></div>' +
            '<div><dt>Premium</dt><dd>' + esc(lim('premium')) + ' · ' + esc(t('featured at the top')) + '</dd></div>' +
          '</dl></div></section>' +
        '<section class="x-shell kb-sec" aria-labelledby="kb-faq-t"><h2 id="kb-faq-t" class="kb-h2">' + esc(t('Questions Keepers ask')) + '</h2>' +
          '<div class="kb-faq">' +
            qa('How much does it cost?', esc(t('Listing one place is free, with no time limit. Paid plans add places and photos and put you higher in search.'))) +
            qa('Who checks my listing?', esc(t('The ECStay team looks at every listing before renters see it, within 1 day, and emails you when it is live.'))) +
            qa('Do renters see my mobile number?', esc(t('Renters reach you through ECStay messages. On a paid plan, signed-in renters can also call or text you.'))) +
            qa('What do you ask of every listing?', esc(t('Real, recent photos of the actual rooms, an honest monthly price with every upfront cost, and the pin on the building itself.')) + ' <a href="/listing-standards" data-link>' + esc(t('Read the Keeper standards')) + '</a>') +
          '</div></section>' +
        '<section class="x-shell kb-sec kb-end"><h2 class="kb-h2">' + esc(t('Ready to list your place?')) + '</h2>' +
          '<p>' + esc(t('Your first listing takes about 10 minutes.')) + '</p>' + startCta('kb-btn-lg') + '</section>' +
        '<div class="kb-bar">' + startCta('kb-btn-block') + '</div>' +
      '</div>';
    bindLanding(host);
    // Signed in already: straight to the listing (or, for someone who has one, to their Keeper home).
    var starts = $$('[data-start]', host);
    if (starts.length) ECS.session().then(function (x) {
      if (!x) return;
      starts.forEach(function (s) { s.setAttribute('href', '/host/new'); });
      ECS.myListings().then(function (ls) {
        if (!(ls || []).length || !document.body.contains(starts[0])) return;
        starts.forEach(function (s) { s.setAttribute('href', '/host'); $('span', s).textContent = t('Go to Keeper home'); });
        var fine = $('.kb-fine', host); if (fine) fine.textContent = t('You already have a listing here.');
      }).catch(function () {});
    });
  };
  function bindLanding(host) {
    // its parts rise in one after another as they scroll into view (Carl, 16 Dec 2026, after assistantly.com)
    if (window.Scene && Scene.reveal) requestAnimationFrame(function () {
      $$('.kb-sec > h2, .kb-why > li, .kb-steps > li, .kb-plans > *, .kb-faq > .kb-qa, .kb-end > :not(h2)', host).forEach(function (el) { el.setAttribute('data-rv', ''); });
      Scene.reveal(host);
    });
    var sel = $('#kb-school', host), txt = $('#kb-maptxt', host), ring = window.HavnMap && HavnMap.ring ? HavnMap.ring($('#kb-map', host), 15) : null;
    var pick = function () {
      var s = HAVN_SCHOOLS[+sel.value] || HAVN_SCHOOLS[0];
      txt.textContent = t('Renters at {school} search inside this ring: a walk of up to 15 minutes. Your card shows them the minutes.', { school: s.short });
      if (ring) ring.focus(s);
    };
    sel.addEventListener('change', pick); pick();
    $$('.kb-qa > button', host).forEach(function (b) { b.addEventListener('click', function () { var q = b.parentElement, o = !q.classList.contains('open'); q.classList.toggle('open', o); b.setAttribute('aria-expanded', o ? 'true' : 'false'); }); });
    // phones: the button stays at the bottom once the first one has scrolled away
    var first = $('.kb-hero .kb-btn', host), bar = $('.kb-bar', host);
    if (first && bar && 'IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (es) { bar.classList.toggle('on', !es[0].isIntersecting && es[0].boundingClientRect.top < 0); });
      io.observe(first);
    }
  }

  /* The sign-in pages, the Airbnb way (Carl, 10 Dec 2026: "go step 4"): one white box, its title in a bar at the top
   * with a back arrow, then the form. On a computer the box sits under the site header; on a phone it is the whole
   * screen. Someone on the way to list a place also sees where they are: "Step 1 of 3" and a three-part bar (the
   * same bar as the listing form). No painted scene, no Kapi. Root .lg (new class names: the old sign-in rules stay
   * on .si / .auth-*). The words depend on where the person was going. */
  function keeperNext(next) { return /^\/(host|list)(\/|\?|$)/.test(next) && !/^\/host\/profile/.test(next); }
  function authSteps(step) {
    var what = ['Your account', 'Your details', 'Add your place'][step];
    return '<div class="lg-steps"><p>' + esc(t('Step {n} of 3: {what}', { n: step + 1, what: t(what) })) + '</p>' +
      '<span class="lg-bar" aria-hidden="true">' + [0, 1, 2].map(function (i) { return '<i' + (i <= step ? ' class="on"' : '') + '></i>'; }).join('') + '</span></div>';
  }
  function authShell(keeper, step, cls, back) {
    // Kapi peeks over the box (the organic redo, Carl 16 Dec 2026): his line says what this step wants; on the code
    // step his eyes follow the box being typed in, and he smiles when all six digits are in.
    return '<div class="lg' + (cls ? ' ' + cls : '') + '"><div class="lg-box">' +
        (window.Kapi3 ? '<div class="lg-kapi lg-k3" aria-hidden="true"><div class="lg-bubble"><span></span></div><span class="k3-up"><span class="k3-hop">' + Kapi3.img('peek', 'k3-open', true) + Kapi3.img('eyes', 'k3-shy', true) + '</span></span></div>'
          : window.Kapi2 ? '<div class="lg-kapi" aria-hidden="true"><div class="lg-bubble"><span></span></div>' + Kapi2({ pose: 'peek' }) + '</div>' : '') +
        '<header class="lg-head">' + (back ? '<button type="button" class="lg-x" data-auth-leave aria-label="' + esc(t('Back')) + '">' + H.icon('arrow-left') + '</button>' : '') +
          '<h1 class="lg-title"></h1></header>' +
        (keeper ? authSteps(step) : '') +
        '<div class="lg-body" aria-live="polite"></div>' +
      '</div></div>';
  }
  // Kapi's line over the box (decoration: the same words are on the page).
  function authSay(host, words, mood) {
    var k = $('.lg-kapi', host); if (!k) return;
    var sp = $('.lg-bubble span', k); sp.textContent = words;
    k.classList.remove('say'); void k.offsetWidth; k.classList.add('say');
    k.classList.toggle('happy', mood === 'happy');
    // the code step: Kapi in 3D covers his eyes ("I won't look") and rises a little with each digit
    k.classList.toggle('shy', mood === 'shy'); if (mood !== 'shy') k.style.removeProperty('--p');
  }
  function authLook(host, x, y) { var g = $('.lg-kapi .kp-look', host); if (g) { g.style.setProperty('--lx', x + 'px'); g.style.setProperty('--ly', y + 'px'); } }
  // The title in the bar, and what the arrow beside it does on this step (with its name for screen readers).
  function authHead(host, title, back, label) {
    $('.lg-title', host).textContent = title;
    var x = $('[data-auth-leave]', host); if (!x) return;
    x._back = back; x.setAttribute('aria-label', label || t('Back'));
  }

  /* ================= /signin ================= */
  HV.signin = function (host) {
    if (!ECS.enabled()) { go('/list'); return; }
    var next = nextParam(), email = '', timer = 0;
    host.innerHTML = HV.demoBar() + authShell(keeperNext(next), 0, '', true);
    var card = $('.lg-body', host);
    // Back: to where the person came from (someone who opened the sign-in page directly goes to the home page); on
    // the code step, back to the email.
    function leave() { clearInterval(timer); if (history.length > 1) history.back(); else go('/'); }
    $('[data-auth-leave]', host).addEventListener('click', function () { (this._back || leave)(); });
    var legal = '<p class="lg-legal">' + t('By continuing, you agree to the {terms} and the {privacy}.', {
      terms: '<a href="/terms" data-link>' + esc(t('Terms of Use')) + '</a>', privacy: '<a href="/privacy" data-link>' + esc(t('Privacy Notice')) + '</a>' }) + '</p>';
    function done() {
      clearInterval(timer);
      // Someone on the way to list a place gives a name and a mobile number first. A renter is not asked here:
      // they give them when they message a Keeper.
      if (!keeperNext(next)) { go(next); return; }
      ECS.profile().then(function (p) {
        go(!p || !p.full_name || !p.mobile ? '/host/profile?welcome=1&next=' + encodeURIComponent(next) : next);
      }).catch(function () { go(next); });
    }

    function stepEmail() {
      clearInterval(timer);
      authHead(host, t('Log in or sign up'), null, t('Back'));
      authSay(host, t('Hi! No password here: we send you a 6-digit code.'));
      // Airbnb's order: the box and its button first, then "or" and the other ways in.
      card.innerHTML =
        '<h2 class="lg-h2">' + esc(t('Welcome to ECStay')) + '</h2>' +
        '<p class="lg-sub">' + esc(t(ECS.sms_on ? 'No password. We send a 6-digit code to your email or mobile.' : 'No password. We send a 6-digit code to your email.')) + '</p>' +
        '<form class="lg-form" novalidate>' +
          (ECS.sms_on
            ? '<label class="lg-field"><span>' + esc(t('Email or mobile number')) + '</span><input type="text" name="email" autocomplete="username" inputmode="email" autocapitalize="off" autocorrect="off" spellcheck="false" value="' + esc(/@/.test(email) ? email : ECS.showMobile(email)) + '" required></label>'
            : '<label class="lg-field"><span>' + esc(t('Email address')) + '</span><input type="email" name="email" autocomplete="email" inputmode="email" value="' + esc(email) + '" required></label>') +
          '<p class="lg-err" role="alert" hidden></p>' +
          '<button type="submit" class="lg-btn">' + esc(t(ECS.sms_on ? 'Send me a code' : 'Email me a code')) + '</button>' +
        '</form>' + legal +
        (ECS.google_on ? '<div class="lg-or"><span>' + esc(t('or')) + '</span></div>' +
          '<button type="button" class="lg-google" data-google>' + GOOGLE_G + '<span>' + esc(t('Continue with Google')) + '</span></button>' : '');
      var f = $('form', card), e = $('.lg-err', card), input = $('input', f);
      if ($('[data-google]', card)) $('[data-google]', card).addEventListener('click', function () {
        var b = this; busy(b, true, t('Opening Google'));
        ECS.google(next).then(function (r) { if (r && r.user) done(r); }).catch(function (x) { busy(b, false); err(e, x.message); });
      });
      f.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var v = ECS.loginId(input.value);
        if (markFields([[input.closest('.lg-field'), !!v, t(ECS.sms_on ? 'Please enter a valid email address, or a mobile number like 0917 123 4567.' : 'Please enter a valid email address.')]])) return;
        err(e, '');
        var b = $('button[type=submit]', f); busy(b, true, t('Sending'));
        ECS.sendCode(v).then(function () { email = v; stepCode(); }).catch(function (x) { busy(b, false); err(e, x.message); });
      });
      if (window.innerWidth >= 1024) input.focus({ preventScroll: true });
    }

    function stepCode() {
      var byText = !/@/.test(email);   // `email` holds what they signed in with: an email, or a mobile number
      authHead(host, t(byText ? 'Check your phone' : 'Check your email'), stepEmail, t(ECS.sms_on ? 'Use a different email or number' : 'Use a different email'));
      card.innerHTML =
        '<p class="lg-sub">' + (byText ? t('We texted a 6-digit code to {mobile}. It expires in 10 minutes.', { mobile: '<b>' + esc(ECS.showMobile(email)) + '</b>' })
          : t('We sent a 6-digit code to {email}. It expires in 10 minutes.', { email: '<b>' + esc(email) + '</b>' })) + '</p>' +
        (ECS.mode === 'demo' ? '<p class="lg-demo">' + esc(t('Demo mode: the code is {code}.', { code: ECS.DEMO_CODE })) + '</p>' : '') +
        '<form class="lg-form" novalidate>' +
          '<fieldset class="lg-otp"><legend class="vh">' + esc(t('6-digit code')) + '</legend>' +
            [0, 1, 2, 3, 4, 5].map(function (i) { return '<input type="text" inputmode="numeric" pattern="[0-9]*" aria-label="' + esc(t('Digit {n}', { n: i + 1 })) + '"' + (i === 0 ? ' autocomplete="one-time-code"' : ' autocomplete="off"') + '>'; }).join('') +
          '</fieldset>' +
          '<p class="lg-err" role="alert" hidden></p>' +
          '<button type="submit" class="lg-btn">' + esc(t('Continue')) + '</button>' +
        '</form>' +
        '<p class="lg-resend"><button type="button" class="lg-link" data-resend disabled></button></p>';
      authSay(host, window.Kapi3 ? t(byText ? 'I won\'t look! Type the 6 digits from the text.' : 'I won\'t look! Type the 6 digits from the email.') : t(byText ? 'Type the 6 digits from the text.' : 'Type the 6 digits from the email.'), 'shy');
      var boxes = $$('.lg-otp input', card), f = $('form', card), e = $('.lg-err', card), rs = $('[data-resend]', card);
      // the boxes show done / current / empty, and Kapi's eyes follow the one being typed in
      var paint = function () {
        var at = -1; boxes.forEach(function (b, i) { if (document.activeElement === b) at = i; b.classList.toggle('done', !!b.value); b.classList.toggle('now', document.activeElement === b); });
        if (at > -1) authLook(host, -2.2 + at * .5, 2.2);
        var full = boxes.every(function (b) { return !!b.value; });
        var k = $('.lg-kapi', host);
        if (k) {
          var had = k.classList.contains('happy'), got = boxes.filter(function (b) { return !!b.value; }).length;
          k.classList.toggle('happy', full); k.classList.toggle('shy', !full); k.style.setProperty('--p', (got / 6).toFixed(3));
          if (full && !had && window.Kapi3) Kapi3.hop($('.k3-hop', k));
        }
      };
      boxes.forEach(function (b) { ['focus', 'input', 'blur'].forEach(function (ev) { b.addEventListener(ev, function () { setTimeout(paint, 0); }); }); });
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
        ECS.verifyCode(email, code()).then(function (r) { done(r); })
          .catch(function (x) { busy(b, false); err(e, x.message); boxes.forEach(function (bx) { bx.value = ''; bx.setAttribute('aria-invalid', 'true'); }); boxes[0].focus(); });
      });
      rs.addEventListener('click', function () {
        rs.disabled = true;
        ECS.sendCode(email).then(function () { left = 30; clearInterval(timer); timer = setInterval(tick, 1000); tick(); H.toast(t('New code sent.')); }).catch(function (x) { err(e, x.message); rs.disabled = false; });
      });
      boxes[0].focus();
    }

    ECS.session().then(function (s) { if (s) done(s); else stepEmail(); }).catch(stepEmail);
  };

  /* ================= /host: the Keeper's home =================
   * One job at a time (Carl, 10 Dec 2026, "go with B"): four big buttons (Answer renters, Rooms free, My places, My
   * account), each opening one screen for that one job, with Back to the four. The screen is kept in the address
   * (/host?tab=rooms). People with no listing (renters) get a short account page instead. */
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
  var TABS = ['overview', 'answer', 'rooms', 'listings', 'messages', 'account'];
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
    return Promise.all([ECS.profile().catch(function () { return {}; }), ECS.myListings(), ECS.threads().catch(function () { return []; }), ECS.outbox().catch(function () { return []; }), ECS.replyQuota().catch(function () { return null; }), ECS.keeperStats().catch(function () { return []; }), ECS.myChecks().catch(function () { return []; }),
      ECS.on('roomAlerts') || ECS.on('twoPhotos') ? ECS.keeperState().catch(function () { return {}; }) : {}]).then(function (r) {
      var want = new URLSearchParams(location.search).get('tab');
      var d = { host: host, user: user, p: r[0] || {}, ls: r[1] || [], out: r[3] || [], quota: r[4], tab: TABS.indexOf(want) >= 0 ? want : 'overview' };
      d.check = (r[6] || [])[0] || null;   // the latest ID check
      d.passed = ECS.idPassed(r[6]);       // the one that passed, if any: the mark can show
      var byId = {}; d.ls.forEach(function (l) { byId[l.id] = l; });
      d.keeper = d.ls.length > 0 || d.p.role === 'admin';
      // Conversations about the Keeper's own listings (admins see the team's leads in the admin workspace instead).
      d.state = r[7] || {};   // per place: renters to tell, photos asked for, photos from the house (Flows.homeCards)
      d.taken = { ls: d.ls, open: '', full: '', again: '', counts: [] }; d.goHome = goHome;
      d.kt = (r[2] || []).filter(function (th) { return th.role === 'keeper' && !th.q.blocked && (ECS.mode !== 'live' || byId[th.q.listing_id]); });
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

  /* Keeper home: one job at a time (Carl, 10 Dec 2026: "go with B", from a board of two ways designed from what a
   * Keeper does, after he found the step 5 page "not even user friendly"). The home is four big buttons, each saying
   * where things stand: Answer renters, Room taken?, My places, My account. A button opens one screen for that one job,
   * with Back to the four and the job's name at the top. No menu bar: every chat is one tap away from "Answer renters".
   * A job opened from the home is a step in the browser's history, so a phone's own Back returns to the four buttons.
   * White page, black text, line icons, one evergreen button per screen, no drawing, no Kapi. */
  var JOBS = { answer: 'Answer renters', rooms: 'Room taken?', listings: 'My places', messages: 'All chats', account: 'My account' };
  var lastJob = '';
  function waitingTitle(n) { return n === 1 ? t('1 renter is waiting for your reply.') : t('{n} renters are waiting for your reply.', { n: n }); }
  function paintDash() {
    var d = dash;
    if (!d.keeper && !d.firstRun) { paintRenter(); return; }
    var home = d.tab === 'overview', inbox = d.tab === 'messages';
    var chat = inbox || (d.tab === 'answer' && !!curThread());   // the conversation itself fills the screen
    var body = home ? (d.firstRun ? firstRun() : homeScreen()) : chat ? '<div class="hz-inbox"></div>' : d.tab === 'answer' ? answerDone() :
      d.tab === 'rooms' ? Flows.takenScreen(d.taken) : d.tab === 'listings' ? placesScreen() : accountScreen();
    document.body.classList.toggle('is-hzjob', !home);
    d.host.innerHTML = HV.demoBar() +
      '<div class="hz ' + (home ? 'hz-home' + (d.firstRun ? ' hz-first' : '') : 'hz-job hz-' + d.tab) + '">' +
        (home ? '' : jobTop()) + (chat ? body : '<div class="hz-in">' + body + '</div>') +
      '</div>';
    bindDash($('.hz', d.host));
    if (d.tab === 'rooms') Flows.bindTaken($('.hz', d.host), d, paintDash);
    if (home) Flows.bindHome($('.hz', d.host), d, function () { loadDash(d.host, d.user); });
    if (chat && window.MsgView) { var cur = inbox ? null : curThread(); MsgView.render($('.hz-inbox', d.host), cur ? cur.q.id : d.open || null, true, d.threads); d.open = null; }
    // Back on the home: the keyboard is where it was, on the button of the job just left.
    if (home && lastJob) { var b = $('[data-job="' + lastJob + '"]', d.host); lastJob = ''; if (b) b.focus({ preventScroll: true }); }
  }
  // The top of a job's screen: Back to the four buttons, the job's name; for renters also "2 of 3" and Next.
  function jobTop() {
    var d = dash, chat = d.tab === 'answer', pos = chat ? answerPos() : '';
    return '<div class="hz-top">' +
      '<button type="button" class="hz-backb" data-hzhome aria-label="' + esc(t('Back to Keeper home')) + '">' + H.icon('arrow-left') + '<span>' + esc(t('Keeper home')) + '</span></button>' +
      '<div class="hz-top-t"><h1 tabindex="-1">' + esc(t(JOBS[d.tab])) + '</h1>' + (pos ? '<p class="hz-pos">' + esc(pos) + '</p>' : '') + '</div>' +
      '<div class="hz-top-r">' + (chat ? nextBtn() : '') + '</div></div>';
  }
  function hzUrl(tab) { return '/host' + (tab === 'overview' ? '' : '?tab=' + tab); }
  // Open a job. From the home it is a new step in the history; from another job (All chats) it takes that job's place.
  function openJob(tab) {
    var d = dash;
    if (TABS.indexOf(tab) < 0) return;
    if (d.tab === 'overview') { history.pushState({ hz: 1 }, '', hzUrl(tab)); lastJob = tab; }
    else history.replaceState(history.state, '', hzUrl(tab));
    d.tab = tab;
    if (tab === 'answer') d.ans = null;   // starts again from the first renter waiting
    paintDash();
    window.scrollTo(0, 0);
    var h = $('.hz-top h1', d.host); if (h) h.focus({ preventScroll: true });
  }
  // Back to the four buttons, read again (a renter just answered is no longer waiting, a count just changed shows).
  function goHome() {
    if (history.state && history.state.hz) { history.back(); return; }   // the router paints the home again
    lastJob = lastJob || dash.tab;
    history.replaceState(history.state, '', '/host');
    loadDash(dash.host, dash.user);
    window.scrollTo(0, 0);
  }
  function pickTab(tab) { if (tab === 'overview') goHome(); else openJob(tab); }
  HV.waiting = function () { return dash && dash.keeper ? dash.waiting.length : 0; };

  /* Renters (people with no listing who did not come to list a place): their account page, the Airbnb way (Carl,
   * 10 Dec 2026: "go step 4"; Airbnb's Trips + Account): "Your account" with who they are, the rooms they asked about
   * as plain rows (the room's photo, the last line, whether the Keeper replied), the rooms they saved as cards, their
   * details as label and value rows, a line for people with rooms to rent, Help and Log out. White, no painted
   * street, no Kapi. New class names under .ya (the old .rh / .kx-renter rules stay behind). */
  function paintRenter() {
    var d = dash;
    d.host.innerHTML = HV.demoBar() + '<div class="ya">' + renterHome() + '</div>';
    bindDash($('.ya', d.host));
    H.bindSlides($('.ya', d.host));
    // A room unsaved from this page leaves its list (the heart is the site-wide one).
    if (!paintRenter.bound) {
      paintRenter.bound = true;
      document.addEventListener('havn:saved', function () {
        if (dash && !dash.keeper && !dash.firstRun && /^\/host\/?$/.test(location.pathname) && $('.ya', dash.host)) paintRenter();
      });
    }
  }

  /* ---- Pieces the Keeper's screens share: a heading with a line under it, a section, a status with its dot ---- */
  function hzHead(title, line) { return '<header class="hz-head"><h1>' + esc(title) + '</h1>' + (line ? '<p>' + line + '</p>' : '') + '</header>'; }
  /* Kapi beside a greeting with the one line that matters most right now (the organic redo, Carl 16 Dec 2026; the
     research's "a greeting that carries news"). Decoration: the same facts are on the page, so screen readers skip it. */
  function kapiSays(line, o) {
    o = o || {};
    if (window.Kapi3 && o.k3) {
      var art = o.k3 === 'hold' ? Kapi3.hold(o.photo || H.photo('r-191b644f', 640)) : Kapi3.img(o.k3, '', true), say = o.k3line !== undefined ? o.k3line : line;
      return '<div class="kpz kpz3 kpz3-' + o.k3 + '" aria-hidden="true">' + (say ? '<div class="kpz-say">' + esc(say) + '</div>' : '') +
        '<span class="k3-box" data-k3-tap' + (o.lines ? ' data-k3-lines="' + esc(o.lines.join('|')) + '"' : '') + (o.cf ? ' data-k3-cf-now' : '') + '><span class="k3-hop">' + art + '</span></span></div>';
    }
    if (!window.Kapi2) return '';
    return '<div class="kpz" aria-hidden="true">' + (line ? '<div class="kpz-say">' + esc(line) + '</div>' : '') + Kapi2(o || { pose: 'sit', hold: 'keys' }) + '</div>';
  }
  function hzSec(title, inner, more, id) {
    return '<section class="hz-sec"><div class="hz-sec-h"><h2' + (id ? ' id="' + id + '"' : '') + '>' + esc(title) + '</h2>' + (more || '') + '</div>' + inner + '</section>';
  }

  // The Keeper's own pages, as rows: an icon, what it is, a short line, an arrow.
  function linkRows(keeper) {
    var ROW_ICON = { '/host/profile': 'user-circle', '/messages': 'chat-circle-dots', '/listing-standards?from=keeper': 'seal-check', '/help?from=keeper': 'question', '/rooms': 'magnifying-glass', '/host/review': 'list-checks' };
    var d = dash, r = function (href, label, sub) {
      return '<li><a class="hz-link" href="' + esc(href) + '" data-link>' + H.duo(ROW_ICON[href] || 'squares-four') + '<span><b>' + esc(t(label)) + '</b>' + (sub ? '<small>' + esc(t(sub)) + '</small>' : '') + '</span>' + H.icon('chev-right') + '</a></li>';
    };
    return '<ul class="hz-links">' +
      r('/host/profile', 'Your details', 'Name, mobile number, how renters reach you') +
      (keeper ? '' : r('/messages', 'Messages', 'Every conversation in one inbox')) +
      r('/listing-standards?from=keeper', 'Keeper standards', 'What we check before a listing goes live') +
      r('/help?from=keeper', 'Help', 'Answers and how to reach us') +
      (keeper ? '' : r('/rooms', 'Find a room', 'Near your school or work')) +
      (d.p.role === 'admin' && App.desk() ? r(App.desk(), 'Admin') : '') +
      (d.p.role === 'admin' || ECS.mode === 'demo' ? r('/host/review', ECS.mode === 'demo' ? 'Review queue (try the reviewer side)' : 'Review listings') : '') +
      '<li><button type="button" class="hz-link" data-signout>' + H.icon('logout') + '<span><b>' + esc(t('Log out')) + '</b></span></button></li>' +
      '</ul>';
  }
  /* Demo only: the emails the service would have sent, openable as they would look. */
  function outboxRows(out) {
    return hzSec(t('Emails in this demo'), out.length ? '<p class="hz-mute">' + esc(t('On the real service these go to the inbox. Here you can open them as they would look.')) + '</p><ul class="hz-list hz-outbox">' + out.map(function (m) {
      return '<li class="hz-row"><span class="hz-row-b"><b>' + esc(EMAIL_NAMES[m.template] || m.template) + '</b><small>' + esc(m.to) + ' · ' + esc(new Date(m.at).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' })) + '</small></span>' +
        '<button type="button" class="hz-btn" data-email="' + esc(m.id) + '">' + esc(t('Open')) + '</button></li>';
    }).join('') + '</ul>' : '<p class="hz-mute">' + esc(t('None yet.')) + '</p>');
  }

  /* ---- First run: signed in to list a place, nothing added yet. One start, the six steps, what to have ready. ---- */
  function firstRun() {
    var what = { place: 'The name, the type of place and who can stay', location: 'The barangay, the street and a pin on the map', rooms: 'Each kind of room with its monthly price, advance and deposit',
      amenities: 'What renters get, the curfew and visitors', photos: ECS.on('twoPhotos') ? 'At least 2 photos: the room and the CR' : 'At least 5 photos of the place', contact: 'Your mobile number, then a last look before you send it' };
    var prep = [ECS.on('twoPhotos') ? 'Two recent photos to start: the room and the CR' : 'At least 5 recent photos of the rooms, the CR and the outside', 'Monthly price for each room type, plus advance and deposit', 'The exact location, so renters see the walk to school or work', 'A mobile number where renters can reach you'];
    return '<div class="hz-first">' + hzHead(t('Your first listing'), esc(t('You have no listing yet. Add your place in six short steps, about 10 minutes. It saves as you type, so you can stop and come back.'))) +
      kapiSays('', { pose: 'sit', hold: 'keys', eyes: 'happy', k3: 'hold', photo: '/assets/kapi/print-plus.svg', lines: ['Your place goes in my print. Let\'s add it!', 'About 10 minutes. It saves as you type.'] }) + '</div>' +
      '<a class="hz-btn hz-btn-main hz-btn-lg hz-start" href="/host/new" data-link>' + H.icon('plus') + '<span>' + esc(t('Add your boarding house')) + '</span></a>' +
      '<div class="hz-two">' +
        hzSec(t('The six steps'), '<ol class="hz-steps">' + ECS.STEPS.map(function (s, i) {
          return '<li><span class="hz-num">' + (i + 1) + '</span><span><b>' + esc(t(s.label)) + '</b><small>' + esc(t(what[s.id])) + '</small></span></li>';
        }).join('') + '</ol>') +
        hzSec(t('What to have ready'), '<ul class="hz-prep">' + prep.map(function (x) { return '<li>' + H.icon('check') + '<span>' + esc(t(x)) + '</span></li>'; }).join('') + '</ul>' +
          '<p class="hz-mute">' + esc(t('We check every listing ourselves before renters see it. This takes up to 1 day.')) + '</p>') +
      '</div>' +
      hzSec(t('Your account'), linkRows(false)) +
      (ECS.mode === 'demo' ? outboxRows(dash.out) : '');
  }

  /* ---- The home: "Hi Maria", "What do you want to do?", the four jobs as big buttons (each says where things stand, so
   * the home itself answers "does anything need me?"), a place's first days live under them, then the last 30 days in
   * one line. ---- */
  function joinAnd(xs) {
    if (xs.length < 2) return xs[0] || '';
    return xs.slice(0, -1).join(', ') + ' ' + t('and') + ' ' + xs[xs.length - 1];
  }
  // Free beds and rooms: a bedspace counts beds, a studio units, the other kinds rooms (the listing form's own words).
  function unitKind(type) { return type === 'Bedspace' ? 'bed' : type === 'Studio' ? 'unit' : 'room'; }
  function countWord(kind, n) { return n === 1 ? t('1 ' + kind) : t('{n} ' + kind + 's', { n: n }); }
  function freeWord(type, n) { return t('{what} free', { what: countWord(unitKind(type), n) }); }
  // The places renters can find (live) or that were on search and are paused: their free counts are the Keeper's to change.
  function onSearch(l) { return l.status === 'live' || l.status === 'paused'; }
  // "8 beds and 2 rooms": what is free in these rooms, added up by kind ('' when nothing is).
  function kindsFree(rooms) {
    var sum = { bed: 0, room: 0, unit: 0 };
    rooms.forEach(function (r) { sum[unitKind(r.type)] += r.count || 0; });
    return joinAnd(['bed', 'room', 'unit'].filter(function (k) { return sum[k] > 0; }).map(function (k) { return countWord(k, sum[k]); }));
  }
  function freeLine(ls) {
    var rooms = [];
    ls.filter(onSearch).forEach(function (l) { rooms = rooms.concat(l.rooms || []); });
    if (!rooms.length) return '';
    var what = kindsFree(rooms);
    return what ? t('{what} free', { what: what }) : t('Full: nothing free');
  }
  function placesLine(ls) {
    var n = function (s) { return ls.filter(function (l) { return l.status === s; }).length; };
    var parts = [[n('live'), '1 live', '{n} live'], [n('paused'), '1 paused', '{n} paused'], [n('review'), '1 being checked', '{n} being checked'],
      [n('changes'), '1 needs a fix', '{n} need a fix'], [n('draft'), '1 not sent', '{n} not sent']];
    return parts.filter(function (p) { return p[0]; }).map(function (p) { return p[0] === 1 ? t(p[1]) : t(p[2], { n: p[0] }); }).join(' · ');
  }
  function planName(l) { return t(l.plan.charAt(0).toUpperCase() + l.plan.slice(1)); }
  function idLine() {
    var d = dash, c = d.check, ok = d.passed;
    if (ok) return t('ID checked');
    if (c && c.status === 'waiting') return t('ID sent, we answer by {day}', { day: answerBy(c.sent_at) });
    if (c && c.status === 'failed') return t('ID check did not pass');
    return t('ID not sent yet');
  }
  function homeScreen() {
    var d = dash, firstName = (d.p.first_name || splitName(d.p, d.user)[0] || '').trim(), n = d.waiting.length;
    var paid = d.ls.filter(function (l) { return ECS.planOn(l); })[0];
    var job = function (tab, icon, title, line, badge) {
      return '<li><button type="button" class="hz-jobb" data-tab="' + tab + '" data-job="' + tab + '">' +
        '<span class="hz-jobb-ic" aria-hidden="true">' + H.duo(icon) + '</span>' +
        '<span class="hz-jobb-b"><b>' + esc(title) + '</b><span>' + esc(line) + '</span></span>' +
        (badge ? '<b class="hz-n" aria-hidden="true">' + badge + '</b>' : '') + H.icon('chev-right') + '</button></li>';
    };
    var answer = n === 1 ? t('1 renter is waiting') : n ? t('{n} renters are waiting', { n: n }) : t(d.kt.length ? 'No one is waiting' : 'No messages yet');
    var acct = [paid ? t('{plan} plan', { plan: planName(paid) }) : t('Free plan')].concat(ownPlaces(d.ls).length ? [idLine()] : [], d.p.mobile ? [] : [t('Add your mobile number')]).join(' · ');
    var wrote = 0; Object.keys(d.per).forEach(function (k) { wrote += d.per[k].msgs || 0; });
    var one = function (x, a, b) { return x === 1 ? t(a) : t(b, { n: numf(x) }); };
    var kLine = n ? (n === 1 ? t('1 renter is waiting for your answer!') : t('{n} renters are waiting for your answer!', { n: n })) : freeLine(d.ls) || placesLine(d.ls) || t('Let\'s add your place.');
    var lv = freshLive(), cf = H.store.get('ecs-live-cf', {}) || {}, party = !n && lv && !cf[lv.id];
    if (party) { cf[lv.id] = 1; H.store.set('ecs-live-cf', cf); }
    var k3 = n ? 'peek' : lv ? 'wave' : 'sleep';
    if (!n && lv) kLine = t('{name} is live! Renters can find it now.', { name: lv.name || t('Your place') });
    return '<header class="hz-hi hz-hi-k"><div class="hz-hi-t"><h1>' + esc(firstName ? t('Hi {name}', { name: firstName }) : t('Hi')) + '</h1><p>' + esc(t('What do you want to do?')) + '</p></div>' +
        kapiSays(kLine, { pose: 'sit', hold: 'keys', eyes: n ? 'open' : 'happy', k3: k3, cf: party }) + '</header>' +
      (d.drafts.length ? '<a class="resume-place" href="' + esc(editHref(d.drafts[0])) + '" data-link><span><b>' + esc(d.drafts[0].name || t('Untitled listing')) + '</b><small>' + esc(figures(d.drafts[0], true)) + '</small></span><strong>' + esc(t('Continue')) + ' &rarr;</strong></a>' : '') +
      Flows.homeCards(d) +
      '<ul class="hz-jobs">' +
        job('answer', 'chat-circle-dots', t('Answer renters'), answer, n) +
        job('rooms', 'key', t('Room taken?'), d.ls.some(onSearch) ? (freeLine(d.ls) === t('Full: nothing free') ? t('Everything is taken') : t('Free now: {what}', { what: kindsFree([].concat.apply([], d.ls.filter(onSearch).map(function (l) { return l.rooms || []; }))) })) : t('Shows once a place is live')) +
        job('listings', 'buildings', t('My places'), placesLine(d.ls) || t('Add your first place')) +
        job('account', 'user-circle', t('My account'), acct) +
      '</ul>' + (d.kt.length ? '<button type="button" class="hz-linkb hz-chats" data-tab="messages">' + H.duo('chat-circle-dots') + '<span>' + esc(t('See all chats')) + '</span></button>' : '') + liveNote() +
      '<p class="hz-30">' + (d.live.length ? '<b>' + esc(t('Last 30 days:')) + '</b> ' + esc([one(d.views, '1 view', '{n} views'), one(d.saves, '1 save', '{n} saves'), one(wrote, '1 renter wrote', '{n} renters wrote')].join(' · '))
        : esc(t('Views and saves count once a listing is live.'))) + '</p>';
  }
  /* "Your listing is live": once per place, in its first 14 days live, with the two things a Keeper does next (see it as
     renters do, share the link). Closing it, or using either button, keeps it closed on this device. No Kapi here now
     (Carl, 10 Dec 2026: Kapi only on About and the 404). */
  // a place that went live in the last 14 days and whose note the Keeper has not closed
  function freshLive() {
    var seen = H.store.get('ecs-live-seen', {}) || {};
    return dash.ls.filter(function (x) { return x.status === 'live' && !seen[x.id] && x.published_at && Date.now() - new Date(x.published_at).getTime() < 14 * 864e5; })[0];
  }
  function liveNote() {
    var l = freshLive();
    if (!l) return '';
    return '<div class="hz-live" role="region" data-live="' + esc(l.id) + '" aria-labelledby="hz-live-t">' + H.duo('check-circle') +
      '<div class="hz-live-b"><h2 id="hz-live-t">' + esc(t('{name} is live', { name: l.name || t('Untitled listing') })) + '</h2>' +
        '<p>' + esc(t('Renters can find it in search now. See it the way they do, or send the link to people looking for a room.')) + '</p>' +
        '<div class="hz-live-do"><button type="button" class="hz-btn" data-go="/room/' + esc(l.id) + '?mine=1">' + H.duo('eye') + '<span>' + esc(t('See it as a renter')) + '</span></button>' +
        '<button type="button" class="hz-btn" data-copy="/room/' + esc(l.id) + '">' + H.duo('copy') + '<span>' + esc(t('Copy link')) + '</span></button></div></div>' +
      '<button type="button" class="hz-x" data-live-x aria-label="' + esc(t('Close')) + '">' + H.icon('x') + '</button></div>';
  }
  function liveSeen(id) { var s = H.store.get('ecs-live-seen', {}) || {}; s[id] = 1; H.store.set('ecs-live-seen', s); }
  // The renter questions a listing has not answered, in form order: [the form step, what is missing].
  function missingAnswers(l) { return ECS.missingAnswers(l); }
  function numf(n) { return Number(n || 0).toLocaleString('en-PH'); }

  /* ---- A listing: what to say about it and where its form opens. ---- */
  function nextStep(l) { var s = ECS.STEPS.filter(function (x) { return !x.done(l); })[0]; return s ? s.label : ''; }
  function figures(l, full) {
    var x = dash.per[l.id] || {}, one = function (n, a, b) { return n === 1 ? t(a) : t(b, { n: numf(n) }); };
    if (l.status === 'live') return [one(x.views || 0, '1 view', '{n} views'), one(x.saves || 0, '1 save', '{n} saves'), one(x.msgs || 0, '1 renter wrote', '{n} renters wrote'), t('last 30 days')].join(' · ');
    if (l.status === 'draft') return ECS.ready(l) ? t('All 6 steps are done. Send it for review.') : t('{n} of 6 steps done', { n: ECS.stepsDone(l) }) + ' · ' + t('Next step: {step}', { step: t(nextStep(l)) });
    if (l.status === 'review') return t('We are checking it now. You will get an email within 1 day.');
    if (l.status === 'changes') return full ? statusNote(l) : '';   // on Today the note is in "Waiting for you", once
    return statusNote(l);
  }
  function needsKeeper(l) { return l.status === 'draft' || l.status === 'changes'; }
  function editHref(l) { return '/host/edit/' + l.id + (l.status === 'draft' && ECS.ready(l) ? '?step=contact' : ''); }
  /* ---- Answer renters: one renter at a time, in the chat itself, the way Messenger works (Carl, 10 Dec 2026: "It
   * should be the same like how messenger works. There's emoji's and you can react to their message"). The inbox's own
   * conversation (messages.js) fills the screen: the bubbles, a smiley beside each message to react (press and hold on
   * a phone), the emoji button, a one-line box that grows, the round Send. No suggested answers (Carl, the same day:
   * "let them have freedom"). The top says "1 of 3"; Next moves to the next renter waiting, and turns evergreen once
   * this one has an answer. ---- */
  function ans() {
    var d = dash;
    if (!d.ans) { var q = d.waiting.map(function (th) { return th.q.id; }); d.ans = { queue: q, done: {}, cur: q[0] || null }; }
    return d.ans;
  }
  function threadOf(id) { return dash.kt.filter(function (th) { return th.q.id === id; })[0] || null; }
  function curThread() { var a = ans(); return a.cur ? threadOf(a.cur) : null; }
  function nextId() { var a = ans(); return a.queue.filter(function (id) { return id !== a.cur && !a.done[id]; })[0] || null; }
  function answerPos() { var a = ans(); return a.cur && a.queue.length > 1 ? t('{i} of {n}', { i: a.queue.indexOf(a.cur) + 1, n: a.queue.length }) : ''; }
  function firstOf(name) { return String(name || t('Renter')).trim().split(/\s+/)[0]; }
  // Next, top right: the next renter waiting (after an answer it is the screen's one evergreen button), or Done after the last.
  function nextBtn() {
    var a = ans(), sent = a.done[a.cur] === 'sent', nid = nextId(), nth = nid && threadOf(nid);
    if (!a.cur || (!nid && !sent)) return '';
    if (!nid) return '<button type="button" class="hz-btn hz-btn-main hz-nextb" data-next>' + esc(t('Done')) + '</button>';
    var label = t('Next: {name}', { name: firstOf(nth.q.renter_name) });
    return '<button type="button" class="hz-btn hz-nextb' + (sent ? ' hz-btn-main' : '') + '" data-next aria-label="' + esc(label) + '">' +
      '<span class="hz-next-s">' + esc(t('Next')) + '</span><span class="hz-next-l">' + esc(label) + '</span>' + H.icon('chev-right') + '</button>';
  }
  function goNext() {
    var a = ans();
    if (a.cur && !a.done[a.cur]) a.done[a.cur] = 'skipped';
    a.cur = nextId();
    paintDash();
    window.scrollTo(0, 0);
    var h = $('.hz-top h1', dash.host); if (h) h.focus({ preventScroll: true });
  }
  // A reply went out from the chat on screen: this renter has an answer, and Next says so.
  document.addEventListener('ecs:replied', function (e) {
    var d = dash;
    if (!d || d.tab !== 'answer' || !d.ans || !e.detail || e.detail.id !== d.ans.cur || !document.body.contains(d.host)) return;
    d.ans.done[d.ans.cur] = 'sent';
    var top = $('.hz-top', d.host); if (top) top.outerHTML = jobTop();
  });
  document.addEventListener('ecs:blocked', function (e) {
    var d = dash;
    if (!d || d.tab !== 'answer' || !d.ans || !document.body.contains(d.host)) return;
    d.kt = d.kt.filter(function (th) { return th.q.id !== e.detail.id; }); d.ans.queue = d.ans.queue.filter(function (id) { return id !== e.detail.id; });
    d.threads.forEach(function (th) { if (th.q.id === e.detail.id) th.q.blocked = true; });
    if (d.ans.cur === e.detail.id) { d.ans.cur = nextId(); paintDash(); }
  });
  // When no one is left: who still waits (skipped ones), and the way home.
  function answerDone() {
    var d = dash, a = ans(), skipped = a.queue.filter(function (id) { return a.done[id] === 'skipped'; }).length;
    var seeAll = d.kt.length ? '<button type="button" class="hz-linkb hz-all" data-tab="messages">' + esc(t('See all chats')) + '</button>' : '';
    return '<div class="hz-done" role="status">' + H.duo('check-circle') +
      '<p class="hz-done-t" tabindex="-1">' + esc(t(!a.queue.length ? 'No one is waiting' : skipped ? 'That was the last one.' : 'Everyone has an answer')) + '</p>' +
      '<p>' + esc(skipped === 1 ? t('1 renter you skipped is still waiting.') : skipped ? t('{n} renters you skipped are still waiting.', { n: skipped }) : t('When a renter writes, they show up here first.')) + '</p>' +
      '<button type="button" class="hz-btn hz-btn-main hz-btn-lg hz-wide" data-hzhome>' + esc(t('Back home')) + '</button></div>' + seeAll;
  }

  // The screen behind "Room taken?" (a button per room, the full place, free again) is Flows.takenScreen in flows.js.

  /* ---- My places: every place with where it stands in plain words and the one thing to do with it; the first place that
   * needs the Keeper carries the evergreen button. ---- */
  var PLACE_STATE = { live: 'Live on search', paused: 'Paused, not on search', review: 'Being checked', changes: 'Needs a fix', draft: 'Not sent yet', removed: 'Removed' };
  function placesScreen() {
    var d = dash, list = d.main.concat(d.drafts), lead = list.filter(needsKeeper)[0];
    var add = '<a class="hz-btn hz-btn-lg hz-wide" href="/host/new" data-link>' + H.icon('plus') + '<span>' + esc(t(list.length ? 'Add another place' : 'Add your boarding house')) + '</span></a>';
    if (!list.length) return '<p class="hz-none"><span>' + esc(t('You have no listing yet.')) + '</span></p>' + add;
    return '<ul class="hz-places">' + list.map(function (l) { return placeRow(l, l === lead); }).join('') + '</ul>' + add;
  }
  function placeRow(l, lead) {
    var cover = l.photos && l.photos[0], name = l.name || t('Untitled listing'), href = editHref(l), st = STATUS[l.status] || STATUS.draft;
    var miss = l.status === 'live' ? missingAnswers(l) : [];
    var note = l.status === 'changes' ? t('Our team asked: {note}', { note: statusNote(l) }) : l.status === 'review' ? t('We are checking it now. You will get an email within 1 day.')
      : l.status === 'draft' || l.status === 'removed' ? figures(l, true) : l.status === 'live' ? figures(l, false) : '';
    var main = function (label, attrs) { return '<a class="hz-btn' + (lead ? ' hz-btn-main' : '') + '" href="' + href + '" data-link' + (attrs || '') + '>' + esc(t(label)) + '</a>'; };
    var small = function (attr, label) { return '<button type="button" class="hz-linkb" ' + attr + ' aria-label="' + esc(t(label) + ': ' + name) + '">' + esc(t(label)) + '</button>'; };
    var full = Flows.placeFull(l), quiet = (dash.state[l.id] || {}).quiet;
    if (l.status === 'live' && full) note = t('Renters who saved it can ask to be told when a room is free.');
    var acts = (full || quiet) && onSearch(l) ? '<button type="button" class="hz-btn" data-again="' + l.id + '">' + esc(t('A room is free')) + '</button><a class="hz-linkb" href="' + href + '" data-link>' + esc(t('Edit')) + '</a>' : l.status === 'live' ? main('Edit') + small('data-go="/room/' + l.id + '?mine=1"', 'See it as a renter') + small('data-pause="' + l.id + '"', 'Pause')
      : l.status === 'paused' ? '<button type="button" class="hz-btn" data-unpause="' + l.id + '">' + esc(t('Show again')) + '</button><a class="hz-linkb" href="' + href + '" data-link>' + esc(t('Edit')) + '</a>'
      : l.status === 'changes' ? main('Fix it')
      : l.status === 'draft' ? main(ECS.ready(l) ? 'Send for review' : 'Continue') + small('data-del="' + l.id + '"', 'Delete draft') : '';
    if (full && onSearch(l)) st = STATUS.paused;
    return '<li class="hz-prow" data-status="' + esc(l.status || 'draft') + '">' +
      '<span class="hz-pic">' + (cover ? '<img src="' + esc(photoUrl(cover)) + '" alt="" loading="lazy">' : H.duo('buildings')) + '</span>' +
      '<div class="hz-prow-b"><h2>' + esc(name) + '</h2>' +
        '<span class="hz-st ' + st.cls + '"><i aria-hidden="true"></i>' + esc(full && onSearch(l) ? t('Full, off search') : quiet ? t('Hidden: tell us if a room is free') : t(PLACE_STATE[l.status] || PLACE_STATE.draft)) + '</span>' +
        (l.status === 'draft' ? '<progress class="place-progress" aria-hidden="true" max="6" value="' + ECS.stepsDone(l) + '"></progress>' : '') +
        (note ? '<p>' + esc(note) + '</p>' : '') +
        (miss.length ? '<p class="hz-ask">' + esc(t('Not answered yet: {list}.', { list: miss.map(function (x) { return t(x[1]); }).join(', ') })) +
          ' <a href="/host/edit/' + l.id + '?step=' + miss[0][0] + '" data-link>' + esc(t('Answer them')) + '</a></p>' : '') +
        (acts ? '<div class="hz-prow-do">' + acts + '</div>' : '') +
      '</div></li>';
  }

  /* ---- My account: who is signed in, then one row per thing, each with where it stands: details, the ID check behind
   * the Verified Keeper mark, the plan, the language, standards and Help, and Log out. ---- */
  function accountScreen() {
    var d = dash, name = d.p.full_name || d.user.name || '', mail = d.p.email || d.user.email || '', tl = HAVN_I18N.get() === 'tl';
    var paid = d.ls.filter(function (l) { return ECS.planOn(l); });
    var until = function (l) { return new Date(l.plan_until + 'T12:00:00').toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' }); };
    var plan = paid.length ? paid.map(function (l) { return (l.name || t('Untitled listing')) + ': ' + t('{plan} plan until {date}', { plan: planName(l), date: until(l) }); }).join(' · ')
      : t('Free plan') + (d.onFree ? ' · ' + t('{n} of {max} new renters answered this month', { n: Math.min(d.quota.used, d.quota.limit), max: d.quota.limit }) : '');
    var row = function (href, icon, label, value, attrs) {
      var tag = href ? 'a' : 'button';
      return '<li><' + tag + ' class="hz-arow"' + (href ? ' href="' + esc(href) + '" data-link' : ' type="button" ' + attrs) + '>' + H.duo(icon) +
        '<span><b>' + esc(label) + '</b>' + (value ? '<small>' + esc(value) + '</small>' : '') + '</span>' + H.icon('chev-right') + '</' + tag + '></li>';
    };
    return '<p class="hz-me">' + (name ? '<b>' + esc(name) + '</b>' : '') + '<span>' + esc(mail) + '</span></p>' +
      '<ul class="hz-arows">' +
        row('/host/profile', 'user', t('Your details'), d.p.mobile ? [name, ECS.showMobile(d.p.mobile)].filter(Boolean).join(' · ') : t('Add your mobile number')) +
        (ownPlaces(d.ls).length ? row('/host/verify', 'identification-card', t('Verified Keeper mark'), idLine()) : '') +
        row('/host/plans', 'wallet', t('Your plan'), plan) +
        row(null, 'translate', t('Language'), tl ? 'Tagalog · Lumipat sa English' : 'English · Switch to Tagalog', 'data-lang="' + (tl ? 'en' : 'tl') + '"') +
        row('/listing-standards?from=keeper', 'seal-check', t('Keeper standards'), t('What we check before a listing goes live')) +
        row('/help?from=keeper', 'question', t('Help'), t('Answers and how to reach us')) +
        (d.p.role === 'admin' && App.desk() ? row(App.desk(), 'squares-four', t('Admin')) : '') +
        (d.p.role === 'admin' || ECS.mode === 'demo' ? row('/host/review', 'list-checks', t(ECS.mode === 'demo' ? 'Review queue (try the reviewer side)' : 'Review listings')) : '') +
        '<li><button type="button" class="hz-arow" data-signout>' + H.icon('logout') + '<span><b>' + esc(t('Log out')) + '</b></span></button></li>' +
      '</ul>' + (ECS.mode === 'demo' ? outboxRows(d.out) : '');
  }

  function renterHome() {
    var d = dash, name = d.p.full_name || d.user.name || '';
    var saved = H.saved.ids().map(H.byId).filter(Boolean), SHOW = 4, SAVED = 6;
    var mob = ECS.showMobile(d.p.mobile || ''), mail = d.p.email || d.user.email || '';
    // the rooms asked about: a reply not read yet first (highlighted, like Messenger), then the other replies
    var rank = function (th) { return ECS.unread(th) ? 2 : th.waiting ? 1 : 0; };
    var fresh = d.rt.filter(ECS.unread).length;
    var threads = d.rt.slice().sort(function (a, b) { return rank(b) - rank(a); }).slice(0, SHOW);
    var asked = threads.map(function (th) {
      var last = th.msgs[th.msgs.length - 1], mine = last.sender_role === th.role, r = th.room, unread = ECS.unread(th);
      var RL = th.q.listing_ref && H.byId ? H.byId(th.q.listing_ref) : null;
      var meta = [r.area, RL && H.priceText ? t('{p} a month', { p: H.priceText(RL) }) : r.price ? t('from {p} a month', { p: H.peso(r.price) }) : ''].filter(Boolean).join(' · ');
      return '<li><a class="ya-row' + (th.waiting ? ' new' : '') + (unread ? ' unread' : '') + '" href="/messages/' + esc(th.q.id) + '" data-link>' +
        '<span class="ya-pic">' + (r.photo ? '<img src="' + esc(H.photo(r.photo, 640)) + '" alt="" loading="lazy">' : H.icon('home')) + '</span>' +
        '<span class="ya-row-b"><span class="ya-row-t"><b>' + esc(r.name) + '</b><time>' + esc(ago(last.created_at)) + '</time></span>' +
          (meta ? '<span class="ya-meta">' + esc(meta) + '</span>' : '') +
          '<span class="ya-last">' + esc((mine ? t('You') + ': ' : '') + (last.body || '')) + '</span>' +
          '<span class="ya-state' + (th.waiting ? ' new' : '') + '">' + esc(t(unread ? 'New message from the Keeper' : th.waiting ? 'The Keeper replied' : 'Waiting for the Keeper')) + '</span>' +
        '</span>' + (unread ? '<span class="ya-dot" aria-hidden="true"></span>' : H.icon('chev-right')) + '</a></li>';
    }).join('');
    var rooms = saved.slice(0, SAVED).map(function (l) { return App.cardHtml(l, false, { single: true }); }).join('');
    var row = function (label, val) { return '<div><dt>' + esc(t(label)) + '</dt><dd' + (val ? '' : ' class="none"') + '>' + esc(val || t('Not added yet')) + '</dd></div>'; };
    var who = [name, mail].filter(Boolean).join(', ');
    var rLine = fresh ? (fresh === 1 ? t('A Keeper wrote back to you!') : t('{n} Keepers wrote back to you!', { n: fresh })) :
      d.rt.length ? t('Waiting for a Keeper to answer.') : saved.length ? t('Message a Keeper about a room you saved.') : t('Find a room near your school or work.');
    return '<header class="ya-head ya-head-k"><div><h1>' + esc(t('Your account')) + '</h1>' +
        (who ? '<p>' + esc(who) + '</p>' : '') + '</div>' + kapiSays(rLine, { pose: 'sit', hold: 'bag', eyes: fresh ? 'happy' : 'open', k3: fresh ? 'wave' : 'student' }) + '</header>' +
      '<section class="ya-sec ya-asked"><div class="ya-sec-h"><h2>' + esc(t('Rooms you asked about')) +
          (fresh ? ' <span class="ya-new">' + esc(fresh === 1 ? t('1 new message') : t('{n} new messages', { n: fresh })) + '</span>' : '') + '</h2>' +
        (d.rt.length ? '<a class="ya-more" href="/messages" data-link>' + esc(t('All messages')) + '</a>' : '') + '</div>' +
        (asked ? '<ul class="ya-list">' + asked + '</ul>' :
          '<div class="ya-empty"><p><b>' + esc(t('No messages yet.')) + '</b> ' + esc(t('When you ask a Keeper about a room, the conversation shows here.')) + '</p>' +
            '<a class="ya-btn" href="/rooms" data-link>' + esc(t('Find a room')) + '</a></div>') +
      '</section>' +
      '<section class="ya-sec ya-picks"><div class="ya-sec-h"><h2>' + esc(t('Saved rooms')) + '</h2>' +
        (saved.length > SAVED ? '<a class="ya-more" href="/rooms?saved=1" data-link>' + esc(t('See all {n}', { n: saved.length })) + '</a>' :
          saved.length ? '<a class="ya-more" href="/rooms?saved=1" data-link>' + esc(t('Open the list')) + '</a>' : '') + '</div>' +
        (rooms ? '<div class="ya-saved">' + rooms + '</div>' :
          '<div class="ya-empty"><p><b>' + esc(t('Nothing saved yet.')) + '</b> ' + esc(t('Tap the heart on a room to keep it here and compare later.')) + '</p></div>') +
      '</section>' +
      '<section class="ya-sec"><div class="ya-sec-h"><h2 id="ya-me">' + esc(t('Your details')) + '</h2>' +
        '<a class="ya-more" href="/host/profile" data-link aria-describedby="ya-me">' + esc(t('Edit')) + '</a></div>' +
        '<dl class="ya-dl">' + row('Name', name) + row('Mobile number', mob) + row('Email', mail) + '</dl>' +
      '</section>' +
      '<section class="ya-sec ya-end">' +
        '<a class="ya-link" href="/host/new" data-link>' + H.duo('house-line') + '<span><b>' + esc(t('Have rooms to rent? List them free.')) + '</b><small>' + esc(t('We review every listing')) + '</small></span>' + H.icon('chev-right') + '</a>' +
        '<a class="ya-link" href="/help" data-link>' + H.duo('question') + '<span><b>' + esc(t('Help')) + '</b></span>' + H.icon('chev-right') + '</a>' +
        '<button type="button" class="ya-link" data-signout>' + H.icon('logout') + '<span><b>' + esc(t('Log out')) + '</b></span></button>' +
      '</section>' +
      (ECS.mode === 'demo' ? '<div class="ya-demo">' + outboxHtml(d.out, true) +
        '<p class="kx-muted"><a href="/host/review" data-link>' + esc(t('Review queue (try the reviewer side)')) + '</a></p></div>' : '');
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
  var EMAIL_NAMES = { 'welcome': 'Welcome to ECStay (Keeper)', 'welcome-renter': 'Welcome to ECStay (renter)', 'listing-submitted': 'We got your listing', 'listing-live': 'Your listing is live', 'listing-needs-changes': 'A few changes needed', 'new-inquiry': 'New inquiry for your listing', 'inquiry-sent': 'Your message was sent (to the renter)', 'finish-your-listing': 'Finish your listing', 'new-reply': 'The Keeper answered (to the renter)', 'room-free': 'A room is free again (to the renter)', 'still-free': 'Is your room still free?', 'place-hidden': 'We hid your place for now', 'sign-in-code': 'Your sign-in code', 'check-passed': 'Your ID check passed', 'check-failed': 'Your ID check did not pass' };

  // Fill a template from /emails/dist with sample-shaped data and open it in a new tab.
  HV.openEmail = function (m) {
    var win = window.open('', '_blank');
    fetch('/emails/dist/' + m.template).then(function (r) { if (!r.ok) throw new Error(); return r.text(); }).then(function (html) {
      var d = Object.assign({ site_url: location.origin, name: (ECS.user && ECS.user.name) || 'there', unsubscribe_url: location.origin + '/host/profile' }, m.data || {});
      d.listing_url = d.listing_url || location.origin + '/host'; d.edit_url = d.edit_url || location.origin + '/host';
      html = html.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, function (_, k) { return H.esc(d[k] != null ? d[k] : ''); });
      html = html.replace(/<img [^>]*src=""[^>]*>/g, '');   // a demo listing sent without a photo: no broken picture
      if (win) { win.document.open(); win.document.write(html); win.document.close(); }
    }).catch(function () { if (win) win.close(); H.toast(t('That email preview is not available.')); });
  };

  function bindDash(wrap) {
    var d = dash, again = function () { loadDash(d.host, d.user); };
    wrap.addEventListener('click', function (e) {
      var b;
      if ((b = e.target.closest('[data-hzhome]'))) goHome();
      // "A room is free" on a full place's card: how many, then back on search
      else if ((b = e.target.closest('[data-again]'))) {
        var ag = d.ls.filter(function (x) { return x.id === b.getAttribute('data-again'); })[0];
        d.taken.again = ag.id; d.taken.counts = ag.rooms.map(function (r, i) { return ECS.roomsFree(ag.rooms) ? r.count || 0 : i === 0 ? 1 : 0; }); openJob('rooms');
      }
      else if ((b = e.target.closest('[data-tab]'))) pickTab(b.getAttribute('data-tab'));
      // Answer renters: on to the next renter waiting
      else if ((b = e.target.closest('[data-next]'))) goNext();
      else if ((b = e.target.closest('[data-live-x]'))) { var lv = b.closest('[data-live]'); liveSeen(lv.getAttribute('data-live')); lv.remove(); }
      else if ((b = e.target.closest('[data-go]'))) { if (b.closest('[data-live]')) liveSeen(b.closest('[data-live]').getAttribute('data-live')); go(b.getAttribute('data-go')); }
      else if ((b = e.target.closest('[data-copy]'))) {
        if (b.closest('[data-live]')) liveSeen(b.closest('[data-live]').getAttribute('data-live'));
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
  /* Breadcrumb at the top of a page opened from My account ("My account > Your details"). */
  HV.crumb = function (here) {
    var keeper = H.store.get('ecs-keeper', false) || (ECS.user && ECS.user.role === 'admin');
    return '<nav class="hz-crumb" aria-label="' + esc(t('Where you are')) + '"><a href="' + (keeper ? '/host?tab=account' : '/host') + '" data-link>' + esc(t(keeper ? 'My account' : 'Your account')) + '</a>' +
      H.icon('chev-right') + '<span aria-current="page">' + esc(here) + '</span></nav>';
  };

  /* Your details, like Airbnb's "Personal info" (Carl, 10 Dec 2026: "go step 5"): one row per detail with its value and
   * Edit; Edit opens only that row, with Save, and the other rows wait until it is saved or cancelled. Beside it, a
   * plain box with who sees what. The emails switch saves as soon as it is flipped. */
  function detailsPage(host, p, user, keeper) {
    var cur = { first: splitName(p, user)[0], last: splitName(p, user)[1], mobile: p.mobile || user.phone || '', pref: p.contact_pref || 'either', mail: p.email || user.email || '', tips: p.marketing_ok === true };
    var PREF = { text: 'Text me', call: 'Call me', either: 'Either' };
    var whoSees = keeper ? 'Renters see this number only if your listing is on a paid plan, which adds Call and Text buttons for signed-in renters.'
      : 'It is never shown on the site. A Keeper gets a number from you only when you message them about a room.';
    var value = {
      name: function () { return [cur.first, cur.last].filter(Boolean).join(' '); },
      mobile: function () { return ECS.showMobile(cur.mobile); },
      pref: function () { return t(PREF[cur.pref] || 'Either'); }
    };
    var field = function (name, label, val, more) { return '<label class="dz-field"><span>' + esc(label) + '</span><input name="' + name + '" value="' + esc(val) + '"' + (more || '') + '></label>'; };
    var EDIT = {
      name: '<div class="dz-pair">' + field('first_name', t('First name'), cur.first, ' autocomplete="given-name" autocapitalize="words" maxlength="40" required') +
        field('last_name', t('Last name'), cur.last, ' autocomplete="family-name" autocapitalize="words" maxlength="40" required') + '</div>' +
        (keeper ? '<p class="dz-hint">' + esc(t('Renters see your first name only, on your listings.')) + '</p>' : ''),
      mobile: field('mobile', t('Mobile number'), ECS.showMobile(cur.mobile), ' type="tel" inputmode="tel" autocomplete="tel" maxlength="16" placeholder="0917 123 4567" required aria-describedby="dz-mob-who"') +
        '<p class="dz-hint" id="dz-mob-who">' + esc(t(whoSees)) + '</p>',
      pref: '<fieldset class="dz-radios"><legend class="x-sr">' + esc(t(keeper ? 'How should our team reach you?' : 'How should Keepers and our team reach you?')) + '</legend>' +
        ['text', 'call', 'either'].map(function (k) { return '<label><input type="radio" name="contact_pref" value="' + k + '"' + (cur.pref === k ? ' checked' : '') + '><span>' + esc(t(PREF[k])) + '</span></label>'; }).join('') + '</fieldset>'
    };
    var row = function (k, label, hint) {
      var v = value[k](), id = 'dz-' + k;
      return '<div class="dz-row" data-row="' + k + '"><div class="dz-top"><div><h2 id="' + id + '">' + esc(label) + '</h2>' +
          '<p class="dz-val' + (v ? '' : ' none') + '" data-val>' + esc(v || t('Not added yet')) + '</p>' + (hint ? '<p class="dz-sub" data-sub>' + esc(hint) + '</p>' : '') + '</div>' +
          '<button type="button" class="dz-edit" data-edit="' + k + '" aria-describedby="' + id + '" aria-expanded="false">' + esc(t(v ? 'Edit' : 'Add')) + '</button></div>' +
        '<form class="dz-form" novalidate hidden>' + EDIT[k] + '<p class="dz-err" role="alert" hidden></p>' +
          '<button type="submit" class="hz-btn hz-btn-main">' + esc(t('Save')) + '</button></form></div>';
    };
    var see = keeper ? '<aside class="dz-see" aria-labelledby="dz-see-t">' + H.duo('eye') + '<h2 id="dz-see-t">' + esc(t('What renters see')) + '</h2>' +
        '<div class="dz-kp" aria-hidden="true"><span class="dz-av" data-pf-av>' + esc(initials(cur.first || t('Keeper'))) + '</span><span><b data-pf-first>' + esc(cur.first || t('Keeper')) + '</b><small>' + esc(t('On ECStay since {year}', { year: new Date().getFullYear() })) + '</small></span></div>' +
        '<ul class="dz-who"><li>' + H.duo('user') + '<span>' + esc(t('Your first name, on your listings')) + '</span></li>' +
          '<li>' + H.duo('phone') + '<span>' + esc(t('Your mobile number, only on a paid plan: the Call and Text buttons, for signed-in renters')) + '</span></li></ul></aside>'
      : '<aside class="dz-see" aria-labelledby="dz-see-t">' + H.duo('lock-key') + '<h2 id="dz-see-t">' + esc(t('Who sees your number')) + '</h2><p>' + esc(t(whoSees)) + '</p></aside>';
    host.innerHTML = HV.demoBar() + '<div class="hz hz-page dz' + (keeper ? ' dz-keeper' : '') + '"><div class="hz-in">' + HV.crumb(t('Your details')) + '<h1 class="hz-h1">' + esc(t('Your details')) + '</h1>' +
      '<div class="dz-grid"><div class="dz-main">' +
        row('name', t('Name')) +
        (cur.mail ? '<div class="dz-row"><div class="dz-top"><div><h2>' + esc(t('Email')) + '</h2><p class="dz-val">' + esc(cur.mail) + '</p><p class="dz-sub">' + esc(t('You sign in with this email.')) + '</p></div></div></div>' : '') +
        row('mobile', t('Mobile number'), '') +
        row('pref', t(keeper ? 'How our team reaches you' : 'How Keepers and our team reach you'), '') +
        (keeper ? '<div class="dz-row dz-switch-row"><div class="dz-top"><div><h2 id="dz-tips">' + esc(t('Tips and reminders by email')) + '</h2><p class="dz-sub">' + esc(t('About your listings. You can turn this off anytime.')) + '</p></div>' +
          '<button type="button" class="dz-switch" role="switch" aria-checked="' + cur.tips + '" aria-labelledby="dz-tips" data-tips><i></i></button></div></div>' : '') +
        '<div class="dz-end"><button type="button" class="hz-btn" data-signout>' + H.icon('logout') + '<span>' + esc(t('Log out')) + '</span></button>' +
          '<p class="hz-mute">' + t('To delete your account and listings, {link}. We\'ll confirm by email.', { link: '<a href="/contact?topic=privacy" data-link>' + esc(t('send us a request')) + '</a>' }) + '</p></div>' +
      '</div>' + see + '</div></div></div>';

    var root = $('.dz', host), open = null;
    var close = function (k) {
      var r = $('[data-row="' + k + '"]', root); if (!r) return;
      $('.dz-form', r).hidden = true; r.classList.remove('is-open');
      var b = $('[data-edit]', r); b.setAttribute('aria-expanded', 'false'); b.textContent = t(value[k]() ? 'Edit' : 'Add');
      $$('[data-edit]', root).forEach(function (x) { x.disabled = false; });
      open = null;
    };
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-edit]');
      if (b) {
        var k = b.getAttribute('data-edit'), r = b.closest('.dz-row');
        if (open === k) { close(k); b.focus(); return; }
        if (open) return;
        open = k; r.classList.add('is-open');
        var f = $('.dz-form', r); f.hidden = false; f.reset(); err($('.dz-err', f), '');
        $$('.f-msg', f).forEach(function (x) { x.parentNode.removeChild(x); }); $$('.is-bad', f).forEach(function (x) { x.classList.remove('is-bad'); });
        b.setAttribute('aria-expanded', 'true'); b.textContent = t('Cancel');
        $$('[data-edit]', root).forEach(function (x) { if (x !== b) x.disabled = true; });
        var first = $('input:not([type=radio]), input[type=radio]:checked', f); if (first) first.focus();
        return;
      }
      var sw = e.target.closest('[data-tips]');
      if (sw) {
        var on = sw.getAttribute('aria-checked') !== 'true';
        sw.setAttribute('aria-checked', String(on)); sw.disabled = true;
        ECS.saveProfile({ marketing_ok: on }).then(function () { cur.tips = on; H.toast(t(on ? 'Emails on' : 'Emails off')); })
          .catch(function (x) { sw.setAttribute('aria-checked', String(!on)); H.toast(x.message); })
          .then(function () { sw.disabled = false; });
      }
    });
    root.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var f = ev.target, r = f.closest('.dz-row'), k = r.getAttribute('data-row'), e = $('.dz-err', f), save = {};
      var tidy = function (v) { return v.trim().replace(/\s+/g, ' '); };
      if (k === 'name') {
        var first = tidy(f.first_name.value), last = tidy(f.last_name.value);
        if (markFields([[f.first_name.closest('.dz-field'), !!first, t('Please enter your first name.')], [f.last_name.closest('.dz-field'), !!last, t('Please enter your last name.')]])) return;
        save = { first_name: first, last_name: last, full_name: (first + ' ' + last).slice(0, 80) };
      } else if (k === 'mobile') {
        var mob = ECS.mobile(f.mobile.value);
        if (markFields([[f.mobile.closest('.dz-field'), !!mob, t('Please enter a mobile number like 0917 123 4567.')]])) return;
        save = { mobile: mob };
      } else save = { contact_pref: (f.querySelector('[name=contact_pref]:checked') || {}).value || 'either' };
      err(e, '');
      var b = $('button[type=submit]', f); busy(b, true, t('Saving'));
      ECS.saveProfile(save).then(function () {
        if (save.full_name) { cur.first = save.first_name; cur.last = save.last_name; if (ECS.user) ECS.user.name = save.full_name; document.dispatchEvent(new CustomEvent('ecs:auth')); }
        if (save.mobile) cur.mobile = save.mobile;
        if (save.contact_pref) cur.pref = save.contact_pref;
        // the form starts from the saved values next time
        if (k === 'name') { f.first_name.defaultValue = cur.first; f.last_name.defaultValue = cur.last; }
        if (k === 'mobile') f.mobile.defaultValue = ECS.showMobile(cur.mobile);
        if (k === 'pref') $$('[name=contact_pref]', f).forEach(function (x) { x.defaultChecked = x.value === cur.pref; });
        var v = $('[data-val]', r); v.textContent = value[k]() || t('Not added yet'); v.classList.toggle('none', !value[k]());
        if (k === 'name' && $('[data-pf-first]', root)) { $('[data-pf-first]', root).textContent = cur.first || t('Keeper'); $('[data-pf-av]', root).textContent = initials(cur.first || t('Keeper')); }
        busy(b, false); close(k); $('[data-edit]', r).focus(); H.toast(t('Saved'));
      }).catch(function (x) { busy(b, false); err(e, x.message); });
    });
  }

  HV.profile = function (host) {
    needUser(host, function (user) {
      var welcome = /[?&]welcome=1/.test(location.search), next = nextParam();
      ECS.profile().then(function (p) {
        p = p || {};
        // Keeper or renter: on first sign-in, by where they were going (listing a place, or the Keeper home);
        // later, by whether they have listings. It picks the wording and the welcome email.
        var keeper = welcome ? keeperNext(next) : !!(H.store.get('ecs-keeper', false) || p.joined_as === 'keeper');
        var nm = splitName(p, user);
        if (!welcome) { detailsPage(host, p, user, keeper); return; }
        // Who gets the number, said once and the same everywhere: our team; renters only through the Call and Text
        // buttons of a listing on a paid plan (and only when signed in). A renter's number is never on the site.
        var whoSees = keeper ? 'Renters see this number only if your listing is on a paid plan, which adds Call and Text buttons for signed-in renters.'
          : 'It is never shown on the site. A Keeper gets a number from you only when you message them about a room.';
        var form =
            '<p class="lg-sub">' + esc(keeper ? t('So our team can reach you about your listing.') : t('So Keepers and our team can reach you.')) + '</p>' +
            '<form class="host-form" novalidate>' +
              '<div class="field-pair">' +
                '<label class="field"><span>' + esc(t('First name')) + '</span><input name="first_name" autocomplete="given-name" autocapitalize="words" maxlength="40" value="' + esc(nm[0]) + '" required></label>' +
                '<label class="field"><span>' + esc(t('Last name')) + '</span><input name="last_name" autocomplete="family-name" autocapitalize="words" maxlength="40" value="' + esc(nm[1]) + '" required></label>' +
              '</div>' +
              (welcome || !(p.email || user.email) ? '' : '<label class="field"><span>' + esc(t('Email')) + '</span><input value="' + esc(p.email || user.email || '') + '" disabled></label>') +
              '<label class="field"><span>' + esc(t('Mobile number')) + '</span><input name="mobile" type="tel" inputmode="tel" autocomplete="tel" maxlength="16" placeholder="0917 123 4567" value="' + esc(ECS.showMobile(p.mobile || user.phone || '')) + '" required aria-describedby="mob-who">' +
                '<small class="field-hint" id="mob-who">' + esc(t(whoSees)) + '</small></label>' +
              '<fieldset class="field"><legend>' + esc(t(keeper ? 'How should our team reach you?' : 'How should Keepers and our team reach you?')) + '</legend><div class="chip-wrap">' +
                chip('radio', 'contact_pref', 'text', t('Text me'), p.contact_pref === 'text') + chip('radio', 'contact_pref', 'call', t('Call me'), p.contact_pref === 'call') + chip('radio', 'contact_pref', 'either', t('Either'), !p.contact_pref || p.contact_pref === 'either') +
              '</div></fieldset>' +
              (keeper ? '<label class="check"><input type="checkbox" name="marketing_ok"' + (!welcome && p.marketing_ok === true ? ' checked' : '') + '><span>' + esc(t('Send me tips and reminders about my listings by email. I can turn this off anytime.')) + '</span></label>' : '') +
              '<p class="field-err" role="alert" hidden></p>' +
              '<button type="submit" class="btn btn-primary ' + (welcome ? 'btn-block' : 'btn-lg') + '">' + esc(t(welcome ? (keeper ? 'Continue to my listing' : 'Continue') : 'Save')) + '</button>' +
            '</form>' +
            (welcome ? '<p class="lg-legal">' + esc(t('Signed in as {email}', { email: p.email || ECS.who(user) })) + ' · <button type="button" class="btn-link" data-signout>' + esc(t('Log out')) + '</button></p>' : '') +
            '';
        host.innerHTML = HV.demoBar() + authShell(keeper, 1, 'lg-details', false); $('.lg-body', host).innerHTML = form; authHead(host, t('A few details first')); authSay(host, t('Almost there: your name and mobile, so renters know who they are talking to.'));
        var f = $('form', host), e = $('.field-err', f);
        f.addEventListener('submit', function (ev) {
          ev.preventDefault();
          var tidy = function (v) { return v.trim().replace(/\s+/g, ' '); };
          var first = tidy(f.first_name.value), last = tidy(f.last_name.value), mob = ECS.mobile(f.mobile.value);
          if (markFields([[f.first_name.closest('.field'), !!first, t('Please enter your first name.')], [f.last_name.closest('.field'), !!last, t('Please enter your last name.')],
            [f.mobile.closest('.field'), !!mob, t('Please enter a mobile number like 0917 123 4567.')]])) return;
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
  // Concept round (Carl, 4 Dec): the questions a Davao renter asks before visiting.
  var OVERNIGHT = [['no', 'Not allowed'], ['family', 'Family only'], ['yes', 'Allowed']];
  var ONSITE = [['keeper', 'I live here', 'house-line'], ['caretaker', 'A caretaker lives here', 'user-circle'], ['no', 'No one lives here', 'door']];
  var FLOOD = [['no', 'No'], ['street', 'Yes, the street only'], ['inside', 'Yes, water came inside']];
  var WIFI = [['included', 'Included in rent'], ['extra', 'Extra charge'], ['none', 'No Wi-Fi']];
  var GATE_OPEN = ['04:00', '05:00', '06:00', '07:00'];
  var VISIT_UNTIL = ['17:00', '18:00', '19:00', '20:00', '21:00'];
  var PARTS = [['room', 'Room'], ['bed', 'Bed'], ['cr', 'CR'], ['kitchen', 'Kitchen'], ['common', 'Common area'], ['outside', 'Outside and gate'], ['street', 'Street']];
  function clock(c) { var h = parseInt(c, 10); return (h % 12 || 12) + ':00 ' + (h < 12 ? 'AM' : 'PM'); }
  // Two-tone icons (H.duo) for the editor's tiles and chips.
  var TYPE_ICON = { 'Boarding house': 'buildings', 'Dormitory': 'building-apartment', 'Apartment': 'building', 'House': 'house' };
  var GENDER_ICON = { female: 'gender-female', male: 'gender-male', mixed: 'users-three' };
  var ROOM_ICON = { 'Bedspace': 'bunk', 'Shared room': 'users', 'Private room': 'door', 'Studio': 'couch' };
  var AMEN_ICON = { wifi: 'wifi-high', aircon: 'snowflake', fan: 'fan', 'own-cr': 'toilet', 'shared-cr': 'shower', shower: 'thermometer-hot', kitchen: 'cooking-pot', laundry: 'washing-machine',
    desk: 'desk', lockers: 'lockers', fridge: 'thermometer-cold', water: 'drop', cctv: 'security-camera', guard: 'shield-check', parking: 'car', meals: 'fork-knife' };
  var STEP_ICON = { place: 'house', location: 'map-pin', rooms: 'bed', amenities: 'sparkle', photos: 'images', contact: 'phone' };
  // Ideas for the description: each adds one sentence ([what the chip says, the sentence]), which the Keeper then makes their own.
  var IDEAS = [['Near the main road', 'Near the main road, with jeepneys to downtown.'], ['Wi-Fi in every room', 'Wi-Fi in every room.'], ['Quiet, with a study area', 'Quiet, with a study area for students.'],
    ['Owner lives next door', 'The owner lives next door.'], ['Shared kitchen', 'There is a shared kitchen.']];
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
      var full = function (ls) {   // the plan holds no more places: say so, with the way to more
        var max = ECS.placeMax(ls);
        host.innerHTML = HV.demoBar() + '<div class="host-wrap host-narrow kx-sub">' + HV.back('listings') +
          '<h1>' + esc(max === 1 ? t('Your plan holds 1 place') : t('Your plan holds {n} places', { n: max })) + '</h1>' +
          '<p class="host-muted">' + esc(t('You have listed as many places as your plan holds. A higher plan lets you add more: 2 with Basic, 3 with Verified, 5 with Premium.')) + '</p>' +
          '<p><a class="btn btn-primary" href="/host/plans" data-link>' + esc(t('See plans')) + '</a></p></div>';
        return new Promise(function () {});   // nothing more to open
      };
      var p = id ? ECS.listing(id) : Promise.all([ECS.myListings(), ECS.profile().catch(function () { return {}; })]).then(function (r) {
        var ls = r[0] || [], pr = r[1] || {}, b = ls.filter(blank)[0];
        // Someone who signed in as a renter gave no name or mobile: a Keeper gives them first ("A few details first").
        if (!pr.full_name || !pr.mobile) { go('/host/profile?welcome=1&next=' + encodeURIComponent('/host/new')); return new Promise(function () {}); }
        if (b) return ECS.listing(b.id);
        if (pr.role === 'admin') return fresh();   // admins own the sample listings: no place limit
        // The demo Keeper already holds three places on Free, so the limit would hide the form the demo is there to show
        // (Carl, 2 Dec: /host/new?demo=1 opened "Your plan holds 1 place"). Real Keepers still get the plan page.
        if (ECS.mode === 'demo') return fresh();
        return ls.filter(function (x) { return x.status !== 'removed'; }).length >= ECS.placeMax(ls) ? full(ls) : fresh();
      }, fresh);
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

  /* Round 9 (Carl, 2 Dec 2026: "feels like a product"): the editor as one screen. A top bar with the live "Saving /
   * Saved" status and "Save and exit"; an evergreen column where a boarding house builds itself as steps get done
   * (walls, then roof and windows with the listing's own photos, then its price tag; lights on once it is sent), the
   * count, a brass bar and the six steps; the form in the middle; on wide screens the listing as renters will see it;
   * a bar at the bottom with Back, the step dots and Next. On a phone the column is one compact bar that opens the
   * steps. Fields, checks and saving are the same as before: only the look and the feedback changed. */
  function openEditor(host, l, prefill) {
    var steps = ECS.STEPS, cur = 0, saveT = 0, pending = {}, picker = null, saving = null, seen = {}, visited = {}, leaveStep = null;
    // One question per screen (Carl, 10 Dec 2026: "like Airbnb"): each step's questions are pages; `sub` is the page shown.
    var sub = 0, pages = [];
    var RM = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    var navHtml = null, lastDone = null, kvs = [], cardT = 0, savedTxt = null;
    // Each room type has its own advance, deposit and move-in month (since 19 Nov 2026). Older listings had one set
    // for the whole place: it is copied into each room here, and saved the next time the rooms change.
    l.rooms = (l.rooms || []).map(function (r) {
      return Object.assign({ advance: l.advance_months != null ? l.advance_months : null, deposit: l.deposit_months != null ? l.deposit_months : null, from: l.available_from || null }, r);
    });
    var want = new URLSearchParams(location.search).get('step');
    steps.forEach(function (s, i) { if (s.id === want) cur = i; });
    if (!want) { for (var i = 0; i < steps.length; i++) { if (!steps[i].done(l)) { cur = i; break; } } }
    editor = { destroy: function () { clearTimeout(saveT); clearTimeout(cardT); if (leaveStep) { leaveStep(); leaveStep = null; } if (picker) picker.destroy(); flush(); } };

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
    // The status in the top bar: "Saving…" from the first key press until the server has it, then "Saved" with a
    // small pulse. On a phone only its icon shows (the words stay for screen readers), unless saving failed.
    function setSaved(state, msg) {
      var el = $('.ed-saved', host); if (!el) return;
      var wait = state === 'dirty' || state === 'saving', txt = wait ? t('Saving…') : state === 'error' ? (msg || t('Not saved. Check your connection.')) : t('Saved');
      if (txt === savedTxt) return;
      savedTxt = txt;
      el.className = 'ed-saved e9-saved is-' + (wait ? 'saving' : state);
      el.innerHTML = H.duo(wait ? 'cloud' : state === 'error' ? 'warning-circle' : 'check-circle') + '<span class="e9-sv-t">' + esc(txt) + '</span>';
      if (state === 'saved' && !RM) { void el.offsetWidth; el.classList.add('e9-pulse'); }
    }

    function stepsOpen(on) {
      var ed = $('.ex', host), b = $('[data-steps]', host); if (!ed || !b) return;
      ed.classList.toggle('steps-open', on); b.setAttribute('aria-expanded', String(on));
    }
    function shell() {
      var lang = window.HAVN_I18N ? HAVN_I18N.get() : 'en';
      host.innerHTML = HV.demoBar() +
        '<div class="ex e9 e9-one">' +
          '<header class="e9-top">' +
            '<a class="e9-logo" href="/host" data-link aria-label="' + esc(t('Keeper home')) + '"><img src="/assets/brand/ecstay-mark.svg" width="45" height="30" alt=""><span class="logo-word">ECStay</span></a>' +
            '<span class="e9-ttl">' + esc(t(l.status === 'draft' || !l.status ? 'New listing' : 'Your listing')) + '</span>' +
            '<span class="ed-saved e9-saved" role="status" aria-live="polite"></span>' +
            (window.HAVN_I18N ? '<div class="lang e9-lang" role="group" aria-label="' + esc(t('Language')) + '">' + HAVN_I18N.langs.map(function (x) { return '<button type="button" data-lang="' + x[0] + '" aria-pressed="' + (lang === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div>' : '') +
            '<a class="xb xb-line e9-exit" href="/host?tab=listings" data-link>' + esc(t('Save and exit')) + '</a>' +
          '</header>' +
          '<div class="e9-cols">' +
            '<aside class="ex-side e9-side" aria-label="' + esc(t('Your listing')) + '"><div class="e9-side-in">' +
              '<div class="e9-sum">' +
                '<div class="e9-kv" aria-hidden="true"></div>' +
                '<div class="e9-sum-t"><p class="e9-count"><span>' + esc(t('Your listing')) + '</span><b class="tnum"></b></p><span class="e9-bar" aria-hidden="true"><i></i></span></div>' +
                '<button type="button" class="e9-sum-btn" data-steps aria-expanded="false" aria-controls="ex-steps" aria-label="' + esc(t('The six steps')) + '">' + H.duo('caret-down') + '</button>' +
              '</div>' +
              '<ol class="ex-steps e9-steps" id="ex-steps" aria-label="' + esc(t('The six steps')) + '"></ol>' +
            '</div></aside>' +
            '<div class="ex-main e9-main"><form class="ed-form" novalidate></form></div>' +
            '<aside class="ex-live e9-live" aria-label="' + esc(t('How renters will see it')) + '"><div class="e9-live-in">' +
              '<p class="e9-live-h">' + H.duo('eye') + '<span>' + esc(t('How renters will see it')) + '</span></p>' +
              '<div class="e9-live-kv" aria-hidden="true"></div>' +
              '<p class="e9-live-n">' + esc(t('This fills in as you go. Renters see it only after we approve the listing.')) + '</p>' +
            '</div></aside>' +
          '</div>' +
          '<div class="e9-foot"><div class="e9-foot-in">' +
            '<button type="button" class="xb xb-line e9-back" data-prev>' + H.duo('arrow-left') + '<span>' + esc(t('Back')) + '</span></button>' +
            // Kapi walks along the steps as the listing fills in (the organic redo, Carl 16 Dec 2026)
            '<span class="e9-dots" aria-hidden="true">' + steps.map(function () { return '<i></i>'; }).join('') + (window.Kapi3 ? '<span class="e9-kapi e9-k3">' + Kapi3.img('keys', 'e9-kwalk', true) + Kapi3.img('wave', 'e9-kwave', true) + '</span>' : window.Kapi2 ? '<span class="e9-kapi">' + Kapi2({ pose: 'loaf', flip: true }) + '</span>' : '') + '</span>' +
            '<button type="button" class="xb e9-next" data-next></button>' +
          '</div></div>' +
        '</div>';
      var ed = $('.ex', host);
      $('.ex-steps', host).addEventListener('click', function (e) { var b = e.target.closest('[data-step]'); if (b) show(+b.getAttribute('data-step')); });
      $('[data-steps]', host).addEventListener('click', function () { stepsOpen(!ed.classList.contains('steps-open')); });
      ed.addEventListener('click', function (e) { if (ed.classList.contains('steps-open') && !e.target.closest('.e9-side')) stepsOpen(false); });
      ed.addEventListener('keydown', function (e) { if (e.key === 'Escape' && ed.classList.contains('steps-open')) { stepsOpen(false); $('[data-steps]', host).focus(); } });
      $('[data-prev]', host).addEventListener('click', function () { if (sub > 0) page(sub - 1, true); else if (cur > 0) show(cur - 1, 'last'); else go('/host?tab=listings'); });
      $('[data-next]', host).addEventListener('click', function () {
        if (sub < pages.length - 1) { if (!pageOk(true)) return; page(sub + 1); return; }
        if (cur < steps.length - 1) { if (!validate(true)) return; show(cur + 1); }
        else submit(this);
      });
      setSaved('saved');
    }

    /* The Keeper's own card (Scene.listing, Carl 4 Dec: in place of the house in a green box): what they have filled
     * in lands on it a piece at a time (their name and who can stay, their photos, where it is, their price), and what
     * is missing is an empty place on it. It squares up to them as the steps get done and carries the seal once it was
     * sent (In review) or is live (Checked). One card on the screen: the preview column's on a wide screen, the
     * evergreen column's below that. It changes after a pause in typing, as the save does. */
    function cardData() {
      var p = ECS.priceFrom(l), pinned = typeof l.lat === 'number';
      var near = [l.area || '', pinned ? H.nearText(l) : ''].filter(Boolean).join(' · ');
      return { name: (l.name || '').trim(), photos: (l.photos || []).slice(0, 3).map(photoUrl),
        chips: [l.place_type ? [TYPE_ICON[l.place_type] || 'buildings', t(l.place_type)] : null, l.gender ? [GENDER_ICON[l.gender] || 'users-three', H.genderLabel(l.gender)] : null],
        near: near ? [pinned ? 'person-simple-walk' : 'map-pin', near] : '', price: p ? H.priceText(l) : '', per: t('/ month'),
        seal: l.status === 'live' ? ['shield-check', t('Checked')] : l.status === 'review' ? ['clock-countdown', t('In review')] : null };
    }
    function cardTurn() { var n = ECS.stepsDone(l); return l.status === 'live' || l.status === 'review' ? 4 : n >= 4 ? 3 : n >= 2 ? 2 : 1; }
    function paintCard() {
      if (!window.Scene || !Scene.listingFill) return;
      if (!kvs.length) {
        var d = cardData(); d.ed = true;
        d.fit = .96; kvs.push(Scene.listingMount($('.e9-kv', host), d));
        d.fit = 1.08; d.lite = true; kvs.push(Scene.listingMount($('.e9-live-kv', host), d));
      }
      clearTimeout(cardT);
      cardT = setTimeout(function () { var d = cardData(), n = cardTurn(); kvs.forEach(function (kv) { Scene.listingFill(kv, d, n); }); }, 420);
    }
    function paintNav() {
      var nav = $('.ex-steps', host); if (!nav) return;
      var done = steps.map(function (s) { return !!s.done(l); }), n = done.filter(Boolean).length;
      var html = steps.map(function (s, i) {
        var todo = !done[i] && visited[s.id] && i !== cur;
        return '<li><button type="button" data-step="' + i + '"' + (i === cur ? ' aria-current="step"' : '') + ' class="' + (done[i] ? 'is-done' : todo ? 'is-todo' : '') + '">' +
          '<span class="e9-ring" aria-hidden="true"><span>' + (i + 1) + '</span>' + H.duo('check') + '</span><span class="ex-l">' + esc(t(s.label)) + '</span>' +
          (done[i] ? '<span class="vh">' + esc(t('(done)')) + '</span>' : todo ? '<span class="ex-todo">' + esc(t('Not finished')) + '</span>' : '') + '</button></li>';
      }).join('');
      if (html !== navHtml) {
        var had = document.activeElement && nav.contains(document.activeElement) ? document.activeElement.getAttribute('data-step') : null;
        nav.innerHTML = html; navHtml = html;
        // a step that just got done: its ring turns into a brass check with a small pop
        if (lastDone && !RM) done.forEach(function (d, i) { if (d && !lastDone[i]) { var r = nav.querySelector('[data-step="' + i + '"] .e9-ring'); if (r) r.classList.add('e9-pop'); } });
        if (had != null) { var again = nav.querySelector('[data-step="' + had + '"]'); if (again) again.focus({ preventScroll: true }); }
      }
      lastDone = done;
      var ed = $('.ex', host);
      ed.style.setProperty('--p', (n / steps.length).toFixed(3));
      $('.e9-count b', host).textContent = t('{n} of {m}', { n: n, m: steps.length });
      paintCard();
      $$('.e9-dots i', host).forEach(function (d, i) { d.className = i === cur ? 'on' : done[i] ? 'done' : ''; d.style.setProperty('--f', i < cur ? 1 : i === cur ? ((sub + 1) / Math.max(1, pages.length)).toFixed(3) : 0); });
      var dotsEl = $('.e9-dots', host);
      if (dotsEl) dotsEl.style.setProperty('--kx', ((cur + (sub + 1) / Math.max(1, pages.length)) / steps.length).toFixed(3));
      var ek = $('.e9-k3', host); if (ek) ek.classList.toggle('e9-end', cur === steps.length - 1 && sub === pages.length - 1);
      var nx = $('[data-next]', host), more = sub < pages.length - 1, last = cur === steps.length - 1 && !more, edit = l.status === 'live' || l.status === 'paused' || l.status === 'review';
      if (!nx.disabled) {
        var lab = last ? '<span>' + esc(t(edit ? 'Save changes' : 'Send for review')) + '</span>' + H.duo(edit ? 'check' : 'paper-plane-tilt', 'go') :
          more ? '<span>' + esc(t('Next')) + '</span>' + H.duo('arrow-right', 'go') :
          '<span class="e9-nx-s">' + esc(t('Next')) + '</span><span class="e9-nx-w">' + esc(t('Next: {step}', { step: t(steps[cur + 1].label) })) + '</span>' + H.duo('arrow-right', 'go');
        if (nx.getAttribute('data-lab') !== lab) { nx.innerHTML = lab; nx.setAttribute('data-lab', lab); }
      }
      // Not ready yet: the button looks quiet (it still answers, and says what is missing)
      nx.classList.toggle('e9-wait', last ? !ECS.ready(l) : more ? !pageOk(false) : !done[cur]);
    }
    function show(i, at) {
      if (leaveStep) { leaveStep(); leaveStep = null; }
      if (picker) { picker.destroy(); picker = null; }
      var first = !$('.ed-form', host).hasAttribute('data-step-id'), back = i < cur;
      if (steps[cur]) visited[steps[cur].id] = true;
      cur = i; seen = {};
      stepsOpen(false);
      history.replaceState(null, '', '/host/edit/' + l.id + '?step=' + steps[i].id);
      // A fresh form per step, so one step's listeners never act on another step's fields.
      var old = $('.ed-form', host), f = old.cloneNode(false);
      f.className = 'ed-form';
      old.parentNode.replaceChild(f, old);
      f.setAttribute('data-step-id', steps[i].id);
      f.innerHTML = '<h1 class="e9-kick" tabindex="-1">' + esc(t('Step {n} of {m}', { n: i + 1, m: steps.length })) + ' · ' + esc(t(steps[i].label)) + '</h1>' +
        (l.status === 'changes' && l.review_note ? '<p class="ed-note e9-note">' + H.duo('info') + '<span><b>' + esc(t('Our note:')) + '</b> ' + esc(l.review_note) + '</span></p>' : '') + FORMS[steps[i].id]();
      f.onsubmit = function (e) { e.preventDefault(); };
      BIND[steps[i].id] && BIND[steps[i].id](f);
      // A field shows if it is right or wrong once the Keeper has been in it (or tried to continue).
      f.addEventListener('focusout', function (e) { var el = e.target.closest('[data-f]'); if (el) { seen[fkey(el)] = true; afterPress(mark); } });
      f.addEventListener('change', function (e) { var el = e.target.closest('[data-f]'); if (el) seen[fkey(el)] = true; mark(); });
      f.addEventListener('input', function () { mark(); });
      $$('textarea', f).forEach(grow);
      paginate(f, at);
      paintNav();
      if (!first && !RM) f.classList.add(back ? 'e9-in-back' : 'e9-in');
      window.scrollTo(0, 0);
      // Wide screens: the cursor goes to the step's first box when the step starts with one; otherwise to the step's
      // title, so the keyboard and screen readers start at the top of the new step.
      var lead = f.querySelector('.e9-kick + * input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]), .e9-kick + * textarea, .e9-kick + .e9-note + * input:not([type=checkbox]):not([type=radio])');
      if (lead && window.innerWidth >= 1024) lead.focus({ preventScroll: true });
      else if (!first) $('.e9-kick', f).focus({ preventScroll: true });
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
        return '<section class="rvw e9-rv' + (ok ? '' : ' is-todo') + '"><div class="rvw-h"><span class="e9-rv-ic" aria-hidden="true">' + H.duo(STEP_ICON[s.id]) + '</span><h3>' + esc(t(s.label)) + '</h3>' +
          (ok ? '<span class="e9-rv-ok">' + H.duo('check-circle') + '<span class="vh">' + esc(t('(done)')) + '</span></span>' : '<span class="rvw-flag">' + esc(t('Not finished')) + '</span>') +
          '<button type="button" class="rvw-edit" data-step-go="' + i + '" aria-label="' + esc(t(ok ? 'Edit' : 'Finish') + ': ' + t(s.label)) + '">' + esc(t(ok ? 'Edit' : 'Finish')) + '</button></div><dl>' + rows + '</dl></section>';
      };
      var rooms = (l.rooms || []).map(function (r) {
        var pay = moveIn(r);
        return '<div><dt>' + esc(t(r.type)) + '</dt><dd>' + (r.price >= 500 ? '<b>' + esc(t('{p} a month', { p: H.peso(r.price) })) + '</b>' : none) +
          (r.count >= 1 ? ' · ' + esc(t('{n} available', { n: r.count })) : '') +
          (r.per_room >= 2 ? ' · ' + esc(t('{n} in one room', { n: r.per_room })) : '') +
          (r.cr === 'own' ? ' · ' + esc(t('Own CR')) : r.cr === 'shared' && r.per_cr >= 2 ? ' · ' + esc(t('{n} people per CR', { n: r.per_cr })) : '') + ' · ' + esc(fromLabel(r.from) === monthsAhead(1)[0].l ? t('Available now') : t('Available from') + ' ' + fromLabel(r.from)) +
          (pay ? '<small>' + esc(pay) + '</small>' : '') + '</dd></div>';
      }).join('');
      var house = [curfewText(rules.curfew || ''), rules.curfew && rules.gate_open ? t('Gate opens') + ': ' + clock(rules.gate_open) : '',
        rules.visitors ? t('Visitors') + ': ' + lab(VISITORS, rules.visitors) + (rules.visitors === 'daytime' && rules.visitors_until ? ' (' + t('until {time}', { time: clock(rules.visitors_until) }) + ')' : '') : '',
        rules.overnight ? t('Overnight guests') + ': ' + lab(OVERNIGHT, rules.overnight) : '', rules.cooking ? t('Cooking in the room') + ': ' + lab(YESNO, rules.cooking) : '',
        rules.pets ? t('Pets') + ': ' + lab(YESNO, rules.pets) : '', rules.smoking ? t('Smoking') + ': ' + lab([['no', 'Not allowed'], ['outside', 'Outside only']], rules.smoking) : ''].filter(Boolean);
      return '<div class="rvw-all"><h2 class="e9-h2">' + esc(t('Check your listing')) + '</h2><p class="e9-sub">' + esc(t('This is what renters will read. Tap Edit to change anything.')) + '</p>' +
        sec(0, row('Listing name', esc(l.name || '')) + row('Type of place', esc(l.place_type ? t(l.place_type) : '')) + row('Who can stay', esc(l.gender ? H.genderLabel(l.gender) : '')) +
          row('Description', esc((l.description || '').trim()), 'rvw-long')) +
        sec(1, row('Area or barangay', esc(l.area || '')) + row('Street address', esc(l.address || '')) +
          row('Pin on the map', typeof l.lat === 'number' ? '<div class="rvw-map" role="img" aria-label="' + esc(t('Map with your pin, as renters will see it')) + '"><span class="rvw-map-off">' + esc(t('Placed on the map')) + '</span></div>' +
            (nearText() ? '<small>' + esc(nearText()) + '</small>' : '') : '', 'rvw-pin') +
          row('Has the street flooded in the last 2 years?', esc(rules.flood ? lab(FLOOD, rules.flood) : ''))) +
        sec(2, (rooms || row('What do you rent out?', '')) +
          row('Bills', esc([bills.electric ? t('Electricity') + ': ' + lab(BILLS, bills.electric) + (bills.electric_amount ? ' (' + t('about {p}', { p: H.peso(bills.electric_amount) }) + ')' : '') : '', bills.water ? t('Water') + ': ' + lab(BILLS, bills.water) : '', bills.wifi ? t('Wi-Fi') + ': ' + lab(WIFI, bills.wifi) : ''].filter(Boolean).join(' · '))) ) +
        sec(3, row('What renters get', esc(am.map(function (k) { return HAVN_AMENITIES[k] ? t(HAVN_AMENITIES[k].label) : k; }).join(', '))) +
          row('House rules', rules.visitors ? esc(house.join(' · ')) : '') + (rules.other ? row('Other rules', esc(rules.other), 'rvw-long') : '') +
          row('Who lives in the house?', esc(rules.onsite ? lab(ONSITE, rules.onsite) : ''))) +
        sec(4, '<div class="rvw-long"><dt>' + esc(ph.length === 1 ? t('1 photo') : t('{n} photos', { n: ph.length })) + '</dt><dd>' +
          (ph.length ? '<span class="rvw-ph">' + ph.map(function (p) { return '<img src="' + esc(photoUrl(p)) + '" alt="" loading="lazy">'; }).join('') + '</span>' : none) +
          (ph.length && !ECS.photosOk(ph) ? '<small>' + esc(5 - ph.length === 1 ? t('Add 1 more photo (at least 5).') : t('Add {n} more photos (at least 5).', { n: 5 - ph.length })) + '</small>' : '') + '</dd></div>') +
      '</div>';
    }
    // Not yet: every wrong field turns red with its reason (the same as always), the first one is brought into view
    // and gets the cursor, and it gives a small shake.
    function validate(show) {
      var s = steps[cur]; if (s.done(l)) return true;
      if (!show) return false;
      var bad = mark(true), e = $('.ed-form > .field-err', host);
      if (e) err(e, !bad.length ? t(HINT[s.id]) : bad.length === 1 ? t('One thing still needs your attention. It is marked in red.') : t('{n} things still need your attention. They are marked in red.', { n: bad.length }));
      var at = bad[0] || e;
      var pg = bad[0] && bad[0].closest('.q-pg');
      if (pg && pg.hidden) page(pages.indexOf(pg), true);
      if (at) {
        at.scrollIntoView({ behavior: RM ? 'auto' : 'smooth', block: 'center' });
        var x = bad[0] && bad[0].querySelector('input:not([type=hidden]):not([type=file]), textarea, select');
        setTimeout(function () { if (x) x.focus({ preventScroll: true }); if (window.Scene) Scene.shake(at); }, RM ? 0 : 320);
      }
      return false;
    }
    /* The step's questions as pages. A page starts at each question (.e9-q), at the rooms' details and at the review;
     * what follows a question (its pair of boxes, the photo field, the confirm box) stays on its page. The step title
     * and the step's error line stay above and below every page. */
    function paginate(f, at) {
      var keep = $('.e9-kick', f), errP = $('.field-err', f), note = $('.e9-note', f), cur0 = null;
      pages = [];
      Array.prototype.slice.call(f.children).forEach(function (k) {
        if (k === keep || k === errP || k === note) return;
        if (!cur0 || k.matches('.e9-q, .ed-rooms, .rvw-all')) { cur0 = document.createElement('div'); cur0.className = 'q-pg'; pages.push(cur0); }
        cur0.appendChild(k);
      });
      pages.forEach(function (pg) { f.insertBefore(pg, errP || null); });
      page(at === 'last' ? pages.length - 1 : 0, false, true);
    }
    function page(n, back, quiet) {
      if (!pages.length) { sub = 0; return; }
      sub = Math.max(0, Math.min(n, pages.length - 1));
      pages.forEach(function (pg, i) { pg.hidden = i !== sub; pg.classList.remove('q-in', 'q-in-back'); });
      var pg = pages[sub];
      if (!quiet) {
        if (!RM) { void pg.offsetWidth; pg.classList.add(back ? 'q-in-back' : 'q-in'); }
        var e = $('.ed-form > .field-err', host); if (e) err(e, '');
        paintNav(); window.scrollTo(0, 0);
        var x = pg.querySelector('input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]), textarea');
        if (x && window.innerWidth >= 1024) x.focus({ preventScroll: true });
        else { var h = pg.querySelector('h2'); if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); } }
      }
      // a map on a page that was hidden measures itself again
      requestAnimationFrame(function () { window.dispatchEvent(new Event('resize')); });
    }
    // The page's own questions only: is everything on it answered and right?
    function pageOk(showBad) {
      var pg = pages[sub]; if (!pg || !CHECKS[steps[cur].id]) return true;
      var bad = CHECKS[steps[cur].id]().filter(function (c) { var el = pg.querySelector(c[0]); return el && !c[1](); });
      if (!bad.length) return true;
      if (!showBad) return false;
      bad.forEach(function (c) { seen[fkey(pg.querySelector(c[0]))] = true; });
      mark();
      var e = $('.ed-form > .field-err', host);
      if (e) err(e, bad.length === 1 ? t('One thing still needs your attention. It is marked in red.') : t('{n} things still need your attention. They are marked in red.', { n: bad.length }));
      var el = pg.querySelector(bad[0][0]);
      el.scrollIntoView({ behavior: RM ? 'auto' : 'smooth', block: 'center' });
      var x = el.querySelector('input:not([type=hidden]):not([type=file]), textarea, select');
      setTimeout(function () { if (x) x.focus({ preventScroll: true }); if (window.Scene) Scene.shake(el); }, RM ? 0 : 320);
      return false;
    }
    // Which field a mark belongs to (room fields are per room type).
    function fkey(el) { var r = el.closest('.ed-room'); return (r ? r.getAttribute('data-type') + ':' : '') + el.getAttribute('data-f'); }
    function roomOf(type) { return (l.rooms || []).filter(function (x) { return x.type === type; })[0] || {}; }
    // Red with the reason when a field is missing or wrong, a check when it is fine. `all` marks every field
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
          m.innerHTML = H.duo('warning-circle') + '<span>' + esc(typeof c[2] === 'function' ? c[2]() : t(c[2])) + '</span>';
          bad.push(el);
        } else if (m) m.remove();
        $$('input:not([type=checkbox]):not([type=radio]), textarea, select', el).forEach(function (x) { if (on && !ok) x.setAttribute('aria-invalid', 'true'); else x.removeAttribute('aria-invalid'); });
      });
      var e = $('.ed-form > .field-err', host);
      if (e && !e.hidden) {
        var left = f.querySelectorAll('.is-bad').length;
        if (!left && steps[cur].done(l)) err(e, '');
        else if (left) err(e, left === 1 ? t('One thing still needs your attention. It is marked in red.') : t('{n} things still need your attention. They are marked in red.', { n: left }));
      }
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
    // One kind of room as a row: its price in pesos, how many with a − / + stepper, then advance, deposit and the
    // month it is free from.
    function roomCard(r, fresh) {
      var bed = r.type === 'Bedspace', studio = r.type === 'Studio', id = 'e9-r' + HAVN_ROOM_TYPES.indexOf(r.type);
      var terms = [['', 'Choose'], [0, 'None'], [1, '1 month'], [2, '2 months'], [3, '3 months']];
      var sel = function (k, val) { return '<select class="e9-sel" id="' + id + '-' + k + '" data-k="' + k + '">' + terms.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] !== '' && val != null && String(val) === String(o[0]) ? ' selected' : '') + '>' + esc(t(o[1])) + '</option>'; }).join('') + '</select>'; };
      return '<section class="ed-room e9-room' + (fresh ? ' e9-new' : '') + '" data-type="' + esc(r.type) + '">' +
        '<div class="e9-room-h"><span class="e9-room-ic" aria-hidden="true">' + H.duo(ROOM_ICON[r.type] || 'bed') + '</span><h3>' + esc(t(r.type)) + '</h3>' +
          '<button type="button" class="e9-x" data-remove-type="' + esc(r.type) + '">' + H.duo('x') + '<span>' + esc(t('Remove')) + '</span></button></div>' +
        '<div class="e9-room-g">' +
          '<div class="e9-fld e9-f-price" data-f="price"><label for="' + id + '-price">' + esc(t(bed ? 'Price per person a month (₱)' : studio ? 'Price per unit a month (₱)' : 'Price per room a month (₱)')) + '</label>' +
            '<span class="e9-money"><span aria-hidden="true">₱</span><input id="' + id + '-price" type="number" inputmode="numeric" min="500" step="50" data-k="price" value="' + (r.price || '') + '" placeholder="' + esc(t('e.g. {n}', { n: bed ? '2500' : '6000' })) + '"></span></div>' +
          '<div class="e9-fld e9-f-count" data-f="count"><label for="' + id + '-count">' + esc(t(bed ? 'Beds available' : studio ? 'Units available' : 'Rooms available')) + '</label>' +
            '<span class="e9-stepper"><button type="button" class="e9-sb" data-by="-1" aria-label="' + esc(t('One less')) + '">' + H.duo('minus') + '</button>' +
            '<span class="e9-num"><input id="' + id + '-count" type="number" inputmode="numeric" min="1" max="200" data-k="count" value="' + (r.count || '') + '" placeholder="0"></span>' +
            '<button type="button" class="e9-sb" data-by="1" aria-label="' + esc(t('One more')) + '">' + H.duo('plus') + '</button></span></div>' +
          '<div class="e9-fld" data-f="advance"><label for="' + id + '-advance">' + esc(t('Advance')) + '</label>' + sel('advance', r.advance) + '</div>' +
          '<div class="e9-fld" data-f="deposit"><label for="' + id + '-deposit">' + esc(t('Deposit')) + '</label>' + sel('deposit', r.deposit) + '</div>' +
          '<div class="e9-fld e9-f-from" data-f="from"><label for="' + id + '-from">' + esc(t('Available from')) + '</label><select class="e9-sel" id="' + id + '-from" data-k="from">' + monthsAhead(13).map(function (m, i) { return '<option value="' + m.v + '"' + (r.from === m.v || (i === 0 && (!r.from || r.from < m.v)) ? ' selected' : '') + '>' + esc(m.l) + '</option>'; }).join('') + '</select></div>' +
        '</div>' +
        '<div class="e9-room-cr">' +
          (ECS.SHARED_TYPES.indexOf(r.type) >= 0 ? '<div class="e9-fld e9-f-count" data-f="per_room"><label for="' + id + '-per_room">' + esc(t('People in one room')) + '</label>' + stepper(id + '-per_room', 'per_room', r.per_room, 2, 20) + '</div>' : '') +
          '<fieldset class="e9-fld e9-rule" data-f="cr"><legend>' + H.duo('toilet') + '<span>' + esc(t('CR')) + '</span></legend><div class="e9-seg">' +
            [['own', 'Own CR'], ['shared', 'Shared CR']].map(function (o) { return '<label class="e9-sg chip-in"><input type="radio" name="' + id + '-cr" data-k="cr" value="' + o[0] + '"' + (r.cr === o[0] ? ' checked' : '') + '><span>' + esc(t(o[1])) + '</span></label>'; }).join('') + '</div></fieldset>' +
          '<div class="e9-fld e9-f-count" data-f="per_cr"' + (r.cr === 'shared' ? '' : ' hidden') + '><label for="' + id + '-per_cr">' + esc(t('People per CR')) + '</label>' + stepper(id + '-per_cr', 'per_cr', r.per_cr, 2, 30) + '</div></div>' +
        '<p class="ed-room-sum" data-sum>' + esc(moveIn(r)) + '</p></section>';
    }
    // What each step needs, field by field: [the field, is it right?, what to tell the Keeper when it is not].
    var CHECKS = {
      place: function () { return [
        ['[data-f=place_type]', function () { return !!l.place_type; }, 'Pick the type of place.'],
        ['[data-f=gender]', function () { return !!l.gender; }, 'Pick who can stay.'],
        ['[data-f=name]', function () { return (l.name || '').trim().length >= 4; }, 'Add the name of your place (at least 4 letters).'],
        ['[data-f=description]', function () { return (l.description || '').trim().length >= 40; }, function () { return t('Write {n} more characters (at least 40), so renters can picture the place.', { n: 40 - (l.description || '').trim().length }); }],
      ]; },
      location: function () { return [
        ['[data-f=area]', function () { return !!(l.area || '').trim(); }, 'Add the area or barangay.'],
        ['[data-f=address]', function () { return !!(l.address || '').trim(); }, 'Add the street address.'],
        ['[data-f=pin]', function () { return typeof l.lat === 'number' && typeof l.lng === 'number'; }, 'Tap the map where your house stands to place the pin.'],
        ['[data-f=flood]', function () { return !!(l.rules && l.rules.flood); }, 'Answer whether the street has flooded.'],
      ]; },
      rooms: function () {
        var c = [['[data-f=types]', function () { return (l.rooms || []).length > 0; }, 'Pick at least one kind of room you rent out.']];
        (l.rooms || []).forEach(function (r) {
          var at = '.ed-room[data-type="' + r.type + '"] ';
          c.push([at + '[data-f=price]', function () { return roomOf(r.type).price >= 500; }, 'Add the monthly price (at least ₱500).'],
            [at + '[data-f=count]', function () { return roomOf(r.type).count >= ECS.countMin(l); }, 'How many are available? At least 1.'],
            [at + '[data-f=advance]', function () { return roomOf(r.type).advance != null; }, 'Choose the advance, or None.'],
            [at + '[data-f=deposit]', function () { return roomOf(r.type).deposit != null; }, 'Choose the deposit, or None.']);
          if (ECS.SHARED_TYPES.indexOf(r.type) >= 0) c.push([at + '[data-f=per_room]', function () { return roomOf(r.type).per_room >= 2; }, 'How many people share one room? At least 2.']);
          c.push([at + '[data-f=cr]', function () { return !!roomOf(r.type).cr; }, 'Choose Own CR or Shared CR.']);
          if (roomOf(r.type).cr === 'shared') c.push([at + '[data-f=per_cr]', function () { return roomOf(r.type).per_cr >= 2; }, 'How many people share one CR? At least 2.']);
        });
        c.push(['[data-f=bill_electric]', function () { return !!(l.bills && l.bills.electric); }, 'Choose how electricity is paid.'],
          ['[data-f=bill_water]', function () { return !!(l.bills && l.bills.water); }, 'Choose how water is paid.'],
          ['[data-f=bill_wifi]', function () { return !!(l.bills && l.bills.wifi); }, 'Choose whether Wi-Fi is included.']);
        return c;
      },
      amenities: function () { return [
        ['[data-f=amenities]', function () { return (l.amenities || []).length >= 1; }, 'Pick at least one thing renters get.'],
        ['[data-f=visitors]', function () { return !!(l.rules && l.rules.visitors); }, 'Say whether visitors are allowed.'],
        ['[data-f=overnight]', function () { return !!(l.rules && l.rules.overnight); }, 'Say whether guests may stay overnight.'],
      ].concat((l.rules || {}).curfew ? [['[data-f=gate_open]', function () { return !!l.rules.gate_open; }, 'Choose when the gate opens.']] : [])
        .concat([['[data-f=onsite]', function () { return !!(l.rules && l.rules.onsite); }, 'Say who lives in the house.']]); },
      photos: function () { return [
        ['[data-f=photos]', function () { var p = l.photos || []; return ECS.photosOk(p) && p.every(function (x) { return !!x.part; }); }, function () { var n = 5 - (l.photos || []).length;
          if (ECS.on('twoPhotos') && n > 0) return (l.photos || []).some(function (x) { return !x.part; }) ? t('Say what each photo shows.') : t('Two photos are needed: the room and the CR.');
          return n <= 0 ? t('Say what each photo shows.') : n === 1 ? t('Add 1 more photo (at least 5).') : t('Add {n} more photos (at least 5).', { n: n }); }],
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
      photos: ECS.on('twoPhotos') ? 'Two photos are needed: the room and the CR.' : 'Add at least 5 photos.',
      contact: 'Add a mobile number and tick the box to confirm.',
    };

    /* ---- Step forms ----
     * Choices are real radio buttons and checkboxes inside their labels (the box itself is hidden, the label is the
     * tile), so the keyboard, forms and the checks work as before. */
    // Roof, facade and garden are separate so each can respond to selection.
    function building(kind) {
      var i = PLACE_TYPES.indexOf(kind), floors = [2,3,4,1][i], w = [84,96,64,86][i];
      var left = (140-w)/2, top = 94-floors*18, roof = ['#397163','#b56544','#4a6d80','#ca7644'][i];
      var s = '<svg viewBox="0 0 140 110" class="place-art" aria-hidden="true"><ellipse cx="70" cy="96" rx="63" ry="6" fill="#d5deca"/>';
      s += '<rect x="'+left+'" y="'+top+'" width="'+w+'" height="'+floors*18+'" fill="#f4d5a7"/>';
      s += '<rect x="'+left+'" y="'+top+'" width="10" height="'+floors*18+'" fill="#e9b780"/>';
      for(var j=0;j<floors;j++){
        var y=80-j*18;
        [left+14,126-left-10].forEach(function(x){
          s+='<path fill="#fffcf0" stroke="#865f45" d="M'+x+' '+y+'h10v10h-10z"/><path fill="#62918d" d="M'+(x+1)+' '+(y+1)+'h8v7h-8z"/>';
        });
        if(j) s+='<path fill="#fff8e9" d="M61 '+y+'h18v10H61z"/><path stroke="'+roof+'" stroke-width="3" d="M58 '+(y+9)+'h24"/>';
      }
      s+='<path fill="'+roof+'" d="M62 94V80q8-9 16 0v14Z"/><circle cx="74" cy="86" r="1.5" fill="#ffdb91"/>';
      s+='<path class="place-roof" fill="'+roof+'" d="M'+(left-6)+' '+(top+1)+'l'+(i===3?49:11)+' -16h'+(i===3?0:w-10)+'l'+(i===3?49:11)+' 16z"/>';
      return s+'<path stroke="#795d41" stroke-width="3" d="M17 95V72M122 95V82"/><ellipse cx="17" cy="70" rx="10" ry="16" fill="#749456"/><circle cx="122" cy="80" r="10" fill="#50866a"/><circle cx="29" cy="89" r="7" fill="#99ae69"/></svg>';
    }
    function tiles(name, opts, val, cls) {
      return '<div class="e9-tiles ' + cls + '">' + opts.map(function (o) {
        return '<label class="e9-tile chip-in"><input type="radio" name="' + name + '" value="' + esc(o[0]) + '"' + (val === o[0] ? ' checked' : '') + '>' +
          '<span class="e9-chk" aria-hidden="true">' + H.duo('check') + '</span><span class="e9-ti" aria-hidden="true">' + (name === 'place_type' ? building(o[0]) : H.duo(o[2])) + '</span><span class="e9-tl">' + esc(o[1]) + '</span></label>';
      }).join('') + '</div>';
    }
    function seg(name, opts, val) {
      return '<div class="e9-seg">' + opts.map(function (o) {
        return '<label class="e9-sg chip-in"><input type="radio" name="' + name + '" value="' + esc(o[0]) + '"' + (val === o[0] ? ' checked' : '') + '><span>' + esc(t(o[1])) + '</span></label>';
      }).join('') + '</div>';
    }
    function stepper(id, k, val, min, max) {
      return '<span class="e9-stepper"><button type="button" class="e9-sb" data-by="-1" aria-label="' + esc(t('One less')) + '">' + H.duo('minus') + '</button>' +
        '<span class="e9-num"><input id="' + id + '" type="number" inputmode="numeric" min="' + min + '" max="' + max + '" data-k="' + k + '" value="' + (val || '') + '" placeholder="0"></span>' +
        '<button type="button" class="e9-sb" data-by="1" aria-label="' + esc(t('One more')) + '">' + H.duo('plus') + '</button></span>';
    }
    function bill(name, label, icon, val) {
      return '<div class="e9-fld e9-bill" data-f="' + name + '"><label for="e9-' + name + '">' + H.duo(icon) + '<span>' + esc(t(label)) + '</span></label>' +
        '<select class="e9-sel" id="e9-' + name + '" name="' + name + '">' + (val ? '' : '<option value="" selected>' + esc(t('Choose')) + '</option>') +
        BILLS.map(function (o) { return '<option value="' + o[0] + '"' + (val === o[0] ? ' selected' : '') + '>' + esc(t(o[1])) + '</option>'; }).join('') + '</select></div>';
    }
    var FORMS = {
      place: function () {
        return '<fieldset class="e9-q" data-f="place_type"><legend><h2 class="e9-h2">' + esc(t('What kind of place is it?')) + '</h2></legend>' +
            tiles('place_type', PLACE_TYPES.map(function (x) { return [x, t(x), TYPE_ICON[x]]; }), l.place_type, 'e9-t4') + '</fieldset>' +
          '<fieldset class="e9-q" data-f="gender"><legend><h2 class="e9-h2">' + esc(t('Who can stay?')) + '</h2></legend>' +
            tiles('gender', GENDERS.map(function (g) { return [g[0], t(g[1]), GENDER_ICON[g[0]]]; }), l.gender, 'e9-t3') + '</fieldset>' +
          '<div class="e9-q" data-f="name"><h2 class="e9-h2"><label for="e9-name">' + esc(t('What do you call it?')) + '</label></h2>' +
            '<p class="e9-sub" id="e9-name-h">' + esc(t('Renters see this name first.')) + '</p>' +
            '<input class="e9-in" id="e9-name" name="name" maxlength="70" autocomplete="off" aria-describedby="e9-name-h" value="' + esc(l.name || '') + '" placeholder="' + esc(t('e.g. Bajada Ladies\' Boarding House')) + '"></div>' +
          '<div class="e9-q" data-f="description"><h2 class="e9-h2"><label for="e9-desc">' + esc(t('Describe it in a few lines')) + '</label></h2>' +
            '<p class="e9-sub" id="e9-desc-h">' + esc(t('Tap an idea to add it, then make it yours.')) + '</p>' +
            '<div class="e9-ideas" role="group" aria-label="' + esc(t('Ideas for the description')) + '">' + IDEAS.map(function (x, i) {
              return '<button type="button" class="e9-idea" data-idea="' + i + '" aria-pressed="false">' + H.duo('plus', 'e9-i-add') + H.duo('check', 'e9-i-on') + '<span>' + esc(t(x[0])) + '</span></button>';
            }).join('') + '</div>' +
            '<textarea class="e9-in ed-grow" id="e9-desc" name="description" maxlength="800" rows="4" aria-describedby="e9-desc-h e9-desc-n" placeholder="' + esc(t('What is it like to live here? What is nearby?')) + '">' + esc(l.description || '') + '</textarea>' +
            '<small class="ed-count" id="e9-desc-n"></small></div>' +
          '<p class="field-err" role="alert" hidden></p>';
      },
      location: function () {
        return '<div class="e9-q"><h2 class="e9-h2">' + esc(t('Where is it?')) + '</h2>' +
            '<p class="e9-sub">' + esc(t('Type the area and street, then tap the map on your building. Renters see the walk to the nearest school.')) + '</p></div>' +
          '<div class="e9-pair">' +
            '<div class="e9-fld" data-f="area"><label for="e9-area">' + esc(t('Area or barangay')) + '</label><input class="e9-in" id="e9-area" name="area" list="ed-areas" autocomplete="off" value="' + esc(l.area || '') + '" placeholder="' + esc(t('e.g. Bajada')) + '"><datalist id="ed-areas">' + HAVN_AREAS.map(function (a) { return '<option value="' + esc(a) + '">'; }).join('') + '</datalist></div>' +
            '<div class="e9-fld" data-f="address"><label for="e9-addr">' + esc(t('Street address')) + '</label><input class="e9-in" id="e9-addr" name="address" autocomplete="off" aria-describedby="e9-addr-h" value="' + esc(l.address || '') + '" placeholder="' + esc(t('House number, street, barangay')) + '">' +
              '<small class="e9-fh" id="e9-addr-h">' + esc(t('Shown to renters only after they contact you.')) + '</small></div>' +
          '</div>' +
          '<div class="e9-q ex-pin" data-f="pin"><h2 class="e9-h3">' + esc(t('Pin the exact spot')) + '</h2>' +
            '<div class="e9-mapbox"><div class="ed-map"><div class="map-loading"></div></div><span class="e9-walk" role="status"></span></div>' +
            '<div class="e9-pin-tools"><button type="button" class="xb xb-light ed-locate">' + H.duo('navigation-arrow') + '<span>' + esc(t('Use my current location')) + '</span></button>' +
              '<p class="ex-or">' + esc(t('The most exact way, if you are at the house now. Or zoom in until you see your street name, then tap where your house stands. You can drag the pin to fix it.')) + '</p></div>' +
            '<p class="ed-help ed-pin-who">' + esc(t('Renters see this exact spot on your listing\'s map. Your street address is not shown.')) + '</p>' +
            '<p class="ed-near"></p></div>' +
          '<fieldset class="e9-q" data-f="flood"><legend><h2 class="e9-h3">' + esc(t('Has the street flooded in the last 2 years?')) + '</h2></legend>' +
            '<p class="e9-sub">' + esc(t('Renters ask this in the rainy season. Your answer shows on the listing as yours.')) + '</p>' + seg('flood', FLOOD, (l.rules || {}).flood) + '</fieldset>' +
          '<p class="field-err" role="alert" hidden></p>';
      },
      rooms: function () {
        var b = l.bills || {};
        return '<fieldset class="e9-q" data-f="types"><legend><h2 class="e9-h2">' + esc(t('What rooms do you have?')) + '</h2></legend>' +
            '<p class="e9-sub">' + esc(t('Pick all that apply. Each one gets its own price, advance and deposit.')) + '</p>' +
            '<div class="e9-tiles e9-t4 ed-types">' + HAVN_ROOM_TYPES.map(function (type, i) {
              return '<label class="e9-tile ed-type" data-add-type="' + esc(type) + '"><input type="checkbox" name="types" value="' + esc(type) + '"' + (roomOf(type).type ? ' checked' : '') + ' aria-describedby="e9-th' + i + '">' +
                '<span class="e9-chk" aria-hidden="true">' + H.duo('check') + '</span><span class="e9-ti" aria-hidden="true">' + (window.HomeView && HomeView.roomSketch ? HomeView.roomSketch(type) : H.duo(ROOM_ICON[type] || 'bed')) + '</span><span class="e9-tl">' + esc(t(type)) + '</span>' +
                '<small id="e9-th' + i + '">' + esc(t(TYPE_HELP[type])) + '</small></label>';
            }).join('') + '</div></fieldset>' +
          '<div class="ed-rooms e9-rooms"></div>' +
          '<div class="e9-q"><h2 class="e9-h2">' + esc(t('Bills')) + '</h2><p class="e9-sub">' + esc(t('How renters pay for electricity and water, for the whole place.')) + '</p>' +
            '<div class="e9-pair e9-trio">' + bill('bill_electric', 'Electricity', 'lightning', b.electric) + bill('bill_water', 'Water', 'drop', b.water) +
              '<div class="e9-fld e9-bill" data-f="bill_wifi"><label for="e9-bill_wifi">' + H.duo('wifi-high') + '<span>' + esc(t('Wi-Fi')) + '</span></label>' +
                '<select class="e9-sel" id="e9-bill_wifi" name="bill_wifi">' + (b.wifi ? '' : '<option value="" selected>' + esc(t('Choose')) + '</option>') +
                WIFI.map(function (o) { return '<option value="' + o[0] + '"' + (b.wifi === o[0] ? ' selected' : '') + '>' + esc(t(o[1])) + '</option>'; }).join('') + '</select></div></div>' +
            '<div class="e9-fld e9-f-eamt" data-f="electric_amount"' + (b.electric === 'shared' ? '' : ' hidden') + '><label for="e9-eamt">' + esc(t('About how much each renter pays for electricity a month (₱)')) + ' <small>' + esc(t('optional')) + '</small></label>' +
              '<span class="e9-money"><span aria-hidden="true">₱</span><input id="e9-eamt" type="number" inputmode="numeric" min="0" step="50" name="electric_amount" value="' + (b.electric_amount || '') + '" placeholder="' + esc(t('e.g. {n}', { n: '500' })) + '"></span></div></div>' +
          '<p class="field-err" role="alert" hidden></p>';
      },
      amenities: function () {
        var rules = l.rules || {}, am = l.amenities || [], opt = ' <small>' + esc(t('optional')) + '</small>';
        var rule = function (k, icon, label, opts, o) { return '<fieldset class="e9-fld e9-rule"' + (k === 'visitors' || k === 'overnight' ? ' data-f="' + k + '"' : '') + '><legend>' + H.duo(icon) + '<span>' + esc(t(label)) + '</span>' + (o ? opt : '') + '</legend>' + seg(k, opts, rules[k]) + '</fieldset>'; };
        return '<fieldset class="e9-q" data-f="amenities"><legend><h2 class="e9-h2">' + esc(t('What do renters get?')) + '</h2></legend><p class="e9-sub">' + esc(t('Tap everything your place has.')) + '</p>' +
            '<div class="e9-chips">' + Object.keys(HAVN_AMENITIES).filter(function (k) { return k !== 'wifi'; }).map(function (k) {
              return '<label class="e9-chip chip-in"><input type="checkbox" name="amenities" value="' + esc(k) + '"' + (am.indexOf(k) >= 0 ? ' checked' : '') + '>' + H.duo(AMEN_ICON[k] || 'check') + '<span>' + esc(t(HAVN_AMENITIES[k].label)) + '</span></label>';
            }).join('') + '</div></fieldset>' +
          '<div class="e9-q"><h2 class="e9-h2">' + esc(t('House rules')) + '</h2>' +
            '<div class="e9-rules">' +
              rule('visitors', 'users', 'Visitors', VISITORS, false) +
              '<div class="e9-fld e9-rule" data-f="visitors_until"' + (rules.visitors === 'daytime' ? '' : ' hidden') + '><label for="e9-vuntil">' + H.duo('clock') + '<span>' + esc(t('Visitors until')) + '</span>' + opt + '</label>' +
                '<select class="e9-sel" id="e9-vuntil" name="visitors_until"><option value="">' + esc(t('Choose')) + '</option>' + VISIT_UNTIL.map(function (c) { return '<option value="' + c + '"' + (rules.visitors_until === c ? ' selected' : '') + '>' + esc(clock(c)) + '</option>'; }).join('') + '</select></div>' +
              rule('overnight', 'moon', 'Overnight guests', OVERNIGHT, false) +
              '<div class="e9-fld e9-rule"><label for="e9-curfew">' + H.duo('moon-stars') + '<span>' + esc(t('Curfew')) + '</span></label><select class="e9-sel" id="e9-curfew" name="curfew">' + CURFEW.map(function (c) { return '<option value="' + c + '"' + ((rules.curfew || '') === c ? ' selected' : '') + '>' + esc(curfewText(c)) + '</option>'; }).join('') + '</select></div>' +
              '<div class="e9-fld e9-rule" data-f="gate_open"' + (rules.curfew ? '' : ' hidden') + '><label for="e9-gate">' + H.duo('door-open') + '<span>' + esc(t('Gate opens')) + '</span></label>' +
                '<select class="e9-sel" id="e9-gate" name="gate_open">' + (rules.gate_open ? '' : '<option value="" selected>' + esc(t('Choose')) + '</option>') + GATE_OPEN.map(function (c) { return '<option value="' + c + '"' + (rules.gate_open === c ? ' selected' : '') + '>' + esc(clock(c)) + '</option>'; }).join('') + '</select></div>' +
              rule('cooking', 'cooking-pot', 'Cooking in the room', YESNO, true) +
              rule('pets', 'paw-print', 'Pets', YESNO, true) +
              rule('smoking', 'cigarette-slash', 'Smoking', [['no', 'Not allowed'], ['outside', 'Outside only']], true) +
              '<div class="e9-fld e9-rule e9-wide"><label for="e9-other">' + H.duo('list-checks') + '<span>' + esc(t('Other rules')) + '</span>' + opt + '</label><textarea class="e9-in ed-grow" id="e9-other" name="rules_other" rows="3" maxlength="400">' + esc(rules.other || '') + '</textarea></div>' +
            '</div></div>' +
          '<fieldset class="e9-q" data-f="onsite"><legend><h2 class="e9-h2">' + esc(t('Who lives in the house?')) + '</h2></legend><p class="e9-sub">' + esc(t('Renters feel safer when someone lives on site.')) + '</p>' +
            tiles('onsite', ONSITE.map(function (o) { return [o[0], t(o[1]), o[2]]; }), rules.onsite, 'e9-t3') + '</fieldset>' +
          '<p class="field-err" role="alert" hidden></p>';
      },
      photos: function () {
        var shot = function (icon, label) { return '<li>' + H.duo(icon) + '<span>' + esc(t(label)) + '</span></li>'; };
        var maxP = Math.max(ECS.photoMax(l), (l.photos || []).length);
        // Live with two, help to reach five (Carl, 25 Dec 2026): the camera first, then what is missing, then the photos.
        if (ECS.on('twoPhotos')) return '<div class="e9-q"><h2 class="e9-h2">' + esc(t('Show renters around')) + '</h2><p class="e9-sub" data-ph-line></p></div>' +
          '<div class="ed-ph-field e9-ph" data-f="photos"><div class="fx-take"><button type="button" class="fx-btn fx-main" data-cam>' + H.duo('camera') + '<span></span></button>' +
            '<label class="fx-btn fx-pick">' + H.duo('images') + '<span>' + esc(t(window.matchMedia('(pointer: coarse)').matches ? 'Choose from my phone' : 'Choose photos')) + '</span><input type="file" class="vh" accept="image/*" multiple></label></div>' +
            '<div data-shots></div><button type="button" class="fx-link" data-askhouse>' + H.duo('paper-plane-tilt') + '<span>' + esc(t('Not at the house? Ask someone there')) + '</span></button>' +
            '<div class="ed-ph-bar" hidden><p class="ed-photo-n"></p><p class="ed-undo" role="status" hidden></p></div><ul class="ed-photos e9-photos"></ul></div><p class="field-err" role="alert" hidden></p>' +
            (ECS.planOf(l) === 'free' ? '<p class="e9-sub">' + esc(t('The Free plan holds 5 photos for a place; paid plans hold 10 to 20.')) + ' <a class="x-link" href="/host/plans" data-link>' + esc(t('See plans')) + '</a></p>' : '');
        return '<div class="e9-q"><h2 class="e9-h2">' + esc(t('Show renters around')) + '</h2><p class="e9-sub">' + esc(maxP <= 5 ? t('Add 5 recent photos, taken in daylight. The first photo is the cover renters see in search.') : t('Add 5 to {max} recent photos, taken in daylight. The first photo is the cover renters see in search.', { max: maxP })) +
          (ECS.planOf(l) === 'free' ? ' ' + esc(t('The Free plan holds 5 photos for a place; paid plans hold 10 to 20.')) + ' <a class="x-link" href="/host/plans" data-link>' + esc(t('See plans')) + '</a>' : '') + '</p></div>' +
          '<div class="ex-shots e9-shots"><p>' + esc(t('Renters look for these four:')) + '</p><ul>' +
            shot('door', 'The room, seen from the door') + shot('bed', 'The bed') + shot('toilet', 'The CR') + shot('house', 'The outside and the gate') + '</ul></div>' +
          '<div class="ed-ph-field e9-ph" data-f="photos"><label class="ed-drop e9-drop"><input type="file" class="vh" accept="image/*" multiple>' +
            '<span class="e9-drop-ic" aria-hidden="true">' + H.duo('images') + '</span><span class="e9-drop-t">' + esc(t('Add photos')) + '</span><small>' + esc(t('Choose them from your phone or computer. JPG or PNG, we resize them for you.')) + '</small>' +
            '<span class="e9-slots" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span></label>' +
          '<div class="ed-ph-bar" hidden><p class="ed-photo-n"></p><p class="ed-undo" role="status" hidden></p></div><ul class="ed-photos e9-photos"></ul></div><p class="field-err" role="alert" hidden></p>';
      },
      contact: function () {
        return '<div class="e9-q" data-f="mobile"><h2 class="e9-h2"><label for="e9-mobile">' + esc(t('Mobile number for this listing')) + '</label></h2>' +
            '<p class="e9-sub" id="e9-mob-h">' + esc(t('Our team uses it to reach you. Renters see it only on a paid plan, through the Call and Text buttons.')) + '</p>' +
            '<input class="e9-in e9-tel" id="e9-mobile" name="contact_mobile" type="tel" inputmode="tel" autocomplete="tel" aria-describedby="e9-mob-h" value="' + esc(ECS.showMobile(l.contact_mobile || '')) + '" placeholder="0917 123 4567"></div>' +
          reviewHtml() +
          '<label class="ed-confirm e9-confirm" data-f="confirmed"><input type="checkbox" name="confirmed"' + (l.confirmed ? ' checked' : '') + '><span>' + t('These details are true, the photos are of this place, and I have the right to rent it out. I have read the {link}.', { link: '<a class="x-link" href="/listing-standards" target="_blank">' + esc(t('Keeper standards')) + '</a>' }) + '</span></label>' +
          (l.status === 'live' || l.status === 'paused' ? '<p class="e9-sub">' + esc(t('Changes to a live listing are checked again before they show.')) + '</p>' : '') +
          '<p class="field-err" role="alert" hidden></p>';
      },
    };

    var BIND = {
      place: function (f) {
        var cnt = $('.ed-count', f), ta = f.description;
        var count = function () {
          var n = ta.value.length, short = ta.value.trim().length < 40;
          cnt.textContent = short ? t('{n} of 800 characters, at least 40', { n: n }) : t('{n} of 800 characters', { n: n });
          cnt.classList.toggle('is-short', short);
        };
        // An idea is "on" while its sentence is in the description; tapping it again takes the sentence out.
        var ideas = function () { $$('[data-idea]', f).forEach(function (b) { b.setAttribute('aria-pressed', String(ta.value.indexOf(t(IDEAS[+b.getAttribute('data-idea')][1])) >= 0)); }); };
        count(); ideas();
        f.addEventListener('input', function (e) {
          var n = e.target.name;
          if (n === 'name') set('name', e.target.value);
          if (n === 'description') { set('description', e.target.value); count(); ideas(); }
        });
        f.addEventListener('change', function (e) { if (e.target.name === 'place_type' || e.target.name === 'gender') set(e.target.name, e.target.value); });
        f.addEventListener('click', function (e) {
          var b = e.target.closest('[data-idea]'); if (!b) return;
          var s = t(IDEAS[+b.getAttribute('data-idea')][1]), v = ta.value, at = v.indexOf(s);
          if (at >= 0) v = (v.slice(0, at) + v.slice(at + s.length)).replace(/[ \t]{2,}/g, ' ').replace(/^\s+|\s+$/g, '');
          else {
            var base = v.replace(/\s+$/, ''), add = (base ? base + (/[.!?]$/.test(base) ? ' ' : '. ') : '') + s;
            if (add.length > 800) { if (window.Scene) Scene.shake(b); return; }
            v = add;
          }
          ta.value = v; ta.dispatchEvent(new Event('input', { bubbles: true }));
        });
      },
      location: function (f) {
        var near = $('.ed-near', f), walk = $('.e9-walk', f);
        // Under the map: the places within 3 km (what the room page says). On the map: the walk to the nearest school.
        var paintNear = function (fresh) {
          var s = nearText(); near.innerHTML = s ? H.duo('map-pin-area') + '<span>' + esc(s) + '</span>' : '';
          if (typeof l.lat !== 'number') { walk.classList.remove('on'); walk.innerHTML = ''; return; }
          walk.innerHTML = H.duo('person-simple-walk') + '<span>' + esc(H.nearText(l)) + '</span>';
          if (fresh && !RM) { walk.classList.remove('on'); void walk.offsetWidth; }
          walk.classList.add('on');
        };
        paintNear(false);
        // Until there is a pin, the map moves to the area the Keeper names, and closer, to the street once the street
        // address names one we know, so the house is close by when they look. It only moves the map.
        var lastAt = '', areaT = 0;
        var spot = function () { var a = areaAt(l.area), st = streetAt(l.address, a); return st ? { at: st, zoom: 16.5 } : a ? { at: a, zoom: 14.5 } : null; };
        var toPlace = function (jump) {
          var p = spot(), k = p ? p.at.join() + '@' + p.zoom : '';
          if (k === lastAt) return; lastAt = k;
          if (!p || !picker || !picker.map || typeof l.lat === 'number') return;
          if (jump) picker.map.jumpTo({ center: [p.at[1], p.at[0]], zoom: p.zoom });
          else picker.map.flyTo({ center: [p.at[1], p.at[0]], zoom: p.zoom, duration: RM ? 0 : 600 });
        };
        f.addEventListener('input', function (e) {
          if (e.target.name !== 'area' && e.target.name !== 'address') return;
          set(e.target.name, e.target.value);
          clearTimeout(areaT); areaT = setTimeout(toPlace, e.target.name === 'area' ? 350 : 600);
        });
        leaveStep = function () { clearTimeout(areaT); };
        f.addEventListener('change', function (e) { if (e.target.name === 'flood') set('rules', Object.assign({}, l.rules || {}, { flood: e.target.value })); });
        Promise.all([loadAreas(), loadStreets()]).then(function () { if (document.body.contains(f)) { lastAt = ''; toPlace(); } });
        var hint = null;
        HavnMap.pick($('.ed-map', f), l, function (lat, lng) { set('lat', lat); set('lng', lng); paintNear(true); if (hint) { hint.remove(); hint = null; } seen.pin = true; mark(); })
          .then(function (pk) {
            picker = pk; $('.ed-map .map-loading', f) && $('.ed-map .map-loading', f).remove();
            if (typeof l.lat !== 'number') {
              hint = document.createElement('p'); hint.className = 'ed-map-hint'; hint.innerHTML = H.duo('hand-waving') + '<span>' + esc(t('Tap where your house stands')) + '</span>'; $('.ed-map', f).appendChild(hint);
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
        function paintRooms(fresh) {
          wrap.innerHTML = (l.rooms || []).map(function (r) { return roomCard(r, r.type === fresh && !RM); }).join('');
          $$('[name=types]', f).forEach(function (x) { x.checked = !!roomOf(x.value).type; });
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
            var cr = card.querySelector('[data-k=cr]:checked'), pr = card.querySelector('[data-k=per_room]'), pc = card.querySelector('[data-k=per_cr]');
            var x = { type: card.getAttribute('data-type'), price: parseInt(g('price'), 10) || 0, count: parseInt(g('count'), 10) || 0,
              advance: g('advance') === '' ? null : +g('advance'), deposit: g('deposit') === '' ? null : +g('deposit'), from: g('from') };
            if (pr && parseInt(pr.value, 10)) x.per_room = parseInt(pr.value, 10);
            if (cr) x.cr = cr.value;
            if (cr && cr.value === 'shared' && pc && parseInt(pc.value, 10)) x.per_cr = parseInt(pc.value, 10);
            card.querySelector('[data-f=per_cr]').hidden = !(cr && cr.value === 'shared');
            return x;
          }));
          $$('.ed-room', f).forEach(function (card) { $('[data-sum]', card).textContent = moveIn(roomOf(card.getAttribute('data-type'))); });
        }
        function toggle(type, box) {
          var rooms = (l.rooms || []).slice(), at = rooms.map(function (x) { return x.type; }).indexOf(type);
          if (at >= 0) {
            var r = rooms[at];
            if ((r.price || r.count) && !window.confirm(t('Remove {type} and its price?', { type: t(type) }))) { if (box) box.checked = true; return; }
            rooms.splice(at, 1);
          } else {
            // A new room type starts with the terms of the first one, so the Keeper only changes what differs.
            var like = rooms[0] || {};
            rooms.push(Object.assign({ type: type, price: 0, count: 0, advance: like.advance != null ? like.advance : null, deposit: like.deposit != null ? like.deposit : null, from: like.from || monthsAhead(1)[0].v }, type === 'Studio' ? { cr: 'own' } : {}));
          }
          seen.types = true; save(rooms); paintRooms(at < 0 ? type : null);
          if (at < 0) { var card = f.querySelector('.ed-room[data-type="' + type + '"]'); if (card) { card.scrollIntoView({ block: 'nearest', behavior: RM ? 'auto' : 'smooth' }); card.querySelector('[data-k=price]').focus({ preventScroll: true }); } }
        }
        // The − / + stepper: the number ticks up or down; at the end of the range it gives a small shake.
        function step(b) {
          var box = b.closest('.e9-stepper'), inp = $('input', box), v = parseInt(inp.value, 10) || 0, by = +b.getAttribute('data-by');
          var lo = +inp.min || 1, hi = +inp.max || 200, nv = v ? Math.max(lo, Math.min(hi, v + by)) : lo;
          if (nv === v || (by < 0 && v <= lo)) { if (window.Scene) Scene.shake(box); return; }
          inp.value = nv;
          if (!RM) { inp.classList.remove('e9-up', 'e9-down'); void inp.offsetWidth; inp.classList.add(by > 0 ? 'e9-up' : 'e9-down'); }
          seen[fkey(inp.closest('[data-f]'))] = true;
          inp.dispatchEvent(new Event('input', { bubbles: true }));
        }
        f.addEventListener('click', function (e) {
          var b = e.target.closest('.e9-sb'); if (b) { step(b); return; }
          var x = e.target.closest('[data-remove-type]'); if (x) toggle(x.getAttribute('data-remove-type'));
        });
        f.addEventListener('input', function (e) { if (e.target.closest('.ed-room')) read(); });
        f.addEventListener('change', function (e) {
          if (e.target.name === 'types') { toggle(e.target.value, e.target); return; }
          if (e.target.closest('.ed-room')) { read(); return; }
          if (['bill_electric', 'bill_water', 'bill_wifi', 'electric_amount'].indexOf(e.target.name) >= 0) bills();
        });
        f.addEventListener('input', function (e) { if (e.target.name === 'electric_amount') bills(); });
        // The bills keep what they had; Wi-Fi here is also the Wi-Fi renters can filter for (the amenity).
        function bills() {
          var nb = Object.assign({}, l.bills || {}, { electric: f.bill_electric.value, water: f.bill_water.value, wifi: f.bill_wifi.value }), amt = parseInt(f.electric_amount.value, 10);
          if (nb.electric === 'shared' && amt > 0) nb.electric_amount = amt; else delete nb.electric_amount;
          set('bills', nb);
          $('[data-f=electric_amount]', f).hidden = nb.electric !== 'shared';
          var am = (l.amenities || []).filter(function (k) { return k !== 'wifi'; });
          if (nb.wifi === 'included' || nb.wifi === 'extra') am.unshift('wifi');
          if (JSON.stringify(am) !== JSON.stringify(l.amenities || [])) set('amenities', am);
        }
        paintRooms(null);
      },
      amenities: function (f) {
        function rules() {
          var r = Object.assign({}, l.rules || {});
          ['visitors', 'cooking', 'pets', 'smoking', 'overnight', 'onsite'].forEach(function (k) { var c = f.querySelector('[name=' + k + ']:checked'); if (c) r[k] = c.value; });
          r.curfew = f.curfew.value; r.other = f.rules_other.value;
          if (f.gate_open.value) r.gate_open = f.gate_open.value;
          if (r.visitors === 'daytime' && f.visitors_until.value) r.visitors_until = f.visitors_until.value; else delete r.visitors_until;
          $('[data-f=gate_open]', f).hidden = !r.curfew; $('[data-f=visitors_until]', f).hidden = r.visitors !== 'daytime';
          return r;
        }
        f.addEventListener('change', function (e) {
          if (e.target.name === 'amenities') {
            var w = (l.amenities || []).indexOf('wifi') >= 0 ? ['wifi'] : [];   // Wi-Fi is set with the bills
            set('amenities', w.concat($$('[name=amenities]:checked', f).map(function (x) { return x.value; })));
          } else set('rules', rules());
        });
        f.addEventListener('input', function (e) { if (e.target.name === 'rules_other') set('rules', rules()); });
      },
      photos: function (f) {
        var list = $('.ed-photos', f), drop = $('.ed-drop, .fx-pick', f), input = $('input[type=file]', f), n = $('.ed-photo-n', f), e = $('.field-err', f);
        // Each photo is a tile with its own row of controls under the picture (never on top of it). The first is the cover.
        var quality = {}, two = ECS.on('twoPhotos');   // quality: what is wrong with a photo picked just now (too dark, blurry)
        function lead() {
          var ph = l.photos || [], ok = ECS.photosOk(ph), miss = ECS.photosMissing(ph), cam = $('[data-cam]', f), full = ph.length >= Math.max(ECS.photoMax(l), 1);
          $('[data-ph-line]', f).textContent = ph.some(function (x) { return !x.part; }) ? t('Say what each photo shows.') : !ph.length ? t('Start with two: the room and the CR. You can add the rest later.') : ok ? (ph.length < 5 ? t('This is enough to go live. Places with 5 photos show higher in search.') : t('The first photo is the cover renters see in search.')) : t('Two photos are needed to go live: the room and the CR.');
          $('[data-shots]', f).innerHTML = full ? '' : Flows.shotTiles(ph);
          cam.hidden = full || !miss.length; cam.classList.toggle('fx-main', !ok); $('span', cam).textContent = t(ph.length ? 'Take the next photo' : 'Take photos now');
          $('[data-askhouse]', f).hidden = full || !miss.length;
        }
        function openCam(parts) {
          Flows.camera({ parts: parts.slice(0, Math.max(1, ECS.photoMax(l) - (l.photos || []).length)), add: function (part, blob) {
            return ECS.uploadPhoto(l.id, new File([blob], part + '.jpg', { type: blob.type || 'image/jpeg' })).then(function (ph) { set('photos', (l.photos || []).concat([Object.assign(ph, { part: part })])); });
          }, done: function (n) { if (!n || !document.body.contains(list)) return; flush(); paint(); seen.photos = true; mark(); } });
        }
        if (two) f.addEventListener('click', function (ev) {
          var b = ev.target.closest('[data-shot]');
          if (b) openCam([b.getAttribute('data-shot')]);
          else if (ev.target.closest('[data-cam]')) { var m = ECS.photosMissing(l.photos), must = m.filter(function (k) { return k === 'room' || k === 'cr'; }); openCam(must.length ? must : m); }
          else if (ev.target.closest('[data-askhouse]')) flush().then(function () { Flows.askHouse(l); });
        });
        function paint() {
          var ph = l.photos || [];
          if (two) lead();
          list.innerHTML = ph.map(function (p, i) {
            return '<li><img src="' + esc(photoUrl(p)) + '" alt="' + esc(t('Photo {i} of {n}', { i: i + 1, n: ph.length })) + '">' + (p.wait ? '<span class="fx-wait">' + esc(t('Being checked')) + '</span>' : '') + (p.path && quality[p.path] ? '<p class="fx-qual">' + esc(quality[p.path]) + '</p>' : '') +
              '<div class="ex-ph-act">' + (i === 0 ? '<span class="ex-cover">' + H.duo('star') + '<span>' + esc(t('Cover')) + '</span></span>' : '<button type="button" data-cover="' + i + '">' + esc(t('Make cover')) + '</button>') +
              '<button type="button" data-remove="' + i + '" aria-label="' + esc(t('Remove photo') + ' ' + (i + 1)) + '">' + esc(t('Remove')) + '</button></div>' +
              '<label class="e9-part' + (p.part ? '' : ' is-empty') + '"><span class="vh">' + esc(t('What photo {i} shows', { i: i + 1 })) + '</span><select class="e9-sel" data-part="' + i + '">' +
                (p.part ? '' : '<option value="" selected>' + esc(t('What does it show?')) + '</option>') + PARTS.map(function (o) { return '<option value="' + o[0] + '"' + (p.part === o[0] ? ' selected' : '') + '>' + esc(t(o[1])) + '</option>'; }).join('') + '</select></label></li>';
          }).join('');
          var MAXP = Math.max(ECS.photoMax(l), ph.length);
          n.textContent = ph.length >= 5 ? t('{n} of {max} photos', { n: ph.length, max: MAXP }) : ph.length === 1 ? t('1 photo') : ph.length ? t('{n} photos', { n: ph.length }) : '';
          $$('.e9-slots i', f).forEach(function (s, i) { s.classList.toggle('on', i < ph.length); });
          bar();
          drop.hidden = ph.length >= MAXP;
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
          var room = Math.max(0, ECS.photoMax(l) - (l.photos || []).length), files = picked.slice(0, room);
          if (picked.length > files.length) err(e, files.length ? t('Your plan holds {max} photos for this place, so only the first {n} were added.', { max: ECS.photoMax(l), n: files.length }) : t('Your plan holds {max} photos for this place.', { max: ECS.photoMax(l) })); else err(e, '');
          if (!files.length) return;
          var holder = files.map(function () { var li = document.createElement('li'); li.className = 'is-up'; li.innerHTML = '<span class="spin"></span>'; list.appendChild(li); return li; });
          files.reduce(function (pr, file, i) {
            return pr.then(function () {
              return Promise.all([ECS.uploadPhoto(l.id, file), two ? Flows.quality(file) : {}]).then(function (g) { var bad = two ? Flows.trouble(g[1]) : ''; if (bad) quality[g[0].path] = bad; set('photos', (l.photos || []).concat([g[0]])); }).catch(function (x) { err(e, x.message); }).then(function () { holder[i].remove(); });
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
        list.addEventListener('change', function (ev) {
          var s = ev.target.closest('[data-part]'); if (!s || !s.value) return;
          var k = +s.getAttribute('data-part'), ph = (l.photos || []).slice();
          ph[k] = Object.assign({}, ph[k], { part: s.value }); set('photos', ph);
          s.closest('.e9-part').classList.remove('is-empty'); var blank = s.querySelector('option[value=""]'); if (blank) blank.remove();
          seen.photos = true; mark();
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
        // Another step is not finished: it says which, and the list of steps shows them (opened on a phone).
        var left = steps.filter(function (s) { return !s.done(l); });
        left.forEach(function (s) { visited[s.id] = true; }); paintNav();
        var e = $('.ed-form > .field-err', host);
        err(e, t('Finish these steps first: {steps}. They are marked in the list of steps.', { steps: left.map(function (s) { return t(s.label); }).join(', ') }));
        if (e && window.Scene) Scene.shake(e);
        if (window.matchMedia && window.matchMedia('(max-width: 760px)').matches) { stepsOpen(true); window.scrollTo({ top: 0, behavior: RM ? 'auto' : 'smooth' }); }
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

    /* A new listing was sent (Carl, 10 Dec 2026: "make the Sent screen plain too"): a white panel like the rest of the
     * form. The listing's own cover photo and name with an In review tag (not Checked: we have not checked it yet), what
     * happens next (we check it within 1 day and email them), how to reach us, and two buttons. No scene, no paper. */
    function thanks() {
      var C = window.HAVN_CONFIG || {}, tel = (C.phone || '').replace(/[^\d+]/g, '');
      var mail = (ECS.user && ECS.user.email) || '', dest = '/host?tab=listings';
      var ways =
        (tel ? '<a class="e9-way" href="tel:' + esc(tel) + '">' + H.duo('phone') + '<span>' + esc(t('Call')) + ' ' + esc(C.phone) + '</span></a>' +
               '<a class="e9-way" href="sms:' + esc(tel) + '">' + H.duo('chat-circle-text') + '<span>' + esc(t('Text us')) + '</span></a>' : '') +
        (C.email ? '<a class="e9-way" href="mailto:' + esc(C.email) + '">' + H.duo('envelope-simple') + '<span>' + esc(C.email) + '</span></a>' : '') +
        (!tel && !C.email ? '<button type="button" class="e9-way" data-close data-go="/contact">' + H.duo('chat-circle-text') + '<span>' + esc(t('Contact us')) + '</span></button>' : '');
      var name = '<b>' + esc(l.name || t('Your place')) + '</b>', cover = (l.photos || [])[0];
      var dlg = H.dialog({
        className: 'cele e9-done',
        title: t('Sent! Your door is almost open.'),
        body: '<div class="e9-done-card">' + (cover ? '<img src="' + esc(photoUrl(cover)) + '" alt="">' : '<span class="e9-done-ph" aria-hidden="true">' + H.duo('image-square') + '</span>') +
            '<div><b>' + esc(l.name || t('Your place')) + '</b><span>' + esc([l.area, l.place_type ? t(l.place_type) : ''].filter(Boolean).join(' · ')) + '</span>' +
            '<em class="e9-done-tag">' + H.duo('clock-countdown') + esc(t('In review')) + '</em></div></div>' +
          '<p class="e9-done-tx">' + (mail ? t('{name} is with our team. We check it within 1 day and email you at {email}.', { name: name, email: '<b>' + esc(mail) + '</b>' }) : t('{name} is with our team. We check it within 1 day; you will see the answer on your Keeper home.', { name: name })) + '</p>' +
          '<div class="e9-done-ask"><p>' + esc(t('Any question while you wait?')) + '</p><div class="cele-ways">' + ways + '</div></div>',
        foot: '<button type="button" class="xb" data-close data-go="/host">' + esc(t('Go to Keeper home')) + '</button><button type="button" class="xb xb-line" data-close>' + esc(t('Close')) + '</button>',
        focus: '.dlg-foot button',
        onClose: function () { go(dest); },
      });
      // Where it leads: Go to Keeper home, or (Close, Escape, outside) the listings, where it shows "In review".
      dlg.el.addEventListener('click', function (e) { var b = e.target.closest('[data-go]'); if (b) dest = b.getAttribute('data-go'); }, true);
    }

    shell();
    if (prefill) Object.keys(prefill).forEach(function (k) { set(k, prefill[k]); });
    show(cur);
  }

  /* ================= Renter inquiry (room page) =================
   * Redesign (Carl, 3 Dec: "go" on the contact flow). It reads like starting a chat, not filling in a form: the room on
   * top and who gets the message; the message first, with questions to tap in; the move-in month as chips; the
   * renter's name and number folded into one line once their details are known ("Sending as ..." with Change).
   * Sent: the message shows as a sent bubble, with the way to the conversation. The fields, the checks and what is
   * sent are as before.
   * The Airbnb way (Carl, 10 Dec 2026: "go step 4"): a plain white box, the close button on the left and the title in
   * the middle of the bar, thin outlined chips, one evergreen Send. New class names under .mb; no Kapi on Sent. */
  var ASKS = ['Is it still available?', 'Can I visit this week?', 'How much is the deposit?', 'Are bills included?', 'Are visitors allowed?'];
  // ask: a question from the room page ("Ask the Keeper" beside something the listing does not answer yet); it is
  // already in the message, on its own line, and its chip (if it is one of the five) is pressed.
  HV.inquire = function (l, ask) {
    // Only signed-in people write to a Keeper (Carl, 25 Dec 2026: no random joke messages). Google comes back here with ?ask=1.
    if (ECS.on('safeMessages') && !ECS.user) {
      Flows.signin({ title: t('Sign in to send a message'), line: t('Once only. It keeps joke messages away from Keepers, and your answer comes back to you.'), next: '/room/' + l.id + '?ask=1', then: function () { HV.inquire(l, ask); } });
      return;
    }
    var ms = monthsAhead(5).slice(1).map(function (m) { return m.l; });
    var keeper = !l.sample && l.host && l.host.name && l.host.name !== 'ECStay landlord' ? l.host.name : '';
    var initial = function (n) { return String(n || '?').replace(/^(Tita|Tito|Ate|Kuya|Nanay|Nay|Sir|Ms\.|Mr\.|Engr\.|Arch\.|Doc)\s+/i, '').charAt(0).toUpperCase(); };
    var pic = l.photos && l.photos[0] ? '<span class="mb-pic"><img src="' + esc(H.photo(l.photos[0], 640)) + '" alt=""></span>' : '';
    var dlg = H.dialog({
      title: t('Ask about {name}', { name: l.name }),
      className: 'mb',
      body:
        '<div class="mb-room">' + pic + '<span class="mb-room-b"><b>' + esc(App.cardTitle ? App.cardTitle(l) : l.name) + '</b>' +
          '<span>' + esc(H.priceText ? H.priceText(l) : H.peso(l.price)) + ' ' + esc(t('/ month')) + '</span></span></div>' +
        '<p class="mb-to">' + (l.sample ? '<span class="mb-av mb-team" aria-hidden="true"><img src="/assets/brand/ecstay-mark-light.svg" width="24" height="16" alt=""></span>' :
          '<span class="mb-av" aria-hidden="true">' + esc(initial(keeper || 'K')) + '</span>') +
          '<span>' + (l.sample ? esc(t('Your message goes to the ECStay team.')) : keeper ? t('Your message goes to {name}, the Keeper.', { name: '<b>' + esc(keeper) + '</b>' }) : esc(t('Your message goes to the Keeper.'))) + '</span></p>' +
        (l.sample ? '<p class="mb-note">' + H.duo('info') + '<span>' + esc(t('This is a sample listing. Your message goes to the ECStay team, who can point you to real rooms like it.')) + '</span></p>' : '') +
        '<form class="mb-form" novalidate>' +
          '<div class="mb-msg"><label class="mb-label" for="mb-text">' + esc(t('Your message')) + '</label>' +
            '<textarea id="mb-text" name="message" rows="3" maxlength="1000">' + esc(t('Hi! Is this still available? I\'d like to see the room.')) + '</textarea>' +
            '<div class="mb-asks" role="group" aria-label="' + esc(t('Add a question')) + '">' + ASKS.map(function (q) {
              return '<button type="button" class="mb-chip mb-ask" data-ask="' + esc(t(q)) + '" aria-pressed="false">' + H.icon('plus') + '<span>' + esc(t(q)) + '</span></button>';
            }).join('') + '</div></div>' +
          '<fieldset class="mb-when"><legend class="mb-label">' + esc(t('Move-in month')) + '</legend><div class="mb-months">' +
            ms.map(function (m, i) { return '<label class="mb-chip mb-m"><input type="radio" name="move_in" value="' + esc(m) + '"' + (i === 0 ? ' checked' : '') + '><span>' + esc(m) + '</span></label>'; }).join('') +
            '<label class="mb-chip mb-m"><input type="radio" name="move_in" value=""><span>' + esc(t('Not sure yet')) + '</span></label></div></fieldset>' +
          '<div class="mb-me" hidden><span class="mb-av" aria-hidden="true"></span><span class="mb-me-b"><small>' + esc(t('Sending as')) + '</small><b></b></span>' +
            '<button type="button" class="mb-link" data-iq-edit>' + esc(t('Change')) + '</button></div>' +
          '<div class="mb-fields">' +
            '<label class="mb-field"><span>' + esc(t('Your name')) + '</span><input name="renter_name" autocomplete="name" maxlength="80" required></label>' +
            '<label class="mb-field"><span>' + esc(t('Mobile number')) + '</span><input name="renter_mobile" type="tel" inputmode="tel" autocomplete="tel" placeholder="0917 123 4567" required></label>' +
            '<label class="mb-field"><span>' + esc(t('Email')) + ' <small>' + esc(t('optional, for a copy of your message')) + '</small></span><input name="renter_email" type="email" autocomplete="email" inputmode="email"></label>' +
          '</div>' +
          '<p class="mb-err" role="alert" hidden></p>' +
        '</form>',
      foot: '<button type="button" class="mb-send" data-inq-send data-snd="swoosh">' + esc(t('Send message')) + '</button>' +
        '<p class="mb-fine">' + t(l.sample ? 'The ECStay team gets your name, mobile and message. See our {privacy}. Never pay before you\'ve seen the room.' : 'The Keeper gets your name, mobile and message. See our {privacy}. Never pay before you\'ve seen the room.', { privacy: '<a href="/privacy" target="_blank">' + esc(t('Privacy Notice')) + '</a>' }) + '</p>',
      focus: 'textarea[name=message]',
    });
    var root = dlg.el, f = $('form', root), e = $('.mb-err', root), btn = $('[data-inq-send]', root);
    var me = $('.mb-me', root), fields = $('.mb-fields', root), ta = f.message;
    if (ask) {
      ta.value = (ta.value + '\n' + ask).slice(0, 1000);
      Array.prototype.forEach.call(root.querySelectorAll('[data-ask]'), function (b) { if (b.getAttribute('data-ask') === ask) { b.setAttribute('aria-pressed', 'true'); b.classList.add('on'); } });
    }
    function showFields(focus) { me.hidden = true; fields.hidden = false; if (focus) f.renter_name.focus(); }
    // The questions: a tap adds one to the message (on its own line); a second tap takes it out again.
    $('.mb-asks', root).addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-ask]'); if (!b) return;
      var q = b.getAttribute('data-ask'), lines = ta.value.split('\n').filter(function (x) { return x.trim(); });
      var at = lines.indexOf(q);
      if (at < 0) lines.push(q); else lines.splice(at, 1);
      ta.value = lines.join('\n').slice(0, 1000);
      b.setAttribute('aria-pressed', String(at < 0)); b.classList.toggle('on', at < 0);
    });
    $('[data-iq-edit]', root).addEventListener('click', function () { showFields(true); });
    // Signed in: the name, number and email from their details, so nothing is typed twice. With a name and a number
    // known, the three boxes fold into one line ("Sending as Maria Santos · 0917 123 4567"); Change opens them.
    if (ECS.user) ECS.profile().then(function (p) {
      if (!p || !document.body.contains(f)) return;
      if (!f.renter_name.value && p.full_name) f.renter_name.value = p.full_name;
      if (!f.renter_mobile.value && p.mobile) f.renter_mobile.value = ECS.showMobile(p.mobile);
      if (!f.renter_email.value && (p.email || ECS.user.email)) f.renter_email.value = p.email || ECS.user.email;
      if (p.full_name && ECS.mobile(p.mobile)) {
        $('.mb-av', me).textContent = initial(p.full_name);
        $('b', me).textContent = p.full_name + ' · ' + ECS.showMobile(p.mobile);
        me.hidden = false; fields.hidden = true;
      }
    }).catch(function () {});
    function send() {
      var name = f.renter_name.value.trim(), mob = ECS.mobile(f.renter_mobile.value), mail = f.renter_email.value.trim();
      var checks = [[f.renter_name.closest('.mb-field'), name.length >= 2, t('Please enter your name.')],
        [f.renter_mobile.closest('.mb-field'), !!mob, t('Please enter a mobile number like 0917 123 4567.')],
        [f.renter_email.closest('.mb-field'), !mail || !!ECS.email(mail), t('Please enter a valid email address, or leave it empty.')]];
      if (checks.some(function (c) { return !c[1]; })) showFields(false);
      if (markFields(checks)) return;
      var stop = $('.fx-stop', root); if (stop) stop.remove();
      if (ECS.on('safeMessages') && Flows.rude(f.message.value)) {
        $('.mb-msg textarea', root).insertAdjacentHTML('afterend', Flows.rudeNote(!l.sample && Flows.cheaper(l).length)); ta.focus();
        var cheap = $('[data-fx-cheaper]', root); if (cheap) cheap.addEventListener('click', function () { dlg.close(); setTimeout(function () { Flows.showCheaper(l); }, 240); });
        return;
      }
      err(e, ''); busy(btn, true, t('Sending'));
      var body = f.message.value.trim().slice(0, 1000), moveIn = (f.querySelector('[name=move_in]:checked') || {}).value || null;
      ECS.sendInquiry({
        listing_ref: l.id, listing_id: l.dbId || null, listing_name: l.name,
        renter_name: name, renter_mobile: mob, renter_email: ECS.email(mail) || null,
        move_in: moveIn, message: body,
      }).then(function () {
        if (ECS.user) ECS.profile().then(function (p) {
          p = p || {};
          if (p.full_name && p.mobile) return;
          return ECS.saveProfile({ full_name: p.full_name || name.slice(0, 80), mobile: p.mobile || mob, joined_as: p.joined_as || 'renter' }).then(function () { if (ECS.user && !ECS.user.name) { ECS.user.name = p.full_name || name; document.dispatchEvent(new CustomEvent('ecs:auth')); } });
        }).catch(function () {});
        // Sent: a check, what happens next, and their message as the sent bubble with who has it. Then the way to the
        // conversation (signed in) and Done.
        $('.dlg-body', root).innerHTML = '<div class="mb-sent"><span class="mb-ok" aria-hidden="true">' + H.duo('check-circle') + '</span>' +
          '<h3>' + esc(t('Message sent')) + '</h3><p>' + esc(l.sample ? t('The ECStay team will reply here in Messages, or by text.') : t('The Keeper can reply here in Messages, or by text or call.')) + (ECS.on('replyEmail') && ECS.user ? ' ' + esc(t('We email you when they answer.')) : '') + '</p>' +
          '<div class="mb-bub"><p>' + esc(body || t('(no message)')) + '</p>' +
            '<span>' + esc(l.sample ? t('Sent to the ECStay team') : keeper ? t('Sent to {name}', { name: keeper }) : t('Sent to the Keeper')) + '</span></div>' +
          '<p class="mb-fine">' + esc(t('Stay safe: see the room in person before paying anything, and get a receipt.')) + '</p></div>';
        $('.dlg-foot', root).innerHTML = (ECS.user ? '<a class="mb-send" href="/messages" data-link data-close>' + esc(t('See the conversation')) + '</a>' : '') +
          '<button type="button" class="mb-line" data-close>' + esc(t('Done')) + '</button>';
        if (window.Motion) Motion.sound('chime');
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
    var qs = new URLSearchParams(location.search), topic = qs.get('topic') || 'question';
    var about = qs.get('room') && H.byId(qs.get('room')), aboutText = about ? t('About this listing: {name}', { name: about.name }) + '\n' + HAVN_CONFIG.siteUrl + '/room/' + about.id + '\n\n' : '';
    el.innerHTML = '<form class="contact-form" novalidate>' +
      '<label class="field"><span>' + esc(t('Your name')) + '</span><input name="name" autocomplete="name" maxlength="80"></label>' +
      '<label class="field"><span>' + esc(t('Email')) + ' <small>' + esc(t('we reply here')) + '</small></span><input name="email" type="email" autocomplete="email" inputmode="email" value="' + esc((ECS.user && ECS.user.email) || '') + '"></label>' +
      '<label class="field"><span>' + esc(t('What is it about?')) + '</span><select name="topic">' + TOPICS.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === topic ? ' selected' : '') + '>' + esc(t(o[1])) + '</option>'; }).join('') + '</select></label>' +
      '<label class="field"><span>' + esc(t('Message')) + '</span><textarea name="message" rows="6" maxlength="3000">' + esc(aboutText) + '</textarea></label>' +
      '<p class="field-err" role="alert" hidden></p>' +
      '<button type="submit" class="btn btn-primary btn-lg">' + esc(t('Send')) + '</button></form>';
    var f = $('form', el), e = $('.field-err', el);
    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var name = f.name.value.trim(), mail = ECS.email(f.email.value), msg = f.message.value.trim();
      if (markFields([[f.name.closest('.field'), name.length >= 2, t('Please enter your name.')], [f.email.closest('.field'), !!mail, t('Please enter a valid email address.')],
        [f.message.closest('.field'), msg.replace(aboutText.trim(), '').trim().length >= 5, t('Please write your message.')]])) return;
      err(e, ''); var b = $('button', f); busy(b, true, t('Sending'));
      ECS.sendContact({ name: name, email: mail, topic: f.topic.value, message: msg }).then(function () {
        el.innerHTML = '<div class="inq-done"><img src="/assets/capy/kapi.webp" width="120" height="120" alt=""><h3>' + esc(t('Thanks, we got your message')) + '</h3><p>' + esc(t('We\'ll reply to {email}.', { email: mail })) + '</p></div>';
      }).catch(function (x) { busy(b, false); err(e, x.message); });
    });
  };

  /* ================= /host/verify: the ID check behind the Verified Keeper mark =================
   * Carl (1 Dec 2026): no video call, and no business permit ("It's not our problem if they don't have it"). The
   * Keeper sends photos of one government ID (front, back, and one of themselves holding it); the team checks them
   * within 2 days and emails the answer, like a listing review. The photos go to a private folder only the team can
   * open and are deleted once the check is decided. A passed check does not run out: the mark shows on each of the
   * Keeper's places while its Verified or Premium plan runs, the places they add later too. */
  function longDay(d) { return new Date(String(d).length === 10 ? d + 'T12:00:00' : d).toLocaleDateString('en-PH', { month: 'long', day: 'numeric', year: 'numeric' }); }
  function answerBy(sent) { return new Date(new Date(sent).getTime() + ECS.CHECK_DAYS * 864e5).toLocaleDateString('en-PH', { weekday: 'long', month: 'long', day: 'numeric' }); }
  // The Keeper's places: not removed (a draft counts). The database takes an ID only from someone who has one.
  function ownPlaces(ls) { return (ls || []).filter(function (l) { return l.status !== 'removed'; }); }
  var PLACE_ORDER = { live: 0, paused: 1, review: 2, changes: 3, draft: 4 };

  /* The ID check, the Airbnb way (Carl, 10 Dec 2026: "go step 5"): a white page with the steps as plain sections, photo
   * boxes with a thin dashed line, and a plain box beside it with how renters see the mark and how the ID stays
   * private. New class names under .iv (the old .vf rules no longer match). */
  HV.verify = function (host) {
    needUser(host, function (user) {
      Promise.all([ECS.profile().catch(function () { return {}; }), ECS.myListings(), ECS.myChecks().catch(function () { return []; })]).then(function (r) {
        var p = r[0] || {}, checks = r[2] || [], last = checks[0] || null, passed = ECS.idPassed(checks), email = p.email || user.email || '';
        var ls = ownPlaces(r[1]).sort(function (a, b) { return (PLACE_ORDER[a.status] || 0) - (PLACE_ORDER[b.status] || 0); });   // live places first
        var waiting = last && last.status === 'waiting' ? last : null;
        var head = HV.crumb(t('Verified Keeper mark')) + '<h1 class="hz-h1">' + esc(t('Get the Verified Keeper mark')) + '</h1>' +
          '<p class="iv-lede">' + esc(t('Send us photos of your government ID. We check them within 2 days and email you.')) + '</p>';
        var state = function (cls, icon, title, text, btn) {
          return '<div class="iv-state' + (cls ? ' ' + cls : '') + '">' + H.duo(icon) + '<div><b>' + esc(title) + '</b>' + (text ? '<p>' + esc(text) + '</p>' : '') + (btn || '') + '</div></div>';
        };
        var paint = function (inner) { host.innerHTML = HV.demoBar() + '<div class="hz hz-page iv"><div class="hz-in">' + head + inner + '</div></div>'; };

        if (passed) {
          // Checked: where the mark shows now, and where it would with the plan
          var shows = ls.filter(function (l) { return ECS.markOn(l, true); });
          paint(state('is-ok', 'check-circle', t('Your ID is checked'), t('Checked on {date}. You do not need to send it again.', { date: longDay(passed.decided_at) }),
              shows.length ? '' : '<a class="hz-btn hz-btn-main" href="/host/plans" data-link>' + esc(t('See plans')) + '</a>') +
            (ls.length ? '<section class="iv-sec"><h2>' + esc(t('Your places')) + '</h2><ul class="hz-list iv-done">' + ls.map(function (l) {
              var on = ECS.markOn(l, true);
              return '<li class="hz-row' + (on ? ' is-on' : '') + '"><span class="hz-ic" aria-hidden="true">' + H.duo(on ? 'seal-check' : 'buildings') + '</span><span class="hz-row-b"><b>' + esc(l.name || t('Untitled listing')) + '</b>' +
                '<small>' + esc(on ? t('The Verified Keeper mark shows on this listing.') : t('The mark shows once this place is on the Verified or Premium plan.')) + '</small></span></li>';
            }).join('') + '</ul></section>' : ''));
          return;
        }
        if (waiting) {
          paint(state('is-wait', 'clock', t('We have your ID'), t('Sent on {date}. We will answer by {day}, by email to {email}.', { date: longDay(waiting.sent_at), day: answerBy(waiting.sent_at), email: email || t('your email') })));
          return;
        }
        if (!ls.length) {
          paint(state('', 'buildings', t('Add your place first'), t('The mark shows on your places on ECStay. Add your place, then come back here.'),
            '<a class="hz-btn hz-btn-main" href="/host/new" data-link>' + esc(t('Add your place')) + '</a>'));
          return;
        }
        var failed = last && last.status === 'failed';

        var n = 0;
        var drop = function (kind, label, hint, optional) {
          var id = 'iv-' + (++n);
          return '<div class="iv-file" data-key="' + esc(kind) + '">' +
            '<p class="iv-label" id="' + id + '"><b>' + esc(label) + '</b>' + (optional ? ' <span>' + esc(t('if it has one')) + '</span>' : '') + '<small>' + esc(hint) + '</small></p>' +
            '<label class="iv-drop"><input type="file" class="vh" accept="image/*,application/pdf" aria-labelledby="' + id + '">' +
              '<span class="iv-pick">' + H.duo('camera') + '<b>' + esc(t('Choose a photo')) + '</b><small>' + esc(t('or take one now')) + '</small></span>' +
              '<span class="iv-got" hidden><span class="iv-thumb"></span><span class="iv-name"></span><small>' + esc(t('Change')) + '</small></span></label></div>';
        };
        var fact = function (icon, text) { return '<li>' + H.duo(icon) + '<span>' + esc(text) + '</span></li>'; };
        var aside = '<aside class="iv-aside">' +
          '<section class="iv-box"><h2>' + esc(t('How renters see it')) + '</h2><p class="iv-place"><b>' + esc(ls[0].name || t('Your place')) + '</b><span class="hz-seal">' + H.duo('seal-check') + '</span></p>' +
            '<p class="iv-line">' + H.duo('identification-card') + '<span><b>' + esc(t('Verified Keeper')) + '</b> ' + esc(t('On {date} ECStay checked the Keeper\'s government ID.', { date: longDay(new Date()) })) + '</span></p></section>' +
          '<section class="iv-box"><h2>' + esc(t('Your ID stays private')) + '</h2><ul class="iv-facts">' +
            fact('lock-key', t('Only the ECStay team can open your photos')) + fact('timer', t('We delete them once we answer, within 2 days')) +
            fact('eye', t('Renters see only the mark and the date we checked it')) + '</ul></section></aside>';
        paint('<div class="iv-grid"><div class="iv-main">' + (failed ? state('is-bad', 'warning-circle', t('Your last check did not pass'), last.reason || '', '<p class="iv-again">' + esc(t('Send your ID again below.')) + '</p>') : '') +
          '<form class="iv-form" novalidate>' +
            '<section class="iv-sec"><h2>' + esc(t('Your ID')) + '</h2>' +
              '<label class="iv-field"><span><b>' + esc(t('Type of ID')) + '</b><small>' + esc(t('One government ID with your photo, not expired')) + '</small></span><span class="iv-select"><select name="id_type" required><option value="">' + esc(t('Choose one')) + '</option>' +
                ECS.ID_TYPES.map(function (o) { return '<option value="' + o[0] + '">' + esc(t(o[1])) + '</option>'; }).join('') + '</select>' + H.icon('chev-down') + '</span></label>' +
              '<div class="iv-two">' + drop('id_front', t('Front of the ID'), t('All four corners in the photo, the words easy to read')) +
                drop('id_back', t('Back of the ID'), t('Skip this for a passport'), true) + '</div>' +
              drop('selfie', t('You, holding the ID'), t('Hold it next to your face. We match your face to the photo on the ID.')) +
            '</section>' +
            '<section class="iv-sec"><h2>' + esc(t('Anything we should know?')) + '</h2>' +
              '<label class="iv-field"><span><b>' + esc(t('Note')) + '</b> ' + esc(t('optional')) + '<small>' + esc(t('For example, if the name on your ID is not the name on your account.')) + '</small></span><textarea name="note" rows="3" maxlength="500"></textarea></label>' +
            '</section>' +
            '<label class="iv-consent"><input type="checkbox" name="consent"><span>' + t('I agree that ECStay looks at these photos to check my ID. Only the ECStay team can open them, and they are deleted once the team answers. ECStay keeps only the result: the type of ID and its last 4 characters. {link}', { link: '<a href="/privacy#papers" data-link>' + esc(t('Privacy notice')) + '</a>' }) + '</span></label>' +
            '<p class="iv-err" role="alert" hidden></p>' +
            '<button type="submit" class="hz-btn hz-btn-main hz-btn-lg">' + esc(t('Send for checking')) + '</button>' +
            '<p class="hz-mute">' + esc(t('We answer within 2 days, by email to {email}.', { email: email || t('your email') })) + '</p>' +
          '</form></div>' + aside + '</div>');

        var f = $('form', host), e = $('.iv-err', f), chosen = {};
        // A chosen file shows in its box: a small picture of a photo, the name of a PDF.
        f.addEventListener('change', function (ev) {
          var input = ev.target; if (input.type !== 'file') return;
          var box = input.closest('.iv-file'), key = box.getAttribute('data-key'), file = input.files && input.files[0];
          if (!file) return;
          if (!/^image\//.test(file.type) && file.type !== 'application/pdf') { markFields([[box, false, t('Please choose a photo or a PDF.')]]); input.value = ''; return; }
          if (file.type === 'application/pdf' && file.size > ECS.PAPER_MAX) { markFields([[box, false, t('That file is too big. Use a photo, or a PDF under 10 MB.')]]); input.value = ''; return; }
          chosen[key] = file; markFields([[box, true, '']]);
          var got = $('.iv-got', box), thumb = $('.iv-thumb', box);
          if (thumb.dataset.url) URL.revokeObjectURL(thumb.dataset.url);
          if (/^image\//.test(file.type)) { thumb.dataset.url = URL.createObjectURL(file); thumb.innerHTML = '<img src="' + thumb.dataset.url + '" alt="">'; }
          else { delete thumb.dataset.url; thumb.innerHTML = H.icon('external'); }
          $('.iv-name', box).textContent = file.name || t('Photo');
          $('.iv-pick', box).hidden = true; got.hidden = false; box.classList.add('has-file');
        });
        f.addEventListener('submit', function (ev) {
          ev.preventDefault();
          var box = function (k) { return $('[data-key="' + k + '"]', f); };
          var marks = [[f.id_type.closest('.iv-field'), !!f.id_type.value, t('Choose the type of ID.')],
            [box('id_front'), !!chosen.id_front, t('Add a photo of the front of your ID.')],
            [box('selfie'), !!chosen.selfie, t('Add a photo of you holding the ID.')]];
          if (markFields(marks)) { err(e, ''); return; }
          var consent = $('.iv-consent', f); consent.classList.toggle('is-bad', !f.consent.checked);
          if (!f.consent.checked) { err(e, t('Please tick the box to agree, so we can look at your photos.')); f.consent.focus(); return; }
          err(e, '');
          var files = [{ kind: 'id_front', file: chosen.id_front }].concat(chosen.id_back ? [{ kind: 'id_back', file: chosen.id_back }] : [])
            .concat([{ kind: 'selfie', file: chosen.selfie }]);
          var b = $('button[type=submit]', f); busy(b, true, t('Sending your photos'));
          ECS.sendCheck({ idType: f.id_type.value, note: f.note.value.trim(), files: files }).then(function () {
            $$('.iv-thumb', f).forEach(function (x) { if (x.dataset.url) URL.revokeObjectURL(x.dataset.url); });
            paint('<div class="iv-sent">' + H.duo('check-circle') + '<h2>' + esc(t('We got your ID')) + '</h2>' +
              '<p>' + esc(t('We will check them and email you by {day}, at {email}. Only our team can open them, and we delete them once we answer.', { day: answerBy(new Date()), email: email || t('your email') })) + '</p>' +
              '<a class="hz-btn hz-btn-main" href="/host?tab=account" data-link>' + esc(t('Back to Keeper home')) + '</a></div>');
            window.scrollTo(0, 0);
          }).catch(function (x) { busy(b, false); err(e, x.message || t('Something went wrong. Please try again.')); });
        });
      }).catch(function (x) { host.innerHTML = HV.demoBar() + '<div class="host-wrap"><p class="host-error">' + esc(x.message) + '</p></div>'; });
    });
  };

  /* ================= /host/plans: what the paid plans cost. Opened from Account and from the Messages hints, never
   * as a step of signing up: a new Keeper goes from their details straight to the listing. ================= */
  var PLAN_PRICES = { basic: { 3: 1350, 6: 2400, 12: 4200 }, verified: { 3: 2160, 6: 3840, 12: 6720 }, premium: { 3: 3240, 6: 5760, 12: 10080 } };
  var PLAN_CARDS = [
    { id: 'basic', name: 'Basic', line: 'Answer every renter who writes.',
      points: ['Unlimited answers to renters', '10 photos for your place, and room to list 2 places', 'Call and Text buttons on your listing: signed-in renters can see your number', 'Shown above free listings'] },
    { id: 'verified', name: 'Verified', line: 'Show renters we checked who you are.',
      points: ['Everything in Basic', 'The Verified Keeper mark, after an ID check', '15 photos for your place, and room to list 3 places', 'Shown above Basic listings', 'Views and saves for each room'] },
    { id: 'premium', name: 'Premium', line: 'Be the first place renters see.',
      points: ['Everything in Verified', 'Featured rooms: on top of every search, with a brass pin on the map', '20 photos for your place, and room to list 5 places', 'Featured in ECStay ads and Facebook posts', 'An ECStay visit every 3 months'] },
  ];
  HV.plans = function (host) {
    needUser(host, function (user) {
      Promise.all([ECS.profile().catch(function () { return {}; }), ECS.myListings().catch(function () { return []; }), ECS.myChecks().catch(function () { return []; })]).then(function (r) {
        var p = r[0] || {}, ls = r[1] || [], idOk = !!ECS.idPassed(r[2]), term = 6;
        var crumb = function (here, mid) {
          return '<nav class="hz-crumb" aria-label="' + esc(t('Where you are')) + '"><a href="/host?tab=account" data-link>' + esc(t('Account')) + '</a>' + H.icon('chev-right') +
            (mid ? '<a href="/host/plans" data-link>' + esc(t('Plans')) + '</a>' + H.icon('chev-right') : '') + '<span aria-current="page">' + esc(here) + '</span></nav>';
        };
        /* The order: what was chosen, for which place, what it costs, and one button to pay. With PayMongo connected
         * (HAVN_CONFIG.payments) the button goes to its checkout page; until then the order reaches the team. */
        function order(c, months) {
          var PAY = !!(window.HAVN_CONFIG && HAVN_CONFIG.payments), total = PLAN_PRICES[c.id][months], name = t(c.name);
          var places = ls.filter(function (l) { return l.status !== 'draft'; }).sort(function (a, b) { return (a.status === 'live' ? 0 : 1) - (b.status === 'live' ? 0 : 1); }), until = new Date(); until.setMonth(until.getMonth() + months);
          var row = function (k, v, cls) { return '<div' + (cls ? ' class="' + cls + '"' : '') + '><dt>' + esc(t(k)) + '</dt><dd>' + v + '</dd></div>'; };
          host.innerHTML = HV.demoBar() +
            '<div class="hz hz-page ox"><div class="hz-in">' + crumb(t('Your order'), true) +
              '<h1 class="hz-h1">' + esc(t('Your order')) + '</h1>' +
              '<dl class="ox-sum">' +
                row('Plan', '<b>' + esc(name) + '</b><span>' + esc(t(c.line)) + '</span><ul>' + c.points.map(function (x) { return '<li>' + H.duo('check') + '<span>' + esc(t(x)) + '</span></li>'; }).join('') + '</ul>') +
                row('For', places.length > 1 ? '<span class="iv-select"><select name="co_listing" aria-label="' + esc(t('For')) + '">' + places.map(function (l) { return '<option value="' + esc(l.id) + '">' + esc(l.name || t('Untitled listing')) + '</option>'; }).join('') + '</select>' + H.icon('chev-down') + '</span>'
                  : esc(places[0] ? places[0].name || t('Untitled listing') : t('Your first listing, once it is live'))) +
                row('Term', esc(t('{n} months, until {date}', { n: months, date: until.toLocaleDateString('en-PH', { month: 'long', day: 'numeric', year: 'numeric' }) }))) +
                row('Total', '<b>' + H.peso(total) + '</b><span>' + esc(t('paid once, {amt} a month', { amt: H.peso(total / months) })) + '</span>', 'ox-total') +
              '</dl>' +
              (PAY ? '' : '<p class="ox-note">' + H.duo('info') + '<span>' + esc(t('Online payment is being connected. Place your order and we will text and email you the payment link.')) + '</span></p>') +
              '<p class="iv-err" role="alert" hidden></p>' +
              '<button type="button" class="hz-btn hz-btn-main hz-btn-lg" data-pay>' + esc(PAY ? t('Pay {amt}', { amt: H.peso(total) }) : t('Place order: {amt}', { amt: H.peso(total) })) + '</button>' +
              '<p class="hz-mute">' + esc(t('Paid once by GCash or Maya. Nothing renews by itself: when the term ends, your listing goes back to the Free plan and stays on ECStay.')) + '</p>' +
            '</div></div>';
          $('[data-pay]', host).addEventListener('click', function () {
            var b = this, sel = $('[name=co_listing]', host), l = places.filter(function (x) { return !sel || x.id === sel.value; })[0];
            busy(b, true, t('Please wait'));
            ECS.startCheckout({ plan: c.name, term: months, total: total, listing_id: l && l.id, listing_name: l && l.name, name: p.full_name || user.name, email: user.email, mobile: ECS.mobile(p.mobile || user.phone) })
              .then(function (res) {
                if (res && res.url) { location.href = res.url; return; }
                // Verified and Premium carry the mark: the ID check can start now, while the payment is on its way.
                var mark = (c.id === 'verified' || c.id === 'premium') && !idOk;
                $('.ox .hz-in', host).innerHTML = '<div class="iv-sent ox-done">' + H.duo('check-circle') + '<h1>' + esc(t('Order received')) + '</h1>' +
                  '<p>' + esc(t('We will text and email you the payment link for {amt}. Your {plan} plan starts when it is paid.', { amt: H.peso(total), plan: name })) + '</p>' +
                  (mark ? '<p>' + esc(t('Next, send us your ID, so the Verified Keeper mark can show. We check it within 2 days.')) + '</p>' +
                    '<div class="ox-btns"><a class="hz-btn hz-btn-main" href="/host/verify" data-link>' + esc(t('Send your ID')) + '</a><a class="hz-btn" href="/host" data-link>' + esc(t('Back to Keeper home')) + '</a></div>'
                    : '<a class="hz-btn hz-btn-main" href="/host" data-link>' + esc(t('Back to Keeper home')) + '</a>') + '</div>';
                window.scrollTo(0, 0);
              }).catch(function (x) { busy(b, false); err($('.ox .iv-err', host), x.message || t('Something went wrong. Please try again.')); });
          });
          window.scrollTo(0, 0);
        }
        var paidNow = ls.filter(function (l) { return ECS.planOn(l); }), mine = {};
        paidNow.forEach(function (l) { if (!mine[l.plan]) mine[l.plan] = l; });
        var want = new URLSearchParams(location.search), pick = PLAN_CARDS.filter(function (c) { return c.id === want.get('plan'); })[0];
        if (pick) { order(pick, [3, 6, 12].indexOf(+want.get('term')) >= 0 ? +want.get('term') : 6); return; }
        var Y = H.icon('check') + '<span class="x-sr">' + esc(t('Yes')) + '</span>', N = '<span aria-hidden="true">–</span><span class="x-sr">' + esc(t('No')) + '</span>';
        var PLAN_COLS = ['Free', 'Basic', 'Verified', 'Premium'];
        var row = function (label, cells) { return '<tr><th scope="row">' + esc(t(label)) + '</th>' + cells.map(function (c, i) { return '<td data-plan="' + esc(t(PLAN_COLS[i])) + '"' + (c === true ? ' class="y"' : c === false ? ' class="n"' : '') + '>' + (c === true ? Y : c === false ? N : esc(t(c))) + '</td>'; }).join('') + '</tr>'; };
        var group = function (label) { return '<tr class="pz-group"><th colspan="5" scope="colgroup">' + esc(t(label)) + '</th></tr>'; };
        var head = function (cols) { return '<thead><tr>' + cols.map(function (c) { return '<th scope="col">' + esc(t(c)) + '</th>'; }).join('') + '</tr></thead>'; };
        var until = function (l) { return new Date(l.plan_until + 'T12:00:00').toLocaleDateString('en-PH', { month: 'long', day: 'numeric', year: 'numeric' }); };
        // One plan, one card: what it is, what it costs, one button, then what it adds. The plan a place is on is marked.
        var plan = function (c) {
          var on = mine[c.id];
          return '<li class="pz-card pz-' + c.id + (on ? ' is-mine' : '') + '">' +
            '<div class="pz-top">' + H.duo({ basic: 'chat-circle-dots', verified: 'seal-check', premium: 'crown-simple' }[c.id] || 'star') + '<h3>' + esc(t(c.name)) + '</h3>' +
              (on ? '<span class="pz-mine">' + esc(t('Your plan')) + '</span>' : '') + '</div>' +
            '<p class="pz-line">' + esc(t(c.line)) + '</p>' +
            '<p class="pz-price"><b data-price="' + c.id + '"></b> ' + esc(t('a month')) + '</p>' +
            '<p class="pz-total" data-total="' + c.id + '"></p>' +
            (on ? '<p class="pz-until">' + esc(t('{plan} plan until {date}', { plan: t(c.name), date: until(on) })) + '</p>' : '') +
            '<a class="hz-btn pz-get" data-get="' + c.id + '" href="/host/plans?plan=' + c.id + '&term=6" data-link>' + esc(t('Get {plan}', { plan: t(c.name) })) + '</a>' +
            '<ul class="pz-points">' + c.points.map(function (x) { return '<li>' + H.icon('check') + '<span>' + esc(t(x)) + '</span></li>'; }).join('') + '</ul>' +
          '</li>';
        };
        var faq = function (q, a) { return '<details class="pz-q"><summary>' + esc(t(q)) + H.icon('chev-down') + '</summary><p>' + esc(t(a)) + '</p></details>'; };
        var rank = function (n, title, text, planName) {
          return '<li><span class="hz-num">' + n + '</span><span class="hz-row-b"><b>' + esc(t(title)) + '</b><small>' + esc(t(text)) + '</small></span><span class="pz-tag">' + esc(t(planName)) + '</span></li>';
        };

        host.innerHTML = HV.demoBar() +
          '<div class="hz hz-page pz"><div class="hz-in">' + crumb(t('Plans')) +
            '<h1 class="hz-h1">' + esc(t('Plans for Keepers')) + '</h1>' +
            '<p class="pz-lede">' + esc(t('Listing is free and stays free. A paid plan lets you answer every renter and puts your place higher in search.')) + '</p>' +

            '<section class="pz-now" aria-labelledby="pz-now-t"><div><h2 id="pz-now-t">' + esc(t('Your plan now')) + '</h2>' +
              '<p><b>' + esc(paidNow.length ? t('{plan} plan', { plan: t(paidNow[0].plan.charAt(0).toUpperCase() + paidNow[0].plan.slice(1)) }) : t('Free plan')) + '</b> ' +
              esc(paidNow.length ? t('Until {date}. After that your listing goes back to the Free plan and stays on ECStay.', { date: until(paidNow[0]) })
                : t('One place listed and searchable, 5 photos, and answers to 5 new renters a month. No payment, no time limit.')) + '</p></div>' +
              (paidNow.length ? '' : '<p class="pz-zero"><b>' + H.peso(0) + '</b> ' + esc(t('always')) + '</p>') + '</section>' +

            '<section class="pz-sec"><div class="pz-head"><h2>' + esc(t('Paid plans')) + '</h2>' +
              '<div class="pz-term" role="group" aria-label="' + esc(t('How long')) + '">' +
                [[3, '3 months', ''], [6, '6 months', '11% less'], [12, '12 months', '22% less']].map(function (o) {
                  return '<button type="button" data-term="' + o[0] + '" aria-pressed="' + (o[0] === term) + '">' + esc(t(o[1])) + (o[2] ? ' <small>' + esc(t(o[2])) + '</small>' : '') + '</button>';
                }).join('') + '</div></div>' +
              '<ul class="pz-cards">' + PLAN_CARDS.map(plan).join('') + '</ul>' +
              '<p class="hz-mute">' + esc(t('Prices are per location, for up to 3 rooms, paid once for the whole term by GCash or Maya.')) + '</p></section>' +

            '<section class="pz-sec"><h2>' + esc(t('Where renters see you')) + '</h2>' +
            '<p class="hz-mute">' + esc(t('Search results show rooms in this order, top to bottom.')) + '</p>' +
            '<ol class="pz-rank">' +
              rank(1, 'Featured rooms', 'On top of every search, with a brass pin on the map', 'Premium') +
              rank(2, 'Verified Keepers', 'Next in line, with the Verified Keeper mark', 'Verified') +
              rank(3, 'Basic listings', 'Above every free listing', 'Basic') +
              rank(4, 'Free listings', 'Listed and searchable, after the paid plans', 'Free') +
            '</ol></section>' +

            '<section class="pz-sec"><h2>' + esc(t('Extras')) + '</h2>' +
            '<p class="hz-mute">' + esc(t('One-time add-ons, on any plan.')) + '</p>' +
            '<ul class="pz-extras">' +
              [['Photo shoot', 500, 'one time', 'We photograph up to 5 rooms and the shared areas. ₱100 for each extra room. Davao City only.'],
               ['Full-house renewal', 450, 'for 3 months', 'For when all your rooms are taken at the end of a term. Your listing stays up marked "Full" and keeps its place in search.']].map(function (x) {
                return '<li><span class="hz-row-b"><b>' + esc(t(x[0])) + '</b><small>' + esc(t(x[3])) + '</small></span><span class="pz-xprice"><b>' + H.peso(x[1]) + '</b><small>' + esc(t(x[2])) + '</small></span></li>';
              }).join('') + '</ul></section>' +

            '<section class="pz-sec"><details class="pz-compare"><summary><span>' + esc(t('Compare every feature')) + '</span>' + H.icon('chev-down') + '</summary>' +
            '<div class="pz-tbl-wrap"><table class="pz-tbl">' + head(['', 'Free', 'Basic', 'Verified', 'Premium']) + '<tbody>' +
              group('Talking to renters') +
              row('Answers to new renters', ['5 a month', 'Unlimited', 'Unlimited', 'Unlimited']) +
              row('Call and Text buttons on your listing', [false, true, true, true]) +
              group('Where your listing shows') +
              row('Place in search', ['Normal', 'Above free listings', 'Above Basic', 'Featured rooms, on top of every search']) +
              row('Verified Keeper mark', [false, false, 'After an ID check', 'After an ID check']) +
              row('Brass pin on the map', [false, false, false, true]) +
              row('Featured in ECStay ads and Facebook posts', [false, false, false, true]) +
              row('ECStay visit every 3 months', [false, false, false, 'With an "Availability checked" date on your listing']) +
              group('What your listing can hold') +
              row('Places you can list', ['1', '2', '3', '5']) +
              row('Photos for each place', ['5', '10', '15', '20']) +
              group('What you see') +
              row('How long each renter plans to stay', [true, true, true, true]) +
              row('Views and saves for each room', [false, false, true, true]) +
            '</tbody></table></div></details></section>' +

            '<section class="pz-sec pz-faq"><h2>' + esc(t('Questions Keepers ask')) + '</h2>' +
              faq('Is listing really free?', 'Yes. The Free plan has no payment and no time limit. Your place stays listed whether or not you ever buy a plan.') +
              faq('How does the ID check work?', 'From your Keeper home, send photos of one government ID and a photo of you holding it. We check them within 2 days and email you. Only our team can open the photos, and we delete them once we answer. You send your ID once: the mark then shows on each of your places on the Verified or Premium plan.') +
              faq('Who sees my mobile number?', 'On the Free plan, only our team. A paid plan adds Call and Text buttons to your listing, and renters who are signed in can then see the number and call or text you.') +
              faq('How do I pay?', 'Once, at the start of your term, by GCash or Maya. Choose a plan, check your order and pay. Nothing is charged automatically, and nothing renews by itself.') +
              faq('What happens when my term ends?', 'Your listing goes back to the Free plan and stays on ECStay. You can start a new term whenever you like.') +
              faq('Does one plan cover all my places?', 'A plan is bought for one place. It also raises how many places you can list: 2 with Basic, 3 with Verified, 5 with Premium. A second place is on the Free plan unless you buy a plan for it too.') +
              faq('I have more than 3 rooms. What do I pay?', 'Each room after the third adds ₱100 for every month of your term. A second location is a separate plan.') +
            '</section>' +
          '</div></div>';

        var paint = function () {
          $$('[data-term]', host).forEach(function (b) { b.setAttribute('aria-pressed', String(+b.getAttribute('data-term') === term)); });
          Object.keys(PLAN_PRICES).forEach(function (id) {
            var total = PLAN_PRICES[id][term];
            $('[data-price="' + id + '"]', host).textContent = H.peso(total / term);
            $('[data-total="' + id + '"]', host).textContent = t('{amt} for {n} months, paid once', { amt: H.peso(total), n: term });
            $('[data-get="' + id + '"]', host).setAttribute('href', '/host/plans?plan=' + id + '&term=' + term);
          });
        };
        paint();
        host.addEventListener('click', function (e) {
          var b = e.target.closest('[data-term]');
          if (b) { term = +b.getAttribute('data-term'); paint(); return; }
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

  document.addEventListener('ecs:changed', function () {
    if (/^\/host\/?$/.test(location.pathname)) HV.dashboard(document.getElementById('view-page'));
    // The ID page while they wait for the answer (never while a form is being filled in)
    else if (/^\/host\/verify\/?$/.test(location.pathname) && document.querySelector('.iv-state.is-wait, .iv-sent')) HV.verify(document.getElementById('view-page'));
  });
})();
