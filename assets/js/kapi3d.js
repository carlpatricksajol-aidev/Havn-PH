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
  var SIZE = { hold: [479, 880], peek: [419, 480], eyes: [419, 480], wave: [408, 720], sleep: [494, 300], awake: [494, 300], student: [313, 520], keys: [239, 360], map: [343, 640] };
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
    if (window.MutationObserver) new MutationObserver(function (ms) {
      ms.forEach(function (m) { Array.prototype.forEach.call(m.addedNodes, function (n) { if (n.nodeType === 1) watch(n); }); });
    }).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
