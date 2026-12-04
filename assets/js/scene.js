/* ECStay: the painted Davao scene, the boarding house that builds itself, and Kapi drawn flat (redesign, Dec 2026).
 *
 *   Scene.mount(el, opts)  paints Davao into `el`: sky, sun or moon, Mt Apo, the city, hills, palms and houses. It is
 *                          drawn in code for the box's own size, in the brand's greens and brass, by day or by night
 *                          (night after 6 pm Davao time, or as asked). Price pins can stand on the houses. Returns
 *                          { set(night), night(), rebuild(), destroy() }.
 *   Scene.house(opts)      the boarding house as an SVG string; CSS builds it by data-step 0-4 on its box
 *   Scene.listingMount(el, o) the Keeper's listing card that builds itself (Become a Keeper, the home page's Keeper band)
 *                          (frame, walls, roof and windows with room photos, price tag, lights on and door open).
 *   Scene.kapi(wave)       Kapi the capybara, flat, in the scene's style.
 *   Scene.reveal(root)     items marked data-rv below the first screen rise in as they come into view.
 * Nothing here is needed to use the site: without it the pages still read and work. */
(function () {
  'use strict';
  var S = window.Scene = {};
  var mq = function (q) { return !!(window.matchMedia && window.matchMedia(q).matches); };
  var RM = S.RM = mq('(prefers-reduced-motion: reduce)');
  var FINE = S.FINE = mq('(hover: hover) and (pointer: fine)');
  function tr(s, v) { return window.t ? window.t(s, v) : s; }
  function f1(n) { return Math.round(n * 10) / 10; }
  function debounce(fn, ms) { var tm; return function () { clearTimeout(tm); tm = setTimeout(fn, ms); }; }
  function rng(seed) { var s = seed % 2147483647; if (s <= 0) s += 2147483646; return function () { s = s * 16807 % 2147483647; return (s - 1) / 2147483646; }; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  S.davaoHour = function () { return (new Date().getUTCHours() + 8) % 24; };
  S.nightNow = function () { var h = S.davaoHour(); return h >= 18 || h < 6; };

  /* ================= the painted Davao scene ================= */
  var PAL = {
    day: { sky: ['#F8F1E3', '#F6E5C9', '#F0CFA2'], glow: [242, 184, 96, .55], sun: '#F2B75E', cloud: '#FFFCF6',
      apo: '#B3CABD', far: '#98B9A8', city: '#88AE9B', cityWin: '#F1F6F2', mid: '#6C9B85', tree: '#5A8B75',
      near: '#4C7F69', bush: '#35664F', trunk: '#6C5A3F', frond: '#2E5F4B', frond2: '#3B735E',
      wall: ['#FBF6EC', '#F4EAD8', '#EDF3EE'], wallS: ['#E8DBC4', '#E2D2B8', '#D8E4DB'], roof: ['#1D3F35', '#B98B4E', '#33624F'],
      glass: '#2E5547', door: '#B98B4E', river: ['#A9C9BA', '#6E9C87'], ripple: '#E9F2EC' },
    night: { sky: ['#09171A', '#11302A', '#2A4A3B'], glow: [206, 162, 101, .30], moon: '#F6EBD6', cloud: '#1B372E',
      apo: '#18352C', far: '#132D25', city: '#10271F', cityWin: '#E8C07C', mid: '#0F261E', tree: '#0C221B',
      near: '#0B1E17', bush: '#071611', trunk: '#08160F', frond: '#081711', frond2: '#0B1D16',
      wall: ['#2B4A3E', '#30503F', '#284539'], wallS: ['#203B31', '#253F33', '#1E372D'], roof: ['#0D211B', '#5C4223', '#12302A'],
      glass: '#F2CB7E', door: '#E7B96F', river: ['#173A30', '#0A1E18'], ripple: '#E8C07C' }
  };
  var UID = 0;
  function rgba(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (a == null ? c[3] : a) + ')'; }
  function ridge(w, h, fy, step) {
    var d = 'M0 ' + h + ' L0 ' + f1(fy(0));
    for (var x = step; x < w + step; x += step) { var xx = Math.min(x, w); d += ' L' + f1(xx) + ' ' + f1(fy(xx)); }
    return d + ' L' + w + ' ' + h + ' Z';
  }
  function circ(cx, cy, r) { return 'M' + f1(cx - r) + ' ' + f1(cy) + 'a' + f1(r) + ' ' + f1(r) + ' 0 1 0 ' + f1(2 * r) + ' 0a' + f1(r) + ' ' + f1(r) + ' 0 1 0 ' + f1(-2 * r) + ' 0'; }
  function rect(x, y, w, h, fill, rx, extra) { return '<rect x="' + f1(x) + '" y="' + f1(y) + '" width="' + f1(w) + '" height="' + f1(h) + '"' + (rx ? ' rx="' + f1(rx) + '"' : '') + ' fill="' + fill + '"' + (extra || '') + '/>'; }
  function poly(pts, fill) { return '<polygon points="' + pts.map(function (p) { return f1(p[0]) + ',' + f1(p[1]); }).join(' ') + '" fill="' + fill + '"/>'; }

  function sceneHouse(id, cx, by, hs, k, P, night, R) {
    var W = (104 + (k % 2) * 22) * hs, H = (70 + (k % 3) * 12) * hs, x = cx - W / 2, top = by - H, s = '', rTop;
    s += '<ellipse cx="' + f1(cx) + '" cy="' + f1(by + 3 * hs) + '" rx="' + f1(W * .64) + '" ry="' + f1(6 * hs) + '" fill="rgba(0,0,0,' + (night ? .32 : .13) + ')"/>';
    s += rect(x, top, W, H, P.wall[k % 3]) + rect(x + W * .7, top, W * .3, H, P.wallS[k % 3]);
    if (k % 2 === 0) { s += poly([[x - 9 * hs, top + 3 * hs], [cx, top - H * .46], [x + W + 9 * hs, top + 3 * hs]], P.roof[k % 3]); rTop = top - H * .46; }
    else { s += rect(x - 6 * hs, top - 10 * hs, W + 12 * hs, 12 * hs, P.roof[k % 3], 2 * hs); rTop = top - 10 * hs; }
    s += rect(x, top + H * .5 - 2 * hs, W, 3.5 * hs, P.wallS[k % 3]);
    var ww = W * .17, wh = H * .19;
    for (var r = 0; r < 2; r++) for (var c = 0; c < 3; c++) {
      if (r === 1 && c === 1) continue;
      var wx = x + W * (.1 + c * .3), wy = top + H * (.12 + r * .5), lit = night && R() < .82;
      if (lit) s += '<circle cx="' + f1(wx + ww / 2) + '" cy="' + f1(wy + wh / 2) + '" r="' + f1(ww * 1.5) + '" fill="url(#' + id + 'lit)"/>';
      s += rect(wx, wy, ww, wh, lit ? P.glass : (night ? '#1A3029' : P.glass), 2 * hs);
      if (!night) s += rect(wx + ww * .12, wy + wh * .14, ww * .3, wh * .72, 'rgba(255,255,255,.18)', 1.5 * hs);
    }
    s += rect(cx - W * .08, by - H * .4, W * .16, H * .4, P.door, 2 * hs);
    return { svg: s, top: rTop, w: W };
  }

  function palm(x, by, hs, P, flip) {
    var lean = (flip ? -1 : 1) * 14 * hs, tall = 92 * hs, tx = x + lean, ty = by - tall, s = '';
    s += '<path d="M' + f1(x) + ' ' + f1(by) + ' Q' + f1(x + lean * .2) + ' ' + f1(by - tall * .55) + ' ' + f1(tx) + ' ' + f1(ty) + '" stroke="' + P.trunk + '" stroke-width="' + f1(5 * hs) + '" fill="none" stroke-linecap="round"/>';
    [-172, -142, -112, -80, -52, -22, 4].forEach(function (a, i) {
      var rad = a * Math.PI / 180, len = (38 + (i % 3) * 7) * hs, ex = tx + Math.cos(rad) * len, ey = ty + Math.sin(rad) * len * .62 + 14 * hs,
        mx = tx + Math.cos(rad) * len * .55, my = ty + Math.sin(rad) * len * .55 - 9 * hs, nx = mx + Math.sin(rad) * 6 * hs, ny = my - Math.cos(rad) * 6 * hs + 6 * hs;
      s += '<path d="M' + f1(tx) + ' ' + f1(ty) + ' Q' + f1(mx) + ' ' + f1(my) + ' ' + f1(ex) + ' ' + f1(ey) + ' Q' + f1(nx) + ' ' + f1(ny) + ' ' + f1(tx) + ' ' + f1(ty) + 'Z" fill="' + (i % 2 ? P.frond : P.frond2) + '"/>';
    });
    return s;
  }

  /* One picture of the scene, `w` x `h` CSS pixels. Returns the SVG and where each house's roof is (for the pins). */
  function paint(w, h, night, o) {
    var P = night ? PAL.night : PAL.day, R = rng(o.seed || 11), id = 'sc' + (++UID);
    var narrow = w < 640, L = Math.min(h * (o.land || .5), (narrow && o.landMaxNarrow) || o.landMax || 300), hs = (L / 300) * (narrow ? .82 : 1) * (o.houseScale || 1);
    function yy(fr) { return h - L * fr; }
    var out = ['<svg viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"' + (night ? ' class="sc-night"' : '') + '>'];
    out.push('<defs><linearGradient id="' + id + 'sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + P.sky[0] + '"/><stop offset=".62" stop-color="' + P.sky[1] + '"/><stop offset="1" stop-color="' + P.sky[2] + '"/></linearGradient>' +
      '<radialGradient id="' + id + 'glow"><stop offset="0" stop-color="' + rgba(P.glow) + '"/><stop offset="1" stop-color="' + rgba(P.glow, 0) + '"/></radialGradient>' +
      '<radialGradient id="' + id + 'lit"><stop offset="0" stop-color="rgba(242,203,126,.6)"/><stop offset="1" stop-color="rgba(242,203,126,0)"/></radialGradient></defs>');
    out.push('<rect width="' + w + '" height="' + h + '" fill="url(#' + id + 'sky)"/>');
    var skyH = h - L * 1.05;
    // the sun, or the moon and stars
    // sunXNarrow / sunYNarrow: where it sits on a phone (shares of the width and of the sky), so it can stay clear
    // of words laid over the sky
    var sx = w * ((narrow && o.sunXNarrow) || o.sunX || (narrow ? .8 : .87)), sr = Math.max(18, Math.min(44, L * .13));
    var sy = narrow && o.sunYNarrow ? skyH * o.sunYNarrow : Math.max(46, Math.min(skyH * .42, 150));
    out.push('<g class="sc-l" data-d=".34">');
    out.push('<circle cx="' + f1(sx) + '" cy="' + f1(sy) + '" r="' + f1(sr * 4.2) + '" fill="url(#' + id + 'glow)"/>');
    if (!night) out.push('<circle cx="' + f1(sx) + '" cy="' + f1(sy) + '" r="' + f1(sr) + '" fill="' + P.sun + '"/>');
    else {
      out.push('<mask id="' + id + 'm"><rect width="' + w + '" height="' + h + '" fill="#fff"/><circle cx="' + f1(sx + sr * .5) + '" cy="' + f1(sy - sr * .32) + '" r="' + f1(sr * .88) + '" fill="#000"/></mask>');
      out.push('<circle cx="' + f1(sx) + '" cy="' + f1(sy) + '" r="' + f1(sr) + '" fill="' + P.moon + '" mask="url(#' + id + 'm)"/>');
      var ns = Math.min(110, Math.round(w * skyH / 7000)), st = '';
      for (var i = 0; i < ns; i++) {
        var x = R() * w, y = R() * skyH * .95, r = .6 + R() * 1.3;
        if (Math.abs(x - sx) < sr * 2 && Math.abs(y - sy) < sr * 2) continue;
        st += '<circle class="sc-star" cx="' + f1(x) + '" cy="' + f1(y) + '" r="' + f1(r) + '" fill="#F6EBD6" style="animation-delay:-' + f1(R() * 4) + 's"/>';
      }
      out.push(st);
    }
    out.push('</g>');
    // clouds
    var cl = '';
    [[.12, .16, 1], [.48, .1, .8], [.74, .3, .65]].forEach(function (c, i) {
      if (night && i === 1) return;
      var cx = w * c[0], cy = Math.max(30, skyH * c[1] * 2.2), s = c[2] * Math.max(.7, L / 300);
      cl += '<g class="sc-cloud c' + (i + 1) + '" opacity="' + (night ? .55 : .9) + '"><path d="' + circ(cx, cy, 22 * s) + circ(cx + 26 * s, cy - 10 * s, 28 * s) + circ(cx + 58 * s, cy, 20 * s) + '" fill="' + P.cloud + '"/>' + rect(cx - 6 * s, cy, 86 * s, 20 * s, P.cloud, 10 * s) + '</g>';
    });
    out.push('<g class="sc-l" data-d=".3">' + cl + '</g>');
    // Mt Apo: a broad massif with a rough double summit
    var px = w * (o.apo || (narrow ? .64 : .76)), apoBase = yy(1.0), ph = Math.min(L * (o.apoH || .92), (h - L) * .8), sg = Math.max(w * .12, 130);
    function G(x, m, s) { var q = (x - m) / s; return Math.exp(-q * q); }
    var apoY = function (x) {
      var g = G(x, px, sg);
      return apoBase - ph * g - ph * .55 * G(x, px - sg * .9, sg * .7) - ph * .42 * G(x, px + sg * 1.2, sg * .85) - L * .16 * G(x, w * .16, w * .18)
        - ph * .045 * Math.sin(x * .085) * g - ph * .025 * Math.sin(x * .23 + 1) * g;
    };
    out.push('<g class="sc-l" data-d=".26"><path d="' + ridge(w, h, apoY, 6) + '" fill="' + P.apo + '"/></g>');
    // far hills
    var farY = function (x) { return yy(.97) + L * .05 * Math.sin(x / w * 5.2 + 1.1) + L * .028 * Math.sin(x / w * 11 + .4); };
    out.push('<g class="sc-l" data-d=".2"><path d="' + ridge(w, h, farY, 10) + '" fill="' + P.far + '"/></g>');
    // the city
    var cityY = yy(.73), bx = -10, bd = '', wd = '', unit = L / 300;
    while (bx < w + 10) {
      var bw = (16 + R() * 26) * unit, bh = (14 + R() * 38) * unit, fx = bx / w;
      if ((fx > .27 && fx < .38) || (fx > .55 && fx < .62)) { if (R() < .55) bh = (60 + R() * 52) * unit; }
      bd += 'M' + f1(bx) + ' ' + f1(cityY) + 'h' + f1(bw) + 'v' + f1(-bh) + 'h' + f1(-bw) + 'Z';
      if (bh > 26 * unit) {
        var cols = Math.max(1, Math.floor(bw / (7 * unit))), rows = Math.floor((bh - 6 * unit) / (8 * unit));
        for (var rr = 0; rr < rows; rr++) for (var cc = 0; cc < cols; cc++) {
          if (R() < (night ? .55 : .62)) continue;
          wd += 'M' + f1(bx + 3 * unit + cc * 7 * unit) + ' ' + f1(cityY - bh + 4 * unit + rr * 8 * unit) + 'h' + f1(3 * unit) + 'v' + f1(3.4 * unit) + 'h' + f1(-3 * unit) + 'Z';
        }
      }
      bx += bw + (1 + R() * 3) * unit;
    }
    out.push('<g class="sc-l" data-d=".14"><path d="' + bd + '" fill="' + P.city + '"/><path d="' + wd + '" fill="' + P.cityWin + '" opacity="' + (night ? .9 : .55) + '"/></g>');
    // the middle hill and its trees
    var midY = function (x) { return yy(.58) + L * .03 * Math.sin(x / w * 7 + 2) + L * .018 * Math.sin(x / w * 17); };
    var td = '';
    for (var tx = 6; tx < w; tx += (14 + R() * 30) * unit) { var trr = (9 + R() * 12) * unit; td += circ(tx, midY(tx) + trr * .2, trr); }
    out.push('<g class="sc-l" data-d=".09"><path d="' + ridge(w, h, midY, 10) + '" fill="' + P.mid + '"/><path d="' + td + '" fill="' + P.tree + '"/></g>');
    // the near ground, palms and houses
    var nearY = function (x) { return yy(.36) + L * .035 * Math.sin(x / w * 4 + .6) + L * .014 * Math.sin(x / w * 11); };
    var houses = (narrow ? null : o.housesWide) || o.houses || (narrow ? [.2, .52, .84] : [.57, .69, .81, .93]);
    var palms = (narrow ? null : o.palmsWide) || o.palms || (narrow ? [.04, .36, .68, .99] : [.5, .63, .755, .99, .36, .08]);
    var g = '<path d="' + ridge(w, h, nearY, 10) + '" fill="' + P.near + '"/>', pins = [];
    palms.forEach(function (fx, i) { g += palm(w * fx, nearY(w * fx) + 4 * hs, hs * (.85 + (i % 3) * .14), P, i % 2); });
    houses.forEach(function (fx, k) {
      var cx = w * fx, by = nearY(cx) + 6 * hs, hh = sceneHouse(id, cx, by, hs, k + (o.houseShift || 0), P, night, R);
      g += hh.svg; pins.push({ x: cx, y: hh.top - 6 * hs });
    });
    if (o.kapi && !narrow) g += '<svg x="' + f1(w * o.kapi - 30 * hs) + '" y="' + f1(nearY(w * o.kapi) - 64 * hs) + '" width="' + f1(56 * hs) + '" height="' + f1(66 * hs) + '" viewBox="0 0 120 140" overflow="visible">' + kapiInner(true) + '</svg>';
    out.push('<g class="sc-l" data-d=".03">' + g + '</g>');
    // bushes, and fireflies at night
    var bushY = yy(.1), bdd = '', riverY = null;
    if (!o.river) for (var bx2 = -10; bx2 < w + 20; bx2 += (22 + R() * 26) * unit) bdd += circ(bx2, bushY + R() * 10 * unit, (16 + R() * 14) * unit);
    var fl = '';
    if (night) for (var k2 = 0; k2 < Math.round(w / 90); k2++) fl += '<circle class="sc-fly" cx="' + f1(R() * w) + '" cy="' + f1(yy(.05 + R() * .3)) + '" r="' + f1(1.4 + R() * 1.2) + '" fill="#F2CB7E" style="animation-delay:-' + f1(R() * 6) + 's;animation-duration:' + f1(4 + R() * 4) + 's"/>';
    if (o.river) {
      // o.river (home, concept round 4 Dec): the scene ends in a grassy bank and a river instead of a flat edge.
      // Kapi rises out of this water on a first visit. The ripples drift one way, slowly (drawn twice, so the loop
      // has no seam).
      riverY = h - Math.max(26, Math.min(64, L * .14));
      var bankY = function (x) { return riverY - 7 * unit + 2.6 * unit * Math.sin(x / w * 9 + .5) + 1.2 * unit * Math.sin(x / w * 23); };
      var bank = 'M-10 ' + f1(bankY(-10));
      for (var x3 = 0; x3 <= w + 10; x3 += 8) bank += 'L' + f1(x3) + ' ' + f1(bankY(x3));
      bank += 'V' + f1(riverY + 3) + 'H-10Z';
      var blades = '';
      for (var x4 = 3; x4 < w; x4 += (8 + R() * 9) * unit) { var bh4 = (5 + R() * 6) * unit, y4 = bankY(x4) + 1; blades += 'M' + f1(x4) + ' ' + f1(y4) + 'l' + f1(2.4 * unit) + ' ' + f1(-bh4) + 'l' + f1(2.4 * unit) + ' ' + f1(bh4) + 'Z'; }
      var rip = '', rh = h - riverY;
      for (var r5 = 0; r5 < Math.max(6, Math.round(w / 130)); r5++) {
        var rx5 = R() * w, ry5 = riverY + rh * (.28 + R() * .6), rl = (18 + R() * 46) * unit;
        rip += 'M' + f1(rx5) + ' ' + f1(ry5) + 'h' + f1(rl) + 'M' + f1(rx5 + w) + ' ' + f1(ry5) + 'h' + f1(rl);
      }
      out.push('<defs><linearGradient id="' + id + 'rv" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + P.river[0] + '"/><stop offset="1" stop-color="' + P.river[1] + '"/></linearGradient></defs>');
      out.push('<g class="sc-l" data-d="0"><rect x="-10" y="' + f1(riverY) + '" width="' + (w + 20) + '" height="' + f1(rh + 2) + '" fill="url(#' + id + 'rv)"/>' +
        '<g class="sc-flow" style="--fw:' + f1(w) + 'px"><path d="' + rip + '" stroke="' + P.ripple + '" stroke-width="' + f1(Math.max(2, 2.6 * unit)) + '" stroke-linecap="round" fill="none" opacity="' + (night ? .45 : .8) + '"/></g>' +
        '<path d="' + bank + '" fill="' + P.bush + '"/><path d="' + blades + '" fill="' + P.bush + '"/>' + fl + '</g>');
    } else out.push('<g class="sc-l" data-d="0"><path d="' + bdd + 'M-10 ' + f1(bushY + 8 * unit) + 'H' + (w + 10) + 'V' + h + 'H-10Z" fill="' + P.bush + '"/>' + fl + '</g>');
    out.push('</svg>');
    return { svg: out.join(''), pins: pins, riverY: riverY, unit: unit };
  }
  S.paint = paint;

  /* Mount a scene in `el`. Options (all optional):
   *   mode      'auto' (night after 6 pm Davao time), 'day' or 'night'
   *   toggle    a "Day in Davao / Night in Davao" button in the corner
   *   pointer   the layers shift a little with the mouse (computers only)
   *   parallax  false: no movement on scroll
   *   pins      [{ house, href, tag, card, label, brass, wideOnly }]: links standing on the houses' roofs; `tag` is the
   *             text on the pin (the price), `card` the HTML shown on hover or focus
   *   onMode    called with true / false when the person switches day and night
   *   plus the painter's own: seed, land, landMax, landMaxNarrow, houses, housesWide, palms, palmsWide, apo, apoH,
   *   sunX, sunXNarrow, sunYNarrow, kapi, houseShift, houseScale, river
   *   onBuild   called after each paint with { w, h, riverY, pins: [{ x, y }] } (the river's top and the houses' roofs,
   *             in the box's pixels), so things can stand in the picture */
  S.mount = function (el, o) {
    o = o || {};
    var art = document.createElement('div'); art.className = 'sc-art'; el.insertBefore(art, el.firstChild);
    var pinsEl = null, layers = [], lastW = 0, lastH = 0, dead = false;
    var night = o.mode === 'night' ? true : o.mode === 'day' ? false : S.nightNow();
    if (o.pins && o.pins.length) { pinsEl = document.createElement('div'); pinsEl.className = 'sc-pins'; el.appendChild(pinsEl); }
    el.classList.add('sc'); el.classList.toggle('is-night', night);
    function placePins(pos) {
      var w = el.clientWidth;
      pinsEl.innerHTML = o.pins.map(function (p, i) {
        var at = pos[p.house]; if (!at || (w < 640 && p.wideOnly)) return '';
        // near an edge, the card opens toward the middle so it stays inside the picture
        var side = at.x > w - 140 ? ' end' : at.x < 140 ? ' start' : '';
        return '<a class="sc-pin' + (p.brass ? ' brass' : '') + side + '" href="' + esc(p.href) + '" data-link style="left:' + f1(at.x) + 'px;top:' + f1(at.y) + 'px"' +
          (p.label ? ' aria-label="' + esc(p.label) + '"' : '') + '><span class="sc-tag" style="--d:-' + f1(i * .7) + 's">' + esc(p.tag) + '</span>' +
          (p.card ? '<span class="sc-card" aria-hidden="true">' + p.card + '</span>' : '') + '</a>';
      }).join('');
    }
    function build(force) {
      if (dead) return;
      var w = el.clientWidth, h = el.clientHeight;
      if (!w || !h) return;
      if (!force && Math.abs(w - lastW) < 2 && Math.abs(h - lastH) < 2) return;
      lastW = w; lastH = h;
      var d = paint(w, h, false, o), n = paint(w, h, true, o);
      art.innerHTML = d.svg + n.svg;
      layers = Array.prototype.map.call(art.querySelectorAll('.sc-l'), function (g) { return { g: g, d: +g.getAttribute('data-d') || 0 }; });
      if (pinsEl) placePins(d.pins);
      onScroll();
      if (o.onBuild) o.onBuild({ w: w, h: h, riverY: d.riverY, pins: d.pins, unit: d.unit });
    }
    function onScroll() {
      if (dead) return;
      if (!el.isConnected) { api.destroy(); return; }
      if (RM || o.parallax === false) return;
      var r = el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) return;
      var p = Math.max(0, Math.min(1, -r.top / Math.max(1, r.height)));
      layers.forEach(function (l) { l.g.style.transform = 'translateY(' + f1(p * r.height * l.d * .9) + 'px)'; });
      if (pinsEl) pinsEl.style.transform = 'translateY(' + f1(p * r.height * .03 * .9) + 'px)';
    }
    var ticking = false;
    function scrolled() { if (!ticking) { ticking = true; requestAnimationFrame(function () { ticking = false; onScroll(); }); } }
    window.addEventListener('scroll', scrolled, { passive: true });
    var ro = null, rs = debounce(function () { build(false); }, 90);
    if (window.ResizeObserver) { ro = new ResizeObserver(rs); ro.observe(el); } else window.addEventListener('resize', rs);
    function moved(e) {
      var r = el.getBoundingClientRect(), dx = (e.clientX - r.left) / r.width - .5, dy = (e.clientY - r.top) / r.height - .5;
      layers.forEach(function (l) { l.g.style.transform = 'translate(' + f1(-dx * 28 * (l.d + .02)) + 'px,' + f1(-dy * 14 * (l.d + .02)) + 'px)'; });
    }
    if (o.pointer && FINE && !RM) el.addEventListener('pointermove', moved);
    var btn = null;
    function label() {
      btn.innerHTML = '<span class="sc-knob">' + (window.H && H.duo ? H.duo(night ? 'moon' : 'sun') : '') + '</span><span>' + esc(tr(night ? 'Night in Davao' : 'Day in Davao')) + '</span>';
      btn.setAttribute('aria-pressed', night ? 'true' : 'false');
    }
    var api = {
      el: el,
      night: function () { return night; },
      set: function (v) { night = !!v; el.classList.toggle('is-night', night); if (btn) label(); if (o.onMode) o.onMode(night); },
      rebuild: function () { build(true); },
      destroy: function () {
        if (dead) return; dead = true;
        window.removeEventListener('scroll', scrolled);
        if (ro) ro.disconnect(); else window.removeEventListener('resize', rs);
        el.removeEventListener('pointermove', moved);
      }
    };
    if (o.toggle) {
      btn = document.createElement('button'); btn.type = 'button'; btn.className = 'sc-toggle';
      btn.setAttribute('aria-label', tr('Switch between day and night'));
      label();
      btn.addEventListener('click', function () { api.set(!night); });
      el.appendChild(btn);
    }
    build(true);
    if (o.onMode) o.onMode(night);
    return api;
  };

  /* ================= Kapi, drawn flat in the scene's style ================= */
  function kapiInner(wave) {
    return '<ellipse cx="60" cy="135" rx="34" ry="5" fill="rgba(0,0,0,.2)"/>' +
      '<rect x="37" y="110" width="17" height="25" rx="8" fill="#8A5A33"/><rect x="66" y="110" width="17" height="25" rx="8" fill="#8A5A33"/>' +
      '<path d="M60 50c-27 0-39 21-39 46 0 21 15 31 39 31s39-10 39-31c0-25-12-46-39-46z" fill="#C98B4D"/>' +
      '<ellipse cx="60" cy="98" rx="22" ry="25" fill="#E3B47F"/>' +
      '<rect x="17" y="68" width="15" height="36" rx="7.5" fill="#B0763F" transform="rotate(16 24 72)"/>' +
      (wave ? '<g class="kapi-wave" style="transform-box:view-box;transform-origin:93px 72px"><rect x="86" y="36" width="15" height="40" rx="7.5" fill="#B0763F" transform="rotate(-30 93 72)"/></g>'
        : '<rect x="88" y="68" width="15" height="36" rx="7.5" fill="#B0763F" transform="rotate(-16 96 72)"/>') +
      '<path d="M32 57 Q60 73 88 57 L84 67 Q60 82 36 67Z" fill="#1D3F35"/><path d="M51 67 L60 88 L69 67Z" fill="#1D3F35"/>' +
      '<circle cx="33" cy="12" r="7.5" fill="#B0763F"/><circle cx="87" cy="12" r="7.5" fill="#B0763F"/>' +
      '<circle cx="33" cy="12" r="3.6" fill="#7A4A26"/><circle cx="87" cy="12" r="3.6" fill="#7A4A26"/>' +
      '<rect x="24" y="6" width="72" height="58" rx="27" fill="#C98B4D"/>' +
      '<rect x="41" y="29" width="38" height="29" rx="14.5" fill="#8A5A33"/>' +
      '<ellipse cx="53" cy="37" rx="2.8" ry="2.1" fill="#3B2414"/><ellipse cx="67" cy="37" rx="2.8" ry="2.1" fill="#3B2414"/>' +
      '<path d="M54 48 Q60 53 66 48" stroke="#3B2414" stroke-width="2.2" fill="none" stroke-linecap="round"/>' +
      '<circle cx="37" cy="25" r="3.8" fill="#1B120B"/><circle cx="83" cy="25" r="3.8" fill="#1B120B"/>' +
      '<circle cx="38.3" cy="23.7" r="1.2" fill="#fff"/><circle cx="84.3" cy="23.7" r="1.2" fill="#fff"/>' +
      '<ellipse cx="32" cy="40" rx="5" ry="3" fill="#E89A7C" opacity=".45"/><ellipse cx="88" cy="40" rx="5" ry="3" fill="#E89A7C" opacity=".45"/>';
  }
  S.kapi = function (wave) { return '<svg class="kapi-flat" viewBox="0 0 120 140" aria-hidden="true" focusable="false" overflow="visible">' + kapiInner(wave) + '</svg>'; };
  /* Kapi for the home page's first-visit entrance (home.js): his raised arm waves only when told to (.ks-arm), and a
     maya bird lands on his head (.ks-bird). */
  S.kapiStage = function () {
    return '<svg class="kapi-flat" viewBox="0 0 120 140" aria-hidden="true" focusable="false" overflow="visible">' +
      kapiInner(true).replace('class="kapi-wave"', 'class="ks-arm"') +
      '<g transform="translate(66 -8)"><g class="ks-bird"><ellipse cx="10" cy="10" rx="11" ry="8" fill="#CEA265"/><circle cx="19" cy="4" r="6" fill="#CEA265"/>' +
      '<path d="M24 4 L30 6 L24 8Z" fill="#27503F"/><circle cx="20.5" cy="3" r="1.4" fill="#1B120B"/><path d="M2 9 Q8 2 14 9 Q8 13 2 9Z" fill="#B98B4E"/></g></g></svg>';
  };

  /* ================= Kapi's world =================
   * Carl, 3 Dec: "what do Capybara likes? Is it leaves? then maybe add leaves as a good element ... open to all age",
   * "I don't see the comfortness it gives". What a capybara loves, drawn in the scene's flat style and the brand's
   * colours: a warm bath (in Japan they soak with a citrus on their head; here it is a calamansi), grass and leaves,
   * naps, and the birds that sit on them. Decoration only: every piece is aria-hidden.
   *   Scene.kapiPose('bath' | 'nap' | 'peek' | 'bird')
   *   Scene.leaf('leaf' | 'sprig' | 'banana' | 'calamansi', cls) */
  var KW = { e800: '#1D3F35', e700: '#27503F', e600: '#33624F', e500: '#4C7F69', e400: '#73A08B', e200: '#C6DBD0', e100: '#E2EEE7', b500: '#B98B4E', b400: '#CEA265', b300: '#E1BD86' };
  // Kapi's head (ears, face, eyes open or shut), on the same 120-wide grid as the standing Kapi
  function kapiHead(shut) {
    return '<circle cx="33" cy="12" r="7.5" fill="#B0763F"/><circle cx="87" cy="12" r="7.5" fill="#B0763F"/>' +
      '<circle cx="33" cy="12" r="3.6" fill="#7A4A26"/><circle cx="87" cy="12" r="3.6" fill="#7A4A26"/>' +
      '<rect x="24" y="6" width="72" height="58" rx="27" fill="#C98B4D"/>' +
      '<rect x="41" y="29" width="38" height="29" rx="14.5" fill="#8A5A33"/>' +
      '<ellipse cx="53" cy="37" rx="2.8" ry="2.1" fill="#3B2414"/><ellipse cx="67" cy="37" rx="2.8" ry="2.1" fill="#3B2414"/>' +
      '<path d="M54 48 Q60 53 66 48" stroke="#3B2414" stroke-width="2.2" fill="none" stroke-linecap="round"/>' +
      (shut ? '<path d="M32 25 Q37 29 42 25" stroke="#1B120B" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M78 25 Q83 29 88 25" stroke="#1B120B" stroke-width="2.4" fill="none" stroke-linecap="round"/>'
        : '<circle cx="37" cy="25" r="3.8" fill="#1B120B"/><circle cx="83" cy="25" r="3.8" fill="#1B120B"/><circle cx="38.3" cy="23.7" r="1.2" fill="#fff"/><circle cx="84.3" cy="23.7" r="1.2" fill="#fff"/>') +
      '<ellipse cx="32" cy="40" rx="5" ry="3" fill="#E89A7C" opacity=".45"/><ellipse cx="88" cy="40" rx="5" ry="3" fill="#E89A7C" opacity=".45"/>';
  }
  // a calamansi with its leaf, centred on (x, y)
  function calamansi(x, y, r) {
    return '<g transform="translate(' + x + ' ' + y + ')"><circle r="' + r + '" fill="' + KW.b400 + '"/><circle cx="' + (-r * .35) + '" cy="' + (-r * .35) + '" r="' + (r * .32) + '" fill="#fff" opacity=".35"/>' +
      '<path d="M0 ' + (-r) + ' C' + (r * .6) + ' ' + (-r * 2) + ' ' + (r * 1.7) + ' ' + (-r * 1.9) + ' ' + (r * 1.9) + ' ' + (-r * 1.4) + ' C' + (r * 1.2) + ' ' + (-r * .9) + ' ' + (r * .5) + ' ' + (-r * .9) + ' 0 ' + (-r) + 'Z" fill="' + KW.e600 + '"/></g>';
  }
  S.kapiPose = function (pose) {
    var svg = function (vb, inner, cls) { return '<svg class="kapi-flat kp-' + pose + (cls ? ' ' + cls : '') + '" viewBox="' + vb + '" aria-hidden="true" focusable="false" overflow="visible">' + inner + '</svg>'; };
    if (pose === 'bath') {
      // the hot spring: Kapi up to his shoulders, a calamansi on his head, steam and two rings on the water
      return svg('0 0 160 150',
        '<g class="kp-steam"><path d="M22 74 q-6 -10 0 -20 q6 -10 0 -20" stroke="' + KW.e200 + '" stroke-width="4" fill="none" stroke-linecap="round" opacity=".8"/>' +
          '<path d="M138 70 q-6 -10 0 -20 q6 -10 0 -20" stroke="' + KW.e200 + '" stroke-width="4" fill="none" stroke-linecap="round" opacity=".7"/></g>' +
        // the far half of the pool, Kapi (a short body: only his shoulders are above the water), the near half of the pool
        '<ellipse cx="80" cy="118" rx="76" ry="24" fill="' + KW.e200 + '"/>' +
        '<g transform="translate(20 28)"><ellipse cx="60" cy="86" rx="38" ry="26" fill="#C98B4D"/>' +
          '<path d="M32 57 Q60 73 88 57 L84 67 Q60 82 36 67Z" fill="' + KW.e800 + '"/>' + kapiHead(true) + calamansi(60, 2, 8) + '</g>' +
        '<path d="M4 118 Q80 100 156 118 A76 24 0 0 1 4 118Z" fill="' + KW.e200 + '"/>' +
        '<path d="M4 118 Q80 100 156 118" stroke="' + KW.e100 + '" stroke-width="2.5" fill="none" stroke-linecap="round" opacity=".9"/>' +
        '<g class="kp-ring"><ellipse cx="80" cy="113" rx="46" ry="7" fill="none" stroke="#fff" stroke-width="2.5" opacity=".8"/></g>' +
        '<g class="kp-ring kp-ring2"><ellipse cx="80" cy="113" rx="46" ry="7" fill="none" stroke="#fff" stroke-width="2.5" opacity=".8"/></g>' +
        '<ellipse cx="80" cy="145" rx="62" ry="4" fill="rgba(0,0,0,.1)"/>');
    }
    if (pose === 'peek') {
      // just his head and two paws over an edge
      return svg('0 0 120 74', kapiHead(false) + '<rect x="30" y="58" width="20" height="16" rx="8" fill="#B0763F"/><rect x="70" y="58" width="20" height="16" rx="8" fill="#B0763F"/>');
    }
    if (pose === 'nap') {
      return svg('0 0 150 140', '<g transform="translate(0 0)">' + kapiInner(false).replace(/<circle cx="37" cy="25"[^>]*\/><circle cx="83" cy="25"[^>]*\/><circle cx="38.3"[^>]*\/><circle cx="84.3"[^>]*\/>/,
          '<path d="M32 25 Q37 29 42 25" stroke="#1B120B" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M78 25 Q83 29 88 25" stroke="#1B120B" stroke-width="2.4" fill="none" stroke-linecap="round"/>') + '</g>' +
        '<g class="kp-z" fill="' + KW.e500 + '" font-family="Bricolage Grotesque, Figtree, sans-serif" font-weight="800"><text x="104" y="22" font-size="16">z</text><text x="118" y="8" font-size="12" class="kp-z2">z</text></g>');
    }
    // 'bird': a little bird resting on his head
    return svg('0 0 120 140', kapiInner(false) +
      '<g class="kp-bird" transform="translate(66 -8)"><ellipse cx="10" cy="10" rx="11" ry="8" fill="' + KW.b400 + '"/><circle cx="19" cy="4" r="6" fill="' + KW.b400 + '"/>' +
        '<path d="M24 4 L30 6 L24 8Z" fill="' + KW.e700 + '"/><circle cx="20.5" cy="3" r="1.4" fill="#1B120B"/><path d="M2 9 Q8 2 14 9 Q8 13 2 9Z" fill="' + KW.b500 + '"/></g>');
  };
  /* Kapi asleep on the footer's hill (Carl, 4 Dec: "Kapi is on there sleeping big enough to cover ... 80%", from 10%
   * to 90% of the line; then "it doesn't even look like a capybara... it looks like a dog"). Drawn side-on like the
   * ECStay mark, because the standing Kapi's round front face on a lying body reads as a dog: a long head with a flat
   * top and no step between brow and nose, a deep blunt snout, a small ear far back, the eye high up, a loaf body
   * with a round rump and no tail, short feet tucked in. He lies flat with his chin on the grass, his bandana round
   * his neck (the knot behind, the point at his throat) and a calamansi on his head, as in the home page's bath.
   * Drawn in the hill's own units (1440 wide, the dome "M0 40 C330 2 1110 2 1440 40" is the footer's mask in the
   * CSS), from x=149 to x=1294, so the two fit at every width; two z's rise (still with reduced motion).
   * Made by tools/c27_sleep.py in the redesign scratchpad. */
  S.kapiSleep = function () {
    return '<svg class="kapi-flat kp-sleep" viewBox="0 -358 1440 398" aria-hidden="true" focusable="false"><ellipse cx="494" cy="-245.3" rx="34" ry="30" fill="#B0763F" transform="rotate(-14 494 -245.3)"/><ellipse cx="490" cy="-241.3" rx="16" ry="13" fill="#7A4A26" transform="rotate(-14 494 -245.3)"/><path d="M170 15.8C162 5 153.5 -16.5 150 -36.9C146.5 -57.4 147.3 -84.1 149 -106.9C150.7 -129.6 151.5 -158.4 160 -173.6C168.5 -188.7 178.3 -191.8 200 -197.9C221.7 -204 258.3 -205.6 290 -210.3C321.7 -214.9 358.3 -220.5 390 -225.8C421.7 -231.1 446.7 -233.1 480 -242.1C513.3 -251.1 550 -267.1 590 -279.8C630 -292.5 671.7 -307.6 720 -318.5C768.3 -329.4 828.3 -340.1 880 -345.4C931.7 -350.8 986.7 -354.2 1030 -350.4C1073.3 -346.6 1108 -337.3 1140 -322.7C1172 -308.1 1199.7 -286.7 1222 -262.9C1244.3 -239.1 1262 -211.3 1274 -179.9C1286 -148.6 1291.7 -103.5 1294 -74.7C1296.3 -45.8 1293.3 -24.4 1288 -7.1C1282.7 10.3 1300 24.4 1262 29.3C1224 34.3 1143.7 24.4 1060 22.5C976.3 20.5 856.7 18 760 17.6C663.3 17.1 563.3 18.3 480 19.9C396.7 21.5 307 25.7 260 27C213 28.4 213 30.1 198 28.2C183 26.3 178 26.7 170 15.8Z" fill="#C98B4D"/><path d="M1030 15.6C997 -5.1 1028.3 -71.9 1046 -107.9C1063.7 -144 1104.3 -191.1 1136 -200.8C1167.7 -210.5 1213.7 -189.6 1236 -166.1C1258.3 -142.7 1268.7 -90.6 1270 -60.2C1271.3 -29.8 1284 3.7 1244 16.3C1204 28.9 1063 36.3 1030 15.6Z" fill="#B47A41"/><rect x="960" y="-12.4" width="170" height="38" rx="19" fill="#8A5A33"/><rect x="372" y="-10.9" width="124" height="36" rx="18" fill="#8A5A33"/><path d="M198 28.2C183 26.3 178 26.7 170 15.8C162 5 153.5 -16.5 150 -36.9C146.5 -57.4 147.3 -84.1 149 -106.9C150.7 -129.6 151.5 -158.4 160 -173.6C168.5 -188.7 178.3 -191.8 200 -197.9C230 -157.9 242 -31.8 198 28.2Z" fill="#B67C43"/><path d="M326 -159.8 Q356 -143.8 386 -159.8" stroke="#1B120B" stroke-width="8" fill="none" stroke-linecap="round"/><ellipse cx="174" cy="-154.4" rx="11" ry="7" fill="#3B2414" transform="rotate(-24 174 -154.4)"/><path d="M160 -19.6 Q176 -8.5 194 -19.6" stroke="#3B2414" stroke-width="6" fill="none" stroke-linecap="round"/><ellipse cx="318" cy="-75.4" rx="30" ry="17" fill="#E89A7C" opacity=".45"/><path d="M560 -283.8 C550 -151.8 560 -51.8 584 20.2 L624 20.2 C600 -51.8 592 -151.8 602 -291.8 Z" fill="#1D3F35"/><path d="M558 -157.8 L588 -45.8 Q554 -33.8 506 -51.8 Z" fill="#1D3F35"/><path d="M584 -291.8 L672 -325.8 L664 -273.8 Z" fill="#1D3F35"/><path d="M582 -289.8 L660 -261.8 L632 -245.8 Z" fill="#27503F"/><circle cx="584" cy="-289.8" r="16" fill="#27503F"/><g transform="translate(300 -238.1)"><circle r="34" fill="#CEA265"/><circle cx="-11.9" cy="-11.9" r="10.9" fill="#fff" opacity=".35"/><path d="M0 -34 C20.4 -68 57.8 -64.6 64.6 -47.6 C40.8 -30.6 17 -30.6 0 -34Z" fill="#33624F"/></g><g class="kp-z" fill="#73A08B" font-family="Bricolage Grotesque, Figtree, sans-serif" font-weight="800"><text x="150" y="-244.2" font-size="56">z</text><text x="196" y="-290.2" font-size="42" class="kp-z2">z</text></g></svg>';
  };
  /* ================= A listing that builds itself =================
   * Carl, 4 Dec, about the boarding house with room photos in its windows: "what the heck is a house with a window of
   * images of the rooms?", "think of something that will make it look luxury with a motion maybe something that floats
   * and every scroll it completes a component". What a Keeper's four steps make is the card renters see, so that is
   * what builds: its pieces float around an empty glass card (the name and who can stay, three photos, the price and
   * the advance, the Checked seal) and each step brings its own pieces in. At step 4 the card straightens and lifts, and
   * a renter saves it and writes.
   *   var kv = Scene.listingMount(el, o)  el: a positioned box (the stage); o: Scene.listingDefaults(photos) or the same shape
   *   Scene.listingStep(kv, n)            0 (every piece floating) to 4 (built, checked, a renter writes)
   *   Scene.listingBuild(kv, ms)          steps 1 to 4 by themselves, ms apart (the home page and the top of /list)
   * Each piece is laid out in the card by the page (so it lands exactly where it belongs), then pushed out by --dx/--dy
   * to its spot in the stage (data-at, in % of the stage), with its own turn, size and depth; its step brings it home.
   * Sizes are in --u, set by Scene.listingFit so the card fits its stage. CSS: .kv in havn.css. */
  var LAT = { name: '57,7', c1: '87,25', c2: '89,38', p0: '13,24', p1: '9,52', p2: '18,79', price: '88,60', terms: '86,73', seal: '80,90' };
  S.listingDefaults = function (photos) {
    var T = window.t || function (s, v) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return v && v[k] != null ? v[k] : m; }); };
    var ph = (photos || []).filter(Boolean);
    ['r-e01d08dd', 'r-46550766', 'u-6a9f6d5f'].forEach(function (id) { if (ph.length < 3) ph.push(H.photo(id, 640)); });
    return { photos: ph.slice(0, 3), name: 'Santos Ladies’ Boarding House', chips: [['buildings', T('Boarding house')], ['gender-female', T('Female only')]],
      price: H.peso(3500), per: T('/ month'), terms: ['receipt', T('1 month advance')], seal: ['shield-check', T('Checked')],
      save: ['heart', T('{n} saves', { n: 12 })], msg: { av: 'JD', name: 'Jessa', when: T('Just now'), text: T('Hi po! Is the bedspace still available?') } };
  };
  S.listing = function (o) {
    var E = H.esc;
    // g: the step that brings it in; r, s, z: its turn, size and depth while it floats; dl: its delay landing; bt: its bob
    var piece = function (g, cls, at, r, s, z, dl, bt, inner) {
      return '<span class="kv-p g' + g + ' ' + cls + '" data-at="' + at + '" style="--r:' + r + 'deg;--s:' + s + ';--z:' + z + ';--dl:' + dl + 'ms;--bt:' + bt + 's;--bd:-' + (bt * .6).toFixed(1) + 's"><i class="kv-b">' + inner + '</i></span>';
    };
    var chip = function (c) { return H.duo(c[0]) + '<span>' + E(c[1]) + '</span>'; };
    return '<div class="kv" data-step="0" aria-hidden="true"><span class="kv-glow"></span><span class="kv-floor"></span>' +
      '<div class="kv-float"><div class="kv-tilt"><div class="kv-card">' +
        '<div class="kv-media"><span class="kv-slot-ph">' + H.duo('camera') + '</span>' +
          piece(2, 'kv-ph', LAT.p0, -9, .5, 90, 160, 6.2, '<img src="' + E(o.photos[2]) + '" alt="" decoding="async">') +
          piece(2, 'kv-ph', LAT.p1, 7, .46, 60, 80, 5.4, '<img src="' + E(o.photos[1]) + '" alt="" decoding="async">') +
          piece(2, 'kv-ph', LAT.p2, -4, .5, 110, 0, 5.9, '<img src="' + E(o.photos[0]) + '" alt="" decoding="async">') +
          piece(4, 'kv-seal', LAT.seal, -11, 1.35, 140, 0, 5.1, chip(o.seal)) +
          '<span class="kv-x kv-save">' + chip(o.save) + '</span>' +
        '</div>' +
        '<div class="kv-body">' +
          '<div class="kv-row kv-r-name"><span class="kv-slot"></span>' + piece(1, 'kv-name', LAT.name, 3, 1, 70, 0, 5.7, '<span>' + E(o.name) + '</span>') + '</div>' +
          '<div class="kv-row kv-r-chips"><span class="kv-slot"></span>' + piece(1, 'kv-chip', LAT.c1, 6, 1, 90, 90, 5.2, chip(o.chips[0])) + piece(1, 'kv-chip', LAT.c2, -5, 1, 50, 170, 6.4, chip(o.chips[1])) + '</div>' +
          '<div class="kv-row kv-r-price"><span class="kv-slot"></span>' + piece(3, 'kv-price', LAT.price, -4, 1, 100, 0, 5.5, '<b>' + E(o.price) + '</b><span>' + E(o.per) + '</span>') + '</div>' +
          '<div class="kv-row kv-r-terms"><span class="kv-slot"></span>' + piece(3, 'kv-terms', LAT.terms, 5, 1, 60, 110, 6.1, chip(o.terms)) + '</div>' +
        '</div>' +
        '<div class="kv-x kv-msg"><span class="kv-av">' + E(o.msg.av) + '</span><div><b>' + E(o.msg.name) + '<em>' + E(o.msg.when) + '</em></b><span>' + E(o.msg.text) + '</span></div></div>' +
      '</div></div></div></div>';
  };
  S.listingStep = function (kv, n) {
    if (!kv) return;
    kv.setAttribute('data-step', n);
    for (var i = 1; i <= 4; i++) kv.classList.toggle('s' + i, i <= n);
  };
  S.listingBuild = function (kv, ms) {
    if (RM) { S.listingStep(kv, 4); return; }
    var n = +kv.getAttribute('data-step') || 0;
    (function next() { if (!kv.isConnected || n >= 4) return; S.listingStep(kv, ++n); setTimeout(next, ms || 380); })();
  };
  // size the card to its stage, then measure where each piece lands and send it out to its spot
  S.listingFit = function (kv) {
    if (!kv || !kv.isConnected) return;
    var st = kv.getBoundingClientRect();
    if (!st.width || !st.height) return;
    var fit = +kv.getAttribute('data-fit') || .7, card = kv.querySelector('.kv-card');
    kv.classList.add('kv-m', 'kv-still');
    kv.style.setProperty('--u', '1px');
    var u = Math.min(st.width * fit * (st.width < 480 ? .92 : .8) / card.offsetWidth, st.height * fit / card.offsetHeight, 1.15);
    kv.style.setProperty('--u', u.toFixed(3) + 'px');
    // the spots are in % of a square around the card, 1.6 card-heights wide, cut to the stage: close to the card on a
    // wide short stage (a tablet), the whole stage on a tall one
    var ch = card.getBoundingClientRect().height, vw = Math.min(st.width, ch * 1.6), vh = Math.min(st.height, ch * 1.6);
    var cx = st.left + st.width / 2, cy = st.top + st.height / 2;
    [].forEach.call(kv.querySelectorAll('.kv-p'), function (p) {
      var r = p.firstElementChild.getBoundingClientRect(), at = p.getAttribute('data-at').split(',');
      p.style.setProperty('--dx', Math.round(cx + (at[0] / 100 - .5) * vw - r.left - r.width / 2) + 'px');
      p.style.setProperty('--dy', Math.round(cy + (at[1] / 100 - .5) * vh - r.top - r.height / 2) + 'px');
    });
    kv.classList.remove('kv-m');
    void kv.offsetWidth;
    requestAnimationFrame(function () { requestAnimationFrame(function () { kv.classList.remove('kv-still'); }); });
  };
  S.listingMount = function (el, o) {
    if (!el) return null;
    el.innerHTML = S.listing(o);
    var kv = el.firstElementChild, w = 0, h = 0, tm;
    if (o.fit) kv.setAttribute('data-fit', o.fit);
    if (RM) S.listingStep(kv, 4);
    // fit now, again once the stage has a size (a page shown later) or changes size, and once the fonts are in
    var refit = function () { clearTimeout(tm); tm = setTimeout(function () { S.listingFit(kv); }, 90); };
    if ('ResizeObserver' in window) {
      var ro = new ResizeObserver(function (es) {
        if (!kv.isConnected) { ro.disconnect(); return; }
        var r = es[0].contentRect; if (Math.abs(r.width - w) < 1 && Math.abs(r.height - h) < 1) return;
        w = r.width; h = r.height; refit();
      });
      ro.observe(kv);
    } else window.addEventListener('resize', refit);
    S.listingFit(kv);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { S.listingFit(kv); });
    return kv;
  };
  S.leaf = function (kind, cls) {
    var svg = function (vb, inner) { return '<svg class="kpl kpl-' + kind + (cls ? ' ' + cls : '') + '" viewBox="' + vb + '" aria-hidden="true" focusable="false" overflow="visible">' + inner + '</svg>'; };
    if (kind === 'calamansi') return svg('-12 -24 30 36', calamansi(0, 0, 9));
    if (kind === 'banana') {
      // a big banana leaf: a long blade, its rib, and the tears it always has
      return svg('0 0 220 120', '<path d="M6 112 C40 60 120 8 214 6 C186 46 110 104 6 112Z" fill="' + KW.e600 + '"/>' +
        '<path d="M6 112 C60 80 140 30 214 6" stroke="' + KW.e800 + '" stroke-width="3" fill="none" stroke-linecap="round"/>' +
        '<path d="M70 82 L96 96 M110 56 L136 70 M146 34 L170 46 M58 70 L66 52 M98 46 L104 28 M136 26 L140 12" stroke="' + KW.e800 + '" stroke-width="2.5" stroke-linecap="round" opacity=".55"/>');
    }
    if (kind === 'sprig') {
      return svg('0 0 64 64', '<path d="M8 60 C20 44 30 30 44 8" stroke="' + KW.e700 + '" stroke-width="3" fill="none" stroke-linecap="round"/>' +
        '<path d="M44 8 C56 6 62 14 58 24 C48 26 42 18 44 8Z" fill="' + KW.e500 + '"/>' +
        '<path d="M30 28 C22 18 10 20 6 28 C14 36 26 36 30 28Z" fill="' + KW.e400 + '"/>' +
        '<path d="M22 44 C34 40 44 46 44 54 C32 58 24 52 22 44Z" fill="' + KW.e600 + '"/>');
    }
    return svg('0 0 48 30', '<path d="M2 20 C10 4 34 2 46 10 C34 22 12 28 2 20Z" fill="' + KW.e500 + '"/><path d="M4 19 C16 14 30 10 44 10" stroke="' + KW.e700 + '" stroke-width="2" fill="none" stroke-linecap="round"/>');
  };

  /* ================= the boarding house that builds itself =================
   * opts: night (default true), photos (up to 5 image URLs for the windows), price (text on the tag), bubbles
   * (false: no speech bubbles), ask / reply (the bubbles' words), kapi (false: no Kapi by the door).
   * Put the string in an element with class "hx-house" and set its data-step: 0 an outline, 1 walls, 2 roof and
   * windows, 3 the price tag, 4 lights on, door open, Kapi waves. */
  function bubble(x, y, text, fill, ink, tail) {
    var w = Math.round(36 + String(text).length * 7.7);
    var tx = tail === 'right' ? x + w - 38 : x + 40;
    return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="46" rx="18" fill="' + fill + '"/>' +
      (tail === 'right' ? '<path d="M' + (tx) + ' ' + (y + 44) + ' L' + (tx + 10) + ' ' + (y + 58) + ' L' + (tx - 16) + ' ' + (y + 44) + 'Z" fill="' + fill + '"/>'
        : '<path d="M' + tx + ' ' + (y + 44) + ' L' + (tx - 6) + ' ' + (y + 60) + ' L' + (tx + 18) + ' ' + (y + 44) + 'Z" fill="' + fill + '"/>') +
      '<text x="' + (x + 18) + '" y="' + (y + 29) + '" font-family="Figtree, system-ui, sans-serif" font-weight="700" font-size="15" fill="' + ink + '">' + esc(text) + '</text>';
  }
  S.house = function (o) {
    o = o || {};
    var id = 'h' + (++UID), night = o.night !== false, ph = o.photos || [], s = [];
    var wall = night ? '#2C4B3F' : '#FBF6EC', side = night ? '#22402F' : '#EADFCB', glass = night ? '#132A23' : '#2E5547';
    s.push('<svg viewBox="0 0 400 400" aria-hidden="true" focusable="false"><defs>');
    s.push('<radialGradient id="' + id + 'g"><stop offset="0" stop-color="rgba(242,203,126,.75)"/><stop offset="1" stop-color="rgba(242,203,126,0)"/></radialGradient>');
    s.push('<radialGradient id="' + id + 'gr" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="' + (night ? '#0C2119' : '#3F7360') + '"/><stop offset=".72" stop-color="' + (night ? '#0C2119' : '#3F7360') + '" stop-opacity=".85"/><stop offset="1" stop-color="' + (night ? '#0C2119' : '#3F7360') + '" stop-opacity="0"/></radialGradient>');
    var W = [[92, 206], [171, 206], [250, 206], [92, 290], [271, 290]];
    W.forEach(function (p, i) { s.push('<clipPath id="' + id + 'c' + i + '"><rect x="' + p[0] + '" y="' + p[1] + '" width="58" height="46" rx="7"/></clipPath>'); });
    s.push('</defs>');
    s.push('<g class="hx-ground"><ellipse cx="200" cy="366" rx="212" ry="34" fill="url(#' + id + 'gr)"/></g>');
    s.push('<g class="hx hx-light"><ellipse cx="200" cy="372" rx="120" ry="16" fill="url(#' + id + 'g)"/></g>');
    s.push('<path class="hx-frame" d="M70 360 V190 L200 110 L330 190 V360 Z M70 276 H330"/>');
    s.push('<g class="hx hx-walls">' + rect(70, 190, 260, 170, wall) + rect(258, 190, 72, 170, side) + rect(64, 272, 272, 9, night ? '#1C362C' : '#E2D3BA', 2) + rect(64, 352, 272, 10, night ? '#1C362C' : '#E2D3BA', 2) + '</g>');
    W.forEach(function (p, i) {
      var inner = ph[i] ? '<image href="' + esc(ph[i]) + '" x="' + p[0] + '" y="' + p[1] + '" width="58" height="46" preserveAspectRatio="xMidYMid slice" clip-path="url(#' + id + 'c' + i + ')"/>' : rect(p[0], p[1], 58, 46, glass, 7);
      s.push('<g class="hx hx-win"><circle class="hx hx-light" cx="' + (p[0] + 29) + '" cy="' + (p[1] + 23) + '" r="54" fill="url(#' + id + 'g)"/>' + rect(p[0] - 4, p[1] - 4, 66, 54, night ? '#3E5E51' : '#FFFFFF', 9) + inner +
        rect(p[0], p[1], 58, 46, 'rgba(242,203,126,.22)', 7, ' class="hx hx-light"') + '<path d="M' + (p[0] + 29) + ' ' + p[1] + 'v46" stroke="' + (night ? '#3E5E51' : '#FFFFFF') + '" stroke-width="3"/></g>');
    });
    s.push(rect(172, 296, 56, 64, night ? '#0E211B' : '#1D3F35', 6, ' class="hx hx-dframe"'));
    s.push('<g class="hx hx-light">' + rect(176, 300, 48, 60, '#F2CB7E', 4) + '</g>');
    s.push('<g class="hx hx-door"><rect x="176" y="300" width="48" height="60" rx="4" fill="' + (night ? '#C99A55' : '#B98B4E') + '"/><circle cx="214" cy="332" r="3.2" fill="#6E4C22"/></g>');
    s.push('<g class="hx hx-roof"><polygon points="46,194 200,104 354,194" fill="#B98B4E"/><polygon points="46,194 200,104 354,194 354,202 46,202" fill="#8A6431" opacity=".55"/><circle cx="200" cy="160" r="13" fill="' + (night ? '#F2CB7E' : '#2E5547') + '"/><path d="M200 147v26M187 160h26" stroke="#8A6431" stroke-width="3"/></g>');
    if (o.price !== false) {
      var price = o.price || '₱3,500', pw = Math.max(96, Math.round(34 + String(price).length * 10.4));
      s.push('<g class="hx hx-tag"><path d="M338 196 L344 222" stroke="#F6EFE2" stroke-width="2.5"/><rect x="' + (346 - pw / 2) + '" y="218" width="' + pw + '" height="40" rx="13" fill="#F6EFE2"/><text x="346" y="244" text-anchor="middle" font-family="Bricolage Grotesque, Figtree, sans-serif" font-weight="800" font-size="18" fill="#14302A">' + esc(price) + '</text></g>');
    }
    if (o.bubbles !== false) {
      s.push('<g class="hx hx-bub">' + bubble(0, 4, o.ask || tr('Is the bedspace still available?'), '#F6EFE2', '#14241E') + '</g>');
      var rep = o.reply || tr('Yes po! Visit anytime.'), rw = Math.round(36 + String(rep).length * 7.7);
      s.push('<g class="hx hx-bub b2">' + bubble(Math.max(150, 396 - rw), 58, rep, '#B98B4E', '#0D211B', 'right') + '</g>');
    }
    if (o.kapi !== false) s.push('<g class="hx hx-kapi"><svg x="226" y="296" width="54" height="64" viewBox="0 0 120 140" overflow="visible">' + kapiInner(true) + '</svg></g>');
    s.push('</svg>');
    return s.join('');
  };
  /* Build a house step by step (each `ms` apart), then call done. Under "reduce motion" it shows the finished house. */
  S.build = function (box, to, ms, done) {
    if (!box) return;
    if (RM) { box.setAttribute('data-step', to); if (done) done(); return; }
    var n = +box.getAttribute('data-step') || 0;
    (function next() {
      if (!box.isConnected) return;
      n++; box.setAttribute('data-step', n);
      if (n < to) setTimeout(next, ms || 420); else if (done) done();
    })();
  };

  /* ================= small helpers for the pages ================= */
  // Items marked data-rv rise into place as they come into view. Only those below the first screen move, and they
  // are never hidden (a page photographed whole, or read without the effect, is complete).
  S.reveal = function (root) {
    if (RM || !('IntersectionObserver' in window) || !root) return;
    var items = Array.prototype.filter.call(root.querySelectorAll('[data-rv]'), function (el) { return el.getBoundingClientRect().top > innerHeight * .92; });
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.remove('rv-wait'); e.target.classList.add('rv-in'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px' });
    items.forEach(function (el) {
      var sib = el.parentElement ? Array.prototype.filter.call(el.parentElement.children, function (x) { return x.hasAttribute('data-rv'); }) : [el], k = sib.indexOf(el);
      el.style.setProperty('--rvd', ((k % 4) * 70) + 'ms'); el.classList.add('rv-wait'); io.observe(el);
    });
  };
  S.onSeen = function (el, fn, margin) {
    if (!el) return;
    if (!('IntersectionObserver' in window)) { fn(); return; }
    var io = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { io.disconnect(); fn(); } }, { rootMargin: margin || '0px 0px -15% 0px' });
    io.observe(el);
  };
  S.countUp = function (el, to, ms) {
    var fmt = function (n) { return Number(n).toLocaleString('en-PH'); };
    if (RM || !to) { el.textContent = fmt(to); return; }
    var t0 = performance.now();
    (function step(tm) { var p = Math.min(1, (tm - t0) / (ms || 1100)), e = 1 - Math.pow(1 - p, 3); el.textContent = fmt(Math.round(to * e)); if (p < 1) requestAnimationFrame(step); })(t0);
  };
  // The headline's changing word: each word slides up and out, the next one up and in. Stops while pointed at.
  S.rotate = function (el, every) {
    if (!el) return;
    var spans = Array.prototype.slice.call(el.children), at = 0;
    spans.forEach(function (s, i) { if (i) s.classList.add('next'); });
    if (RM || spans.length < 2) return;
    var paused = false, h = el.closest('h1, h2') || el;
    h.addEventListener('mouseenter', function () { paused = true; });
    h.addEventListener('mouseleave', function () { paused = false; });
    var timer = setInterval(function () {
      if (!el.isConnected) { clearInterval(timer); return; }
      if (paused || document.hidden) return;
      var cur = spans[at], nx = spans[(at + 1) % spans.length];
      cur.classList.add('out'); nx.classList.remove('next');
      setTimeout(function () { cur.style.transition = 'none'; cur.classList.remove('out'); cur.classList.add('next'); void cur.offsetWidth; cur.style.transition = ''; }, 600);
      at = (at + 1) % spans.length;
    }, every || 2600);
  };
  // One burst of brass and ivory paper.
  S.confetti = function (host) {
    if (RM || !host) return;
    var c = document.createElement('div'); c.className = 'sc-confetti'; c.setAttribute('aria-hidden', 'true');
    var cols = ['#CEA265', '#E1BD86', '#F6EFE2', '#73A08B', '#B98B4E'];
    for (var i = 0; i < 70; i++) {
      var p = document.createElement('i'); p.style.left = (Math.random() * 100) + '%'; p.style.background = cols[i % cols.length];
      p.style.setProperty('--x', ((Math.random() - .5) * 200) + 'px'); p.style.setProperty('--r', ((Math.random() - .5) * 900) + 'deg');
      p.style.animationDelay = (Math.random() * .35) + 's'; p.style.animationDuration = (2 + Math.random() * 1.4) + 's'; c.appendChild(p);
    }
    host.appendChild(c); setTimeout(function () { c.remove(); }, 4200);
  };
  // The little shake that says "not yet" on a field or a choice.
  S.shake = function (el) { if (RM || !el) return; el.classList.remove('sc-shake'); void el.offsetWidth; el.classList.add('sc-shake'); };
})();
