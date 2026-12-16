/* ECStay — Kapi in 3D (Carl, 16 Dec 2026, after assistantly.com: "they handle their animal really well ... That's the
 * quality that I want for Kapi on the website too. Look how they place the unicorn and what actions it does").
 * Pictures: /assets/kapi/*.webp (Higgsfield renders from Kapi's November picture; made by scratchpad
 * popup/kapi3d/process.py). His moves follow the unicorn: he rises in when he comes into view, hops and says a line
 * when tapped, wakes up when tapped asleep, leans a little toward the pointer, and throws confetti for a real moment.
 *
 *   Kapi3.img(pose, cls)   an <img> of one pose: hold | peek | wave | sleep | awake | student
 *   Kapi3.hold(photo)      Kapi holding up a print with that photo in it
 *   Kapi3.hop(el)          one hop (none with reduced motion)
 *   Kapi3.say(box, text)   a speech bubble (.k3-say inside box) for a few seconds
 *   Kapi3.confetti(box, n) a burst from the middle of box, in ECStay's colours
 *   Kapi3.lean(el, area)   el leans toward the pointer while it moves over area (mouse and trackpad only)
 * In the page: [data-k3-tap] hops and says the next of its data-k3-lines (English, "|" between lines, translated
 * with t); with data-k3-wake it swaps .k3-sleep for .k3-awake for a few seconds; data-k3-cf = confetti on the first
 * tap. [data-k3-rise] rises in the first time it is seen.
 */
(function () {
  var K = (window.Kapi3 = {});
  var SIZE = { hold: [479, 880], peek: [419, 480], eyes: [419, 480], wave: [408, 720], sleep: [494, 300], awake: [494, 300], student: [313, 520], keys: [239, 360], map: [343, 640], sit: [312, 480] };
  var RM = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var FINE = window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches;

  // eager: on the first screen (no lazy loading, so he is there as the page opens)
  K.img = function (pose, cls, eager) {
    var s = SIZE[pose] || [400, 400];
    return '<img class="k3-img' + (cls ? ' ' + cls : '') + '" src="/assets/kapi/' + pose + '.webp" width="' + s[0] + '" height="' + s[1] + '" alt="" decoding="async"' + (eager ? '' : ' loading="lazy"') + ' draggable="false">';
  };
  // a bubble that is there from the start (a tap changes its words)
  K.bubble = function (text) { return '<span class="k3-say on" data-stay aria-hidden="true">' + H.esc(text) + '</span>'; };
  // Kapi holding up a print: the photo sits behind his picture, in the window cut out of it (as in the Keeper pop-up)
  K.hold = function (photo) {
    var w = [21.091, 49.901, 58.182, 27.723];
    return '<span class="k3-holdbox"><span class="k3-win" style="left:' + w[0] + '%;top:' + w[1] + '%;width:' + w[2] + '%;height:' + w[3] + '%"><img src="' + H.esc(photo) + '" alt="" decoding="async" loading="lazy"></span>' + K.img('hold') + '</span>';
  };
  K.hop = function (el) {
    if (RM || !el) return;
    el.classList.remove('k3-hopping'); void el.offsetWidth; el.classList.add('k3-hopping');
  };
  K.say = function (box, text, ms) {
    if (!box) return;
    var s = box.querySelector('.k3-say');
    if (!s) { s = document.createElement('span'); s.className = 'k3-say'; s.setAttribute('aria-hidden', 'true'); box.appendChild(s); }
    s.textContent = text;
    s.classList.remove('on'); void s.offsetWidth; s.classList.add('on');
    clearTimeout(s._t); if (ms !== 0 && !s.hasAttribute('data-stay')) s._t = setTimeout(function () { s.classList.remove('on'); }, ms || 2800);
  };
  K.confetti = function (box, n) {
    if (RM || !box) return;
    var c = box.querySelector('.k3-cf');
    if (!c) { c = document.createElement('span'); c.className = 'k3-cf'; c.setAttribute('aria-hidden', 'true'); box.appendChild(c); }
    var cols = ['#1D3F35', '#B98B4E', '#E2B04B', '#33624F', '#9EBFAF', '#F2A08C'], h = '';
    for (var i = 0; i < (n || 24); i++) {
      var a = (Math.random() * 240 - 120) * Math.PI / 180, d = 60 + Math.random() * 90;
      h += '<i style="--x:' + Math.round(Math.sin(a) * d) + 'px;--y:' + Math.round(-Math.abs(Math.cos(a)) * d - 16) + 'px;--r:' + Math.round(Math.random() * 540 - 270) + 'deg;background:' +
        cols[i % cols.length] + ';animation-delay:' + (Math.random() * .1).toFixed(2) + 's' + (i % 3 ? '' : ';border-radius:50%') + '"></i>';
    }
    c.innerHTML = h;
    clearTimeout(c._t); c._t = setTimeout(function () { c.innerHTML = ''; }, 1800);
  };
  K.lean = function (el, area) {
    if (RM || !FINE || !el || !area) return;
    var raf = 0, x = 0;
    area.addEventListener('mousemove', function (e) {
      var r = el.getBoundingClientRect(); x = (e.clientX - (r.left + r.width / 2)) / Math.max(320, innerWidth / 2);
      if (!raf) raf = requestAnimationFrame(function () { raf = 0; el.style.setProperty('--k3-lean', (Math.max(-1, Math.min(1, x)) * 5).toFixed(2) + 'deg'); });
    });
    area.addEventListener('mouseleave', function () { el.style.setProperty('--k3-lean', '0deg'); });
  };
  /* ---- Kapi on a headline's words (Carl, 17 Dec 2026: "it should be better if it's a 3d and it's on the letters or
   * words ... it's weird and hard to understand why it's there"). assistantly.com puts its unicorn under "Find your
   * Unicorn": the words say why he is there. The headline stays real text (Google, screen readers, Tagalog); Kapi is a
   * picture stood on the word from its letters' own measurements, so he fits any font and any screen.
   *   K.word(text, words, pose, o)  the text, escaped, with the first of `words` found wrapped so Kapi stands on it.
   *     o.h = his height in em of the headline, o.at = where along the word (0 to 1), o.lines = what he says when
   *     tapped, o.keep = keep the line together up to the word, so the word ends the first line if the headline wraps.
   *   K.words()  places them; the page calls it by itself when such a headline appears, on resize and when fonts load.
   * sit: on the tops of the letters with his legs hanging down behind them (the picture sits under the text, so the
   * word stays readable). walk, nap, map: standing or lying on top, with a soft shadow where he touches. He only ever
   * stands on the first line: if the word wrapped lower, he stands on the first line's last word (never on top of a
   * line of text). */
  var POSE = {
    sit: { w: 312, h: 480, cy: .808, cx: .5, span: .62, behind: true },
    walk: { img: 'student', w: 313, h: 520, cy: .985, cx: .44, span: .55 },
    nap: { img: 'sleep', w: 494, h: 300, cy: .975, cx: .5, span: .82 },
    map: { w: 343, h: 640, cy: .985, cx: .46, span: .55 }
  };
  K.word = function (text, words, pose, o) {
    o = o || {}; words = [].concat(words || []);
    var low = text.toLowerCase(), i = -1, w = '';
    for (var j = 0; j < words.length && i < 0; j++) { i = low.indexOf(String(words[j]).toLowerCase()); w = words[j]; }
    if (i < 0 || !POSE[pose]) return H.esc(text);
    var span = '<span class="k3w" data-kw="' + pose + '"' + (o.h ? ' data-kw-h="' + o.h + '"' : '') + (o.at != null ? ' data-kw-at="' + o.at + '"' : '') +
      (o.lines ? ' data-kw-lines="' + H.esc(o.lines.join('|')) + '"' : '') + '>' + H.esc(text.slice(i, i + w.length)) + '</span>';
    var head = H.esc(text.slice(0, i)) + span;
    return (o.keep ? '<span class="kw-keep">' + head + '</span>' : head) + H.esc(text.slice(i + w.length));
  };
  var CV = document.createElement('canvas').getContext('2d');
  function letters(el) {          // every letter in el (not Kapi's own pictures): its character and box on the page
    var out = [], rg = document.createRange(), tw = document.createTreeWalker(el, 4, null), n, i, b;
    while ((n = tw.nextNode())) {
      if (n.parentNode.closest && n.parentNode.closest('.kw-box')) continue;
      for (i = 0; i < n.length; i++) { rg.setStart(n, i); rg.setEnd(n, i + 1); b = rg.getBoundingClientRect(); if (b.width || b.height) out.push({ ch: n.data[i], l: b.left, r: b.right, t: b.top }); }
    }
    return out;
  }
  function stand(sp) {
    var kind = sp.getAttribute('data-kw'), P = POSE[kind]; if (!P) return;
    var host = sp.closest('h1, h2, h3') || sp.parentNode;
    host.classList.add('kw-host'); host.style.paddingTop = '';
    var keep = sp.closest('.kw-keep');
    if (keep && keep.getBoundingClientRect().width > host.clientWidth + 1) keep.classList.add('kw-wrap');   // too long for one line here
    var all = letters(host); if (!all.length) return;
    var cs = getComputedStyle(sp), fs = parseFloat(cs.fontSize);
    CV.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
    var top1 = Math.min.apply(null, all.map(function (b) { return b.t; }));
    var first = all.filter(function (b) { return b.t < top1 + 2; }), word = letters(sp);
    if (!word.length || word[0].t > top1 + 2) {                      // the word wrapped below: the first line's last word
      var j = first.length - 1; while (j >= 0 && !/\S/.test(first[j].ch)) j--;
      var k = j; while (k > 0 && /\S/.test(first[k - 1].ch)) k--;
      word = first.slice(k, j + 1);
    }
    if (!word.length) return;
    var hr = host.getBoundingClientRect(), pad0 = parseFloat(getComputedStyle(host).paddingTop) || 0;
    var base = top1 - hr.top + CV.measureText('x').fontBoundingBoxAscent;
    var Hh = fs * (parseFloat(sp.getAttribute('data-kw-h')) || 3), W = Hh * P.w / P.h;
    var at = sp.hasAttribute('data-kw-at') ? parseFloat(sp.getAttribute('data-kw-at')) : .5;
    var x = word[0].l + (word[word.length - 1].r - word[0].l) * at - hr.left, half = P.span * W / 2, asc = 0;
    first.forEach(function (b) { if (b.r - hr.left > x - half && b.l - hr.left < x + half && /\S/.test(b.ch)) asc = Math.max(asc, CV.measureText(b.ch).actualBoundingBoxAscent); });
    if (!asc) asc = CV.measureText('x').actualBoundingBoxAscent;
    var contact = base - asc + fs * (P.behind ? .05 : .02), left = x - P.cx * W, top = contact - P.cy * Hh;
    var vw = document.documentElement.clientWidth;                     // inside the screen
    left = Math.max(6 - hr.left, Math.min(vw - 6 - W - hr.left, left));
    if (top < 0) { var d = 2 - top; host.style.paddingTop = (pad0 + d) + 'px'; top += d; contact += d; }   // room above him
    var box = document.createElement('span'), lines = sp.getAttribute('data-kw-lines');
    box.className = 'kw-box kw-' + kind + (P.behind ? ' kw-behind' : '') + (hr.left + left + W / 2 > vw / 2 ? ' kw-say-l' : '');
    box.setAttribute('aria-hidden', 'true');
    if (lines) { box.setAttribute('data-k3-tap', ''); box.setAttribute('data-k3-lines', lines); }
    box.style.cssText = 'left:' + left.toFixed(1) + 'px;top:' + top.toFixed(1) + 'px;width:' + W.toFixed(1) + 'px;height:' + Hh.toFixed(1) + 'px';
    box.innerHTML = '<span class="k3-hop">' + K.img(P.img || kind, '', true) + '</span>';
    host.appendChild(box);
    if (!P.behind) {                                                   // a soft shadow where he touches the letters
      var s = document.createElement('i'), sw = P.span * W * 1.05, sh = fs * .16;
      s.className = 'kw-box kw-shadow'; s.setAttribute('aria-hidden', 'true');
      s.style.cssText = 'left:' + (x - sw / 2).toFixed(1) + 'px;top:' + (contact - sh / 2).toFixed(1) + 'px;width:' + sw.toFixed(1) + 'px;height:' + sh.toFixed(1) + 'px';
      host.appendChild(s);
    }
  }
  var kwT = 0;
  K.words = function () {
    clearTimeout(kwT); kwT = 0;
    Array.prototype.forEach.call(document.querySelectorAll('.kw-box'), function (n) { n.remove(); });
    Array.prototype.forEach.call(document.querySelectorAll('.kw-keep.kw-wrap'), function (n) { n.classList.remove('kw-wrap'); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-kw]'), stand);
  };
  function wordsSoon() { clearTimeout(kwT); kwT = setTimeout(K.words, 60); }
  addEventListener('resize', function () { if (document.querySelector('[data-kw]')) { clearTimeout(kwT); kwT = setTimeout(K.words, 150); } });
  if (document.fonts) { document.fonts.addEventListener && document.fonts.addEventListener('loadingdone', function () { if (document.querySelector('[data-kw]')) wordsSoon(); }); }

  function wake(k) {
    k.classList.add('k3-woke');
    clearTimeout(k._wt); k._wt = setTimeout(function () { k.classList.remove('k3-woke'); }, 3600);
  }

  document.addEventListener('click', function (e) {
    var k = e.target.closest('[data-k3-tap]'); if (!k) return;
    var lines = (k.getAttribute('data-k3-lines') || '').split('|').filter(Boolean), i = +(k.getAttribute('data-k3-i') || 0);
    if (k.hasAttribute('data-k3-wake')) wake(k);
    K.hop(k.querySelector('.k3-hop') || k);
    if (lines.length) { K.say(k, window.t ? t(lines[i % lines.length]) : lines[i % lines.length]); k.setAttribute('data-k3-i', i + 1); }
    if (!i && k.hasAttribute('data-k3-cf')) K.confetti(k, 22);
  });

  // [data-k3-rise]: rises in the first time it comes into view (only when it starts below the first screen)
  function watch(root) {
    if (RM || !('IntersectionObserver' in window)) return;
    var items = (root.matches && root.matches('[data-k3-rise]') ? [root] : []).concat(Array.prototype.slice.call(root.querySelectorAll ? root.querySelectorAll('[data-k3-rise]:not(.k3-seen)') : []));
    // [data-k3-cf-now]: a burst of confetti once it is on the page (a Keeper's listing just went live)
    Array.prototype.forEach.call(root.querySelectorAll ? root.querySelectorAll('[data-k3-cf-now]') : [], function (el) {
      el.removeAttribute('data-k3-cf-now'); setTimeout(function () { K.confetti(el, 30); }, 700);
    });
    items.forEach(function (el) {
      el.classList.add('k3-seen');
      if (el.getBoundingClientRect().top < innerHeight * .9) return;
      el.classList.add('k3-wait');
      var io = new IntersectionObserver(function (es) {
        if (!es[0].isIntersecting) return;
        io.disconnect(); el.classList.remove('k3-wait'); el.classList.add('k3-up');
      }, { rootMargin: '0px 0px -10% 0px' });
      io.observe(el);
    });
  }
  function start() {
    watch(document.body);
    if (document.querySelector('[data-kw]')) wordsSoon();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (document.querySelector('[data-kw]')) wordsSoon(); });
    if (window.MutationObserver) new MutationObserver(function (ms) {
      var kw = false;
      ms.forEach(function (m) {
        Array.prototype.forEach.call(m.addedNodes, function (n) {
          if (n.nodeType !== 1) return;
          watch(n);
          if (!kw && (n.matches('[data-kw]') || n.querySelector('[data-kw]'))) kw = true;
        });
      });
      if (kw) wordsSoon();
    }).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
