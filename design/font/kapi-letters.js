/* ECStay "Kapi letters", a design mock (17 Dec 2026): how ECStay's own font would look with Kapi in some letters.
 * The letters are the real font; Kapi's pieces are drawn over them from the font's own measurements, the same way the
 * real font would hold them as extra letter shapes. Flat, one ink colour, in the logo's style (blocky head, slit eye).
 *
 *   <h1 class="kl">Ro<span data-k="face">o</span>ms</h1>   data-k = face | nap | peek | stop | dot
 *   KapiLetters.draw(root)   (again after a font or size change)
 */
(function () {
  'use strict';
  var ctx = document.createElement('canvas').getContext('2d');
  var big = document.createElement('canvas'); big.width = 900; big.height = 900;
  var bx = big.getContext('2d', { willReadFrequently: true });
  var uid = 0;

  function fontOf(el) { var cs = getComputedStyle(el); return cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily; }
  function ink(ch, font) {
    ctx.font = font; var m = ctx.measureText(ch);
    return { l: -m.actualBoundingBoxLeft, r: m.actualBoundingBoxRight, a: m.actualBoundingBoxAscent, d: m.actualBoundingBoxDescent, w: m.width, fa: m.fontBoundingBoxAscent };
  }
  // the o's stroke: side and top thickness, as a share of the font size (read off a big drawing of the letter)
  var strokeCache = {};
  function oStroke(el) {
    var cs = getComputedStyle(el), key = cs.fontWeight + ' ' + cs.fontFamily;
    if (strokeCache[key]) return strokeCache[key];
    var S = 500, x0 = 200, y0 = 700;
    bx.clearRect(0, 0, 900, 900); bx.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + S + 'px ' + cs.fontFamily; bx.fillStyle = '#000';
    var m = bx.measureText('o'); bx.fillText('o', x0, y0);
    var L = Math.round(x0 - m.actualBoundingBoxLeft), R = Math.round(x0 + m.actualBoundingBoxRight);
    var T = Math.round(y0 - m.actualBoundingBoxAscent), B = Math.round(y0 + m.actualBoundingBoxDescent);
    var row = bx.getImageData(0, Math.round((T + B) / 2), 900, 1).data, col = bx.getImageData(Math.round((L + R) / 2), 0, 1, 900).data;
    var side = 0, top = 0, x, y;
    for (x = L; x < R; x++) { if (row[x * 4 + 3] > 127) side++; else if (side) break; }
    for (y = T; y < B; y++) { if (col[y * 4 + 3] > 127) top++; else if (top) break; }
    return (strokeCache[key] = { side: side / S, top: top / S });
  }

  // the dot of i: its centre (x from the letter's start, y above the baseline) and radius, as shares of the size
  var dotCache = {};
  function iDot(el) {
    var cs = getComputedStyle(el), key = cs.fontWeight + ' ' + cs.fontFamily;
    if (dotCache[key]) return dotCache[key];
    var S = 500, x0 = 200, y0 = 700;
    bx.clearRect(0, 0, 900, 900); bx.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + S + 'px ' + cs.fontFamily; bx.fillStyle = '#000';
    var m = bx.measureText('i'); bx.fillText('i', x0, y0);
    var T = Math.floor(y0 - m.actualBoundingBoxAscent) - 2, img = bx.getImageData(0, 0, 900, 900).data;
    var top = -1, bot = -1, minx = 900, maxx = 0, y, x, any;
    for (y = T; y < y0; y++) {
      any = false;
      for (x = 0; x < 900; x++) if (img[(y * 900 + x) * 4 + 3] > 127) { any = true; if (x < minx) minx = x; if (x > maxx) maxx = x; }
      if (any && top < 0) top = y;
      if (!any && top >= 0) { bot = y; break; }
    }
    return (dotCache[key] = { cx: ((minx + maxx) / 2 - x0) / S, cy: (y0 - (top + bot) / 2) / S, r: Math.max(maxx - minx, bot - top) / 2 / S });
  }

  // a calamansi with its leaf, centre (x, y), radius r; gap = the cut around it (in a mask), or 0
  function calamansi(x, y, r, gap) {
    var lx = x + r * .42, ly = y - r * .9, L = r * 1.55, a = -38 * Math.PI / 180;
    var tx = lx + Math.cos(a) * L, ty = ly + Math.sin(a) * L, nx = -Math.sin(a), ny = Math.cos(a), wd = r * .5;
    var leaf = 'M' + f(lx) + ' ' + f(ly) + 'Q' + f((lx + tx) / 2 + nx * wd) + ' ' + f((ly + ty) / 2 + ny * wd) + ' ' + f(tx) + ' ' + f(ty) +
      'Q' + f((lx + tx) / 2 - nx * wd) + ' ' + f((ly + ty) / 2 - ny * wd) + ' ' + f(lx) + ' ' + f(ly) + 'Z';
    return { cut: gap ? '<circle cx="' + f(x) + '" cy="' + f(y) + '" r="' + f(r + gap) + '" fill="#000"/><path d="' + leaf + '" fill="#000" stroke="#000" stroke-width="' + f(gap * 2) + '"/>' : '',
      fill: '<circle cx="' + f(x) + '" cy="' + f(y) + '" r="' + f(r) + '"/><path d="' + leaf + '"/>' };
  }
  function f(n) { return Math.round(n * 100) / 100; }
  function eye(x, y, w, t) { return '<path d="M' + f(x - w) + ' ' + f(y + w * .35) + 'Q' + f(x) + ' ' + f(y - w * .75) + ' ' + f(x + w) + ' ' + f(y + w * .35) + '" fill="none" stroke="currentColor" stroke-width="' + f(t) + '" stroke-linecap="round"/>'; }

  // Kapi lying down with his head on his paws, side view facing left, drawn from the logo's capybara (the head's
  // near-straight front, the forehead rising to a tall ear at the back, the eye a long slit, the nostril a pill);
  // box 0..200 x 0..100, the ground at y 96
  function loaf(id) {
    var c = calamansi(44, 23.5, 9, 3.2);
    return '<defs><mask id="' + id + '" maskUnits="userSpaceOnUse" x="-20" y="-30" width="240" height="140">' +
      '<g fill="#fff">' +
        '<path d="M22 84C12 84 6 78 6 69V50C6 41 12 36 20 35C38 33 56 30 70 27H92C100 25 112 22 126 21C160 18 190 34 196 62C199 78 197 96 182 96H76C72 89 64 85 54 84Z"/>' +
        '<path d="M72 29C71 17 76 9 83 9C90 9 94 16 93 24L92 29Z"/>' +                   // ear
        '<rect x="15" y="88.5" width="17" height="7.5" rx="3.75"/><rect x="35" y="88.5" width="17" height="7.5" rx="3.75"/>' +   // paws under his chin
      '</g>' +
      '<path d="M38 45.2L54 44.4" stroke="#000" stroke-width="5.4" stroke-linecap="round"/>' +   // eye: the logo's slit
      '<ellipse cx="13" cy="51" rx="2.5" ry="4.2" fill="#000"/>' +                              // nostril
      c.cut + '<g fill="#fff">' + c.fill + '</g>' +
      '</mask></defs><rect x="-20" y="-30" width="240" height="140" fill="currentColor" mask="url(#' + id + ')"/>';
  }
  // Kapi's head and paws over the top of a letter (the same head, eye open); box 0..100 x 0..100, y 100 = the letter's top
  function peek(id) {
    var c = calamansi(35, 24, 7.6, 3);
    return '<defs><mask id="' + id + '" maskUnits="userSpaceOnUse" x="-20" y="-30" width="140" height="140">' +
      '<g fill="#fff">' +
        '<path d="M18 82C9 82 4 76 4 68V50C4 42 10 37 18 36C34 34 50 31 63 29H80C90 30 96 38 96 50V66C96 76 90 82 80 82Z"/>' +
        '<path d="M64 31C63 20 68 12 75 12C82 12 86 19 85 27L84 31Z"/>' +                  // ear
        '<rect x="13" y="87" width="19" height="13" rx="6.5"/><rect x="36" y="87" width="19" height="13" rx="6.5"/>' +  // paws
      '</g>' +
      '<ellipse cx="44" cy="46" rx="3.9" ry="4.8" fill="#000"/>' +                         // eye, open
      '<ellipse cx="11" cy="50" rx="2.4" ry="4" fill="#000"/>' +                           // nostril
      c.cut + '<g fill="#fff">' + c.fill + '</g>' +
      '</mask></defs><rect x="-20" y="-30" width="140" height="140" fill="currentColor" mask="url(#' + id + ')"/>';
  }

  function put(host, x, y, w, h, vb, inner, cls) {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('class', 'kl-art ' + (cls || '')); s.setAttribute('viewBox', vb); s.setAttribute('aria-hidden', 'true');
    s.style.cssText = 'position:absolute;left:' + f(x) + 'px;top:' + f(y) + 'px;width:' + f(w) + 'px;height:' + f(h) + 'px;overflow:visible;pointer-events:none';
    s.innerHTML = inner; host.appendChild(s);
  }

  function draw(root) {
    (root || document).querySelectorAll('.kl-art').forEach(function (n) { n.remove(); });
    (root || document).querySelectorAll('[data-k]').forEach(function (sp) {
      var host = sp.closest('.kl'); if (!host) return;
      var k = sp.getAttribute('data-k'), font = fontOf(sp), fs = parseFloat(getComputedStyle(sp).fontSize);
      if (k === 'dot' && sp.textContent !== 'ı' && sp.textContent !== 'ȷ') { sp.setAttribute('data-ch', sp.textContent); sp.textContent = sp.textContent === 'j' ? 'ȷ' : 'ı'; }
      var ch = sp.getAttribute('data-ch') || sp.textContent;
      var hr = host.getBoundingClientRect(), r = sp.getBoundingClientRect();
      var m = ink(ch, font), base = r.top - hr.top + m.fa, ox = r.left - hr.left, id = 'kl' + (++uid);
      var L = ox + m.l, R = ox + m.r, T = base - m.a, B = base + m.d, cx = (L + R) / 2;
      if (k === 'face') {                     // Kapi's face in the o: ears, calamansi, eyes, nose
        var st = oStroke(sp), ts = st.side * fs, tt = st.top * fs, w = R - L, h = B - T, cy = (T + B) / 2;
        var crx = w / 2 - ts, cry = h / 2 - tt, re = Math.max(tt * .44, fs * .022), th = 50 * Math.PI / 180;
        var ex = (w / 2 - re * .25) * Math.sin(th), ey = cy - (h / 2 - re * .25) * Math.cos(th);
        var rc = Math.max(tt * .56, fs * .026), cal = calamansi(cx, T - rc - tt * .2, rc, 0);
        var s = '<g fill="currentColor">' +
          '<circle cx="' + f(cx - ex) + '" cy="' + f(ey) + '" r="' + f(re) + '"/><circle cx="' + f(cx + ex) + '" cy="' + f(ey) + '" r="' + f(re) + '"/>' +
          cal.fill +
          eye(cx - crx * .42, cy - cry * .1, crx * .2, Math.max(tt * .3, fs * .012)) + eye(cx + crx * .42, cy - cry * .1, crx * .2, Math.max(tt * .3, fs * .012)) +
          '<rect x="' + f(cx - crx * .4) + '" y="' + f(cy + cry * .3) + '" width="' + f(crx * .8) + '" height="' + f(cry * .36) + '" rx="' + f(cry * .18) + '"/>' +
          '</g>';
        put(host, 0, 0, hr.width, hr.height, '0 0 ' + f(hr.width) + ' ' + f(hr.height), s);
      } else if (k === 'nap') {               // Kapi asleep on top of the letter
        var W = (R - L) * 1.02, H = W / 2;
        put(host, cx - W / 2, T - fs * .012 - H * .96, W, H, '0 0 200 100', loaf(id));
      } else if (k === 'peek') {              // Kapi's head and paws over the top of the letter
        var Wp = Math.max((R - L) * 1.1, fs * .52);
        put(host, cx - Wp * .5, T - fs * .014 - Wp, Wp, Wp, '0 0 100 100', peek(id));
      } else if (k === 'stop') {              // Kapi asleep as the full stop
        sp.style.cssText = 'display:inline-block;width:.68em;color:transparent';
        r = sp.getBoundingClientRect(); ox = r.left - hr.left;
        var Ws = fs * .6, Hs = Ws / 2;
        put(host, ox + fs * .05, base - Hs * .96, Ws, Hs, '0 0 200 100', loaf(id));
      } else if (k === 'dot') {               // a calamansi for the dot of i and j
        var D = iDot(sp), c2 = calamansi(ox + D.cx * fs, base - D.cy * fs, D.r * fs * 1.06, 0);
        put(host, 0, 0, hr.width, hr.height, '0 0 ' + f(hr.width) + ' ' + f(hr.height), '<g fill="currentColor">' + c2.fill + '</g>');
      }
    });
  }
  window.KapiLetters = { draw: draw, loaf: loaf, peek: peek };
})();
