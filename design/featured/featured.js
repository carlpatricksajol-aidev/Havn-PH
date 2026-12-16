/* ECStay, Featured rooms as big cards: the board's three ways, on the six featured rooms the site shows now.
   A. Swipe cards: a snap row; the card in the middle stands up, the others lean back on a curve (follows the finger).
   B. A deck: flick the top card aside (or the arrows) and it tucks under the pile; the next one comes up.
   C. Open one, compare all: every room is a strip with its price; tap one and it opens big while the other folds. */
(function () {
  var RM = matchMedia('(prefers-reduced-motion: reduce)');
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var duo = function (n) { return '<svg class="di" aria-hidden="true" focusable="false"><use href="/assets/icons/duo.svg?v=4#d-' + n + '"/></svg>'; };
  var photo = function (id, w) { return '/assets/photos/' + id + '-' + (w || 1200) + '.webp'; };
  var HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-9.3-9.2C1.6 8.4 3.4 5 6.9 5c2.1 0 3.6 1.2 5.1 3 1.5-1.8 3-3 5.1-3 3.5 0 5.3 3.4 4.2 6.3-1.8 4.6-9.3 9.2-9.3 9.2z"/></svg>';
  // "About 6 min to AdDU" -> "6 min · AdDU" (the site's card says it the same short way)
  var walkShort = function (s) { var m = /About (\d+) min to (.+)/.exec(s); if (m) return m[1] + ' min · ' + m[2]; m = /([\d.]+) km to (.+)/.exec(s); return m ? m[1] + ' km · ' + m[2] : s; };
  var whoIcon = function (w) { return w === 'Women only' ? 'gender-female' : w === 'Men only' ? 'gender-male' : 'users'; };
  var toastT;
  function toast(msg) {
    var t = $('#toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('on'); }, 1800);
  }
  function facts(r, who) {
    return '<ul class="fc-facts"><li class="walk">' + duo('person-simple-walk') + esc(walkShort(r.walk)) + '</li><li>' + duo('toilet') + esc(r.cr) + '</li>' +
      (who && r.who !== 'Anyone' ? '<li>' + duo(whoIcon(r.who)) + esc(r.who) + '</li>' : '') + '</ul>';
  }
  // on the photo, like the site's card: Sample, who can stay when it is not everyone, slots left
  function tags(r, who) {
    return '<span class="fc-tags">' + (r.sample ? '<span class="fc-tag">Sample</span>' : '') + (who && r.who !== 'Anyone' ? '<span class="fc-tag">' + esc(r.who) + '</span>' : '') + (r.status === 'few' ? '<span class="fc-tag few">' + esc(r.statusLabel) + '</span>' : '') + '</span>';
  }
  function heart(r) { return '<button type="button" class="fc-heart" data-save="' + r.id + '" aria-pressed="false" aria-label="Save this room">' + HEART + '</button>'; }
  // the big card, used by A and B
  function card(r, eager) {
    return '<article class="fc" data-id="' + r.id + '">' +
      '<div class="fc-ph"><img src="' + photo(r.photos[0]) + '" alt="" width="800" height="1000" decoding="async"' + (eager ? '' : ' loading="lazy"') + '>' + tags(r, true) + heart(r) +
        '<span class="fc-n">' + duo('images') + r.photos.length + '<span class="sr"> photos</span></span></div>' +
      '<div class="fc-b"><h3 class="fc-t"><a href="#room-' + r.id + '" data-room>' + esc(r.title) + '</a>' + (r.verified ? duo('seal-check') : '') + '</h3>' +
        '<p class="fc-h">' + esc(r.name) + '</p>' + facts(r) +
        '<div class="fc-foot"><p class="fc-price"><b>' + esc(r.price) + '</b>a month</p><span class="fc-go" aria-hidden="true">' + duo('arrow-right') + '</span></div></div>' +
    '</article>';
  }
  function head(id) {
    return '<div class="fs-head"><h2 id="' + id + '">Featured rooms</h2><span class="fs-note">' + duo('seal-check') + 'Checked by ECStay</span></div>';
  }

  /* ---------- A. Swipe cards ---------- */
  function buildA(R) {
    var host = $('#a-host');
    host.innerHTML = '<section class="fs fa" aria-labelledby="fa-h">' + head('fa-h') +
      '<div class="fa-track" id="fa-track">' + R.map(function (r, i) { return '<div class="fa-slot" style="--i:' + i + '">' + card(r, i < 2) + '</div>'; }).join('') + '</div>' +
      '<div class="fa-nav"><button type="button" class="fa-arrow" data-step="-1" aria-label="Previous room">' + duo('arrow-left') + '</button>' +
        '<div class="fa-dots" aria-hidden="true">' + R.map(function () { return '<i></i>'; }).join('') + '<b class="fa-pill"></b></div>' +
        '<button type="button" class="fa-arrow" data-step="1" aria-label="Next room">' + duo('arrow-right') + '</button></div></section>';
    var sec = $('.fa', host), track = $('#fa-track', host), slots = $$('.fa-slot', track), pill = $('.fa-pill', host), dots = $('.fa-dots', host);
    var cur = -1, raf = 0;
    var paint = function () {
      raf = 0;
      var cs = getComputedStyle(track), padL = parseFloat(cs.paddingLeft) || 0, cw = slots[0].offsetWidth, step = cw + (parseFloat(cs.columnGap) || 14), best = 0, bd = 9;
      var phone = innerWidth < 760, vis = phone ? 1 : Math.max(1, Math.round((track.clientWidth - 2 * padL + step - cw) / step));
      var mid = phone ? track.scrollLeft + padL + cw / 2 : track.scrollLeft + track.clientWidth / 2, dz = (vis - 1) / 2;
      slots.forEach(function (s, i) {
        var d0 = (s.offsetLeft - padL - track.scrollLeft) / step, d = (s.offsetLeft + cw / 2 - mid) / step, a = Math.max(0, Math.min(1, Math.abs(d) - dz));
        if (Math.abs(d0) < bd) { bd = Math.abs(d0); best = i; }
        d = d > 0 ? Math.max(0, d - dz) : Math.min(0, d + dz);
        if (RM.matches) { s.style.transform = ''; s.style.opacity = ''; return; }
        var c = Math.max(-1.4, Math.min(1.4, d));
        // the middle card stands up; the others lean out and sink a little, like cards held in a hand
        s.style.transform = 'translateY(' + (a * a * 18).toFixed(1) + 'px) rotate(' + (c * 3.2).toFixed(2) + 'deg) scale(' + (1 - a * .075).toFixed(3) + ')';
        s.style.opacity = (1 - a * .22).toFixed(3);
      });
      if (best !== cur) {
        cur = best;
        var w = dots.clientWidth, n = slots.length, c = w / n, pw = 18, l = best * c + (c - pw) / 2;
        stretch(pill, [l, w - l - pw], 5);
      }
      var max = track.scrollWidth - track.clientWidth;
      $$('.fa-arrow', host).forEach(function (b) { b.disabled = b.getAttribute('data-step') < 0 ? track.scrollLeft < 4 : track.scrollLeft > max - 4; });
    };
    var ask = function () { if (!raf) raf = requestAnimationFrame(paint); };
    track.addEventListener('scroll', ask, { passive: true });
    addEventListener('resize', function () { pill._at = null; cur = -1; ask(); });
    host.addEventListener('click', function (e) {
      var b = e.target.closest('.fa-arrow'); if (!b) return;
      var to = Math.max(0, Math.min(slots.length - 1, cur + +b.getAttribute('data-step'))), s = slots[to];
      var start = getComputedStyle(s).scrollSnapAlign.indexOf('start') > -1;
      track.scrollTo({ left: start ? s.offsetLeft - (parseFloat(getComputedStyle(track).paddingLeft) || 0) : s.offsetLeft + s.offsetWidth / 2 - track.clientWidth / 2, behavior: RM.matches ? 'auto' : 'smooth' });
    });
    paint();
    // the cards deal in from the right once, when the row comes into view: the row moves sideways
    if (RM.matches || !('IntersectionObserver' in window)) sec.classList.add('in');
    else { var io = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { sec.classList.add('in'); io.disconnect(); } }, { threshold: .3 }); io.observe(track); }
  }
  // the inchworm: the leading edge reaches the new dot first, the trailing edge catches up (the site's Motion.stretch)
  function ins(to, r) { return 'inset(0 ' + to[1].toFixed(1) + 'px 0 ' + to[0].toFixed(1) + 'px round ' + r + 'px)'; }
  function stretch(el, to, r) {
    var from = el._at || to; el._at = to;
    if (RM.matches || !el.animate || (from[0] === to[0] && from[1] === to[1])) { el.style.clipPath = ins(to, r); return; }
    var right = to[0] > from[0], mid = right ? [from[0] + (to[0] - from[0]) * .3, to[1]] : [to[0], from[1] + (to[1] - from[1]) * .3];
    if (el._anim) el._anim.cancel();
    el.style.clipPath = ins(to, r);
    el._anim = el.animate([{ clipPath: ins(from, r) }, { clipPath: ins(mid, r), offset: .6 }, { clipPath: ins(to, r) }], { duration: 560, easing: 'cubic-bezier(.23,1,.32,1)' });
  }

  /* ---------- B. A deck to flick ---------- */
  function buildB(R) {
    var host = $('#b-host');
    host.innerHTML = '<section class="fs fb" aria-labelledby="fb-h">' + head('fb-h') +
      '<div class="fb-stage"><div class="fb-deck" id="fb-deck" aria-live="polite">' + R.map(function (r, i) { return '<div class="fb-card" data-i="' + i + '">' + card(r, i < 3) + '</div>'; }).join('') + '</div></div>' +
      '<div class="fb-nav"><button type="button" data-step="-1" aria-label="Previous room">' + duo('arrow-left') + '</button><span class="fb-count"><b id="fb-n">1</b> of ' + R.length + '</span>' +
        '<button type="button" data-step="1" aria-label="Next room">' + duo('arrow-right') + '</button></div>' +
      '<p class="fb-hint">Flick the top card, or use the arrows.</p></section>';
    var deck = $('#fb-deck', host), cards = $$('.fb-card', deck), order = cards.map(function (c, i) { return i; });
    var wide = function () { return innerWidth >= 760; };
    // where each card sits: the top one straight, the next ones fanned out behind it
    var spot = function (p) {
      if (RM.matches) return { t: '', o: p === 0 ? 1 : 0 };
      if (p === 0) return { t: 'none', o: 1 };
      var W = wide(), k = Math.min(p, W ? 4 : 2), PH = [[0, 0, 0], [-7, -16, -3.2], [9, -29, 3.8]];
      var x = W ? k * 62 : PH[k][0], y = W ? -k * 5 : PH[k][1], rot = W ? k * 4 : PH[k][2], sc = 1 - k * (W ? .05 : .04);
      return { t: 'translate(' + x + 'px,' + y + 'px) rotate(' + rot + 'deg) scale(' + sc.toFixed(3) + ')', o: p > (W ? 4 : 2) ? 0 : 1 };
    };
    var lay = function () {
      order.forEach(function (ci, p) {
        var c = cards[ci], s = spot(p);
        c.style.zIndex = String(100 - p); c.style.transform = s.t; c.style.opacity = s.o;
        c.classList.toggle('top', p === 0); c.setAttribute('aria-hidden', p === 0 ? 'false' : 'true');
        $$('a, button', c).forEach(function (el) { el.tabIndex = p === 0 ? 0 : -1; });
      });
      $('#fb-n', host).textContent = order[0] + 1;
    };
    var busy = false;
    var next = function (dir, from) {   // dir 1: the top card goes aside and under the pile; -1: the last one comes back on top
      if (busy) return; busy = true;
      if (dir > 0) {
        var top = cards[order[0]], x = (from && from.x) || 0, sign = x < 0 ? -1 : 1;
        if (!RM.matches) { top.classList.add('fly'); top.style.transform = 'translate(' + sign * (deck.offsetWidth * 1.15) + 'px,' + ((from && from.y) || -10) + 'px) rotate(' + sign * 16 + 'deg)'; }
        setTimeout(function () { top.classList.remove('fly'); order.push(order.shift()); lay(); busy = false; }, RM.matches ? 0 : 240);
      } else {
        var back = cards[order[order.length - 1]];
        if (!RM.matches) { back.style.transition = 'none'; back.style.zIndex = '101'; back.style.opacity = '1'; back.style.transform = 'translate(' + (-deck.offsetWidth * 1.15) + 'px,-10px) rotate(-16deg)'; void back.offsetWidth; back.style.transition = ''; }
        order.unshift(order.pop()); lay(); setTimeout(function () { busy = false; }, RM.matches ? 0 : 260);
      }
    };
    // dragging the top card: it follows the finger and tips the way it goes; let go far or fast enough and it flies
    var drag = null, moved = false;
    deck.addEventListener('pointerdown', function (e) {
      var c = e.target.closest('.fb-card'); if (!c || !c.classList.contains('top') || e.target.closest('.fc-heart') || e.button > 0) return;
      drag = { c: c, x0: e.clientX, y0: e.clientY, t0: performance.now(), x: 0, y: 0, id: e.pointerId, on: false }; moved = false;
    });
    deck.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      drag.x = e.clientX - drag.x0; drag.y = e.clientY - drag.y0;
      if (!drag.on) {
        if (Math.abs(drag.x) < 8 && Math.abs(drag.y) < 8) return;
        if (Math.abs(drag.y) > Math.abs(drag.x)) { drag = null; return; }   // a vertical move is the page scrolling
        drag.on = true; moved = true; drag.c.classList.add('drag'); try { drag.c.setPointerCapture(e.pointerId); } catch (er) {}
      }
      drag.c.style.transform = 'translate(' + drag.x + 'px,' + drag.y * .25 + 'px) rotate(' + (RM.matches ? 0 : drag.x * .055) + 'deg)';
    });
    var end = function () {
      if (!drag) return;
      var d = drag; drag = null; d.c.classList.remove('drag');
      if (!d.on) return;
      var v = Math.abs(d.x) / Math.max(1, performance.now() - d.t0);
      if (Math.abs(d.x) > deck.offsetWidth * .28 || v > .55) next(1, { x: d.x, y: d.y * .25 }); else lay();
    };
    deck.addEventListener('pointerup', end); deck.addEventListener('pointercancel', end);
    deck.addEventListener('dragstart', function (e) { e.preventDefault(); });
    deck.addEventListener('click', function (e) { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
    // on a wide screen, a card fanned out behind can be picked: it comes to the top
    deck.addEventListener('click', function (e) {
      var c = e.target.closest('.fb-card'); if (!c || c.classList.contains('top')) return;
      e.preventDefault(); var ci = +c.getAttribute('data-i'), p = order.indexOf(ci);
      order = order.slice(p).concat(order.slice(0, p)); lay();
    });
    $('.fb-nav', host).addEventListener('click', function (e) { var b = e.target.closest('[data-step]'); if (b) next(+b.getAttribute('data-step')); });
    deck.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight') next(1); if (e.key === 'ArrowLeft') next(-1); });
    addEventListener('resize', lay);
    lay();
  }

  /* ---------- C. Open one, compare all ---------- */
  function buildC(R) {
    var host = $('#c-host');
    host.innerHTML = '<section class="fs" aria-labelledby="fx-h">' + head('fx-h') + '<div class="fx" id="fx">' +
      R.map(function (r, i) {
        return '<div class="fx-p' + (i === 0 ? ' on' : '') + '" data-i="' + i + '"><img src="' + photo(r.photos[0]) + '" alt="" loading="' + (i < 2 ? 'eager' : 'lazy') + '" decoding="async">' +
          '<button type="button" class="fx-tab" aria-expanded="' + (i === 0) + '" aria-controls="fx-b' + i + '"><span><b class="fx-what">' + esc(r.title) + '</b><b class="fx-area">' + esc(r.area) + '</b><small>' + esc(r.name) + '</small></span><span class="fx-tp">' + esc(r.price) + '</span></button>' +
          heart(r) +
          '<div class="fx-b" id="fx-b' + i + '">' + tags(r).replace('fc-tags', 'fc-tags fx-tags') + '<h3><a href="#room-' + r.id + '" data-room>' + esc(r.title) + '</a></h3><p class="fx-h">' + esc(r.name) + ' · Keeper ' + esc(r.keeper) + '</p>' + facts(r, true) +
            '<div class="fx-row"><p class="fx-pr"><b>' + esc(r.price) + '</b>a month</p><span class="fx-go" aria-hidden="true">' + duo('arrow-right') + '</span></div></div>' +
        '</div>';
      }).join('') + '</div></section>';
    var box = $('#fx', host);
    box.addEventListener('click', function (e) {
      var b = e.target.closest('.fx-tab'); if (!b) return;
      var p = b.parentNode, was = $('.fx-p.on', box); if (p === was) return;
      if (was) { was.classList.remove('on'); $('.fx-tab', was).setAttribute('aria-expanded', 'false'); }
      p.classList.add('on'); b.setAttribute('aria-expanded', 'true');
      // on a phone the open strip can end up above the screen: bring it into view once it has opened
      if (innerWidth < 760) setTimeout(function () { var y = p.getBoundingClientRect().top; if (y < 60 || y > innerHeight - 200) scrollBy({ top: y - 90, behavior: RM.matches ? 'auto' : 'smooth' }); }, RM.matches ? 0 : 560);
    });
  }

  // the heart and the room links, the same in all three
  document.addEventListener('click', function (e) {
    var h = e.target.closest('[data-save]');
    if (h) { e.preventDefault(); var on = h.getAttribute('aria-pressed') !== 'true'; h.setAttribute('aria-pressed', on); h.setAttribute('aria-label', on ? 'Remove from saved' : 'Save this room'); toast(on ? 'Saved' : 'Removed from saved'); return; }
    var a = e.target.closest('[data-room]');
    if (a) { e.preventDefault(); toast('On the site, this opens the room page'); }
  });

  fetch('rooms.json').then(function (r) { return r.json(); }).then(function (R) {
    buildA(R); buildB(R); buildC(R);
    document.documentElement.classList.add('ready');
  });
})();
