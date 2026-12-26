/* ECStay — Messages (/messages, /messages/<conversation id>), for anyone signed in.
 * One inbox for both sides: conversations about rooms you asked about (you are the renter) and about your own
 * listings (you are the Keeper). Admins also see conversations where the ECStay team answers (sample rooms).
 * Left: the list of conversations. Right: the open conversation, the room it is about, and the reply box.
 * Data comes from accounts.js (ECS.threads, ECS.sendReply).
 * The Airbnb way (Carl, 10 Dec 2026: "go step 4"): white, plain rows, the room's photo as each row's picture, grey
 * bubbles for the other side and ink ones for you, a round Send button, the room on the right on a wide screen.
 * New class names under .mx (the old .inbox / .msg-* names carry 300+ old rules). No Kapi (Carl: About and 404 only). */
(function () {
  var MV = (window.MsgView = {});
  var $ = function (s, r) { return (r || document).querySelector(s); };
  function esc(s) { return H.esc(s); }
  var timer = null, state = null;
  var EMOJI = [['Smileys', '😀 😃 😄 😁 😆 😅 😂 🤣 🙂 😉 😊 😇 🥰 😍 😘 😋 😜 🤗 🤔 😐 😴 😌 😎 🥳 😮 😢 😭 😠 😳 🥺 😬 🤒'], ['Hands', '👍 👎 👌 🙏 👏 🙌 💪 🤝 👋 ✌️ 🤞 👉 👈 👆 👇 ✍️'], ['Hearts', '❤️ 🧡 💛 💚 💙 💜 🤍 💕 💖 ✨ 🎉 🔥 ⭐ 💯 🌸 🌞'], ['Home', '🏠 🏡 🏢 🛏️ 🛋️ 🚪 🔑 🚿 🚽 🧺 🧹 📶 💡 💧 ❄️ 🍳 🚗 🛵 🚌 🎒 📚 💼 🐶 🐱'], ['Signs', '✅ ❌ ⏰ 📅 📍 💰 💵 🧾 📷 📞 📱 ✉️ ❓ ❗ 🆗 🚫']];
  var RX_NAME = { '❤️': 'Love', '😆': 'Haha', '😮': 'Wow', '😢': 'Sad', '😠': 'Angry', '👍': 'Like' };
  function myId() { return ECS.user ? ECS.user.id : ''; }
  // The reactions under one message: one chip per emoji with its count; the reader's own is marked.
  function chips(m) {
    var by = {}, order = [];
    (m.reacts || []).forEach(function (r) { if (!by[r.emoji]) { by[r.emoji] = { n: 0, mine: false }; order.push(r.emoji); } by[r.emoji].n++; if (r.user === myId()) by[r.emoji].mine = true; });
    return order.map(function (e) {
      return '<button type="button" class="mx-rx' + (by[e].mine ? ' mine' : '') + '" data-rx=""' + esc(e) + '" aria-pressed="' + by[e].mine + '" aria-label="' + esc(t(RX_NAME[e] || 'Reaction') + (by[e].n > 1 ? ' ' + by[e].n : '') + (by[e].mine ? ' · ' + t('Tap to remove') : '')) + '">' + e + (by[e].n > 1 ? '<b>' + by[e].n + '</b>' : '') + '</button>';
    }).join('');
  }

  function when(d) {
    var x = new Date(d), n = new Date();
    if (x.toDateString() === n.toDateString()) return x.toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' });
    return x.toLocaleDateString('en-PH', { month: 'short', day: 'numeric' });
  }
  function dayLabel(d) {
    var x = new Date(d), n = new Date(), y = new Date(n.getTime() - 864e5);
    if (x.toDateString() === n.toDateString()) return t('Today');
    if (x.toDateString() === y.toDateString()) return t('Yesterday');
    return x.toLocaleDateString('en-PH', { weekday: 'long', month: 'long', day: 'numeric' });
  }
  function initials(n) { return String(n || '?').trim().split(/\s+/).slice(0, 2).map(function (w) { return w.charAt(0).toUpperCase(); }).join(''); }
  function firstName(n) { return String(n || '').trim().split(/\s+/)[0] || ''; }

  /* Who is on the other side, in words the reader understands. */
  function other(th) {
    if (th.role === 'renter') return th.q.listing_id ? t('Keeper of {room}', { room: th.room.name }) : t('ECStay team');
    return th.q.renter_name || t('Renter');
  }
  function roleTag(th) { return th.role === 'renter' ? t('You asked') : th.role === 'keeper' ? t('Your listing') : t('Team'); }
  function who(th, m) {
    if (m.sender_role === th.role) return t('You');
    if (m.sender_role === 'renter') return firstName(th.q.renter_name) || t('Renter');
    return m.sender_role === 'keeper' ? t('Keeper') : t('ECStay team');
  }
  function emptyIcon() { return '<span class="mx-empty-ic" aria-hidden="true">' + H.duo('chat-circle-dots') + '</span>'; }
  function cover(th) { return th.room.photo ? '<img src="' + esc(H.photo(th.room.photo, 640)) + '" alt="" loading="lazy">' : H.icon('home'); }

  /* `embed`: the inbox sits inside the Keeper home. It then stays on that page (the address does not change) and
   * leaves out its own way back. */
  var embed = false;
  // `pre`: conversations the page already loaded (the Keeper home): drawn at once, so there is only one loading spinner.
  MV.render = function (host, id, inside, pre) {
    clearInterval(timer); embed = !!inside;
    if (!ECS.enabled()) { App.go('/list'); return; }
    var known = state && state.list && ECS.user && state.uid === ECS.user.id;
    if (!known && pre && ECS.user) { state = { host: host, list: pre, id: id || null, filter: 'all', uid: ECS.user.id }; known = true; }
    host.innerHTML = (window.HostView && !embed ? HostView.demoBar() : '') + '<div class="mx">' + (known ? '' : '<div class="mx-load"><span class="spin"></span></div>') + '</div>';
    if (known) { state.host = host; state.id = id || null; state.blocked = false; paint(); }
    ECS.session().then(function (s) {
      if (!s) { App.go('/signin?next=' + encodeURIComponent(location.pathname)); return; }
      return ECS.threads().then(function (list) {
        var same = known && JSON.stringify(state.list.map(function (x) { return [x.q.id, x.msgs.length, x.rsig]; })) === JSON.stringify(list.map(function (x) { return [x.q.id, x.msgs.length, x.rsig]; }));
        // Nothing new: keep what is on screen (the open reply box is tied to it).
        if (!same) { state = { host: host, list: list, id: known ? state.id : id || null, query: known ? state.query : '', filter: known ? state.filter : 'all', uid: s.user.id }; paint(true); }
        // Quiet refresh while the page is open, so a reply from the other side shows up.
        timer = setInterval(function () {
          if (!document.body.contains($('.mx', host))) { clearInterval(timer); return; }
          if (document.hidden) return;
          ECS.threads().then(function (fresh) {
            var before = JSON.stringify(state.list.map(function (x) { return [x.q.id, x.msgs.length, x.rsig]; }));
            state.list = fresh;
            if (before !== JSON.stringify(fresh.map(function (x) { return [x.q.id, x.msgs.length, x.rsig]; }))) {
              var openBefore = $('.mx-flow', host) ? $('.mx-flow', host).querySelectorAll('.mx-msg').length : 0;
              paint(true);
              var bubs = $('.mx-flow', host) ? $('.mx-flow', host).querySelectorAll('.mx-msg') : [];
              var last = bubs.length > openBefore && openBefore ? bubs[bubs.length - 1] : null;
              if (last && last.classList.contains('theirs')) { last.classList.add('mx-in'); if (window.Motion) Motion.sound('bubble', last); }
            }
          }).catch(function () {});
        }, 20000);
      });
    }).catch(function (x) { host.innerHTML = '<div class="mx"><p class="mx-error">' + esc(x.message) + '</p></div>'; });
  };

  function paint(keepDraft) {
    var host = state.host, list = state.list;
    var draft = keepDraft && $('.mx-box textarea', host) ? $('.mx-box textarea', host).value : '';
    var sideAt = $('.mx-side', host) ? $('.mx-side', host).scrollTop : 0;
    // The filter is for someone who really has both kinds of conversation (the demo's two examples do not count).
    var real = list.filter(function (x) { return !x.q.example; });
    var hasBoth = real.some(function (x) { return x.role === 'renter'; }) && real.some(function (x) { return x.role !== 'renter'; });
    if (!hasBoth) state.filter = 'all';
    // Renters this Keeper blocked are out of the list; one line under it opens them (to undo a block).
    var hidden = list.filter(function (x) { return x.q.blocked; });
    if (!hidden.length) state.blocked = false;
    var shown = list.filter(function (x) { return !!x.q.blocked === !!state.blocked && ( state.filter === 'all' || (state.filter === 'renter' ? x.role === 'renter' : x.role !== 'renter')); });
    // The way back: Keepers return to their Keeper home, renters to their account page.
    // (The demo's example conversation "as a Keeper" does not make a renter a Keeper.)
    var keeper = real.some(function (x) { return x.role === 'keeper'; }) || (ECS.user && ECS.user.role === 'admin');
    var keeperSide = !!(keeper || H.store.get('ecs-keeper', false));   // a Keeper with no conversation yet is still a Keeper
    var wide = window.matchMedia('(min-width: 900px)').matches;
    var open = list.filter(function (x) { return x.q.id === state.id; })[0] || (wide && !state.id ? shown[0] : null);
    if (open) ECS.markSeen(open);   // what is on screen has been read
    // A row says whose conversation it is only when the rows on screen differ; when every row would carry the same
    // tag, none does.
    var mixed = hasBoth && shown.some(function (x) { return x.role === 'renter'; }) && shown.some(function (x) { return x.role !== 'renter'; });
    // Nothing at all yet: one column with the title and what will show here, no empty conversation pane beside it.
    var empty = !list.length;

    $('.mx', host).outerHTML =
      '<div class="mx' + (open && state.id ? ' is-open' : '') + (empty ? ' is-empty' : '') + (embed ? ' mx-embed' : '') + '">' +
        '<aside class="mx-side">' +
          '<div class="mx-side-top"><a class="mx-home" href="/host" data-link>' + H.icon('arrow-left') + '<span>' + esc(t(embed || keeperSide ? 'Keeper home' : 'Your account')) + '</span></a>' +
            '<h1>' + esc(t('Messages')) + '</h1>' +
            (hasBoth ? '<div class="mx-chips" role="tablist">' + [['all', 'All'], ['renter', 'Rooms I asked about'], ['keeper', 'My listings']].map(function (o) {
              return '<button type="button" role="tab" aria-selected="' + (state.filter === o[0]) + '" class="mx-chip" data-msg-filter="' + o[0] + '">' + esc(t(o[1])) + '</button>';
            }).join('') + '</div>' : '') +
            (shown.length ? '<input type="search" class="mx-find" aria-label="' + esc(t('Search conversations')) + '" placeholder="' + esc(t('Search conversations')) + '"><p class="mx-miss" role="status" hidden>' + esc(t('No matching conversations')) + '</p>' : '') +
          '</div>' +
          (shown.length ? '<ul class="mx-list">' + shown.map(function (th) {
            var last = th.msgs[th.msgs.length - 1], unread = ECS.unread(th);
            return '<li><a href="/messages/' + esc(th.q.id) + '" data-link class="mx-row' + (open && open.q.id === th.q.id ? ' on' : '') + (th.waiting ? ' waiting' : '') + (unread ? ' unread' : '') + '"' + (open && open.q.id === th.q.id ? ' aria-current="true"' : '') + '>' +
              '<span class="mx-pic">' + cover(th) + '</span>' +
              '<span class="mx-row-b"><span class="mx-row-top"><b>' + esc(other(th)) + '</b><time>' + esc(when(last.created_at)) + '</time></span>' +
                '<span class="mx-row-last">' + esc((last.sender_role === th.role ? t('You') + ': ' : '') + (last.body || t('(no message)'))) + '</span>' +
                '<span class="mx-row-room">' + esc(th.room.name) + (mixed ? '<span aria-hidden="true"> · </span>' + esc(roleTag(th)) : '') + '</span>' +
                (unread ? '<span class="x-sr">' + esc(t('New message')) + '</span>' : th.waiting && th.role !== 'renter' ? '<span class="x-sr">' + esc(t('Waiting for your reply')) + '</span>' : '') + '</span>' +
              (unread ? '<span class="mx-dot" aria-hidden="true"></span>' : '') + '</a></li>';
          }).join('') + '</ul>' :
            // Nothing yet. A Keeper is told what will arrive here; a renter is pointed to the rooms.
            (embed || keeperSide ? '<div class="mx-empty">' + emptyIcon() + '<h2>' + esc(t('No messages yet')) + '</h2>' +
              '<p>' + esc(t('When a renter asks about your listing, the message shows here and we email you.')) + '</p></div>' :
            '<div class="mx-empty">' + emptyIcon() + '<h2>' + esc(t('No messages yet')) + '</h2>' +
              '<p>' + esc(t('When you ask a Keeper about a room, or a renter asks about your listing, the conversation shows here.')) + '</p>' +
              '<a class="mx-btn" href="/rooms" data-link>' + esc(t('Find a room')) + '</a></div>')) +
          (hidden.length ? '<div class="fx-hidden">' + (state.blocked ? '' : esc(hidden.length === 1 ? t('1 blocked renter.') : t('{n} blocked renters.', { n: hidden.length })) + ' ') + '<button type="button" class="mx-link" data-fx-hidden>' + esc(t(state.blocked ? 'Back to all messages' : 'See')) + '</button></div>' : '') +
        '</aside>' +
        (empty ? '' : '<section class="mx-main">' + (open ? thread(open) : (shown.length ? '<div class="mx-pick">' + emptyIcon() + '<p>' + esc(t('Choose a conversation to read it.')) + '</p></div>' : '')) + '</section>') +
      '</div>';

    var root = $('.mx', host);
    var find = $('.mx-find', root);
    if (find) {
      find.value = state.query || '';
      find.oninput = function () {
        state.query = find.value;
        var needle = find.value.trim().toLowerCase(), matches = 0;
        root.querySelectorAll('.mx-list > li').forEach(function (item, i) {
          var th = shown[i];
          var hit = !needle || [other(th), th.room.name].concat(th.msgs.map(function (m) { return m.body; })).join(' ').toLowerCase().indexOf(needle) >= 0;
          item.hidden = !hit;
          if (hit) matches++;
        });
        $('.mx-miss', root).hidden = !!matches;
      };
      find.oninput();
    }
    // Inside the Keeper home, the count beside "Messages" follows the inbox (it drops as renters are answered).
    if (embed) {
      var nWait = list.filter(function (x) { return x.role === 'keeper' && x.waiting && !x.q.blocked; }).length;
      Array.prototype.forEach.call(document.querySelectorAll('.hz [data-tab="messages"], .site-header [data-ktab="messages"]'), function (b) {
        var n = b.querySelector('.hz-n');
        if (!nWait) { if (n) n.remove(); return; }
        if (!n) { n = document.createElement('b'); n.className = 'hz-n'; b.appendChild(n); }
        n.textContent = nWait; n.removeAttribute('title');
      });
    }
    // The inbox fills the screen under whatever sits above it (top bar, demo bar).
    root.style.setProperty('--mx-h', 'calc(100dvh - ' + Math.round(root.getBoundingClientRect().top + window.scrollY) + 'px)');
    if (sideAt && $('.mx-side', root)) $('.mx-side', root).scrollTop = sideAt;
    root.addEventListener('click', function (e) {
      // Another conversation opens in place: no page load, the list stays where it was.
      var r = e.target.closest('.mx-row');
      if (r && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
        e.preventDefault(); e.stopPropagation();
        var nid = r.getAttribute('href').split('/').pop();
        if (nid !== state.id && !embed) history.pushState(history.state, '', r.getAttribute('href'));
        state.id = nid; paint();
        return;
      }
      var f = e.target.closest('[data-msg-filter]');
      if (f) { state.filter = f.getAttribute('data-msg-filter'); state.id = null; if (!embed) history.replaceState(history.state, '', '/messages'); paint(); return; }
      // Inside the Keeper home, the arrow on a phone goes back to the list without leaving the page.
      var bk = embed && e.target.closest('.mx-back');
      if (bk) { e.preventDefault(); e.stopPropagation(); state.id = null; paint(); return; }
      if (e.target.closest('[data-fx-hidden]')) { state.blocked = !state.blocked; state.id = null; paint(); return; }
      // Block or report the renter on screen, or undo a block
      var bk2 = open && window.Flows && e.target.closest('[data-fx-block],[data-fx-report]');
      if (bk2) {
        Flows.block(open, bk2.hasAttribute('data-fx-report'), function () {
          open.q.blocked = true; if (!embed) state.id = open.q.id;   // it stays on screen with its Undo; the list leaves it out
          paint(); document.dispatchEvent(new CustomEvent('ecs:blocked', { detail: { id: open.q.id } }));
        });
        return;
      }
      var ub = open && e.target.closest('[data-fx-unblock]');
      if (ub) { ub.disabled = true; ECS.unblockRenter(open.q.id).then(function () { open.q.blocked = false; state.blocked = false; paint(); }).catch(function (x) { ub.disabled = false; H.toast(x.message); }); return; }
      // The Keeper marks (or unmarks) a renter as moved in; the renter rates their stay.
      var mv = open && e.target.closest('[data-moved]');
      if (mv) {
        mv.disabled = true;
        ECS.markMovedIn(open.q.id, mv.getAttribute('data-moved') === '1').then(function (at) {
          open.q.moved_in_at = at || null; paint(true);
          // Moved in: which room or bed did they take? One tap takes it off the free count.
          if (at && window.Flows && ECS.freeCounts()) ECS.listing(open.q.listing_id).then(function (pl) { if (pl && (pl.status === 'live' || pl.status === 'paused')) Flows.whichTaken(pl, firstName(open.q.renter_name) || t('this renter')); }).catch(function () {});
        })
          .catch(function (x) { mv.disabled = false; H.toast(x.message); });
        return;
      }
      var rt = open && e.target.closest('[data-rate]');
      if (rt && window.RoomView && RoomView.rate) {
        ECS.myStays().then(function (ss) {
          var s = ss.filter(function (x) { return x.inquiry_id === open.q.id; })[0];
          if (s) RoomView.rate(s, function () { RoomView.refreshRatings(); });
        }).catch(function (x) { H.toast(x.message); });
      }
    });
    if (open) bindThread(root, open, draft);
  }

  function thread(th) {
    var q = th.q, room = th.room, lastDay = '';
    var bubbles = th.msgs.map(function (m) {
      var mine = m.sender_role === th.role, d = dayLabel(m.created_at), head = '';
      if (d !== lastDay) { head = '<li class="mx-day"><span>' + esc(d) + '</span></li>'; lastDay = d; }
      return head + '<li class="mx-msg ' + (mine ? 'mine' : 'theirs') + '" data-mid="' + esc(m.target || '') + '">' +
        (mine ? '' : '<span class="mx-av" aria-hidden="true">' + esc(m.sender_role === 'renter' ? initials(q.renter_name) : m.sender_role === 'keeper' ? 'K' : 'EC') + '</span>') +
        '<div class="mx-m"><p class="mx-who">' + esc(who(th, m)) + ' · ' + esc(new Date(m.created_at).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' })) + '</p>' +
        '<div class="mx-bw"><p class="mx-text">' + esc(m.body || t('(no message)')) + '</p>' +
          (m.target ? '<button type="button" class="mx-react" data-react aria-haspopup="true" aria-expanded="false" aria-label="' + esc(t('React to this message')) + '" title="' + esc(t('React')) + '">' + H.icon('smile') + '</button>' : '') + '</div>' +
        '<div class="mx-reacts">' + chips(m) + '</div></div></li>';
    }).join('');
    var facts = [];
    if (q.move_in) facts.push([t('Move-in'), q.move_in]);
    var L = q.listing_ref && H.byId ? H.byId(q.listing_ref) : null;
    if (L && H.priceText) facts.push([t('Rent'), t('{p} a month', { p: H.priceText(L) })]);
    else if (room.price) facts.push([t('Rent'), t('from {p} a month', { p: H.peso(room.price) })]);
    if (room.area) facts.push([t('Area'), room.area]);
    // Free plan: the Keeper answers 5 new renters a month, and a renter's number shows once they have answered.
    var gated = th.role === 'keeper' && q.answered === false && !q.paid, locked = gated && q.locked;
    var quota = state.list.quota, left = quota ? Math.max(0, quota.limit - quota.used) : null;
    var rname = firstName(q.renter_name) || t('this renter');
    // Each side sees what helps them act: the Keeper (and the team) get the renter's number, the renter gets safety advice.
    var side = th.role === 'renter' ?
      '<div class="mx-card"><h3>' + esc(t('Stay safe')) + '</h3><ul class="mx-tips">' + ['See the room in person before paying anything.', 'Ask for a receipt for every payment.', 'Keep the conversation here so there is a record.'].map(function (x) { return '<li>' + H.duo('check-circle') + '<span>' + esc(t(x)) + '</span></li>'; }).join('') + '</ul>' +
        '<a class="mx-link" href="/contact?topic=report" data-link>' + esc(t('Report a problem')) + '</a></div>' :
      '<div class="mx-card"><h3>' + esc(t('About the renter')) + '</h3><p class="mx-person"><span class="mx-av">' + esc(initials(q.renter_name)) + '</span><b>' + esc(q.renter_name) + '</b></p>' +
        (locked ? '' : '<p class="mx-fine">' + esc(t('Reply within a day if you can. Renters usually message several places.')) + '</p>') + '</div>';
    // The renter's number with Call and Text, in the head of the conversation at every width (the Keeper and the
    // team). On the Free plan it shows once the Keeper has answered; until then one line says so.
    var reach = th.role === 'renter' ? '' : q.renter_mobile ?
      '<div class="mx-reach"><span class="mx-num">' + esc(ECS.showMobile(q.renter_mobile)) + '</span>' +
        '<a class="mx-btn2" href="tel:' + esc(q.renter_mobile) + '">' + H.icon('phone') + '<span>' + esc(t('Call')) + '</span></a>' +
        '<a class="mx-btn2" href="sms:' + esc(q.renter_mobile) + '">' + H.icon('message') + '<span>' + esc(t('Text')) + '</span></a></div>' :
      gated && !q.blocked ? '<p class="mx-reach mx-nonum">' + H.icon('phone') + '<span>' + esc(locked ? t('Their mobile number shows once you can answer them.') : t('Their mobile number shows here after you answer.')) + '</span></p>' : '';
    // Ratings (Carl, 4 Dec): the Keeper marks a renter "moved in"; a month later that renter can rate the stay.
    var dd = function (d) { return new Date(d).toLocaleDateString('en-PH', { month: 'long', day: 'numeric' }); };
    var stay = '', bar = '';
    if (window.ECS && ECS.ratingsOn && !q.example) {
      // The side panel is hidden on phones, tablets and the Keeper-home inbox, so the same thing shows as one line above the messages.
      var line = function (icon, text, btn, cls) { return '<div class="mx-stay-bar' + (cls ? ' ' + cls : '') + '">' + H.duo(icon) + '<p>' + text + '</p>' + (btn || '') + '</div>'; };
      if (th.role === 'keeper' && q.renter_id && q.answered !== false) {
        bar = q.moved_in_at
          ? line('check-circle', esc(t('{name} moved in on {date}.', { name: rname, date: dd(q.moved_in_at) })), '<button type="button" class="mx-link" data-moved="0">' + esc(t('Undo')) + '</button>', 'is-on')
          : line('house-line', '<b>' + esc(t('Moved in?')) + '</b> <span>' + esc(t('A month after you mark it, they can rate their stay.')) + '</span>',
              '<button type="button" class="mx-btn2 mx-moved" data-moved="1">' + H.duo('check-circle') + '<span>' + esc(t('{name} moved in', { name: rname })) + '</span></button>');
      } else if (th.role === 'renter' && q.moved_in_at) {
        bar = ECS.canRate(q.moved_in_at)
          ? line('star', esc(t('You moved in on {date}. How is it?', { date: dd(q.moved_in_at) })), '<button type="button" class="mx-btn mx-rate" data-rate>' + esc(t('Rate your stay')) + '</button>')
          : line('star', esc(t('You moved in on {date}. You can rate your stay from {from}.', { date: dd(q.moved_in_at), from: dd(ECS.rateFrom(q.moved_in_at)) })));
      }
      if (th.role === 'keeper' && q.renter_id && q.answered !== false) {
        stay = '<div class="mx-card mx-stay"><h3>' + esc(t('Moved in?')) + '</h3>' +
          (q.moved_in_at
            ? '<p class="mx-stay-on">' + H.duo('check-circle') + '<b>' + esc(t('{name} moved in on {date}.', { name: rname, date: dd(q.moved_in_at) })) + '</b></p>' +
              '<p class="mx-fine">' + esc(t('They can rate their stay from {date}. The rating shows on your listing without their name.', { date: dd(ECS.rateFrom(q.moved_in_at)) })) + '</p>' +
              '<button type="button" class="mx-link" data-moved="0">' + esc(t('Undo')) + '</button>'
            : '<p class="mx-fine">' + esc(t('Mark it when {name} moves in. A month later they can rate their stay, and the rating shows on your listing.', { name: rname })) + '</p>' +
              '<button type="button" class="mx-btn2 mx-moved" data-moved="1">' + H.duo('check-circle') + '<span>' + esc(t('{name} moved in', { name: rname })) + '</span></button>') + '</div>';
      } else if (th.role === 'renter' && q.moved_in_at) {
        stay = '<div class="mx-card mx-stay"><h3>' + esc(t('Your stay')) + '</h3>' +
          (ECS.canRate(q.moved_in_at)
            ? '<p class="mx-fine">' + esc(t('You moved in on {date}. How is it?', { date: dd(q.moved_in_at) })) + '</p><button type="button" class="mx-btn mx-rate" data-rate>' + esc(t('Rate your stay')) + '</button>'
            : '<p class="mx-fine">' + esc(t('You moved in on {date}. You can rate your stay from {from}.', { date: dd(q.moved_in_at), from: dd(ECS.rateFrom(q.moved_in_at)) })) + '</p>') + '</div>';
      }
    }
    var under = th.role === 'renter' ? room.name : [q.move_in ? t('Move-in: {m}', { m: q.move_in }) : '', room.name].filter(Boolean).join(' · ');
    return '<header class="mx-head' + (reach ? ' has-reach' : '') + ' is-' + th.role + '">' +
        '<a class="mx-back" href="/messages" data-link aria-label="' + esc(t('All messages')) + '">' + H.icon('arrow-left') + '</a>' +
        '<span class="mx-pic">' + cover(th) + '</span>' +
        '<div class="mx-head-b"><b>' + esc(other(th)) + '</b><span>' + esc(under) + '</span></div>' +
        (room.url ? '<a class="mx-btn2 mx-view" href="' + esc(room.url) + '" data-link>' + esc(t(th.role === 'keeper' ? 'View listing' : 'View room')) + '</a>' : '') +
        reach +
      '</header>' +
      '<div class="mx-cols">' +
        '<div class="mx-conv">' + bar +
          '<ol class="mx-flow" aria-live="polite">' + bubbles +
            (q.blocked ? '<li class="fx-blocked">' + esc(t('You blocked {name}. They cannot reach you, and we do not tell them.', { name: rname })) + (q.answered === false && !q.paid ? ' ' + esc(t('This did not use one of your 5 free answers.')) : '') + '<br><button type="button" class="mx-link" data-fx-unblock>' + esc(t('Undo')) + '</button></li>'
              : th.role === 'keeper' && !q.example && q.renter_id && q.answered === false && window.Flows && ECS.on('safeMessages') ? Flows.notSerious() : '') + '</ol>' +
          (locked && !q.blocked ? '<div class="mx-lock"><h3>' + esc(t('You have answered 5 new renters this month')) + '</h3>' +
            '<p>' + esc(t('The Free plan covers 5 new renters a month. You can answer {name} from {date}, or today on a paid plan.', { name: rname, date: ECS.quotaResets() })) + '</p>' +
            '<a class="mx-btn" href="/host/plans" data-link>' + esc(t('See plans')) + '</a></div>' : '') +
          '<form class="mx-box" novalidate' + (locked || q.blocked ? ' hidden' : '') + '>' +
            (gated && !locked && left != null ? '<p class="mx-hint">' + esc(left === 1 ? t('On the Free plan you can still answer 1 new renter this month.') : t('On the Free plan you can still answer {n} new renters this month.', { n: left })) + ' <a href="/host/plans" data-link>' + esc(t('See plans')) + '</a></p>' : '') +
            '<div class="mx-box-row"><button type="button" class="mx-emo-btn" data-emo aria-label="' + esc(t('Add an emoji')) + '" aria-expanded="false" title="' + esc(t('Add an emoji')) + '">' + H.duo('smiley') + '</button>' +
            '<div class="mx-emo" hidden role="group" aria-label="' + esc(t('Add an emoji')) + '">' + EMOJI.map(function (g) {
              return '<p>' + esc(t(g[0])) + '</p><div>' + g[1].split(' ').map(function (x) { return '<button type="button" data-emoji>' + x + '</button>'; }).join('') + '</div>';
            }).join('') + '</div>' +
            '<textarea rows="1" maxlength="2000" placeholder="' + esc(t('Write a message')) + '" aria-label="' + esc(t('Write a message')) + '"></textarea>' +
            '<button type="submit" class="mx-send" data-snd="swoosh" aria-label="' + esc(t('Send')) + '" title="' + esc(t('Send')) + '">' + H.duo('paper-plane-tilt') + '</button></div>' +
            '<p class="mx-err" role="alert" hidden></p>' +
          '</form>' +
        '</div>' +
        '<aside class="mx-info">' +
          '<a class="mx-room"' + (room.url ? ' href="' + esc(room.url) + '" data-link' : '') + '><span class="mx-room-pic">' + cover(th) + '</span><b>' + esc(room.name) + '</b></a>' +
          (facts.length ? '<dl class="mx-facts">' + facts.map(function (f) { return '<div><dt>' + esc(f[0]) + '</dt><dd>' + esc(f[1]) + '</dd></div>'; }).join('') + '</dl>' : '') +
          stay + side +
        '</aside>' +
      '</div>';
  }

  function bindThread(root, th, draft) {
    var flow = $('.mx-flow', root), form = $('.mx-box', root), ta = $('textarea', form), err = $('.mx-err', form), btn = $('button[type=submit]', form);
    flow.scrollTop = flow.scrollHeight;
    if (draft) ta.value = draft;
    function grow() { ta.style.height = 'auto'; ta.style.height = Math.min(160, ta.scrollHeight) + 'px'; }
    ta.addEventListener('input', grow); grow();
    ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && window.matchMedia('(min-width: 900px)').matches) { e.preventDefault(); form.requestSubmit ? form.requestSubmit() : btn.click(); } });
    // Reactions: the smiley beside a message opens six to choose from; choosing your own again takes it away.
    function closeBar() { var b = $('.mx-rxbar', root); if (b) { var o = b.parentNode.querySelector('[data-react]'); if (o) o.setAttribute('aria-expanded', 'false'); b.remove(); } }
    function setReact(li, emoji) {
      var m = th.msgs.filter(function (x) { return x.target === li.getAttribute('data-mid'); })[0]; if (!m) return;
      var before = m.reacts.slice(), had = before.filter(function (r) { return r.user === myId(); })[0];
      var next = had && had.emoji === emoji ? null : emoji;
      m.reacts = before.filter(function (r) { return r.user !== myId(); }); if (next) m.reacts.push({ emoji: next, user: myId() });
      $('.mx-reacts', li).innerHTML = chips(m);
      th.rsig = th.msgs.map(function (x) { return x.reacts.map(function (r) { return r.user + r.emoji; }).join(','); }).join('|');
      ECS.react(th.q.id, m.target, next).catch(function (x) { m.reacts = before; $('.mx-reacts', li).innerHTML = chips(m); H.toast(x.message); });
    }
    flow.addEventListener('click', function (e) {
      var b, li = e.target.closest('.mx-msg');
      if ((b = e.target.closest('[data-pick]'))) { closeBar(); setReact(li, b.getAttribute('data-pick')); }
      else if ((b = e.target.closest('[data-rx]'))) { closeBar(); setReact(li, b.getAttribute('data-rx')); }
      else if ((b = e.target.closest('[data-react]'))) {
        var open = b.getAttribute('aria-expanded') === 'true'; closeBar(); if (open) return;
        var m = th.msgs.filter(function (x) { return x.target === li.getAttribute('data-mid'); })[0] || { reacts: [] };
        var mine = (m.reacts.filter(function (r) { return r.user === myId(); })[0] || {}).emoji;
        var bar = document.createElement('div'); bar.className = 'mx-rxbar'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', t('React'));
        bar.innerHTML = ECS.REACTIONS.map(function (x) { return '<button type="button" data-pick="' + esc(x) + '" aria-pressed="' + (mine === x) + '" aria-label="' + esc(t(RX_NAME[x])) + '" title="' + esc(t(RX_NAME[x])) + '">' + x + '</button>'; }).join('');
        b.parentNode.appendChild(bar); b.setAttribute('aria-expanded', 'true');
        // Keep the bar inside the conversation, whichever side the message is on.
        var fr = flow.getBoundingClientRect(), br = bar.getBoundingClientRect();
        if (br.left < fr.left + 8) bar.style.transform = 'translateX(' + Math.ceil(fr.left + 8 - br.left) + 'px)';
        else if (br.right > fr.right - 8) bar.style.transform = 'translateX(' + Math.floor(fr.right - 8 - br.right) + 'px)';
        if (br.top < fr.top + 4) bar.classList.add('below');
        bar.querySelector('button').focus();
      }
    });
    // Like Messenger: on a touch screen, press and hold a message to react to it (the smiley beside it does the same).
    var hold = null, held = false, hx = 0, hy = 0;
    function letGo() { clearTimeout(hold); hold = null; }
    flow.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'touch') return;
      var li = e.target.closest('.mx-msg'), rb = li && li.querySelector('[data-react]');
      if (!rb || e.target.closest('button, a')) return;
      held = false; hx = e.clientX; hy = e.clientY; letGo();
      hold = setTimeout(function () { hold = null; held = true; if (rb.getAttribute('aria-expanded') !== 'true') rb.click(); if (navigator.vibrate) navigator.vibrate(12); }, 450);
    });
    flow.addEventListener('pointermove', function (e) { if (hold && Math.abs(e.clientX - hx) + Math.abs(e.clientY - hy) > 10) letGo(); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (k) { flow.addEventListener(k, letGo); });
    flow.addEventListener('contextmenu', function (e) { if (held || hold) e.preventDefault(); });
    flow.addEventListener('keydown', function (e) { if (e.key === 'Escape' && $('.mx-rxbar', root)) { var o = $('.mx-rxbar', root).parentNode.querySelector('[data-react]'); closeBar(); if (o) o.focus(); } });
    root.addEventListener('click', function (e) { if (!e.target.closest('.mx-rxbar, [data-react]')) closeBar(); });
    // Emoji: a small set to pick from, put where the cursor is.
    var eb = $('[data-emo]', form), ep = $('.mx-emo', form);
    function emo(open) { ep.hidden = !open; eb.setAttribute('aria-expanded', String(open)); }
    eb.addEventListener('click', function () { emo(ep.hidden); });
    ep.addEventListener('click', function (e) {
      var b = e.target.closest('[data-emoji]'); if (!b) return;
      var a = ta.selectionStart == null ? ta.value.length : ta.selectionStart, z = ta.selectionEnd == null ? a : ta.selectionEnd, x = b.textContent;
      ta.value = (ta.value.slice(0, a) + x + ta.value.slice(z)).slice(0, 2000);
      grow(); ta.focus(); ta.selectionStart = ta.selectionEnd = Math.min(ta.value.length, a + x.length);
    });
    form.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !ep.hidden) { emo(false); eb.focus(); } });
    root.addEventListener('click', function (e) { if (!ep.hidden && !e.target.closest('.mx-emo, [data-emo]')) emo(false); });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var body = ta.value.trim();
      if (!body) { ta.focus(); return; }
      var stop = $('.fx-stop', form); if (stop) stop.remove();
      if (window.Flows && ECS.on('safeMessages') && Flows.rude(body)) { form.insertAdjacentHTML('afterbegin', Flows.rudeNote(false)); ta.focus(); return; }
      err.hidden = true; btn.disabled = true;
      ECS.sendReply(th.q.id, th.role, body).then(function (m) {
        m.target = m.id; m.reacts = []; th.msgs.push(m); th.waiting = false; state.id = state.id || th.q.id;
        // A first answer uses one of the month's five and shows the renter's number: read the inbox again, once the
        // new message has finished rising in (a redraw in the middle would cut it short).
        if (th.role === 'keeper' && th.q.answered === false) setTimeout(function () { ECS.threads().then(function (fresh) { state.list = fresh; paint(true); }).catch(function () {}); }, 460);
        state.list.sort(function (a, b) { return new Date(b.msgs[b.msgs.length - 1].created_at) - new Date(a.msgs[a.msgs.length - 1].created_at); });
        paint();
        var sent = state.host.querySelectorAll('.mx-flow .mx-msg.mine'); if (sent.length) sent[sent.length - 1].classList.add('mx-in');
        var box = $('.mx-box textarea', state.host); if (box && window.matchMedia('(min-width: 900px)').matches) box.focus();
        document.dispatchEvent(new CustomEvent('ecs:replied', { detail: { id: th.q.id, role: th.role } }));
      }).catch(function (x) { btn.disabled = false; err.textContent = x.message; err.hidden = false; });
    });
  }
})();
