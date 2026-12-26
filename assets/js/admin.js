/* ECStay — admin workspace (private address, admins only, real accounts), Carl's Room Desk design (24 Dec 2026):
 *   Room desk (today)    every place sent to us, live or sent back, one at a time: its photos and the next thing to do
 *   Overview (pulse)     what waits for the team, the last 30 days of visits, searches and inquiries, how live rooms do
 *   Featured rooms       a lineup to try out in this browser; the site itself features every room on Premium
 *   Listing reviews, ID checks   one card at a time: approve, or send back with a note
 *   Inquiries (leads)    every renter message on a board: New → Contacted → Viewing set → Moved in → Closed
 *   Listings             every listing with its Keeper, status and plan; the rating comments, each with Hide / Show again
 *   People               everyone who signed up: Keepers (with listing counts) and renters (with messages sent)
 *   Messages             two inboxes, the contact page's and the Keepers' (plan orders, the pop-up); reply by email, mark done
 *   Insights             visits, searches, most opened listings, and the Clarity summary
 * Data comes from accounts.js (ECS.adminData, ECS.setLead, ECS.setContact, ECS.review). */
(function () {
  var AV = (window.AdminView = {});
  var STAGES = [['new', 'New'], ['contacted', 'Contacted'], ['viewing', 'Viewing set'], ['moved_in', 'Moved in'], ['closed', 'Closed']];
  var LSTATUS = { draft: 'Draft', review: 'In review', changes: 'Needs changes', live: 'Live', paused: 'Paused', removed: 'Removed' };
  // The Keeper's answers to the concept-round questions (4 Dec), in the words the listing form uses
  var BILL = { included: 'Included in rent', meter: 'Own meter', shared: 'Shared, split by tenants' };
  var WIFI = { included: 'Included in rent', extra: 'Extra charge', none: 'No Wi-Fi' };
  var OVERNIGHT = { no: 'Not allowed', family: 'Family only', yes: 'Allowed' };
  var ONSITE = { keeper: 'The Keeper lives here', caretaker: 'A caretaker lives here', no: 'No one lives in the house' };
  var FLOOD = { no: 'No', street: 'Yes, the street only', inside: 'Yes, water came inside' };
  var PART = { room: 'Room', bed: 'Bed', cr: 'CR', kitchen: 'Kitchen', common: 'Common area', outside: 'Outside and gate', street: 'Street' };
  function esc(s) { return H.esc(s); }
  function day(d) { return d ? new Date(d).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' }) : ''; }
  function tab() { var x = new URLSearchParams(location.search).get('tab'); return /^(today|pulse|featured|review|checks|leads|listings|people|messages|insights)$/.test(x) ? x : 'today'; }

  // The data is kept between visits to this page, so going from tab to tab (or back to Admin) shows at once; it is then
  // read again quietly and the page repaints only if something changed.
  var data = null;
  // The desk's own look, fetched the first time the admin opens; the page is drawn once it is there.
  var looks = null;
  function look() {
    return looks || (looks = new Promise(function (ok) {
      var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/assets/css/admin.css';
      l.onload = ok; l.onerror = function () { looks = null; ok(); };
      document.head.appendChild(l);
    }));
  }
  AV.render = function (host) {
    look();
    if (data && !(ECS.user && ECS.user.role === 'admin')) data = null;   // never show kept data to anyone who is not an admin
    if (data) paint(host, data);
    else host.innerHTML = '<div class="adm"><div class="host-loading"><span class="spin"></span></div></div>';
    ECS.session().then(function (s) {
      if (!s) { data = null; App.go('/signin?next=' + encodeURIComponent(location.pathname + location.search)); return; }
      return ECS.profile().then(function (p) {
        if (!p || p.role !== 'admin') { data = null; App.go('/host'); return; }
        return reload(host);
      });
    }).catch(function (x) { if (!data) host.innerHTML = '<div class="adm"><p class="host-error">' + esc(x.message) + '</p></div>'; });
  };
  var rev = 0;   // goes up with every change made here; a read that started before a change is thrown away and done again
  function reload(host) {
    var at = rev;
    return Promise.all([ECS.adminData(), ECS.adminInsights().catch(function () { return null; }), look()]).then(function (r) {
      var d = r[0]; d.insights = r[1] || { site: [], listings: [] };
      if (at !== rev) return reload(host);
      var same = data && JSON.stringify(d) === JSON.stringify(data);
      data = d;
      // Not while a note is being typed or a card is being dragged: the fresh data shows on the next paint.
      var busy = host.querySelector('.lead.dragging') || (document.activeElement && host.contains(document.activeElement) && /^(TEXTAREA|SELECT|INPUT)$/.test(document.activeElement.tagName));
      if (!same && !busy && host.querySelector('.adm')) paint(host, d);
    });
  }

  function since(d) {
    var h = Math.max(0, (Date.now() - new Date(d).getTime()) / 36e5);
    return h < 1 ? t('under 1 hour') : h < 24 ? t('{n} hr', { n: Math.round(h) }) : h < 48 ? t('1 day') : t('{n} days', { n: Math.floor(h / 24) });
  }
  function hoursSince(d) { return (Date.now() - new Date(d).getTime()) / 36e5; }

  /* ---- The desk (Carl's own Room Desk, 24 Dec 2026, ECStay-Room-Desk.html). desk() runs after every paint: it puts the
   * four links, the page finder (Ctrl K), the support inbox and the menu in the header, then hands over to the page that is
   * open. Room desk, Overview, Featured rooms and Messages are drawn here; the other pages come from paint(). ---- */
  function tl() { return !!(window.HAVN_I18N && HAVN_I18N.get() === 'tl'); }
  function tr(en, fil) { return tl() ? fil : en; }
  function still() { return matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function enter(el, from, ms) { if (el && !still()) el.animate([from, { opacity: 1, transform: 'none' }], { duration: ms, easing: 'ease-out' }); }
  function stroke(p, size) { return '<svg viewBox="0 0 24 24" width="' + (size || 18) + '" height="' + (size || 18) + '" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" aria-hidden="true"><path d="' + p + '"/></svg>'; }
  // Drawn here, not taken from the page's icon sheet: the "page not found" shell, which serves this address, carries an older one.
  var STAR = '<svg class="i" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M12 2l3 6.4 7 1-5 5 1.2 7L12 18l-6.2 3.4 1.2-7-5-5 7-1Z"/></svg>';
  var ARROW = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
  function goTo(id, inner, cls, more) { return '<a data-adm-go data-link class="' + (cls || '') + '" href="' + esc(location.pathname) + '?tab=' + id + '"' + (more || '') + '>' + inner + '</a>'; }
  function src(p) { return p && (p.url || p); }
  function pic(l, i, lazy) { var s = src((l.photos || [])[i]); return s ? '<img src="' + esc(s) + '" alt=""' + (lazy ? ' loading="lazy"' : '') + '>' : '<span class="s-none">' + H.icon('home') + '</span>'; }
  function named(l) { return l.name || t('Untitled listing'); }
  function sentAt(l) { return l.submitted_at || l.updated_at; }
  function pesos(l, per) { var n = ECS.priceFrom(l); return n ? H.peso(n) + (per || '') : tr('No price yet', 'Wala pang presyo'); }
  function dayKey(ms) { return new Date(ms + 288e5).toISOString().slice(0, 10); }   // the day in Davao

  var deskNow = null;   // what the keyboard shortcuts act on: the page on screen now
  document.addEventListener('keydown', function (e) {
    var k = deskNow; if (!k || !k.root.isConnected) return;
    var open = document.querySelector('dialog[open],.dlg');
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { if (!open) { e.preventDefault(); k.find(); } return; }
    if (e.key === 'Escape' && k.root.classList.contains('opened')) { k.menu(false); return; }
    if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && k.step && !open && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey &&
        !k.root.classList.contains('opened') && !(e.target.closest && e.target.closest('input,textarea,select'))) { e.preventDefault(); k.step(e.key === 'ArrowRight' ? 1 : -1); }
  });

  function desk(host, d, nav, cur) {
    var root = host.querySelector('.adm'), head = root.querySelector('.adm-head'), body = root.querySelector('.adm-body'), aside = root.querySelector('.adm-nav');
    var links = Array.from(aside.querySelectorAll('.adm-tabs a'));
    root.dataset.section = cur;
    var here = deskNow = { root: root };

    // The menu: a drawer on the right
    [[0, tr('Workspace', 'Trabaho')], [3, tr('Operations', 'Operasyon')], [7, tr('Community', 'Mga tao')]].forEach(function (x) { links[x[0]].insertAdjacentHTML('beforebegin', '<small>' + esc(x[1]) + '</small>'); });
    aside.insertAdjacentHTML('afterend', '<button type="button" class="m-scrim" tabindex="-1" aria-label="' + esc(tr('Close menu', 'Isara ang menu')) + '"></button>');
    here.menu = function (on) {
      root.classList.toggle('opened', on);
      var m = document.querySelector('.site-header .m-menu'); if (m) m.setAttribute('aria-expanded', on);
      var to = on ? aside.querySelector('[aria-current]') : m; if (to) to.focus({ preventScroll: true });
    };
    root.querySelector('.m-scrim').onclick = function () { here.menu(false); };

    // The page finder
    here.find = function () {
      var label = tr('Find an admin page', 'Maghanap ng pahina'), dlg = document.createElement('dialog'), pos = 0;
      dlg.className = 'desk-palette'; dlg.setAttribute('aria-label', label);
      dlg.innerHTML = '<div>' + H.icon('search') + '<input autofocus type="search" aria-label="' + esc(label) + '" placeholder="' + esc(label) + '"><button type="button" aria-label="' + esc(t('Close')) + '">&times;</button></div><section></section>';
      document.body.append(dlg);
      var input = dlg.querySelector('input'), box = dlg.querySelector('section');
      function mark() { Array.from(box.children).forEach(function (b, i) { b.classList.toggle('chosen', i === pos); }); }
      function draw() {
        pos = 0; box.innerHTML = '';
        nav.forEach(function (x, i) {
          if (x[2].toLowerCase().indexOf(input.value.trim().toLowerCase()) < 0) return;
          var b = document.createElement('button'); b.type = 'button';
          b.innerHTML = (x[0] === 'featured' ? STAR : H.icon(x[1])) + esc(x[2]);
          b.onclick = function () { dlg.close(); links[i].click(); };
          box.append(b);
        });
        if (!box.children.length) box.textContent = tr('No matching pages', 'Walang tugmang pahina');
        mark();
      }
      input.oninput = draw;
      input.onkeydown = function (e) {
        if (e.key === 'Escape') { e.preventDefault(); dlg.close(); return; }   // one Esc closes it, even with words typed
        var n = box.children.length; if (!n) return;
        if (e.key === 'Enter') box.children[pos].click();
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); pos = (pos + n + (e.key === 'ArrowDown' ? 1 : -1)) % n; mark(); }
      };
      dlg.querySelector('button').onclick = function () { dlg.close(); };
      dlg.onclose = function () { dlg.remove(); }; draw(); dlg.showModal();
    };

    // app.js draws the header again when the sign-in or the rooms arrive, and calls this so the desk's own parts stay.
    AV.header = function () {
      var hdr = document.querySelector('.site-header .hdr'); if (!hdr || !host.contains(root)) return;
      hdr.querySelectorAll('.s-links,.s-inbox,.desk-jump,.m-menu').forEach(function (x) { x.remove(); });
      var btn = function (cls, html, label, act) { var b = document.createElement('button'); b.type = 'button'; b.className = cls; b.innerHTML = html; if (label) b.setAttribute('aria-label', label); b.onclick = act; return b; };
      var bar = document.createElement('nav'); bar.className = 's-links'; bar.setAttribute('aria-label', tr('Main pages', 'Mga pangunahing pahina'));
      [['today', nav[0][2]], ['featured', t('Featured')], ['leads', nav[6][2]], ['pulse', nav[9][2]]].forEach(function (x) {
        var i = nav.findIndex(function (n) { return n[0] === x[0]; }), b = btn('', esc(x[1]), '', function () { links[i].click(); });
        if (x[0] === cur) b.setAttribute('aria-current', 'page');
        bar.append(b);
      });
      var open = nav[8][3];
      var menu = btn('m-menu', H.icon('grid') + '<span>' + esc(tr('Menu', 'Menu')) + '</span>', tr('Menu', 'Menu'), function () { here.menu(!root.classList.contains('opened')); });
      menu.setAttribute('aria-expanded', root.classList.contains('opened'));
      hdr.append(bar, btn('desk-jump', H.icon('search'), tr('Find an admin page', 'Maghanap ng pahina') + ' (Ctrl K)', function () { here.find(); }),
        btn('s-inbox', H.icon('message') + (open ? '<sup>' + open + '</sup>' : ''), tr('Support messages', 'Mga mensahe sa team') + (open ? ': ' + open : ''), function () { links[8].click(); }), menu);
    };
    AV.header();

    if (cur === 'today') roomDesk(body, d, here);
    else if (cur === 'pulse') overview(head, body, d, nav);
    else if (cur === 'featured') featuredRooms(body, d);
    else if (cur === 'messages') mailbox(host, head, body, d);
    else if (cur === 'leads') leadBoard(head, body);
    else if (cur === 'review' || cur === 'checks') caseStrip(body);
  }

  /* ---- Room desk: one listing at a time, big, with its photos and the one thing to do next; the rest on a shelf below. ---- */
  function roomDesk(body, d, here) {
    var ORDER = ['review', 'live', 'changes'];
    var all = d.listings.filter(function (l) { return ORDER.indexOf(l.status) >= 0; }).sort(function (a, b) { return ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || new Date(sentAt(a)) - new Date(sentAt(b)); });
    if (!all.length) {
      body.innerHTML = '<div class="s-screen s-empty"><h1>' + esc(tr('No rooms on the desk yet', 'Wala pang kwarto rito')) + '</h1><p>' + esc(tr('A listing shows here once a Keeper sends it for review.', 'Lalabas dito ang listing kapag ipinadala na ito ng Keeper para suriin.')) + '</p>' + goTo('listings', esc(tr('Manage listings', 'Ayusin ang mga listing')) + H.icon('arrow-right'), 's-cta') + '</div>';
      return;
    }
    var rooms = all, idx = 0, shot = 0, filter = 'all';
    var late = function (l) { return l.status === 'review' && hoursSince(sentAt(l)) >= 24; };
    var status = function (l) { return l.status === 'live' ? tr('Live', 'Live') : l.status === 'changes' ? tr('Changes requested', 'May pinapaayos') : late(l) ? tr('Overdue', 'Lampas sa oras') : tr('In review', 'Sinusuri'); };
    var dot = function (l) { return '<i class="s-dot ' + (late(l) ? 'urgent' : l.status) + '"></i>'; };
    body.innerHTML = '<div class="s-screen"><section class="s-stage"></section><section class="s-shelf"><div class="s-toolbar"><h2>' + esc(tr('Room desk', 'Mesa ng mga kwarto')) + '</h2><div class="s-filters"></div>' +
      '<div class="s-arrows"><button type="button" aria-label="' + esc(tr('Previous listing', 'Naunang listing')) + '">' + ARROW + '</button><button type="button" aria-label="' + esc(tr('Next listing', 'Susunod na listing')) + '">' + ARROW + '</button></div></div><div class="s-rail"></div></section></div>';
    var stage = body.querySelector('.s-stage'), rail = body.querySelector('.s-rail'), chips = body.querySelector('.s-filters'), arrows = Array.from(body.querySelectorAll('.s-arrows button'));
    [['all', tr('All rooms', 'Lahat')], ['review', tr('Review', 'Susuriin')], ['live', tr('Live', 'Live')], ['changes', tr('Sent back', 'Ibinalik')]].forEach(function (x) {
      var list = all.filter(function (l) { return x[0] === 'all' || l.status === x[0]; }); if (!list.length) return;
      var b = document.createElement('button'); b.type = 'button'; b.dataset.filter = x[0]; b.innerHTML = esc(x[1]) + ' <span>' + list.length + '</span>';
      b.onclick = function () { rooms = list; filter = x[0]; show(0); }; chips.append(b);
    });

    function setShot(n) {
      var l = rooms[idx], ps = l.photos || [], pane = stage.querySelector('.s-image');
      if (!ps.length) { pane.innerHTML = pic(l, 0); return; }
      shot = (n + ps.length) % ps.length; pane.innerHTML = pic(l, shot);
      if (!still()) pane.firstChild.animate([{ opacity: .4, transform: 'scale(1.035)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 440, easing: 'ease-out' });
      stage.querySelectorAll('.s-thumbs button').forEach(function (b, i) { b.setAttribute('aria-pressed', shot === i); });
    }
    function zoom() {
      var l = rooms[idx], n = l.photos.length, box = document.createElement('dialog');
      box.className = 's-zoom'; box.setAttribute('aria-label', named(l)); document.body.append(box);
      function draw(at) {
        box.innerHTML = pic(l, shot) + '<div><button type="button" aria-label="' + esc(tr('Previous photo', 'Naunang litrato')) + '">' + ARROW + '</button><span>' + esc(tr('Photo {a} of {b}', 'Litrato {a} sa {b}').replace('{a}', shot + 1).replace('{b}', n)) + '</span><button type="button" aria-label="' + esc(tr('Next photo', 'Susunod na litrato')) + '">' + ARROW + '</button><button type="button">' + esc(t('Close')) + '</button></div>';
        var b = box.querySelectorAll('button'); b[0].onclick = function () { step(-1, 0); }; b[1].onclick = function () { step(1, 1); }; b[2].onclick = function () { box.close(); };
        if (at != null) b[at].focus();
      }
      function step(by, at) { setShot(shot + by); draw(at); }
      box.onkeydown = function (e) { if (e.key === 'ArrowLeft') step(-1, 0); if (e.key === 'ArrowRight') step(1, 1); };
      box.onclick = function (e) { if (e.target === box) box.close(); };
      box.onclose = function () { box.remove(); }; draw(); box.showModal();
    }
    function show(n) {
      idx = (n + rooms.length) % rooms.length;
      var l = rooms[idx], k = d.profiles.filter(function (p) { return p.id === l.owner_id; })[0] || {}, ps = l.photos || [], first = (l.rooms || [])[0] || {};
      var asked = d.inquiries.filter(function (q) { return q.listing_id === l.id; }).length, go = H.icon('arrow-right');
      var main = l.status === 'review' ? goTo('review', esc(tr('Review listing', 'Suriin ang listing')) + ' ' + go, 's-cta', ' data-review-id="' + esc(l.id) + '"') :
        l.status === 'live' ? goTo('featured', esc(tr('Manage featured', 'Ayusin ang tampok')) + ' ' + go, 's-cta') : goTo('listings', esc(tr('Manage listings', 'Ayusin ang mga listing')) + ' ' + go, 's-cta');
      var second = l.status === 'live' ? goTo('leads', esc(tr('Inquiries', 'Mga tanong')), 's-secondary', ' data-room="' + esc(named(l)) + '"') : goTo('listings', esc(tr('All listings', 'Lahat ng listing')), 's-secondary');
      var info = l.status === 'review' ? t('Waiting {time}', { time: since(sentAt(l)) }) : l.status === 'live' ? (asked === 1 ? tr('1 inquiry', '1 tanong') : tr(asked + ' inquiries', asked + ' tanong')) : tr('Awaiting Keeper', 'Hinihintay ang Keeper');
      var spec = [l.area, first.type || l.place_type ? t(first.type || l.place_type) : '', l.gender ? H.genderLabel(l.gender) : ''].filter(Boolean).map(esc).join(' &nbsp;·&nbsp; ');
      stage.innerHTML = '<div class="s-visual"><div class="s-image"></div><span class="s-sample">Davao City</span><div class="s-photos"><div class="s-thumbs">' +
          (ps.length > 1 ? ps.map(function (p, i) { return '<button type="button" aria-label="' + esc(t('Photo {n}', { n: i + 1 })) + '">' + pic(l, i) + '</button>'; }).join('') : '') + '</div>' +
          (ps.length ? '<button type="button" class="s-expand" aria-label="' + esc(tr('Full screen photos', 'Buong screen')) + '">' + stroke('M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5', 19) + '</button>' : '') + '</div></div>' +
        '<div class="s-story"><div class="s-state">' + dot(l) + esc(status(l)) + '<span></span>' + esc(info) + '</div><h1>' + esc(named(l)) + '</h1><div class="s-spec">' + spec + '</div>' +
          '<div class="s-facts"><div>' + esc(tr('Monthly rent', 'Upa kada buwan')) + '<b>' + esc(pesos(l)) + '</b></div><div>Keeper<b>' + esc(k.full_name || k.email || t('(no name yet)')) + '</b></div></div><div class="s-actions">' + main + second + '</div></div>';
      enter(stage.querySelector('.s-story'), { opacity: .15, transform: 'translateY(12px)' }, 300);
      stage.querySelectorAll('.s-thumbs button').forEach(function (b, i) { b.onclick = function () { setShot(i); }; });
      var full = stage.querySelector('.s-expand'); if (full) full.onclick = zoom;
      setShot(0);
      chips.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.filter === filter); });
      var held = rail.contains(document.activeElement);
      rail.innerHTML = rooms.map(function (x, i) { return '<button type="button" aria-pressed="' + (i === idx) + '">' + pic(x, 0, true) + '<span><b>' + esc(named(x)) + '</b><small>' + dot(x) + esc(status(x)) + '</small></span></button>'; }).join('');
      Array.from(rail.children).forEach(function (b, i) { b.onclick = function () { show(i); }; });
      var now = rail.children[idx]; if (held) now.focus({ preventScroll: true });
      rail.scrollTo({ left: now.offsetLeft - (rail.clientWidth - now.offsetWidth) / 2, behavior: still() ? 'instant' : 'smooth' });
      arrows.forEach(function (b) { b.disabled = rooms.length < 2; });
    }
    here.step = function (by) { if (rooms.length > 1) show(idx + by); };
    arrows.forEach(function (b, i) { b.onclick = function () { here.step(i ? 1 : -1); }; });
    var start = null;   // a swipe on the big photo goes to the next listing; one on the small photos only scrolls them
    stage.ontouchstart = function (e) { start = e.target.closest('.s-thumbs') ? null : e.touches[0]; };
    stage.ontouchend = function (e) { var end = e.changedTouches[0]; if (!start) return; var x = end.clientX - start.clientX, y = end.clientY - start.clientY; if (Math.abs(x) > Math.max(55, Math.abs(y) * 1.5)) here.step(x < 0 ? 1 : -1); };
    show(0);
  }

  /* ---- The table on Overview and Featured rooms: how each live room did in the last 30 days ---- */
  function roomTable(d, chosen) {
    var ins = {}, from = dayKey(Date.now() - 29 * 864e5), now = today();
    ((d.insights || {}).listings || []).forEach(function (x) { ins[x.listing_id] = x; });
    var stat = function (l, k) { return Number((ins[l.id] || {})[k] || 0); };
    var rows = d.listings.filter(function (l) { return l.status === 'live'; }).sort(function (a, b) { return stat(b, 'views') - stat(a, 'views'); }).map(function (l) {
      var asked = d.inquiries.filter(function (q) { return q.listing_id === l.id && dayKey(Date.parse(q.created_at)) >= from; }).length;
      var plan = l.plan ? t(l.plan.charAt(0).toUpperCase() + l.plan.slice(1)) + (!l.plan_until || l.plan_until < now ? ' · ' + tr('Ended', 'Tapos na') : '') : t('Free');
      return '<div class="m-row"><div>' + pic(l, 0, true) + '<span><b>' + esc(named(l)) + '</b><small>' + esc([l.area, pesos(l, tr('/mo', '/buwan'))].filter(Boolean).join(' · ')) + '</small></span></div><span>' + esc(plan) + '</span>' +
        '<b data-l="' + esc(tr('Views', 'Bukas')) + '">' + stat(l, 'views') + '</b><b data-l="' + esc(tr('Saves', 'Na-save')) + '">' + stat(l, 'saves') + '</b><b data-l="' + esc(tr('Inquiries', 'Mga tanong')) + '">' + asked + '</b>' +
        (chosen ? '<button type="button" data-add="' + esc(l.id) + '" aria-pressed="' + (chosen.indexOf(l.id) >= 0) + '">' + esc(chosen.indexOf(l.id) >= 0 ? tr('Remove', 'Alisin') : tr('+ Add', '+ Idagdag')) + '</button>' : goTo('leads', esc(tr('Inquiries', 'Mga tanong')) + ' ' + ARROW, 'm-link', ' data-room="' + esc(named(l)) + '"')) + '</div>';
    }).join('');
    return '<section class="m-panel m-table"><div class="m-top"><h2>' + esc(chosen ? tr('Choose live listings', 'Pumili ng live na listing') : tr('Live room performance', 'Takbo ng mga live na kwarto')) + '</h2>' + goTo('listings', esc(tr('Manage listings', 'Ayusin ang mga listing')) + ' ' + ARROW, 'm-link') + '</div>' +
      '<p>' + esc(tr('Last 30 days · All traffic sources', 'Nakaraang 30 araw · Lahat ng pinanggalingan')) + '</p>' + (rows ? '<div class="m-roll"><div class="m-row m-label"><span>' + [tr('Property', 'Lugar'), tr('Keeper plan', 'Plan ng Keeper'), tr('Views', 'Bukas'), tr('Saves', 'Na-save'), tr('Inquiries', 'Mga tanong'), ''].map(esc).join('</span><span>') + '</span></div>' + rows + '</div>' : '<p>' + esc(tr('No live listings yet.', 'Wala pang live na listing.')) + '</p>') + '</section>';
  }

  /* ---- Featured rooms: a lineup to try out. It stays in this browser: the site itself features every room on Premium. ---- */
  function featuredRooms(body, d) {
    var KEY = 'ecstay-sponsored-draft-v1', live = d.listings.filter(function (l) { return l.status === 'live'; });
    var by = function (id) { return live.filter(function (l) { return l.id === id; })[0]; };
    var chosen = [].concat(H.store.get(KEY, []) || []).filter(by);
    function save(again) { H.store.set(KEY, chosen); draw(); var b = body.querySelector(again); if (b) b.focus({ preventScroll: true }); }
    function draw() {
      body.innerHTML = '<section class="campaign"' + (live.length ? '' : ' hidden') + '></section><div class="m-plan"><section class="m-panel"><div class="m-top"><h2>' + esc(tr('Featured lineup', 'Pila ng tampok')) + '</h2><small>' + esc(tr('Local draft', 'Draft lang dito')) + '</small></div>' +
          '<p>' + esc(tr('Try an order here. It stays in this browser: the site itself features every room on Premium.', 'Subukan ang pagkakasunod dito. Nasa browser na ito lang: itinatampok ng site ang lahat ng kwartong naka-Premium.')) + '</p>' +
          '<div class="lineup">' + (chosen.map(function (id, i) { var l = by(id); return '<div><b>' + (i + 1) + '</b>' + pic(l, 0) + '<b>' + esc(named(l)) + '</b><button type="button" data-up="' + i + '"' + (i ? '' : ' disabled') + ' aria-label="' + esc(tr('Move up', 'Itaas') + ': ' + named(l)) + '">' + esc(tr('Move up', 'Itaas')) + '</button></div>'; }).join('') || '<p>' + esc(tr('Add a live room below to start your lineup.', 'Magdagdag ng live na kwarto sa ibaba para magsimula.')) + '</p>') + '</div></section>' +
        '<section class="m-panel calc"><h2>' + esc(tr('Click-through rate', 'Bahagi ng pumindot')) + '</h2><p>' + esc(tr('40% target · Manual estimate', '40% ang target · Sariling tantiya')) + '</p><div><label>' + esc(tr('Impressions', 'Beses nakita')) + '<input type="number" min="1" inputmode="numeric"></label><label>' + esc(tr('Clicks', 'Pindot')) + '<input type="number" min="0" inputmode="numeric"></label></div><strong aria-live="polite">—</strong><p>' + esc(tr('The site does not count taps on featured rooms yet.', 'Hindi pa binibilang ng site ang pindot sa mga tampok na kwarto.')) + '</p></section></div>' + roomTable(d, chosen);
      body.querySelectorAll('[data-add]').forEach(function (b) { b.onclick = function () { var id = b.dataset.add; chosen = chosen.indexOf(id) >= 0 ? chosen.filter(function (x) { return x !== id; }) : chosen.concat(id); save('[data-add="' + CSS.escape(id) + '"]'); }; });
      body.querySelectorAll('[data-up]').forEach(function (b) { b.onclick = function () { var i = +b.dataset.up, x = chosen[i]; chosen[i] = chosen[i - 1]; chosen[i - 1] = x; save('[data-up="' + (i - 1 || i) + '"]'); }; });
      var show = body.querySelector('.campaign'), picks = chosen.map(by);
      function slide(i) {
        var l = picks[i] || live[0]; if (!l) return;
        show.innerHTML = pic(l, 0) + '<div><small>' + esc(picks.length ? tr('Sponsored · Draft position ', 'Sponsored · Puwesto sa draft: ') + (i + 1) : tr('Example placement · No rooms selected', 'Halimbawa · Wala pang napili')) + '</small><h2>' + esc(named(l)) + '</h2><p>' + (l.area ? esc(l.area) + ' &nbsp; · &nbsp; ' : '') + esc(pesos(l, tr(' / month', ' / buwan'))) + '</p></div><aside>' +
          (picks.length > 1 ? picks.map(function (x, j) { return '<button type="button" aria-label="' + esc(named(x)) + '" aria-pressed="' + (i === j) + '">' + pic(x, 0) + '</button>'; }).join('') : '') + '</aside>';
        show.querySelectorAll('button').forEach(function (b, j) { b.onclick = function () { slide(j); show.querySelectorAll('button')[j].focus({ preventScroll: true }); }; });
        if (!still()) show.firstChild.animate([{ opacity: .4 }, { opacity: 1 }], { duration: 300 });
      }
      slide(0);
      var nums = Array.from(body.querySelectorAll('.calc input')), out = body.querySelector('.calc strong');
      nums.forEach(function (x) { x.oninput = function () {
        var v = nums[0].valueAsNumber, c = nums[1].valueAsNumber;
        out.textContent = isNaN(v) || isNaN(c) ? '—' : v > 0 && c >= 0 && c <= v && v % 1 === 0 && c % 1 === 0 ? (100 * c / v).toFixed(1) + '% · ' + (c / v >= .4 ? tr('On target', 'Abot ang target') : tr('Below target', 'Kulang pa')) : tr('Check counts', 'Tingnan ang bilang');
      }; });
    }
    draw();
  }

  /* ---- Overview: what waits for the team, the last 30 days of visits, and how the live rooms do ---- */
  var ART = '<svg class="m-art" viewBox="0 0 800 235" preserveAspectRatio="none" aria-hidden="true"><circle cx="396" cy="122" r="78" fill="#fff5bf"/><path fill="#9ed9c8" d="M0 225L80 202 151 163 172 166 248 130 275 138 335 109 388 143 434 132 560 185 800 76V235H0"/><path fill="#70beab" d="M0 235Q100 224 240 180T520 164L800 90V235"/><g fill="#4a9d8a">' +
    Array.from({ length: 30 }, function (_, i) { var h = 12 + (i * 33) % 64; return '<rect x="' + (184 + i * 22) + '" y="' + (239 - h) + '" width="19" height="' + h + '"/>'; }).join('') +
    '</g><path fill="#368775" d="M80 235Q300 160 439 211T800 132V235"/><path fill="none" stroke="#34665e" stroke-width="2" d="M220 75q8-2 12 6 5-10 14-10m12-17q5 0 8 5 4-7 11-7m122 32q5-2 9 5 4-8 11-7"/></svg>';
  function overview(head, body, d, nav) {
    var live = d.listings.filter(function (l) { return l.status === 'live'; }), wait = d.listings.filter(function (l) { return l.status === 'review'; }).sort(function (a, b) { return new Date(sentAt(a)) - new Date(sentAt(b)); });
    var late = wait.filter(function (l) { return hoursSince(sentAt(l)) >= 24; }).length, idLate = (d.checks || []).filter(function (c) { return c.status === 'waiting' && hoursSince(c.sent_at) >= 48; }).length, n = wait.length;
    var over = function (x) { return tr(x + ' overdue', x + ' lampas sa oras'); };
    head.querySelector('.adm-sub').remove();
    head.insertAdjacentHTML('beforeend', '<span class="m-date">' + esc(new Date().toLocaleDateString(tl() ? 'fil-PH' : 'en-PH', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'Asia/Manila' })) + '</span>');
    var hero = '<section class="m-hero">' + ART + '<div><small>' + H.icon('building') + ' ' + esc(tr('Listing approvals', 'Pag-apruba ng listing')) + '</small><h2>' +
        esc(!n ? tr('Reviews are up to date', 'Walang naiwang susuriin') : n === 1 ? tr('1 listing needs review', '1 listing ang susuriin') : tr(n + ' listings need review', n + ' listing ang susuriin')) + '</h2><p>' +
        esc(late ? tr(late + ' waiting over 24 hours. Start with ' + named(wait[0]) + '.', late + ' ang mahigit 24 oras nang naghihintay. Unahin ang ' + named(wait[0]) + '.') : n ? tr('Oldest submission first.', 'Unahin ang pinakaunang ipinadala.') : tr('Check live room availability and plans.', 'Tingnan ang mga live na kwarto at plan.')) + '</p>' +
        goTo(n ? 'review' : 'listings', esc(n ? tr('Start review', 'Suriin na') : tr('Open listings', 'Buksan ang mga listing')) + H.icon('arrow-right'), 'm-primary') + '</div><aside>' + wait.concat(live).filter(function (l) { return (l.photos || []).length; }).slice(0, 2).reverse().map(function (l) { return '<figure>' + pic(l, 0) + '</figure>'; }).join('') + '</aside></section>';
    var jobs = [[4, tr('Listing reviews', 'Mga susuriing listing'), late ? over(late) : tr('Within 24 hours', 'Sa loob ng 24 oras')], [5, tr('Keeper ID checks', 'ID ng mga Keeper'), idLate ? over(idLate) : tr('Verify identity', 'Tiyakin kung sino sila')], [6, tr('New inquiries', 'Mga bagong tanong'), tr('Renter to Keeper', 'Mula renter papuntang Keeper')], [8, tr('Support inbox', 'Mga mensahe sa team'), tr('Messages & reports', 'Mga mensahe at report')]];
    body.innerHTML = hero + '<div class="m-plan"><section class="m-panel activity"><div class="m-top"><h2>' + esc(tr('Renter activity', 'Galaw ng mga renter')) + '</h2><select aria-label="' + esc(tr('Date range', 'Panahon')) + '"><option value="30">' + esc(tr('Last 30 days', 'Nakaraang 30 araw')) + '</option><option value="7">' + esc(tr('Last 7 days', 'Nakaraang 7 araw')) + '</option></select></div><div class="metrics"></div><div class="m-chart"></div></section>' +
      '<section class="m-panel m-queue"><div class="m-top"><h2>' + esc(tr('Needs attention', 'Kailangang asikasuhin')) + '</h2><small>' + esc(tr('{n} open', '{n} bukas').replace('{n}', jobs.reduce(function (a, x) { return a + nav[x[0]][3]; }, 0))) + '</small></div>' +
        jobs.map(function (x) { return goTo(nav[x[0]][0], '<i>' + H.icon(nav[x[0]][1]) + '</i><span>' + esc(x[1]) + '<small>' + esc(x[2]) + '</small></span><b>' + nav[x[0]][3] + '</b>' + ARROW, 'task'); }).join('') + '</section></div>' + roomTable(d);
    var period = body.querySelector('.activity select'), metrics = body.querySelector('.metrics'), chart = body.querySelector('.m-chart'), metric = 0, site = (d.insights || {}).site || [];
    function graph() {
      var n = +period.value, days = Array.from({ length: n }, function (_, i) { return dayKey(Date.now() - (n - 1 - i) * 864e5); });
      var series = ['visit', 'search', 'inquiry'].map(function (kind) { return days.map(function (day) {
        return kind === 'inquiry' ? d.inquiries.filter(function (q) { return dayKey(Date.parse(q.created_at)) === day; }).length : site.reduce(function (a, x) { return a + (x.kind === kind && String(x.day).slice(0, 10) === day ? +x.n : 0); }, 0);
      }); });
      metrics.innerHTML = series.map(function (s, i) { return '<button type="button" aria-pressed="' + (metric === i) + '">' + esc([tr('Site visits', 'Bisita sa site'), tr('Searches', 'Mga hinanap'), tr('Inquiries', 'Mga tanong')][i]) + '<b>' + s.reduce(function (a, x) { return a + x; }, 0).toLocaleString('en-PH') + '</b></button>'; }).join('');
      metrics.querySelectorAll('button').forEach(function (b, i) { b.onclick = function () { metric = i; graph(); metrics.children[i].focus({ preventScroll: true }); }; });
      var v = series[metric], max = Math.ceil(Math.max(1, Math.max.apply(null, v)) / 4) * 4, X = function (i) { return i * 600 / (n - 1); }, Y = function (y) { return 140 - 132 * y / max; };
      var path = 'M0 ' + Y(v[0]); v.slice(1).forEach(function (y, i) { var mid = (X(i) + X(i + 1)) / 2; path += ' C' + mid + ' ' + Y(v[i]) + ' ' + mid + ' ' + Y(y) + ' ' + X(i + 1) + ' ' + Y(y); });
      var label = function (i) { return new Date(days[i] + 'T12:00:00Z').toLocaleDateString(tl() ? 'fil-PH' : 'en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }); }, five = [0, 1, 2, 3, 4];
      chart.innerHTML = '<svg viewBox="0 0 600 145" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="mint" x2="0" y2="1"><stop stop-color="#31bd91" stop-opacity=".35"/><stop offset="1" stop-color="#31bd91" stop-opacity="0"/></linearGradient></defs>' + five.map(function (i) { return '<path stroke="#dee8e5" stroke-dasharray="4 4" d="M0 ' + (8 + i * 33) + 'h600"/>'; }).join('') +
        '<path d="' + path + ' L600 145H0Z" fill="url(#mint)"/><path class="trend" pathLength="1" d="' + path + '" stroke="#029671" stroke-width="3" vector-effect="non-scaling-stroke" fill="none"/></svg>' +
        five.map(function (i) { return '<small style="top:' + (8 + i * 33) + 'px">' + (max - i * max / 4) + '</small>'; }).join('') + '<div>' + five.map(function (i) { return '<span>' + esc(label(Math.round(i * (n - 1) / 4))) + '</span>'; }).join('') + '</div>' +
        v.map(function (y, i) { return '<button type="button" aria-label="' + esc(label(i) + ' · ' + y) + '" style="left:' + X(i) / 6 + '%;width:' + 100 / n + '%;--y:' + Y(y) + 'px;--x:' + (i < n * .2 ? '0' : i > n * .8 ? '-100%' : '-50%') + '"></button>'; }).join('');
    }
    period.onchange = graph; graph();
  }

  /* ---- Inquiries: the renters' messages as a board, one column a stage; drag a card or pick a stage ---- */
  function leadBoard(head, body) {
    head.querySelector('h1').textContent = tr('Renter inquiries', 'Mga tanong ng renter');
    var wrap = body.querySelector('.lr-wrap'); if (!wrap || leadFilter !== 'all') return;
    head.querySelector('.adm-sub').textContent = tr('Move a renter to a new stage by dragging their card or selecting a stage.', 'Ilipat ang renter sa ibang stage: hilahin ang card o pumili ng stage.');
    var board = document.createElement('div'), cards = Array.from(wrap.querySelectorAll('.lead')); board.className = 'm-board';
    STAGES.forEach(function (s, i) {
      var col = document.createElement('section'), mine = cards.filter(function (c) { return c.querySelector('select').value === s[0]; });
      col.className = 'col'; col.dataset.stage = s[0]; col.style.setProperty('--stage', ['#efaa4a', '#5a88d3', '#9872d7', '#069970', '#899698'][i]);
      col.innerHTML = '<h2>' + esc(t(s[1])) + '<span>' + mine.length + '</span></h2><ul></ul>';
      mine.forEach(function (c) { c.draggable = true; col.lastChild.append(c); }); board.append(col);
    });
    wrap.replaceWith(board);
    var box = head.querySelector('[data-adm-search]');
    box.addEventListener('input', function () { queueMicrotask(function () { board.querySelectorAll('.col').forEach(function (c) {
      var n = c.querySelectorAll('.lead:not([data-hide])').length; c.hidden = !!box.value.trim() && !n; c.querySelector('h2 span').textContent = n;
    }); }); });
  }

  /* ---- Reviews and ID checks: one card at a time, with a strip of names to go between them ---- */
  function caseStrip(body) {
    var cards = Array.from(body.querySelectorAll('article')); if (cards.length < 2) return;
    var strip = document.createElement('div'); strip.className = 'case-nav';
    cards.forEach(function (card, i) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = card.querySelector('h2').textContent; b.dataset.review = card.dataset.id || '';
      b.setAttribute('aria-pressed', !i); card.hidden = !!i;
      b.onclick = function () { cards.forEach(function (c) { c.hidden = c !== card; }); Array.from(strip.children).forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); enter(card, { opacity: .5, transform: 'translateY(5px)' }, 210); };
      strip.append(b);
    });
    body.prepend(strip);
  }

  /* ---- Messages: the contact page's letters, and what Keepers send from the plans page and the Keeper pop-up ---- */
  var PLAN_ORDER = /^Plan order: /, FROM_POPUP = /^Keeper lead from the pop-up on /;
  var TOPIC = { question: 'A question', report: 'Report a listing', privacy: 'A privacy request', partner: 'Partnership', other: 'Something else' };   // as on the contact form (host.js)
  function channel(m) { return m.topic === 'partner' && (PLAN_ORDER.test(m.message || '') || FROM_POPUP.test(m.message || '')) ? 'keeper' : 'contact'; }
  function topic(m) { return channel(m) === 'contact' ? t(TOPIC[m.topic] || m.topic || 'A question') : PLAN_ORDER.test(m.message) ? tr('Plan order', 'Order ng plan') : tr('New Keeper', 'Bagong Keeper'); }
  var letters = {};   // per inbox: the words searched, the filter and the letter that is open, kept while the admin is open
  function mailbox(host, head, body, d) {
    var side = new URLSearchParams(location.search).get('source') === 'keeper' ? 'keeper' : 'contact', NAME = { contact: tr('Contact page', 'Contact page'), keeper: tr('Keeper support', 'Mga Keeper') };
    var all = d.contacts.filter(function (m) { return channel(m) === side; }).sort(function (a, b) { return (a.status === 'done') - (b.status === 'done') || Date.parse(b.created_at) - Date.parse(a.created_at); });
    var state = letters[side] || (letters[side] = { query: '', filter: 'all', id: null, open: false });
    var CHECK = stroke('M4 12l5 5L20 6'), BACK = stroke('M20 12H4m7-7-7 7 7 7'), REPLY = stroke('M9 4 3 10l6 6M3 10h10q8 0 8 10'), COPY = stroke('M9 9h11v12H9zM5 16H3V3h11v2'), OUT = stroke('M6 18 18 6M7 6h11v11');
    head.innerHTML = '<h1>' + esc(t('Messages')) + '</h1><nav class="inbox-switch" aria-label="' + esc(tr('Which inbox', 'Aling inbox')) + '">' + ['contact', 'keeper'].map(function (id) {
      var n = d.contacts.filter(function (m) { return channel(m) === id && m.status === 'new'; }).length;
      return '<a data-adm-go data-link href="' + esc(location.pathname) + '?tab=messages&amp;source=' + id + '"' + (id === side ? ' aria-current="page"' : '') + '>' + esc(NAME[id]) + ' <span aria-label="' + esc(tr('{n} open', '{n} bukas').replace('{n}', n)) + '">' + n + '</span></a>';
    }).join('') + '</nav>';
    var find = tr('Search this inbox', 'Maghanap sa inbox');
    body.innerHTML = '<div class="post"><section class="mailList"><label>' + H.icon('search') + '<input type="search" placeholder="' + esc(find) + '" aria-label="' + esc(find) + '"></label><div class="mailFilters">' +
      [['all', tr('All', 'Lahat')], ['new', tr('Open', 'Bukas')], ['done', tr('Done', 'Tapos')]].map(function (x) { return '<button type="button" data-f="' + x[0] + '">' + esc(x[1]) + '</button>'; }).join('') + '</div><div class="mailRows"></div></section><article class="letter"></article></div>';
    var panel = body.querySelector('.post'), list = body.querySelector('.mailRows'), page = body.querySelector('.letter'), search = body.querySelector('.mailList input'), chips = Array.from(body.querySelectorAll('.mailFilters button'));
    var face = function (m) { return '<span class="monogram" aria-hidden="true" style="--tone:' + ['#d7cdfd', '#f9cea9', '#bce4df', '#f6c4d5'][all.indexOf(m) % 4] + '">' + esc((m.name || '?').trim().split(/\s+/).slice(0, 2).map(function (w) { return w.charAt(0); }).join('').toUpperCase()) + '</span>'; };
    var STAMP = '<div class="postmark" aria-hidden="true"><div><img alt="" src="/assets/brand/ecstay-mark.svg">ECStay</div><svg width="114" height="66" viewBox="0 0 114 66" fill="none" stroke="currentColor"><circle cx="80" cy="33" r="29"/><circle cx="80" cy="33" r="25"/><path d="M0 23q13-9 26 0t26 0m-52 9q13-9 26 0t26 0m-52 9q13-9 26 0t26 0"/><text x="80" y="30" font-size="9" text-anchor="middle" stroke="none" fill="currentColor">DAVAO</text><text x="80" y="42" font-size="9" text-anchor="middle" stroke="none" fill="currentColor">CITY</text></svg></div>';
    function draw() {
      var words = state.query.trim().toLowerCase();
      var items = all.filter(function (m) { return (state.filter === 'all' || state.filter === m.status) && [m.name, m.message, topic(m), m.email, m.mobile].join(' ').toLowerCase().indexOf(words) >= 0; });
      var m = items.filter(function (x) { return x.id === state.id; })[0] || items[0];
      state.id = m ? m.id : null;
      panel.classList.toggle('reading', !!m && state.open);
      chips.forEach(function (b) { b.setAttribute('aria-pressed', state.filter === b.dataset.f); });
      list.innerHTML = items.map(function (x) {
        return '<button type="button" aria-pressed="' + (m === x) + '">' + face(x) + '<span><strong>' + esc(x.name) + '</strong><b>' + esc(topic(x)) + '</b><small>' + esc(x.message) + '</small></span><time>' + esc(day(x.created_at)) + (x.status === 'done' ? CHECK : '<i role="img" aria-label="' + esc(tr('Open', 'Bukas')) + '"></i>') + '</time></button>';
      }).join('') || '<p>' + esc(all.length ? tr('No messages match this view.', 'Walang mensaheng tumutugma.') : tr('No messages in this inbox yet.', 'Wala pang mensahe sa inbox na ito.')) + '</p>';
      Array.from(list.querySelectorAll('button')).forEach(function (b, i) { b.onclick = function () {
        state.id = items[i].id; state.open = true; draw();
        if (innerWidth <= 760) { window.scrollTo(0, 0); page.querySelector('.mailBack').focus({ preventScroll: true }); } else list.children[i].focus({ preventScroll: true });
      }; });
      if (!m) { page.innerHTML = '<div class="emptyMail">' + esc(all.length ? tr('Select another filter or search term.', 'Pumili ng ibang filter o salita.') : tr('New messages open here.', 'Dito bubukas ang mga bagong mensahe.')) + '</div>'; page.dataset.current = ''; return; }
      letter(m);
    }
    function letter(m) {
      var done = m.status === 'done', mail = m.email, phone = m.mobile ? ECS.showMobile(m.mobile) : '', key = 'ecs-letter-' + m.id;
      var when = new Date(m.created_at).toLocaleString('en-PH', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila' });
      var SAVED = tr('Saved in this tab', 'Naka-save sa tab na ito');
      page.innerHTML = '<div class="letterPaper"><div class="letterTop"><button type="button" class="mailBack">' + BACK + ' Inbox</button><span>' + esc(done ? tr('Resolved', 'Tapos na') : tr('Open', 'Bukas')) + '</span><button type="button" class="resolve">' + (done ? REPLY : CHECK) + ' ' + esc(done ? tr('Reopen', 'Buksan muli') : tr('Mark done', 'Markahang tapos')) + '</button></div>' +
        '<div class="letterBody">' + STAMP + '<small>' + esc(NAME[side]) + '</small><h2>' + esc(topic(m)) + '</h2><div class="author">' + face(m) + '<div><strong>' + esc(m.name) + '</strong><small>' + [mail ? esc(mail) : '', phone ? '<a href="tel:' + esc(m.mobile) + '">' + esc(phone) + '</a>' : ''].filter(Boolean).join(' · ') + '</small></div><time>' + esc(when) + '</time></div><p>' + esc(m.message) + '</p></div>' +
        '<div class="compose"><label for="letterDraft">' + REPLY + esc(mail ? tr('Reply to {name}', 'Sagutin si {name}').replace('{name}', function () { return m.name; }) : tr('Call notes', 'Tala sa tawag')) + '</label><textarea id="letterDraft" rows="3" placeholder="' + esc(mail ? tr('Write a reply…', 'Isulat ang sagot…') : tr('Add a private note about this call…', 'Magdagdag ng tala tungkol sa tawag…')) + '"></textarea>' +
          '<footer><small aria-live="polite"></small><button type="button" aria-label="' + esc(tr('Copy text', 'Kopyahin')) + '" title="' + esc(tr('Copy text', 'Kopyahin')) + '">' + COPY + '</button><a>' + esc(mail ? tr('Open email app', 'Buksan ang email') : tr('Call ', 'Tawagan ') + phone) + ' ' + OUT + '</a></footer></div></div>';
      page.querySelector('.mailBack').onclick = function () { state.open = false; draw(); var b = list.querySelector('[aria-pressed=true]'); if (b) b.focus(); };
      page.querySelector('.resolve').onclick = function () {
        var b = this; b.disabled = true; rev++;
        ECS.setContact(m.id, { status: done ? 'new' : 'done' }).then(function () { if (state.filter !== 'all') state.open = false; return reload(host); }).catch(function (x) { b.disabled = false; H.toast(x.message); });
      };
      var draft = page.querySelector('textarea'), act = page.querySelector('footer a'), note = page.querySelector('footer small');
      var aim = function () { act.href = mail ? 'mailto:' + encodeURIComponent(mail).replace('%40', '@') + '?subject=' + encodeURIComponent('Re: your message to ECStay') + (draft.value ? '&body=' + encodeURIComponent(draft.value.replace(/\n/g, '\r\n')) : '') : 'tel:' + (m.mobile || '').replace(/[^+0-9]/g, ''); };
      try { draft.value = sessionStorage.getItem(key) || ''; } catch (e) { /* storage is off: the draft is not kept */ }
      note.textContent = draft.value ? SAVED : mail ? tr('Your email app sends it', 'Email app mo ang magpapadala') : tr('Only in this tab', 'Sa tab na ito lang');
      draft.oninput = function () { aim(); try { if (draft.value) sessionStorage.setItem(key, draft.value); else sessionStorage.removeItem(key); note.textContent = SAVED; } catch (e) { note.textContent = tr('Could not be saved', 'Hindi na-save'); } };
      aim();
      page.querySelector('footer button').onclick = function () {
        if (!draft.value) { draft.focus(); return; }
        navigator.clipboard.writeText(draft.value).then(function () { note.textContent = tr('Copied', 'Nakopya'); }, function () { draft.select(); note.textContent = tr('Press Ctrl+C to copy', 'Pindutin ang Ctrl+C para kopyahin'); });
      };
      if (page.dataset.current !== String(m.id)) enter(page.firstChild, { opacity: .3, transform: 'translateY(7px)' }, 200);
      page.dataset.current = m.id;
    }
    search.value = state.query;
    search.oninput = function () { state.query = search.value; state.open = false; draw(); };
    chips.forEach(function (b) { b.onclick = function () { state.filter = b.dataset.f; state.open = false; draw(); }; });
    draw();
  }

  function paint(host, d) {
    var listById = {}, profById = {}, nList = {}, nLead = {};
    d.listings.forEach(function (l) { listById[l.id] = l; nList[l.owner_id] = (nList[l.owner_id] || 0) + 1; });
    d.profiles.forEach(function (p) { profById[p.id] = p; });
    d.inquiries.forEach(function (q) { if (q.renter_id) nLead[q.renter_id] = (nLead[q.renter_id] || 0) + 1; });
    var count = function (arr, f) { return arr.filter(f).length; };
    var nReview = count(d.listings, function (l) { return l.status === 'review' || newPhotos(l).length; }), nPaused = count(d.pauses || [], function (x) { return !x.decision; }), nNew = count(d.inquiries, function (q) { return q.status === 'new'; }), nOpen = count(d.contacts, function (m) { return m.status === 'new'; });
    var nChecks = count(d.checks || [], function (c) { return c.status === 'waiting'; });
    var cur = tab(), here = location.pathname;
    var nav = [['today', 'grid', tr('Room desk', 'Mesa ng mga kwarto'), 0], ['insights', 'eye', t('Insights'), 0], ['featured', 'star', t('Featured rooms'), 0], ['listings', 'building', t('Listings'), 0], ['review', 'check', tr('Listing reviews', 'Mga susuriing listing'), nReview],
      ['checks', 'shield', t('ID checks'), nChecks], ['leads', 'users', tr('Inquiries', 'Mga tanong'), nNew], ['people', 'user', t('People'), nPaused], ['messages', 'message', t('Messages'), nOpen], ['pulse', 'grid', tr('Overview', 'Pangkalahatan'), 0]];
    var TITLE = { pulse: tr('Marketplace overview', 'Pangkalahatang lagay'), featured: 'Featured rooms', review: 'Review listings', checks: 'ID checks', leads: 'Leads', listings: 'Listings', people: 'People', messages: 'Messages', insights: 'Insights' };
    var SUB = { pulse: '', featured: tr('Plan sponsored placements and compare how live rooms perform.', 'Planuhin ang mga sponsored na puwesto at ikumpara ang mga live na kwarto.'), review: 'Check each listing against the Keeper standards, then approve it or ask for changes.', checks: 'Keepers who sent their ID for the Verified Keeper mark. We answer within 2 days.', leads: 'Every renter who wrote to a Keeper. Set the stage as it moves along.', listings: 'Every listing with its Keeper, status and plan.', people: 'Everyone who signed up.', messages: '', insights: 'How many people visit, what they search for, and which listings they open.' };
    var tools = /^(leads|listings|people)$/.test(cur) ? '<div class="adm-tools"><label class="adm-search">' + H.icon('search') + '<input type="search" data-adm-search placeholder="' + esc(t('Search this page')) + '" aria-label="' + esc(t('Search this page')) + '"></label>' +
      (cur !== 'listings' ? '<button type="button" class="btn btn-ghost btn-sm" data-adm-csv="' + cur + '">' + H.icon('external') + '<span>' + esc(t('Download as a sheet')) + '</span></button>' : '') + '</div>' : '';
    host.innerHTML = '<div class="adm">' +
      '<aside class="adm-nav"><p class="kh-brand">Davao City</p>' +
        '<nav class="adm-tabs" aria-label="' + esc(t('Admin')) + '">' + nav.map(function (x) {
          return '<a href="' + esc(here) + '?tab=' + x[0] + '" data-link' + (x[0] === cur ? ' aria-current="page"' : '') + '>' + (x[0] === 'featured' ? STAR : H.icon(x[1])) + '<span>' + esc(x[2]) + '</span>' + (x[3] ? '<i class="hot">' + x[3] + '</i>' : '') + '</a>';
        }).join('') + '</nav>' +
        '<p class="kh-nav-foot"><a href="/host" data-link>' + esc(t('My own Keeper home')) + '</a><span>' + esc(ECS.who(ECS.user)) + '</span><button type="button" class="m-out" data-signout>' + esc(t('Log out')) + '</button></p></aside>' +
      '<div class="adm-page"><header class="adm-head"' + (cur === 'today' ? ' hidden' : '') + '><div>' + (cur === 'today' ? '' : '<h1>' + esc(t(TITLE[cur])) + '</h1>') + '<p class="adm-sub">' + esc(t(SUB[cur] || '')) + '</p></div>' + tools + '</header>' +
        '<div class="adm-body">' + (cur === 'review' ? review(d, profById) : cur === 'checks' ? checksTab(d, listById, profById) : cur === 'insights' ? insights(d) : cur === 'leads' ? leads(d, listById, profById) : cur === 'listings' ? listings(d, profById) + ratingComments(d, listById) : cur === 'people' ? blockedRenters(d, listById, profById) + people(d, nList, nLead) : '') + '</div>' +
      '</div></div>';
    desk(host, d, nav, cur);
    var hdr = document.querySelector('.site-header'); if (hdr) host.querySelector('.adm').style.setProperty('--kh-top', hdr.offsetHeight + 'px');
    if (!host._admBound) { host._admBound = true; bind(host); }
    loadPapers(host);
    fillWalks(host, d);
    fillClarity(host);
  }

  /* ---- Walks along the streets (Carl, 16 Dec 2026: the walking times on the cards should be true). Worked out for a
   * listing in review while its card is on screen (shown there, which also helps check the pin), and saved with it when
   * it is approved. A live place without them can have them worked out from the Listings tab. One listing at a time:
   * the routing server allows one request a second (api/walk.js). ---- */
  var walksFor = {}, walksQ = Promise.resolve();
  function walksOk(l) {
    var w = l && l.walks;
    return !!(w && w.to && w.pin && Math.abs(w.pin[0] - l.lat) <= 1e-6 && Math.abs(w.pin[1] - l.lng) <= 1e-6);
  }
  function workOut(l, step) {   // once per listing and pin; one that failed is tried again
    var k = l.id + '@' + l.lat + ',' + l.lng, c = walksFor[k];
    if (c && !c.failed) return c.p;
    c = walksFor[k] = {};
    c.p = walksQ.then(function () { return H.workOutWalks(l, step); }).then(null, function (e) { c.failed = true; throw e; });
    walksQ = c.p.then(null, function () {});
    return c.p;
  }
  function walksText(w) {
    var to = Object.keys(w.to || {}).map(function (id) { return { p: H.school(id), x: w.to[id] }; }).filter(function (y) { return y.p; })
      .sort(function (a, b) { return a.x.m - b.x.m; });
    if (!to.length) return t('No school or place within a 30-minute walk.');
    return to.slice(0, 6).map(function (y) { return (y.p.short + ' ' + t('{n} min', { n: y.x.min })).replace(/ /g, '\u00a0'); }).join(' · ');   // a place keeps its minutes on its line
  }
  function fillWalks(host, d) {
    Array.prototype.forEach.call(host.querySelectorAll('[data-walks-for]'), function (el) {
      var l = d.listings.filter(function (x) { return x.id === el.getAttribute('data-walks-for'); })[0];
      if (!l) return;
      if (walksOk(l)) { el.textContent = walksText(l.walks); return; }
      workOut(l).then(function (w) { el.textContent = walksText(w); }, function () { el.textContent = t('Could not be worked out now. They are tried again when you approve.'); });
    });
  }
  function walksLine(l) {
    return walksOk(l) || typeof l.lat !== 'number' ? '' : '<small class="tbl-miss">' + esc(t('No walking times yet.')) + ' <button type="button" class="btn-link" data-walks="' + esc(l.id) + '">' + esc(t('Work them out')) + '</button></small>';
  }
  function noWalks(d) {
    return d.listings.filter(function (l) { return (l.status === 'live' || l.status === 'paused') && typeof l.lat === 'number' && !walksOk(l); });
  }

  // The current tab as a sheet (CSV) that opens in Excel or Google Sheets.
  function download(kind) {
    var nList = {}; data.listings.forEach(function (l) { nList[l.owner_id] = (nList[l.owner_id] || 0) + 1; });
    var rows = kind === 'leads' ?
      [['Name', 'Mobile', 'Email', 'Listing', 'Move-in', 'Stage', 'Date', 'Message', 'Team note']].concat(data.inquiries.map(function (q) { return [q.renter_name, q.renter_mobile, q.renter_email, q.listing_name || q.listing_ref, q.move_in, q.status, (q.created_at || '').slice(0, 10), q.message, q.admin_note]; })) :
      [['Name', 'Type', 'Email', 'Mobile', 'Listings', 'Joined']].concat(data.profiles.map(function (p) { return [p.full_name, p.role === 'admin' ? 'Admin' : nList[p.id] ? 'Keeper' : 'Renter', p.email, p.mobile, nList[p.id] || 0, (p.created_at || '').slice(0, 10)]; }));
    var csv = rows.map(function (r) { return r.map(function (v) { v = String(v == null ? '' : v); if (/^[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n');
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' })); a.download = 'ecstay-' + kind + '-' + today() + '.csv';
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  /* ---- Review: one listing at a time, everything needed to decide on one card ---- */
  /* New photos on a live place (26 Dec 2026): the place stays on search with its checked photos; the new ones show to
   * renters once they are approved here. */
  function newPhotos(l) { return l.status === 'live' ? (l.photos || []).filter(function (p) { return p && p.wait; }) : []; }
  function photoChecks(d) {
    return d.listings.filter(function (l) { return newPhotos(l).length; }).map(function (l) {
      return '<article class="fx-adm" data-photos-of="' + esc(l.id) + '"><header><h2>' + esc(tr('New photos: ', 'Mga bagong litrato: ') + named(l)) + '</h2><p>' + esc(tr('The place is live. Renters see these after you approve them. Untick one that is not good: it is taken out.', 'Live ang lugar. Makikita ito ng mga renter kapag inaprubahan mo. Alisin ang tsek sa hindi maganda: tatanggalin ito.')) + '</p></header><ul>' +
        newPhotos(l).map(function (p) { return '<li><label><input type="checkbox" checked value="' + esc(p.path || p.url) + '"><img src="' + esc(p.url) + '" alt=""><span>' + esc(p.part ? t(PART[p.part] || p.part) : t('Not said')) + '</span></label><a href="' + esc(p.url) + '" target="_blank" rel="noopener">' + esc(tr('Open', 'Buksan')) + '</a></li>'; }).join('') + '</ul>' +
        '<button type="button" class="btn btn-primary" data-photos-ok>' + esc(tr('Approve the ticked photos', 'Aprubahan ang mga may tsek')) + '</button></article>';
    }).join('');
  }
  // What is wrong with one photo of a listing in review: each choice writes a line in the note, so the Keeper knows which one.
  var PHOTO_BAD = [['', 'Good', 'Maayos'], ['Too dark. Turn on the light and take it again.', 'Too dark', 'Masyadong madilim'], ['Blurry. Hold the phone still and take it again.', 'Blurry', 'Malabo'], ['Too small. Send a bigger photo.', 'Too small', 'Masyadong maliit'], ['Not this place. Send a photo of the real room.', 'Not this place', 'Hindi ito ang lugar'], ['It has people in it. Take it with nobody in the room.', 'Has people in it', 'May tao sa litrato']];
  function photoFlags(ph) {
    return '<details class="fx-flags"><summary>' + esc(tr('Mark a photo that is not good', 'Markahan ang litratong hindi maayos')) + '</summary><ul>' + ph.map(function (x, j) {
      var name = tr('Photo ', 'Litrato ') + (j + 1) + (x.part ? ' (' + t(PART[x.part] || x.part) + ')' : '');
      return '<li><img src="' + esc(x.url || x) + '" alt="" loading="lazy"><label><span>' + esc(name) + '</span><select data-photo-bad="' + esc('Photo ' + (j + 1) + (x.part ? ' (' + (PART[x.part] || x.part) + ')' : '')) + '">' + PHOTO_BAD.map(function (o) { return '<option value="' + esc(o[0]) + '">' + esc(tr(o[1], o[2])) + '</option>'; }).join('') + '</select></label></li>';
    }).join('') + '</ul></details>';
  }
  function review(d, profById) { return photoChecks(d) + reviewCards(d, profById); }
  function reviewCards(d, profById) {
    var q = d.listings.filter(function (l) { return l.status === 'review'; }).sort(function (a, b) { return (a.submitted_at || a.updated_at) < (b.submitted_at || b.updated_at) ? -1 : 1; });
    if (!q.length) return '<div class="kcard"><div class="kcard-empty">' + H.icon('check') + '<p><b>' + esc(t('Nothing to review.')) + '</b> ' + esc(t('When a Keeper sends a listing, it shows here and counts down from 1 day.')) + '</p></div></div>';
    return q.map(function (l, i) {
      var k = profById[l.owner_id] || {}, rules = l.rules || {}, bills = l.bills || {}, ph = l.photos || [], at = l.submitted_at || l.updated_at, late = hoursSince(at) >= 24;
      var mobile = l.contact_mobile || k.mobile || '';
      var fact = function (label, value) { return value ? '<div><dt>' + esc(t(label)) + '</dt><dd>' + value + '</dd></div>' : ''; };
      var RULE = { allowed: 'Allowed', daytime: 'Daytime only', none: 'Not allowed', yes: 'Allowed', no: 'Not allowed', outside: 'Outside only' };
      var ruleTxt = [['visitors', 'Visitors'], ['cooking', 'Cooking'], ['pets', 'Pets'], ['smoking', 'Smoking']].map(function (r) { return rules[r[0]] ? t(r[1]) + ': ' + t(RULE[rules[r[0]]] || rules[r[0]]) + (r[0] === 'visitors' && rules.visitors_until ? ' (' + t('until {time}', { time: rules.visitors_until }) + ')' : '') : ''; }).filter(Boolean)
        .concat(rules.curfew ? [t('Curfew') + ': ' + rules.curfew + (rules.gate_open ? ', ' + t('Gate opens') + ' ' + rules.gate_open : '')] : [])
        .concat([t('Overnight guests') + ': ' + (rules.overnight ? t(OVERNIGHT[rules.overnight] || rules.overnight) : t('Not answered'))]).join(' · ');
      var said = function (map, v) { return v ? esc(t(map[v] || v)) : '<span class="rvc-none">' + esc(t('Not answered')) + '</span>'; };
      var billTxt = [['Electricity', bills.electric, BILL], ['Water', bills.water, BILL], ['Wi-Fi', bills.wifi, WIFI]].map(function (x) {
        return esc(t(x[0])) + ': ' + said(x[2], x[1]) + (x[0] === 'Electricity' && x[1] === 'shared' && Number(bills.electric_amount) > 0 ? ' ' + esc('(' + t('about {p}', { p: H.peso(bills.electric_amount) }) + ')') : '');
      }).join(' · ');
      return '<article class="rvc" data-id="' + esc(l.id) + '">' +
        '<header class="rvc-h"><div><p class="rvc-n">' + esc(t('{n} of {m}', { n: i + 1, m: q.length })) + '</p><h2>' + esc(l.name || t('Untitled listing')) + '</h2>' +
          '<p class="rvc-meta">' + esc([l.place_type ? t(l.place_type) : '', l.gender ? H.genderLabel(l.gender) : '', l.area].filter(Boolean).join(' · ')) + '</p></div>' +
          '<span class="aq-flag' + (late ? ' late' : '') + '">' + esc(late ? t('Waiting {time}: over 1 day', { time: since(at) }) : t('Waiting {time}', { time: since(at) })) + '</span></header>' +
        '<div class="rvc-photos n' + Math.min(ph.length, 5) + '">' + ph.slice(0, 5).map(function (x, j) {
          return '<a href="' + esc(x.url || x) + '" target="_blank" rel="noopener" aria-label="' + esc(t('Photo {n}', { n: j + 1 })) + '"><img src="' + esc(x.url || x) + '" alt="" loading="lazy">' + (j === 4 && ph.length > 5 ? '<i>+' + (ph.length - 5) + '</i>' : '') +
            '<span class="rvc-part' + (x.part ? '' : ' none') + '">' + esc(x.part ? t(PART[x.part] || x.part) : t('Not said')) + '</span></a>';
        }).join('') + '</div>' + (ph.length < 5 ? '<p class="fx-few-note">' + H.icon('image') + esc(tr('Only ' + ph.length + ' photos. Look closer before you publish.', ph.length + ' litrato lang. Suriing mabuti bago i-publish.')) + '</p>' : '') + photoFlags(ph) +
        '<div class="rvc-cols"><div class="rvc-main">' +
          '<h3>' + esc(t('Rooms and prices')) + '</h3><ul class="rvc-rooms">' + (l.rooms || []).map(function (x) { return '<li><span>' + esc(t(x.type)) + '</span><b>' + esc(H.peso(x.price)) + '</b><small>' + esc([t('{n} available', { n: x.count }), x.per_room >= 2 ? t('{n} in one room', { n: x.per_room }) : '',
            x.cr === 'own' ? t('Own CR') : x.cr === 'shared' && x.per_cr >= 2 ? t('{n} people per CR', { n: x.per_cr }) : t('CR: not said')].filter(Boolean).join(' · ')) + '</small></li>'; }).join('') + '</ul>' +
          '<h3>' + esc(t('Description')) + '</h3><p class="rvc-desc">' + esc(l.description || '') + '</p>' +
          '<dl class="rvc-facts">' +
            fact('Address', esc(l.address || '') + ' <a target="_blank" rel="noopener" href="https://www.openstreetmap.org/?mlat=' + l.lat + '&mlon=' + l.lng + '#map=18/' + l.lat + '/' + l.lng + '">' + esc(t('Check the pin')) + '</a>') +
            (typeof l.lat === 'number' ? fact('Walks along the streets', '<span data-walks-for="' + esc(l.id) + '">' + esc(t('Working them out…')) + '</span>') : '') +
            fact('Move-in cost', esc(t('{a} advance, {d} deposit', { a: l.advance_months == null ? '?' : l.advance_months, d: l.deposit_months == null ? '?' : l.deposit_months }))) +
            fact('Bills', billTxt) +
            fact('Amenities', esc((l.amenities || []).map(function (a) { return (window.HAVN_AMENITIES && HAVN_AMENITIES[a] && t(HAVN_AMENITIES[a].label)) || a; }).join(', '))) +
            fact('Rules', esc(ruleTxt)) +
            fact('Who lives in the house?', said(ONSITE, rules.onsite)) +
            fact('Has the street flooded in the last 2 years?', said(FLOOD, rules.flood)) +
          '</dl></div>' +
        '<aside class="rvc-side"><div class="rvc-keeper"><h3>' + esc(t('Keeper')) + '</h3><b>' + esc(k.full_name || t('(no name yet)')) + '</b>' +
            (mobile ? '<a href="tel:' + esc(mobile) + '">' + H.icon('phone') + '<span>' + esc(ECS.showMobile(mobile)) + '</span></a>' : '') +
            (k.email ? '<a href="mailto:' + esc(k.email) + '">' + H.icon('message') + '<span>' + esc(k.email) + '</span></a>' : '') + '</div>' +
          '<ul class="rvc-check"><li>' + H.icon('check') + esc(t('Photos are real and show these rooms')) + '</li><li>' + H.icon('check') + esc(t('The price is per month and complete')) + '</li><li>' + H.icon('check') + esc(t('The pin sits on the building')) + '</li></ul>' +
          '<label class="rvc-note"><span>' + esc(t('Note to the Keeper')) + ' <small>' + esc(t('needed when asking for changes')) + '</small></span><textarea rows="3" maxlength="500" data-note placeholder="' + esc(t('e.g. Please add a photo of the bathroom.')) + '"></textarea></label>' +
          '<button type="button" class="btn btn-primary btn-block" data-approve>' + esc(t('Approve and publish')) + '</button>' +
          '<button type="button" class="btn btn-ghost btn-block" data-changes>' + esc(t('Ask for changes')) + '</button>' +
          '<p class="rvc-fine">' + esc(t('The Keeper gets an email either way.')) + '</p></aside></div>' +
      '</article>';
    }).join('');
  }

  /* ---- ID checks: one Keeper's papers at a time, everything needed to decide on one card. The photos open through
   * links that work for 15 minutes (the bucket is private); they are deleted once the check is answered. ---- */
  function places(n) { return n === 1 ? t('1 place') : t('{n} places', { n: n }); }
  function idName(type) { return (ECS.ID_TYPES.filter(function (o) { return o[0] === type; })[0] || [0, 'Another government ID'])[1]; }
  var PAPER = { id_front: 'Front of the ID', id_back: 'Back of the ID', selfie: 'Holding the ID' };
  function paperFig(f) {
    var label = t(PAPER[f.kind] || 'Photo'), pdf = f.type === 'application/pdf' || /\.pdf$/i.test(f.path || '');
    return '<figure class="vc-paper' + (f.kind === 'selfie' ? ' is-selfie' : '') + '"><a data-paper="' + esc(f.path) + '" target="_blank" rel="noopener" aria-label="' + esc(t('Open {what} in a new tab', { what: label })) + '">' +
      (pdf ? '<span class="vc-pdf">' + H.icon('external') + '<span>' + esc(t('Open the PDF')) + '</span></span>' : '<img alt="' + esc(label) + '">') + '</a><figcaption>' + esc(label) + '</figcaption></figure>';
  }
  function checksTab(d, listById, profById) {
    var all = d.checks || [];
    var waiting = all.filter(function (c) { return c.status === 'waiting'; }).sort(function (a, b) { return a.sent_at < b.sent_at ? -1 : 1; });
    var answered = all.filter(function (c) { return c.status !== 'waiting'; }).slice(0, 20);
    var cards = waiting.map(function (c, i) {
      var k = profById[c.keeper_id] || {}, files = c.files || [], late = hoursSince(c.sent_at) >= 48;
      var own = (d.listings || []).filter(function (l) { return l.owner_id === c.keeper_id && l.status !== 'removed'; }).length;
      var mobile = k.mobile || '';
      var tick = function (x) { return '<li>' + H.icon('check') + '<span>' + x + '</span></li>'; };
      return '<article class="rvc vc" data-check="' + esc(c.id) + '">' +
        '<header class="rvc-h"><div><p class="rvc-n">' + esc(t('{n} of {m}', { n: i + 1, m: waiting.length })) + '</p><h2>' + esc(k.full_name || k.email || t('(no name yet)')) + '</h2>' +
          '<p class="rvc-meta">' + esc([t(idName(c.id_type)), places(own), t('sent {date}', { date: day(c.sent_at) })].join(' · ')) + '</p></div>' +
          '<span class="aq-flag' + (late ? ' late' : '') + '">' + esc(late ? t('Waiting {time}: over 2 days', { time: since(c.sent_at) }) : t('Waiting {time}', { time: since(c.sent_at) })) + '</span></header>' +
        '<div class="rvc-cols"><div class="rvc-main">' +
          '<h3>' + esc(t('The ID')) + '</h3><div class="vc-papers">' + files.map(paperFig).join('') + '</div>' +
          (c.note ? '<h3>' + esc(t('Note from the Keeper')) + '</h3><p class="rvc-desc">' + esc(c.note) + '</p>' : '') +
        '</div>' +
        '<aside class="rvc-side"><div class="rvc-keeper"><h3>' + esc(t('Keeper')) + '</h3><b>' + esc(k.full_name || t('(no name yet)')) + '</b>' +
            (mobile ? '<a href="tel:' + esc(mobile) + '">' + H.icon('phone') + '<span>' + esc(ECS.showMobile(mobile)) + '</span></a>' : '') +
            (k.email ? '<a href="mailto:' + esc(k.email) + '">' + H.icon('message') + '<span>' + esc(k.email) + '</span></a>' : '') + '</div>' +
          '<ul class="rvc-check">' +
            tick(esc(t('The face in the photo holding the ID is the face on the ID'))) +
            tick(esc(k.full_name ? t('The name on the ID is {name}, the name on the account', { name: k.full_name }) : t('The name on the ID matches the account'))) +
            tick(esc(t('The ID has not expired, and nothing on it looks edited'))) +
            (c.id_type === 'philid' ? tick(esc(t('National ID: scan its QR code with')) + ' <a href="https://verify.philsys.gov.ph" target="_blank" rel="noopener">PhilSys Check</a>') : '') +
          '</ul>' +
          '<label class="rvc-note"><span>' + esc(t('Last 4 characters of the ID number')) + ' <small>' + esc(t('needed when it passes')) + '</small></span><input data-last4 maxlength="4" autocomplete="off" spellcheck="false"></label>' +
          '<label class="rvc-note"><span>' + esc(t('Note to the Keeper')) + ' <small>' + esc(t('needed when it does not pass')) + '</small></span><textarea rows="3" maxlength="500" data-why placeholder="' + esc(t('e.g. The photo of the ID is blurry. Please send a sharper one.')) + '"></textarea></label>' +
          '<button type="button" class="btn btn-primary btn-block" data-pass>' + esc(t('Passed: give the mark')) + '</button>' +
          '<button type="button" class="btn btn-ghost btn-block" data-fail>' + esc(t('Did not pass')) + '</button>' +
          '<p class="rvc-fine">' + esc(t('The Keeper gets an email either way, and the photos are deleted right after.')) + '</p></aside></div>' +
      '</article>';
    }).join('');
    var row = function (c) {
      var k = profById[c.keeper_id] || {}, ok = c.status === 'passed';
      return '<li class="aq"><span class="aq-pic">' + H.icon(ok ? 'shield' : 'info') + '</span><div class="aq-b"><b>' + esc(k.full_name || k.email || t('(no name yet)')) + '</b>' +
        '<small>' + esc([t(idName(c.id_type)), day(c.decided_at), t(c.papers_deleted_at ? 'Photos deleted' : 'Photos not deleted yet')].join(' · ')) + (c.reason ? '<em>' + esc(c.reason) + '</em>' : '') + '</small></div>' +
        '<span class="aq-flag' + (ok ? '' : ' late') + '">' + esc(t(ok ? 'Passed' : 'Did not pass')) + '</span></li>';
    };
    return (cards || '<div class="kcard"><div class="kcard-empty">' + H.icon('check') + '<p><b>' + esc(t('No ID checks waiting.')) + '</b> ' + esc(t('When a Keeper sends their ID, it shows here and counts down from 2 days.')) + '</p></div></div>') +
      (answered.length ? '<section class="kcard vc-past"><div class="kcard-h"><h2>' + esc(t('Answered')) + '</h2></div><ul class="aq-list">' + answered.map(row).join('') + '</ul></section>' : '');
  }
  // The papers open through short-lived links: asked for once, kept for 14 minutes, set on every picture and link.
  var paperUrls = {};
  function loadPapers(host) {
    var els = Array.prototype.slice.call(host.querySelectorAll('[data-paper]'));
    if (!els.length) return;
    var fresh = function (p) { return paperUrls[p] && paperUrls[p].until > Date.now(); };
    var show = function () {
      els.forEach(function (a) {
        var u = paperUrls[a.getAttribute('data-paper')]; if (!u || !u.url) return;
        a.href = u.url; var img = a.querySelector('img'); if (img && img.getAttribute('src') !== u.url) img.src = u.url;
      });
    };
    var need = els.map(function (a) { return a.getAttribute('data-paper'); }).filter(function (p, i, all) { return all.indexOf(p) === i && !fresh(p); });
    show();
    if (!need.length) return;
    ECS.checkPapers(need).then(function (list) {
      (list || []).forEach(function (x) { if (x && x.path && (x.signedUrl || x.signedURL)) paperUrls[x.path] = { url: x.signedUrl || x.signedURL, until: Date.now() + 14 * 6e4 }; });
      show();
    }).catch(function (x) { H.toast(x.message); });
  }

  /* ---- Leads: one row each. The stage is a dropdown, and the row takes the colour of its stage. ---- */
  var leadFilter = 'all';
  function leads(d, listById, profById) {
    if (!d.inquiries.length) return '<p class="host-empty-line">' + esc(t('No leads yet. Every message a renter sends to a Keeper appears here.')) + '</p>';
    var n = function (k) { return k === 'all' ? d.inquiries.length : d.inquiries.filter(function (q) { return q.status === k; }).length; };
    if (leadFilter !== 'all' && !n(leadFilter)) leadFilter = 'all';
    var rows = d.inquiries.filter(function (q) { return leadFilter === 'all' || q.status === leadFilter; });
    return '<div class="adm-chips" role="group" aria-label="' + esc(t('Stage')) + '">' + [['all', 'All']].concat(STAGES).map(function (s) {
        return '<button type="button" class="st-' + s[0] + '" aria-pressed="' + (leadFilter === s[0]) + '" data-lead-filter="' + s[0] + '">' + (s[0] === 'all' ? '' : '<i></i>') + esc(t(s[1])) + ' <span>' + n(s[0]) + '</span></button>';
      }).join('') + '</div>' +
      '<div class="lr-wrap"><div class="lr-h" aria-hidden="true"><span>' + esc(t('Renter')) + '</span><span>' + esc(t('Asked about')) + '</span><span>' + esc(t('Message')) + '</span><span>' + esc(t('Stage')) + '</span><span>' + esc(t('Team note')) + '</span></div>' +
      '<ul class="lr-list">' + rows.map(function (q) {
        var l = listById[q.listing_id], k = l && profById[l.owner_id];
        return '<li class="lead lr st-' + esc(q.status) + '" data-id="' + esc(q.id) + '">' +
          '<div class="lr-who"><b>' + esc(q.renter_name) + '</b><a href="tel:' + esc(q.renter_mobile) + '">' + esc(ECS.showMobile(q.renter_mobile)) + '</a>' + (q.renter_email ? '<a href="mailto:' + esc(q.renter_email) + '">' + esc(q.renter_email) + '</a>' : '') + '</div>' +
          '<div class="lr-room"><b>' + esc(q.listing_name || q.listing_ref) + '</b><small>' + esc([q.move_in ? t('Move-in: {m}', { m: q.move_in }) : '', day(q.created_at)].filter(Boolean).join(' · ')) + '</small>' +
            '<small class="' + (k ? '' : 'ours') + '">' + esc(k ? t('Keeper: {name}', { name: k.full_name || k.email }) : t('Sample listing: the team answers')) + '</small><a class="lr-open" href="/messages/' + esc(q.id) + '" data-link>' + esc(k ? tr('Read the messages', 'Basahin ang usapan') : t('Reply')) + '</a></div>' +
          '<p class="lr-msg" title="' + esc(q.message || '') + '">' + esc(q.message || '') + '</p>' +
          '<label class="lr-stage"><span class="sr">' + esc(t('Stage')) + '</span><select data-lead-stage>' + STAGES.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === q.status ? ' selected' : '') + '>' + esc(t(o[1])) + '</option>'; }).join('') + '</select></label>' +
          '<textarea class="lr-note" data-lead-note rows="1" maxlength="1000" aria-label="' + esc(t('Team note')) + '" placeholder="' + esc(t('Add a note')) + '">' + esc(q.admin_note || '') + '</textarea>' +
        '</li>';
      }).join('') + '</ul></div>';
  }

  /* ---- A listing's paid plan: set here when the Keeper's payment arrives ---- */
  function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function planCell(l, idOk) {
    if (l.status !== 'live' && l.status !== 'paused') return '<span class="tbl-none">–</span>';
    var ended = l.plan && (!l.plan_until || l.plan_until < today());
    return '<select data-plan aria-label="' + esc(t('Plan')) + '">' + [['', 'Free'], ['basic', 'Basic'], ['verified', 'Verified'], ['premium', 'Premium']].map(function (o) {
        return '<option value="' + o[0] + '"' + ((l.plan || '') === o[0] ? ' selected' : '') + '>' + esc(t(o[1])) + '</option>';
      }).join('') + '</select>' +
      '<input type="date" data-plan-until aria-label="' + esc(t('Plan ends on')) + '" value="' + esc(l.plan_until || '') + '"' + (l.plan ? '' : ' hidden') + '>' +
      (ended ? '<small class="plan-ended">' + esc(t('Term ended')) + '</small>' : '') +
      ((l.plan === 'verified' || l.plan === 'premium') && !ended && !idOk ? '<small class="plan-ended">' + esc(t('No mark yet: ID not checked')) + '</small>' : '');
  }

  /* ---- Listings: the ones that matter first; half-started drafts sit behind their own filter ---- */
  var listFilter = 'active';
  // A live place made before the concept-round questions: what it has not answered yet (its Keeper sees the same on
  // their Keeper home, with a button to answer)
  function missingLine(l) {
    var m = ECS.missingAnswers(l);
    return m.length ? '<small class="tbl-miss">' + esc(t('Not answered yet: {list}.', { list: m.map(function (x) { return t(x[1]); }).join(', ') })) + '</small>' : '';
  }

  /* ---- Rating comments (only once the ratings are on): newest first, with the stars, the place and the date, never the
   * renter's name. Hide one that breaks the rules (a name, a phone number, abuse); its stars still count. ---- */
  function ratingComments(d, listById) {
    if (!ECS.ratingsOn) return '';
    var rs = d.ratings || [];
    var row = function (r) {
      var l = listById[r.listing_id] || {};
      return '<li class="rc' + (r.hidden ? ' is-hidden' : '') + '" data-rating="' + esc(r.id) + '"><div class="rc-top"><span class="rc-stars" role="img" aria-label="' + esc(t('{n} out of 5', { n: r.overall })) + '">' +
        [1, 2, 3, 4, 5].map(function (i) { return '<i' + (i <= r.overall ? ' class="on"' : '') + '></i>'; }).join('') + '</span><b>' + esc(l.name || t('Untitled listing')) + '</b><small>' + esc(day(r.created_at)) + '</small>' +
        (r.hidden ? '<span class="pill st-paused">' + esc(t('Hidden')) + '</span>' : '') + '</div><p>' + esc(r.comment) + '</p>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-rating-hide="' + (r.hidden ? '0' : '1') + '">' + esc(t(r.hidden ? 'Show the comment again' : 'Hide the comment')) + '</button></li>';
    };
    return '<section class="adm-rc"><h2>' + esc(t('Rating comments')) + '</h2><p class="adm-sub">' + esc(t('Hide a comment that names someone, gives a phone number or is abusive. Its stars still count.')) + '</p>' +
      (rs.length ? '<ul class="rc-list">' + rs.map(row).join('') + '</ul>' : '<p class="host-empty-line">' + esc(t('No comments yet.')) + '</p>') + '</section>';
  }

  function listings(d, profById) {
    if (!d.listings.length) return '<p class="host-empty-line">' + esc(t('No listings yet. When a Keeper starts one, it appears here.')) + '</p>';
    var views = {}; ((d.insights || {}).listings || []).forEach(function (x) { views[x.listing_id] = x; });
    var is = { active: function (l) { return l.status !== 'draft' && l.status !== 'removed'; }, live: function (l) { return l.status === 'live'; }, review: function (l) { return l.status === 'review' || l.status === 'changes'; },
      draft: function (l) { return l.status === 'draft'; }, all: function () { return true; } };
    var n = function (k) { return d.listings.filter(is[k]).length; };
    var liveKeepers = {}; d.listings.forEach(function (l) { if (l.status === 'live') liveKeepers[l.owner_id] = 1; });
    var idOk = {}; (d.checks || []).forEach(function (c) { if (c.status === 'passed') idOk[c.keeper_id] = 1; });   // Keepers whose ID passed
    var order = { review: 0, changes: 1, live: 2, paused: 3, draft: 4, removed: 5 };
    var rows = d.listings.filter(is[listFilter]).sort(function (a, b) { return order[a.status] - order[b.status] || (ECS.stepsDone(b) - ECS.stepsDone(a)) || (a.updated_at < b.updated_at ? 1 : -1); });
    var tile = function (icon, v, label, tone) { return '<li><div class="kn"><span class="kn-ic ' + (tone || '') + '">' + H.icon(icon) + '</span><span class="kn-b"><b>' + v + '</b><span>' + esc(t(label)) + '</span></span></div></li>'; };
    return '<ul class="kn-row adm-sum">' + tile('home', n('live'), 'Live listings', 'green') + tile('user', Object.keys(liveKeepers).length, 'Keepers with a live listing', 'green') +
        tile('check', d.listings.filter(function (l) { return l.status === 'review'; }).length, 'Waiting for review', d.listings.some(function (l) { return l.status === 'review'; }) ? 'brass' : '') + tile('pencil', n('draft'), 'Drafts not sent yet') + '</ul>' +
      (noWalks(d).length > 1 ? '<p class="adm-walks">' + esc(t('{n} live places have no walking times yet.', { n: noWalks(d).length })) + ' <button type="button" class="btn btn-ghost btn-sm" data-walks-all>' + esc(t('Work them all out')) + '</button></p>' : '') +
      '<div class="adm-chips" role="group" aria-label="' + esc(t('Show')) + '">' + [['active', 'Sent to us'], ['live', 'Live'], ['review', 'In review'], ['draft', 'Drafts'], ['all', 'All']].map(function (f) {
        return '<button type="button" aria-pressed="' + (listFilter === f[0]) + '" data-list-filter="' + f[0] + '">' + esc(t(f[1])) + ' <span>' + n(f[0]) + '</span></button>';
      }).join('') + '</div>' +
      (rows.length ? '<div class="tbl-wrap"><table class="tbl tbl-l"><thead><tr><th>' + [t('Listing'), t('Keeper'), t('Status'), t('Views, 30 days'), t('Plan'), ''].map(esc).join('</th><th>') + '</th></tr></thead><tbody>' +
      rows.map(function (l) {
        var k = profById[l.owner_id] || {}, cover = l.photos && l.photos[0], price = ECS.priceFrom(l), v = views[l.id];
        return '<tr data-id="' + esc(l.id) + '"><td class="tbl-main">' + (cover ? '<img src="' + esc(cover.url || cover) + '" alt="" loading="lazy">' : '<span class="tbl-noimg">' + H.icon('home') + '</span>') +
          '<span><b>' + esc(l.name || t('Untitled listing')) + '</b><small>' + esc([l.area, price ? t('from {p} a month', { p: H.peso(price) }) : '', (l.photos || []).length + ' ' + t('photos')].filter(Boolean).join(' · ')) + '</small></span></td>' +
          '<td><b>' + esc(k.full_name || k.email || '') + '</b><small>' + esc(ECS.showMobile(l.contact_mobile || k.mobile || '')) + '</small></td>' +
          '<td><span class="pill st-' + l.status + '">' + esc(t(LSTATUS[l.status])) + '</span>' + (l.status === 'draft' ? '<small>' + esc(t('{n} of 6 steps done', { n: ECS.stepsDone(l) })) + '</small>' : '<small>' + esc(day(l.updated_at)) + '</small>') +
            (l.status === 'live' || l.status === 'paused' ? missingLine(l) + walksLine(l) : '') + '</td>' +
          '<td class="tbl-num">' + (l.status === 'live' || l.status === 'paused' ? '<b>' + ((v && v.views) || 0) + '</b><small>' + esc(t('{n} saves', { n: (v && v.saves) || 0 })) + '</small>' : '<span class="tbl-none">–</span>') + '</td>' +
          '<td class="tbl-plan">' + planCell(l, !!idOk[l.owner_id]) + '</td>' +
          '<td class="tbl-act">' + (l.status === 'review' ? '<a class="btn btn-primary btn-sm" href="' + esc(location.pathname) + '?tab=review" data-review-id="' + esc(l.id) + '" data-adm-go data-link>' + esc(t('Review')) + '</a>' :
            l.status === 'live' ? '<a class="btn btn-ghost btn-sm" href="/room/' + l.id + '" data-link>' + esc(t('View')) + '</a><button type="button" class="btn-link" data-unpublish>' + esc(t('Take down')) + '</button>' : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>' : '<p class="host-empty-line">' + esc(t('No listings in this group.')) + '</p>');
  }

  /* ---- Insights: how the site is doing. Visits and searches are counted from the day this page was added. ---- */
  function insights(d) {
    var I = d.insights || { site: [], listings: [] }, listById = {}; d.listings.forEach(function (l) { listById[l.id] = l; });
    var days = []; for (var k = 29; k >= 0; k--) days.push(new Date(Date.now() + 8 * 36e5 - k * 864e5).toISOString().slice(0, 10));
    var at = {}; days.forEach(function (x, i) { at[x] = i; });
    var visits = days.map(function () { return 0; }), nVisit = 0, nSearch = 0, terms = {};
    I.site.forEach(function (s) {
      var i = at[String(s.day).slice(0, 10)]; if (i == null) return;
      if (s.kind === 'visit') { visits[i] += s.n; nVisit += s.n; } else { nSearch += s.n; terms[s.key] = (terms[s.key] || 0) + s.n; }
    });
    var top = Object.keys(terms).map(function (x) { return [x, terms[x]]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 8);
    var seen = I.listings.filter(function (x) { return listById[x.listing_id]; }).sort(function (a, b) { return b.views - a.views; }).slice(0, 6);
    var nViews = I.listings.reduce(function (a, x) { return a + (x.views || 0); }, 0);
    var areas = {}; d.listings.forEach(function (l) { if (l.status === 'live' && l.area) areas[l.area] = (areas[l.area] || 0) + 1; });
    var areaTop = Object.keys(areas).map(function (x) { return [x, areas[x]]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 8);
    var liveKeepers = {}; d.listings.forEach(function (l) { if (l.status === 'live') liveKeepers[l.owner_id] = 1; });
    var tile = function (icon, v, label, tone, hint) { return '<li><div class="kn"><span class="kn-ic ' + (tone || '') + '">' + H.icon(icon) + '</span><span class="kn-b"><b>' + Number(v).toLocaleString('en-PH') + '</b><span>' + esc(t(label)) + '</span>' + (hint ? '<small>' + esc(t(hint)) + '</small>' : '') + '</span></div></li>'; };
    var bars = function (list, empty) {
      if (!list.length) return '<p class="adm-quiet">' + esc(t(empty)) + '</p>';
      var max = list[0][1] || 1;
      return '<ol class="ab">' + list.map(function (x, i) { return '<li><span class="ab-n">' + (i + 1) + '</span><span class="ab-l">' + esc(x[0]) + '</span><span class="ab-bar"><i style="width:' + Math.max(4, Math.round(x[1] / max * 100)) + '%"></i></span><b>' + x[1] + '</b></li>'; }).join('') + '</ol>';
    };
    var vmax = Math.max(4, Math.max.apply(null, visits)), W = 600, Hh = 90, bw = W / 30;
    var chart = '<svg class="av" viewBox="0 0 ' + W + ' ' + Hh + '" preserveAspectRatio="none" role="img" aria-label="' + esc(t('Visits per day, last 30 days')) + '">' + visits.map(function (v, i) {
      var bh = v ? Math.max(3, Math.round(v / vmax * Hh)) : 1.5;
      return '<rect x="' + (i * bw + 2).toFixed(1) + '" y="' + (Hh - bh).toFixed(1) + '" width="' + (bw - 4).toFixed(1) + '" height="' + bh + '" rx="2"' + (v ? '' : ' class="zero"') + '><title>' + esc(day(days[i] + 'T12:00:00') + ': ' + v) + '</title></rect>';
    }).join('') + '</svg><p class="av-axis"><span>' + esc(day(days[0] + 'T12:00:00')) + '</span><span>' + esc(t('Today')) + '</span></p>';
    var card = function (title, sub, body) { return '<section class="kcard"><div class="kcard-h"><h2>' + esc(t(title)) + '</h2></div>' + (sub ? '<p class="adm-quiet">' + esc(t(sub)) + '</p>' : '') + body + '</section>'; };
    return '<ul class="kn-row adm-sum">' + tile('eye', nVisit, 'Visits to the site', 'green', 'last 30 days') + tile('search', nSearch, 'Searches', '', 'last 30 days') + tile('home', nViews, 'Listing pages opened', '', 'last 30 days') + tile('user', Object.keys(liveKeepers).length, 'Keepers with a live listing', 'green') + '</ul>' +
      '<div class="kh-cols adm-cols"><div class="kh-col">' +
        card('Visits per day', '', chart) +
        card('What renters search for', 'The places and words typed into search, most searched first.', bars(top, 'No searches counted yet. They build up as renters use the site.')) +
      '</div><div class="kh-col">' +
        card('Most opened listings', 'Live listings by how often renters opened them.', bars(seen.map(function (x) { return [listById[x.listing_id].name || t('Untitled listing'), x.views]; }), 'No listing has been opened yet. This fills in once listings are live.')) +
        card('Live listings by area', 'Where the supply is.', bars(areaTop, 'No live listings yet.')) +
      '</div></div>' +
      '<p class="adm-quiet">' + esc(t('Visits and searches are counted from 15 Nov 2026. A visit is one browser on one day; the team is not counted.')) + '</p>' +
      clarityShell();
  }

  /* ---- Clarity (Carl, 20 Dec 2026: "add the Clarity summary inside Insights"): how people use the public pages, from
     Microsoft Clarity's last 3 days. api/clarity.js reads it with the Clarity token, which stays on the server, and
     answers admins only. Clarity allows 10 reads a day, so the answer is kept on this device for 3 hours (removed on
     sign out). The links open Clarity itself (Carl's Microsoft sign-in), where the heatmaps and replays are. ---- */
  var CLARITY = 'https://clarity.microsoft.com/projects/view/zvtihg1wd7/', CL_KEEP = 3 * 3600e3, clMem = null, clBusy = null;
  document.addEventListener('ecs:auth', function () { if (!ECS.user) { clMem = null; try { localStorage.removeItem('ecs-clarity'); } catch (e) {} } });
  function clarityShell() {
    var link = function (p, label, main) { return '<a class="btn ' + (main ? 'btn-primary' : 'btn-ghost') + ' btn-sm" href="' + CLARITY + p + '" target="_blank" rel="noopener">' + esc(t(label)) + H.icon('external') + '</a>'; };
    return '<div class="adm-cl" data-clarity><section class="kcard"><div class="kcard-h"><h2>' + esc(t('How people use the pages')) + '</h2></div>' +
      '<p class="adm-quiet">' + esc(t('From Microsoft Clarity, the last 3 days: the public pages, for people who are not signed in.')) + '</p>' +
      '<div data-cl-top><div class="host-loading"><span class="spin"></span></div></div>' +
      '<div class="msg-act">' + link('dashboard', 'Open Clarity', true) + link('heatmaps', 'Heatmaps') + link('impressions', 'Recordings') + '</div></section>' +
      '<div data-cl-more></div></div>';
  }
  function fillClarity(host) {
    if (!host.querySelector('[data-clarity]')) return;
    if (!clMem) { try { clMem = JSON.parse(localStorage.getItem('ecs-clarity') || 'null'); } catch (e) {} }
    if (clMem && clMem.data) showClarity(clMem.data);
    if ((clMem && Date.now() - clMem.got < CL_KEEP) || clBusy) return;
    clBusy = (ECS.accessToken ? ECS.accessToken() : Promise.reject()).then(function (tok) {
      return fetch('/api/clarity', { headers: { Authorization: 'Bearer ' + tok } }).then(function (r) { return r.json(); });
    }).then(function (x) { return x && typeof x === 'object' ? x : { error: 'clarity' }; }, function () { return { error: 'clarity' }; }).then(function (x) {
      clBusy = null;
      if (!x.error) { clMem = { got: Date.now(), data: x }; try { localStorage.setItem('ecs-clarity', JSON.stringify(clMem)); } catch (e) {} }
      showClarity(x.error ? (clMem && clMem.data) || null : x, x.error);
    });
  }
  function showClarity(s, err) {
    var top = document.querySelector('[data-clarity] [data-cl-top]'), more = document.querySelector('[data-clarity] [data-cl-more]');
    if (!top || !more) return;
    var MSG = {
      setup: 'Clarity is not connected yet: its API token goes into Vercel as CLARITY_TOKEN.',
      token: 'Clarity did not accept its API token. Make a new one in Clarity under Settings, Data Export.',
      limit: 'Clarity allows 10 reads a day and today\'s are used up. The numbers come back tomorrow.',
      signin: 'Please sign in again to see the Clarity numbers.', admin: 'Only admins can see the Clarity numbers.',
      clarity: 'Clarity could not be reached just now. Try again later.' };
    var note = function (m) { return '<p class="adm-quiet">' + esc(t(m)) + '</p>'; };
    var when = s && s.at ? new Date(s.at).toLocaleString('en-PH', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
    var foot = s ? note(t('Updated {time}. Team visits are counted here; in Clarity, filter out the custom tag team = yes.', { time: when })) : '';
    if (err && !s) { top.innerHTML = note(MSG[err] || MSG.clarity); more.innerHTML = ''; return; }
    var warn = err ? note(MSG[err] || MSG.clarity) : s.limited ? note(MSG.limit) : '';
    if (!s.sessions) { top.innerHTML = warn + '<div class="kcard-empty">' + H.icon('info') + '<p>' + esc(t('No visits in the last 3 days yet. While the site is closed, only the team\'s visits show here.')) + '</p></div>' + foot; more.innerHTML = ''; return; }
    var fmt = function (n) { return Number(n).toLocaleString('en-PH'); };
    var tile = function (icon, v, label, tone) { return '<li><div class="kn"><span class="kn-ic ' + (tone || '') + '">' + H.icon(icon) + '</span><span class="kn-b"><b>' + esc(v) + '</b><span>' + esc(t(label)) + '</span></span></div></li>'; };
    top.innerHTML = warn + '<ul class="kn-row adm-sum">' +
      tile('eye', fmt(s.sessions), 'Visits', 'green') +
      (s.users != null ? tile('users', fmt(s.users), 'Visitors') : '') +
      (s.pagesPerSession != null ? tile('home', (Math.round(s.pagesPerSession * 10) / 10).toLocaleString('en-PH'), 'Pages per visit') : '') +
      (s.scroll != null ? tile('grid', Math.round(s.scroll) + '%', 'Scrolled down, on average') : '') + '</ul>' + foot;
    var bars = function (list, unit) {
      var max = Math.max.apply(null, list.map(function (x) { return x[1]; }).concat([1]));
      return '<ol class="ab">' + list.map(function (x, i) { return '<li><span class="ab-n">' + (i + 1) + '</span><span class="ab-l">' + esc(x[0]) + '</span><span class="ab-bar"><i style="width:' + Math.max(4, Math.round(x[1] / max * 100)) + '%"></i></span><b>' + esc(fmt(Math.round(x[1] * 10) / 10) + (unit || '')) + '</b></li>'; }).join('') + '</ol>';
    };
    var card = function (title, sub, list, unit) { return list && list.length ? '<section class="kcard"><div class="kcard-h"><h2>' + esc(t(title)) + '</h2></div>' + (sub ? '<p class="adm-quiet">' + esc(t(sub)) + '</p>' : '') + bars(list, unit) + '</section>' : ''; };
    var SIG = [['rage', 'Rage clicks'], ['dead', 'Dead clicks'], ['quickback', 'Quick backs'], ['excessiveScroll', 'Scrolling up and down'], ['errorClicks', 'Error clicks'], ['scriptErrors', 'Script errors']];
    var stuck = SIG.filter(function (x) { var g = s.signals && s.signals[x[0]]; return g && g.pct != null; }).map(function (x) { return [t(x[1]), s.signals[x[0]].pct]; });
    var path = function (u) { return String(u).replace(/^https?:\/\/[^/]+/i, '') || '/'; };
    var left = card('Where people got stuck', 'Share of visits. Rage clicks: one spot tapped again and again. Dead clicks: a tap on something that does nothing. Quick backs: a page left at once. The recordings show each one.', stuck, '%') +
      card('Most visited pages', '', (s.pages || []).map(function (x) { return [path(x[0]), x[1]]; }));
    var right = card('Devices', '', s.devices) + card('Where visitors came from', '', s.referrers) + card('Countries', '', s.countries);
    more.innerHTML = left || right ? '<div class="kh-cols adm-cols"><div class="kh-col">' + left + '</div><div class="kh-col">' + right + '</div></div>' : '';
  }

  /* ---- People table ---- */
  /* Renters that Keepers blocked (26 Dec 2026): three different Keepers pause someone by itself; the team decides. */
  var WHY_BLOCK = { rude: ['Rude or making fun', 'Bastos o nanunukso'], spam: ['Spam', 'Spam'], money: ['Asked for money or private details', 'Humingi ng pera o pribadong detalye'], other: ['Something else', 'Iba pa'] };
  function blockedRenters(d, listById, profById) {
    var by = {}, order = [], pause = {}; (d.pauses || []).forEach(function (x) { pause[x.renter_id] = x; });
    (d.blocks || []).forEach(function (b) { if (!by[b.renter_id]) { by[b.renter_id] = []; order.push(b.renter_id); } by[b.renter_id].push(b); });
    (d.pauses || []).forEach(function (x) { if (!by[x.renter_id]) { by[x.renter_id] = []; order.push(x.renter_id); } });
    if (!order.length) return '';
    var rank = function (id) { var x = pause[id]; return x && !x.decision ? 0 : x && x.decision === 'stay' ? 2 : 1; };
    order.sort(function (a, b) { return rank(a) - rank(b); });
    return '<section class="fx-blocks"><h2>' + esc(tr('Blocked renters', 'Mga na-block na renter')) + '</h2><p>' + esc(tr('When 3 Keepers block someone, they are paused until you decide.', 'Kapag 3 Keeper ang nag-block sa isang tao, naka-pause siya hanggang magpasya ka.')) + '</p>' + order.map(function (id) {
      var bs = by[id], x = pause[id], p = profById[id] || {}, n = bs.length, on = x && x.decision !== 'back';
      var st = !x ? ['', tr('Can still write', 'Nakakapagsulat pa')] : !x.decision ? ['hot', tr('Paused, waiting for you', 'Naka-pause, hinihintay ka')] : x.decision === 'stay' ? ['hot', tr('Paused', 'Naka-pause')] : ['', tr('Can write again', 'Puwede na ulit magsulat')];
      return '<article class="fx-adm" data-renter="' + esc(id) + '"><header><h3>' + esc(p.full_name || p.email || t('(no name yet)')) + '</h3><span class="fx-st ' + st[0] + '">' + esc(st[1]) + '</span><p>' + esc(n === 1 ? tr('Blocked by 1 Keeper', 'Na-block ng 1 Keeper') : tr('Blocked by ' + n + ' Keepers', 'Na-block ng ' + n + ' Keeper')) + '</p></header>' +
        bs.map(function (b) { var q = d.inquiries.filter(function (y) { return y.id === b.inquiry_id; })[0] || {}, w = WHY_BLOCK[b.reason]; return '<blockquote><small>' + esc([q.listing_name || (listById[q.listing_id] || {}).name, day(b.created_at), w ? tr(w[0], w[1]) : ''].filter(Boolean).join(', ')) + '</small>' + esc(q.message || t('(no message)')) + '</blockquote>'; }).join('') +
        (on ? '<div class="fx-adm-do">' + (x.decision ? '' : '<button type="button" class="btn btn-primary" data-renter-stay>' + esc(tr('Keep them paused', 'Panatilihing naka-pause')) + '</button>') + '<button type="button" class="btn btn-ghost" data-renter-back>' + esc(tr('Let them write again', 'Hayaang magsulat ulit')) + '</button></div>' : '') + '</article>';
    }).join('') + '</section>';
  }
  function people(d, nList, nLead) {
    var rows = d.profiles.slice().sort(function (a, b) { return a.created_at < b.created_at ? 1 : -1; });
    return '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>' + [t('Name'), t('Type'), t('Email'), t('Mobile'), t('Activity'), t('Joined')].map(esc).join('</th><th>') + '</th></tr></thead><tbody>' +
      rows.map(function (p) {
        var type = p.role === 'admin' ? 'Admin' : nList[p.id] ? 'Keeper' : 'Renter';
        var act = [nList[p.id] ? t('{n} listings', { n: nList[p.id] }) : '', nLead[p.id] ? t('{n} messages sent', { n: nLead[p.id] }) : ''].filter(Boolean).join(' · ');
        return '<tr><td><b>' + esc(p.full_name || t('(no name yet)')) + '</b></td><td><span class="pill ty-' + type.toLowerCase() + '">' + esc(t(type)) + '</span></td>' +
          '<td>' + (p.email ? '<a href="mailto:' + esc(p.email) + '">' + esc(p.email) + '</a>' : '') + '</td><td>' + (p.mobile ? '<a href="tel:' + esc(p.mobile) + '">' + esc(ECS.showMobile(p.mobile)) + '</a>' : '') + '</td>' +
          '<td>' + esc(act || t('Signed up')) + '</td><td>' + esc(day(p.created_at)) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  // Move a lead to another stage: the card moves at once, the save follows; if the save fails the card goes back.
  function moveLead(host, id, stage) {
    var q = data && data.inquiries.filter(function (x) { return String(x.id) === String(id); })[0];
    if (!q || q.status === stage) return;
    var was = q.status;
    q.status = stage; rev++; paint(host, data);
    ECS.setLead(id, { status: stage }).then(function () { rev++; H.toast(t('Lead moved')); })
      .catch(function (x) { q.status = was; if (host.querySelector('.adm')) paint(host, data); H.toast(x.message); });
  }

  function bind(host) {
    // Tabs and the number tiles: swap the body from the data already loaded, with no reload.
    host.addEventListener('click', function (e) {
      var a = e.target.closest('.adm-tabs a, a[data-adm-go]'); if (!a || !data || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
      e.preventDefault(); e.stopPropagation();
      var to = a.getAttribute('href');
      if (to !== location.pathname + location.search) history.pushState(null, '', to);
      if (a.dataset.room) leadFilter = 'all';
      paint(host, data); window.scrollTo(0, 0);
      if (a.dataset.room) {   // from a room to its inquiries: the board, searched for that room
        var f = host.querySelector('[data-adm-search]'); if (f) { f.value = a.dataset.room; f.dispatchEvent(new Event('input', { bubbles: true })); }
      }
      if (a.dataset.reviewId) {   // from a room to its review: that card, not the first one
        var card = Array.from(host.querySelectorAll('.rvc')).filter(function (c) { return c.dataset.id === a.dataset.reviewId; })[0], pick = Array.from(host.querySelectorAll('.case-nav button')).filter(function (b) { return b.dataset.review === a.dataset.reviewId; })[0];
        if (pick) pick.click();
        if (card) { card.tabIndex = -1; card.focus({ preventScroll: true }); }
      }
    }, true);
    // Search: hides the cards and rows on this page that do not contain the words typed.
    host.addEventListener('input', function (e) {
      var box = e.target.closest('[data-adm-search]'); if (!box) return;
      var words = box.value.toLowerCase().split(/\s+/).filter(Boolean), shown = 0;
      var items = host.querySelectorAll('.adm-body .lead, .adm-body tbody tr');
      Array.prototype.forEach.call(items, function (el) {
        var txt = (el.textContent + ' ' + Array.prototype.map.call(el.querySelectorAll('textarea, a[href^="mailto:"]'), function (x) { return x.value || x.getAttribute('href'); }).join(' ')).toLowerCase();
        var hit = words.every(function (w) { return txt.indexOf(w) >= 0; });
        if (hit) { el.removeAttribute('data-hide'); shown++; } else el.setAttribute('data-hide', '');
      });
      var none = host.querySelector('.adm-none'); if (none) none.remove();
      if (words.length && !shown && items.length) host.querySelector('.adm-body').insertAdjacentHTML('beforeend', '<p class="adm-none">' + esc(t('Nothing on this page matches.')) + '</p>');
    });

    /* Drag a lead card onto another column. Typing in the note, picking a stage and tapping a link stay ordinary. */
    var dragId = null;
    host.addEventListener('pointerdown', function (e) {
      var c = e.target.closest('.m-board .lead'); if (c) c.draggable = !e.target.closest('textarea,select,a');
    });
    host.addEventListener('dragstart', function (e) {
      var c = e.target.closest && e.target.closest('.lead'); if (!c) return;
      dragId = c.getAttribute('data-id');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', dragId);
      setTimeout(function () { c.classList.add('dragging'); }, 0);
    });
    var over = function (col) { Array.prototype.forEach.call(host.querySelectorAll('.col.over'), function (x) { if (x !== col) x.classList.remove('over'); }); if (col) col.classList.add('over'); };
    host.addEventListener('dragover', function (e) {
      if (!dragId) return;
      var col = e.target.closest('.col'); over(col);
      if (col) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; }
    });
    host.addEventListener('drop', function (e) {
      if (!dragId) return;
      var col = e.target.closest('.col'), id = dragId; dragId = null; over(null);
      if (!col) return;
      e.preventDefault();
      moveLead(host, id, col.getAttribute('data-stage'));
    });
    host.addEventListener('dragend', function () {
      dragId = null; over(null);
      Array.prototype.forEach.call(host.querySelectorAll('.lead.dragging'), function (x) { x.classList.remove('dragging'); });
    });

    host.addEventListener('change', function (e) {
      var bad = e.target.closest('[data-photo-bad]');
      if (bad) {   // rewrite the lines about photos, keep whatever else is typed in the note
        var bc = bad.closest('.rvc'), nt = bc.querySelector('[data-note]'), keep = nt.value.split('\n').filter(function (x) { return x.trim() && !/^Photo \d+( \([^)]*\))?: /.test(x); });
        nt.value = keep.concat(Array.prototype.filter.call(bc.querySelectorAll('[data-photo-bad]'), function (s) { return s.value; }).map(function (s) { return s.getAttribute('data-photo-bad') + ': ' + s.value; })).join('\n').slice(0, 500);
        return;
      }
      var pl = e.target.closest('[data-plan], [data-plan-until]');
      if (pl) {
        var tr = pl.closest('tr'), sel = tr.querySelector('[data-plan]'), dt = tr.querySelector('[data-plan-until]');
        if (sel.value && !dt.value) { var d6 = new Date(); d6.setMonth(d6.getMonth() + 6); dt.value = d6.getFullYear() + '-' + ('0' + (d6.getMonth() + 1)).slice(-2) + '-' + ('0' + d6.getDate()).slice(-2); }
        ECS.setPlan(tr.getAttribute('data-id'), sel.value, dt.value).then(function () { H.toast(sel.value ? t('Plan saved') : t('Plan removed')); sel.blur(); dt.blur(); return reload(host); }).catch(function (x) { H.toast(x.message); });
        return;
      }
      var s = e.target.closest('[data-lead-stage]'); if (!s) return;
      moveLead(host, s.closest('.lead').getAttribute('data-id'), s.value);
    });
    host.addEventListener('focusout', function (e) {
      var n = e.target.closest('[data-lead-note]'); if (!n || n.value === n.defaultValue) return;
      var id = n.closest('.lead').getAttribute('data-id'), note = n.value.trim() || null;
      ECS.setLead(id, { admin_note: note }).then(function () {
        n.defaultValue = n.value; H.toast(t('Note saved'));
        var q = data && data.inquiries.filter(function (x) { return String(x.id) === String(id); })[0]; if (q) q.admin_note = note;
      }).catch(function (x) { H.toast(x.message); });
    });
    host.addEventListener('click', function (e) {
      var b;
      if ((b = e.target.closest('[data-lead-filter]'))) { leadFilter = b.getAttribute('data-lead-filter'); paint(host, data); }
      else if ((b = e.target.closest('[data-list-filter]'))) { listFilter = b.getAttribute('data-list-filter'); paint(host, data); }
      else if ((b = e.target.closest('[data-walks], [data-walks-all]'))) {
        var list = b.hasAttribute('data-walks-all') ? noWalks(data) : ((data && data.listings) || []).filter(function (x) { return x.id === b.getAttribute('data-walks'); });
        if (!list.length) return;
        b.disabled = true; rev++;
        var done = 0, say = function (i, n) { b.textContent = list.length > 1 ? t('Working them out… {a} of {b}', { a: done + 1, b: list.length }) : t('Working them out… {a} of {b}', { a: i, b: n }); };
        list.reduce(function (p, l) {
          return p.then(function () { return workOut(l, say); }).then(function (w) { return ECS.saveWalks(l.id, w); }).then(function () { done++; });
        }, Promise.resolve()).then(function () { H.toast(t('Walking times saved.')); return reload(host); }, function (x) { b.disabled = false; b.textContent = t('Work them out'); H.toast(x.message); });
      }
      else if ((b = e.target.closest('[data-approve], [data-changes]'))) {
        var card = b.closest('.rvc'), note = card.querySelector('[data-note]'), yes = b.hasAttribute('data-approve');
        if (!yes && note.value.trim().length < 5) { note.focus(); H.toast(t('Write a short note so the Keeper knows what to change.')); return; }
        if (yes && !window.confirm(t('Publish this listing? Renters will see it right away.'))) return;
        b.disabled = true; rev++;
        // Approving saves the walks along the streets with it (worked out while the card was open; waited for if not
        // done yet). If they cannot be had, it is published anyway and the cards show the estimate until they are.
        var id = card.getAttribute('data-id'), rl = ((data && data.listings) || []).filter(function (x) { return x.id === id; })[0];
        var need = yes && rl && typeof rl.lat === 'number' && !walksOk(rl);
        if (need) H.toast(t('Working out the walking times…'));
        (need ? workOut(rl).then(null, function () { return null; }) : Promise.resolve(null)).then(function (walks) {
          return ECS.review(id, yes ? 'live' : 'changes', yes ? null : note.value.trim(), walks).then(function () { return walks; });
        }).then(function (walks) {
          H.toast(!yes ? t('Sent back with your note.') : need && !walks ? t('Published. The Keeper has been emailed. The walking times could not be worked out: work them out under Listings.') : t('Published. The Keeper has been emailed.'));
          note.blur(); return reload(host);
        }).catch(function (x) { b.disabled = false; H.toast(x.message); });
      }
      else if ((b = e.target.closest('[data-pass], [data-fail]'))) {
        var vc = b.closest('.vc'), cid = vc.getAttribute('data-check'), pass = b.hasAttribute('data-pass');
        var why = vc.querySelector('[data-why]'), last4 = vc.querySelector('[data-last4]'), reason = why.value.trim();
        if (pass) {
          if (!/^[A-Za-z0-9]{2,4}$/.test(last4.value.replace(/[^A-Za-z0-9]/g, ''))) { last4.focus(); H.toast(t('Type the last 2 to 4 letters or numbers of the ID number.')); return; }
          if (!window.confirm(t('Give the Verified Keeper mark? The Keeper is emailed, and the photos are deleted.'))) return;
        } else {
          if (reason.length < 5) { why.focus(); H.toast(t('Write the reason, so the Keeper knows what to send again.')); return; }
          if (!window.confirm(t('Send this back? The Keeper is emailed, and the photos are deleted.'))) return;
        }
        var cur = ((data && data.checks) || []).filter(function (x) { return x.id === cid; })[0] || {};
        b.disabled = true; rev++;
        ECS.decideCheck(cid, { passed: pass, last4: last4.value, reason: reason, paths: (cur.files || []).map(function (f) { return f.path; }) }).then(function () {
          H.toast(pass ? t('Passed. The Keeper has been emailed.') : t('Sent back with your note.'));
          why.blur(); last4.blur(); return reload(host);
        }).catch(function (x) { b.disabled = false; H.toast(x.message); });
      }
      else if ((b = e.target.closest('[data-photos-ok]'))) {
        var box = b.closest('[data-photos-of]'), pl2 = ((data && data.listings) || []).filter(function (x) { return x.id === box.getAttribute('data-photos-of'); })[0];
        var good = Array.prototype.filter.call(box.querySelectorAll('input'), function (x) { return x.checked; }).map(function (x) { return x.value; });
        b.disabled = true; rev++;
        ECS.approvePhotos(pl2.id, pl2.photos.filter(function (p) { return !p.wait || good.indexOf(p.path || p.url) >= 0; }).map(function (p) { var o = Object.assign({}, p); delete o.wait; return o; }))
          .then(function () { H.toast(tr('Saved. Renters see the approved photos now.', 'Na-save. Nakikita na ng mga renter ang inaprubahang litrato.')); return reload(host); }).catch(function (x) { b.disabled = false; H.toast(x.message); });
      }
      else if ((b = e.target.closest('[data-renter-stay], [data-renter-back]'))) {
        var stay = b.hasAttribute('data-renter-stay'); b.disabled = true; rev++;
        ECS.decideRenter(b.closest('[data-renter]').getAttribute('data-renter'), stay).then(function () { H.toast(stay ? tr('They stay paused.', 'Mananatiling naka-pause.') : tr('They can write to Keepers again.', 'Puwede na siyang magsulat sa mga Keeper.')); return reload(host); })
          .catch(function (x) { b.disabled = false; H.toast(x.message); });
      }
      else if ((b = e.target.closest('[data-adm-csv]'))) download(b.getAttribute('data-adm-csv'));
      else if ((b = e.target.closest('[data-rating-hide]'))) {
        var hide = b.getAttribute('data-rating-hide') === '1'; b.disabled = true; rev++;
        ECS.hideRating(b.closest('[data-rating]').getAttribute('data-rating'), hide).then(function () { H.toast(t(hide ? 'Comment hidden' : 'Comment shown again')); return reload(host); })
          .catch(function (x) { b.disabled = false; H.toast(x.message); });
      } else if ((b = e.target.closest('[data-unpublish]'))) {
        if (!window.confirm(t('Take this listing down? Renters will no longer see it.'))) return;
        ECS.review(b.closest('tr').getAttribute('data-id'), 'removed', null).then(function () { H.toast(t('Listing taken down')); return reload(host); }).catch(function (x) { H.toast(x.message); });
      }
    });
  }
})();
