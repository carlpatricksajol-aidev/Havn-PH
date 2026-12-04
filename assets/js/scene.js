/* ECStay: the painted Davao scene, the listing card that builds itself, and Kapi drawn flat (redesign, Dec 2026).
 *
 *   Scene.mount(el, opts)  paints Davao into `el`: sky, sun or moon, Mt Apo, the city, hills, palms and houses. It is
 *                          drawn in code for the box's own size, in the brand's greens and brass, by day or by night
 *                          (night after 6 pm Davao time, or as asked). Price pins can stand on the houses. Returns
 *                          { set(night), night(), rebuild(), destroy() }.
 *   Scene.listingMount(el, o) the Keeper's listing card that builds itself: its pieces float around it and land step
 *                          by step (Become a Keeper, the home page's Keeper band, the listing editor, "Sent!").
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
    if (o.kapi && !narrow) g += '<svg x="' + f1(w * o.kapi - 40 * hs) + '" y="' + f1(nearY(w * o.kapi) - 48 * hs) + '" width="' + f1(80 * hs) + '" height="' + f1(50.5 * hs) + '" viewBox="' + KVB + '" overflow="visible">' + kapiInner(true) + '</svg>';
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

  /* ================= Kapi, drawn flat in the scene's style =================
   * Side-on like the ECStay mark and the sleeping Kapi on the footer (Carl, 4 Dec: the round front face read as a
   * dog; "yes redraw the standing Kapi side-on too"): a long head with a flat top and no step to the nose, a deep
   * blunt snout with the nostril high at the front, the eye high and set back, a small round ear far back, a loaf body
   * with a high round rump and no tail, four short legs, the evergreen bandana knotted on his neck. He faces left. To
   * wave he holds up his near front paw, toes up (class kapi-wave turns the forearm about the elbow, 56 119). His legs
   * are short and slim with small feet pointing forward: four toes in front, a longer three-toed hind foot, dark nails
   * (Carl, 5 Dec: the pill legs in dark slippers made him not look like a capybara).
   * Grid: 206 x 130 from (0, 12), the ground at y=136. Made by tools/c30_kapi.js in the redesign scratchpad. */
  var KVB = '0 12 206 130';
  var KAPI = { stand: '<ellipse cx="108" cy="136" rx="92" ry="5" fill="rgba(0,0,0,.18)"/><ellipse cx="91" cy="28" rx="9.5" ry="8.5" fill="#B0763F" transform="rotate(-14 91 28)"/><ellipse cx="90" cy="29" rx="4.6" ry="3.8" fill="#7A4A26" transform="rotate(-14 91 28)"/><path d="M80 103C77.7 105.5 80.6 113 81 117C81.4 121 82.8 124.7 82.5 127C82.2 129.3 80.2 129.6 79 130.6C77.9 131.6 76 132.1 75.6 133C75.2 133.9 73.7 135.5 76.4 136C79.1 136.5 89.1 136.8 92 136C94.9 135.3 93.4 134 93.6 131.5C93.8 129 92.8 124.8 93 121C93.2 117.3 94.7 112.2 95 109C95.3 105.8 97.5 103 95 102C92.5 101 82.3 100.5 80 103Z" fill="#8A5A33"/><ellipse cx="76.6" cy="135.1" rx="1.5" ry="1.05" fill="#3A2414"/><ellipse cx="79.3" cy="135.6" rx="1.5" ry="1.05" fill="#3A2414"/><ellipse cx="82" cy="135.6" rx="1.5" ry="1.05" fill="#3A2414"/><ellipse cx="84.7" cy="135.6" rx="1.5" ry="1.05" fill="#3A2414"/><path d="M78 136 v-2.6" stroke="#3A2414" stroke-width=".9" stroke-linecap="round" opacity=".45"/><path d="M80.7 136 v-2.6" stroke="#3A2414" stroke-width=".9" stroke-linecap="round" opacity=".45"/><path d="M83.4 136 v-2.6" stroke="#3A2414" stroke-width=".9" stroke-linecap="round" opacity=".45"/><path d="M155 105C151.9 107.3 154.3 113.4 153.5 117C152.8 120.6 151.9 124.2 150.5 126.5C149.1 128.8 146.7 129.5 145 130.6C143.4 131.7 141.2 132.3 140.6 133.2C140 134.1 137.4 135.5 141.4 136C145.4 136.5 160.2 136.6 164.5 136C168.8 135.4 167 134.7 167.2 132.6C167.5 130.5 165.3 126.9 166 123.5C166.7 120.1 170.5 115.4 171.5 112C172.5 108.6 174.8 104.2 172 103C169.3 101.8 158.1 102.7 155 105Z" fill="#8A5A33"/><ellipse cx="141.6" cy="135.1" rx="1.5" ry="1.05" fill="#3A2414"/><ellipse cx="144.7" cy="135.6" rx="1.5" ry="1.05" fill="#3A2414"/><ellipse cx="147.8" cy="135.6" rx="1.5" ry="1.05" fill="#3A2414"/><path d="M143.1 136 v-2.6" stroke="#3A2414" stroke-width=".9" stroke-linecap="round" opacity=".45"/><path d="M146.2 136 v-2.6" stroke="#3A2414" stroke-width=".9" stroke-linecap="round" opacity=".45"/><path d="M172 105C168.9 107.3 171.3 113.4 170.5 117C169.8 120.6 168.9 124.2 167.5 126.5C166.1 128.8 163.7 129.5 162 130.6C160.4 131.7 158.2 132.3 157.6 133.2C157 134.1 154.4 135.5 158.4 136C162.4 136.5 177.2 136.6 181.5 136C185.8 135.4 184 134.7 184.2 132.6C184.5 130.5 182.3 126.9 183 123.5C183.7 120.1 187.5 115.4 188.5 112C189.5 108.6 191.8 104.2 189 103C186.3 101.8 175.1 102.7 172 105Z" fill="#B0763F"/><ellipse cx="158.6" cy="135.1" rx="1.5" ry="1.05" fill="#4A2E1A"/><ellipse cx="161.7" cy="135.6" rx="1.5" ry="1.05" fill="#4A2E1A"/><ellipse cx="164.8" cy="135.6" rx="1.5" ry="1.05" fill="#4A2E1A"/><path d="M160.1 136 v-2.6" stroke="#4A2E1A" stroke-width=".9" stroke-linecap="round" opacity=".45"/><path d="M163.2 136 v-2.6" stroke="#4A2E1A" stroke-width=".9" stroke-linecap="round" opacity=".45"/><path d="M95 103C92.7 105.5 95.6 113 96 117C96.4 121 97.8 124.7 97.5 127C97.2 129.3 95.2 129.6 94 130.6C92.9 131.6 91 132.1 90.6 133C90.2 133.9 88.7 135.5 91.4 136C94.1 136.5 104.1 136.8 107 136C109.9 135.3 108.4 134 108.6 131.5C108.8 129 107.8 124.8 108 121C108.2 117.3 109.7 112.2 110 109C110.3 105.8 112.5 103 110 102C107.5 101 97.3 100.5 95 103Z" fill="#B0763F"/><ellipse cx="91.6" cy="135.1" rx="1.5" ry="1.05" fill="#4A2E1A"/><ellipse cx="94.3" cy="135.6" rx="1.5" ry="1.05" fill="#4A2E1A"/><ellipse cx="97" cy="135.6" rx="1.5" ry="1.05" fill="#4A2E1A"/><ellipse cx="99.7" cy="135.6" rx="1.5" ry="1.05" fill="#4A2E1A"/><path d="M93 136 v-2.6" stroke="#4A2E1A" stroke-width=".9" stroke-linecap="round" opacity=".45"/><path d="M95.7 136 v-2.6" stroke="#4A2E1A" stroke-width=".9" stroke-linecap="round" opacity=".45"/><path d="M98.4 136 v-2.6" stroke="#4A2E1A" stroke-width=".9" stroke-linecap="round" opacity=".45"/><path d="M30 97C25.8 93.3 19.5 87.5 17 81C14.5 74.5 14.2 64.7 15 58C15.8 51.3 17.5 45.3 22 41C26.5 36.7 34 34 42 32C50 30 61.3 29.2 70 29C78.7 28.8 86.3 29.2 94 31C101.7 32.8 107.3 38.8 116 40C124.7 41.2 136.5 37.8 146 38C155.5 38.2 165.3 38.3 173 41C180.7 43.7 187.5 48 192 54C196.5 60 199.3 69.3 200 77C200.7 84.7 199.2 93.8 196 100C192.8 106.2 189.3 110.8 181 114C172.7 117.2 158.2 118.3 146 119C133.8 119.7 119 119.2 108 118C97 116.8 88.3 114.2 80 112C71.7 109.8 64.3 106.5 58 105C51.7 103.5 46.7 104.3 42 103C37.3 101.7 34.2 100.7 30 97Z" fill="#C98B4D"/><path d="M158 112C154 106.7 157 91.7 160 84C163 76.3 170.3 67.3 176 66C181.7 64.7 190.5 70.3 194 76C197.5 81.7 198.7 93.3 197 100C195.3 106.7 190.5 114 184 116C177.5 118 162 117.3 158 112Z" fill="#B47A41"/><path d="M104 44C108.3 44 121.3 44.2 130 44C138.7 43.8 148 42.2 156 43C164 43.8 174.3 48 178 49" stroke="#D69C5E" stroke-width="5" fill="none" stroke-linecap="round" opacity=".55"/><path d="M42 103C37.3 101.7 34.2 100.7 30 97C25.8 93.3 19.5 87.5 17 81C14.5 74.5 14.2 64.7 15 58C15.8 51.3 17.5 45.3 22 41C26.5 36.7 34 34 42 32C54 46 56 86 42 103Z" fill="#B67C43"/><circle cx="57" cy="49" r="4.6" fill="#1B120B"/><circle cx="58.6" cy="47.4" r="1.5" fill="#fff"/><ellipse cx="22" cy="47" rx="2.9" ry="1.9" fill="#3B2414" transform="rotate(-24 22 47)"/><path d="M20 86 Q26 91 34 87" stroke="#3B2414" stroke-width="2.2" fill="none" stroke-linecap="round"/><ellipse cx="55" cy="67" rx="7.5" ry="4.4" fill="#E89A7C" opacity=".45"/><path d="M104 35 C100 58 90 88 74 109 L86 113 C99 92 110 62 115 39 Z" fill="#1D3F35"/><path d="M78 106 L72 127 L92 112 Z" fill="#1D3F35"/><path d="M108 36 L128 26 L126 41 Z" fill="#1D3F35"/><path d="M108 37 L126 45 L118 50 Z" fill="#27503F"/><circle cx="109" cy="37" r="4.6" fill="#27503F"/>',
    wave: '<ellipse cx="108" cy="136" rx="92" ry="5" fill="rgba(0,0,0,.18)"/><ellipse cx="91" cy="28" rx="9.5" ry="8.5" fill="#B0763F" transform="rotate(-14 91 28)"/><ellipse cx="90" cy="29" rx="4.6" ry="3.8" fill="#7A4A26" transform="rotate(-14 91 28)"/><path d="M80 103C77.7 105.5 80.6 113 81 117C81.4 121 82.8 124.7 82.5 127C82.2 129.3 80.2 129.6 79 130.6C77.9 131.6 76 132.1 75.6 133C75.2 133.9 73.7 135.5 76.4 136C79.1 136.5 89.1 136.8 92 136C94.9 135.3 93.4 134 93.6 131.5C93.8 129 92.8 124.8 93 121C93.2 117.3 94.7 112.2 95 109C95.3 105.8 97.5 103 95 102C92.5 101 82.3 100.5 80 103Z" fill="#8A5A33"/><ellipse cx="76.6" cy="135.1" rx="1.5" ry="1.05" fill="#3A2414"/><ellipse cx="79.3" cy="135.6" rx="1.5" ry="1.05" fill="#3A2414"/><ellipse cx="82" cy="135.6" rx="1.5" ry="1.05" fill="#3A2414"/><ellipse cx="84.7" cy="135.6" rx="1.5" ry="1.05" fill="#3A2414"/><path d="M78 136 v-2.6" stroke="#3A2414" stroke-width=".9" stroke-linecap="round" opacity=".45"/><path d="M80.7 136 v-2.6" stroke="#3A2414" stroke-width=".9" stroke-linecap="round" opacity=".45"/><path d="M83.4 136 v-2.6" stroke="#3A2414" stroke-width=".9" stroke-linecap="round" opacity=".45"/><path d="M155 105C151.9 107.3 154.3 113.4 153.5 117C152.8 120.6 151.9 124.2 150.5 126.5C149.1 128.8 146.7 129.5 145 130.6C143.4 131.7 141.2 132.3 140.6 133.2C140 134.1 137.4 135.5 141.4 136C145.4 136.5 160.2 136.6 164.5 136C168.8 135.4 167 134.7 167.2 132.6C167.5 130.5 165.3 126.9 166 123.5C166.7 120.1 170.5 115.4 171.5 112C172.5 108.6 174.8 104.2 172 103C169.3 101.8 158.1 102.7 155 105Z" fill="#8A5A33"/><ellipse cx="141.6" cy="135.1" rx="1.5" ry="1.05" fill="#3A2414"/><ellipse cx="144.7" cy="135.6" rx="1.5" ry="1.05" fill="#3A2414"/><ellipse cx="147.8" cy="135.6" rx="1.5" ry="1.05" fill="#3A2414"/><path d="M143.1 136 v-2.6" stroke="#3A2414" stroke-width=".9" stroke-linecap="round" opacity=".45"/><path d="M146.2 136 v-2.6" stroke="#3A2414" stroke-width=".9" stroke-linecap="round" opacity=".45"/><path d="M172 105C168.9 107.3 171.3 113.4 170.5 117C169.8 120.6 168.9 124.2 167.5 126.5C166.1 128.8 163.7 129.5 162 130.6C160.4 131.7 158.2 132.3 157.6 133.2C157 134.1 154.4 135.5 158.4 136C162.4 136.5 177.2 136.6 181.5 136C185.8 135.4 184 134.7 184.2 132.6C184.5 130.5 182.3 126.9 183 123.5C183.7 120.1 187.5 115.4 188.5 112C189.5 108.6 191.8 104.2 189 103C186.3 101.8 175.1 102.7 172 105Z" fill="#B0763F"/><ellipse cx="158.6" cy="135.1" rx="1.5" ry="1.05" fill="#4A2E1A"/><ellipse cx="161.7" cy="135.6" rx="1.5" ry="1.05" fill="#4A2E1A"/><ellipse cx="164.8" cy="135.6" rx="1.5" ry="1.05" fill="#4A2E1A"/><path d="M160.1 136 v-2.6" stroke="#4A2E1A" stroke-width=".9" stroke-linecap="round" opacity=".45"/><path d="M163.2 136 v-2.6" stroke="#4A2E1A" stroke-width=".9" stroke-linecap="round" opacity=".45"/><path d="M30 97C25.8 93.3 19.5 87.5 17 81C14.5 74.5 14.2 64.7 15 58C15.8 51.3 17.5 45.3 22 41C26.5 36.7 34 34 42 32C50 30 61.3 29.2 70 29C78.7 28.8 86.3 29.2 94 31C101.7 32.8 107.3 38.8 116 40C124.7 41.2 136.5 37.8 146 38C155.5 38.2 165.3 38.3 173 41C180.7 43.7 187.5 48 192 54C196.5 60 199.3 69.3 200 77C200.7 84.7 199.2 93.8 196 100C192.8 106.2 189.3 110.8 181 114C172.7 117.2 158.2 118.3 146 119C133.8 119.7 119 119.2 108 118C97 116.8 88.3 114.2 80 112C71.7 109.8 64.3 106.5 58 105C51.7 103.5 46.7 104.3 42 103C37.3 101.7 34.2 100.7 30 97Z" fill="#C98B4D"/><path d="M158 112C154 106.7 157 91.7 160 84C163 76.3 170.3 67.3 176 66C181.7 64.7 190.5 70.3 194 76C197.5 81.7 198.7 93.3 197 100C195.3 106.7 190.5 114 184 116C177.5 118 162 117.3 158 112Z" fill="#B47A41"/><path d="M104 44C108.3 44 121.3 44.2 130 44C138.7 43.8 148 42.2 156 43C164 43.8 174.3 48 178 49" stroke="#D69C5E" stroke-width="5" fill="none" stroke-linecap="round" opacity=".55"/><path d="M42 103C37.3 101.7 34.2 100.7 30 97C25.8 93.3 19.5 87.5 17 81C14.5 74.5 14.2 64.7 15 58C15.8 51.3 17.5 45.3 22 41C26.5 36.7 34 34 42 32C54 46 56 86 42 103Z" fill="#B67C43"/><circle cx="57" cy="49" r="4.6" fill="#1B120B"/><circle cx="58.6" cy="47.4" r="1.5" fill="#fff"/><ellipse cx="22" cy="47" rx="2.9" ry="1.9" fill="#3B2414" transform="rotate(-24 22 47)"/><path d="M20 86 Q26 91 34 87" stroke="#3B2414" stroke-width="2.2" fill="none" stroke-linecap="round"/><ellipse cx="55" cy="67" rx="7.5" ry="4.4" fill="#E89A7C" opacity=".45"/><path d="M104 35 C100 58 90 88 74 109 L86 113 C99 92 110 62 115 39 Z" fill="#1D3F35"/><path d="M78 106 L72 127 L92 112 Z" fill="#1D3F35"/><path d="M108 36 L128 26 L126 41 Z" fill="#1D3F35"/><path d="M108 37 L126 45 L118 50 Z" fill="#27503F"/><circle cx="109" cy="37" r="4.6" fill="#27503F"/><path d="M86 110 L56 119" stroke="#B0763F" stroke-width="16" stroke-linecap="round"/><g class="kapi-wave" style="transform-box:view-box;transform-origin:56px 119px"><path d="M56 119 L40 101" stroke="#B0763F" stroke-width="15" stroke-linecap="round"/><circle cx="40" cy="101" r="8" fill="#B0763F"/><circle cx="32.2" cy="98.6" r="3" fill="#B0763F"/><circle cx="35.4" cy="95.8" r="3" fill="#B0763F"/><circle cx="38.5" cy="93" r="3" fill="#B0763F"/></g>' };
  function kapiInner(wave) { return wave ? KAPI.wave : KAPI.stand; }
  S.kapi = function (wave) { return '<svg class="kapi-flat" viewBox="' + KVB + '" aria-hidden="true" focusable="false" overflow="visible">' + kapiInner(wave) + '</svg>'; };
  // the maya bird, facing the way he faces; its feet on the top of his head
  var BIRD = '<ellipse cx="2" cy="-8" rx="11" ry="8" fill="#CEA265"/><circle cx="-7" cy="-14" r="6" fill="#CEA265"/><path d="M-12 -14 L-18 -12 L-12 -10Z" fill="#27503F"/><circle cx="-8.5" cy="-15" r="1.4" fill="#1B120B"/><path d="M14 -9 Q8 -16 2 -9 Q8 -5 14 -9Z" fill="#B98B4E"/>';
  /* Kapi for the home page's first-visit entrance (home.js): his paw waves only when told to (.ks-arm), and a maya
     bird lands on his head (.ks-bird). */
  S.kapiStage = function () {
    return '<svg class="kapi-flat" viewBox="' + KVB + '" aria-hidden="true" focusable="false" overflow="visible">' +
      kapiInner(true).replace('class="kapi-wave"', 'class="ks-arm"') + '<g transform="translate(66 30)"><g class="ks-bird">' + BIRD + '</g></g></svg>';
  };

  /* ================= Kapi's world =================
   * Carl, 3 Dec: "what do Capybara likes? Is it leaves? then maybe add leaves as a good element ... open to all age",
   * "I don't see the comfortness it gives". What a capybara loves, drawn in the scene's flat style and the brand's
   * colours: a warm bath (in Japan they soak with a citrus on their head; here it is a calamansi), grass and leaves,
   * naps, and the birds that sit on them. Decoration only: every piece is aria-hidden.
   *   Scene.kapiPose('bath' | 'peek' | 'bird')
   *   Scene.leaf('leaf' | 'sprig' | 'banana' | 'calamansi', cls) */
  var KW = { e800: '#1D3F35', e700: '#27503F', e600: '#33624F', e500: '#4C7F69', e400: '#73A08B', e200: '#C6DBD0', e100: '#E2EEE7', b500: '#B98B4E', b400: '#CEA265', b300: '#E1BD86' };
  // a calamansi with its leaf, centred on (x, y)
  function calamansi(x, y, r) {
    return '<g transform="translate(' + x + ' ' + y + ')"><circle r="' + r + '" fill="' + KW.b400 + '"/><circle cx="' + (-r * .35) + '" cy="' + (-r * .35) + '" r="' + (r * .32) + '" fill="#fff" opacity=".35"/>' +
      '<path d="M0 ' + (-r) + ' C' + (r * .6) + ' ' + (-r * 2) + ' ' + (r * 1.7) + ' ' + (-r * 1.9) + ' ' + (r * 1.9) + ' ' + (-r * 1.4) + ' C' + (r * 1.2) + ' ' + (-r * .9) + ' ' + (r * .5) + ' ' + (-r * .9) + ' 0 ' + (-r) + 'Z" fill="' + KW.e600 + '"/></g>';
  }
  S.kapiPose = function (pose) {
    var svg = function (vb, inner) { return '<svg class="kapi-flat kp-' + pose + '" viewBox="' + vb + '" aria-hidden="true" focusable="false" overflow="visible">' + inner + '</svg>'; };
    // the hot spring: he swims low (nose, eye, ear and the top of his back out of the water), eyes shut, a calamansi on
    // his head, steam, and rings where he meets the water
    if (pose === 'bath') return svg('0 70 232 106', '<g class="kp-steam"><path d="M22 120 q-6 -10 0 -20 q6 -10 0 -20" stroke="#C6DBD0" stroke-width="4" fill="none" stroke-linecap="round" opacity=".8"/><path d="M212 116 q-6 -10 0 -20 q6 -10 0 -20" stroke="#C6DBD0" stroke-width="4" fill="none" stroke-linecap="round" opacity=".7"/></g><ellipse cx="116" cy="138" rx="108" ry="30" fill="#C6DBD0"/><g transform="translate(28 62) scale(.82)"><ellipse cx="91" cy="28" rx="9.5" ry="8.5" fill="#B0763F" transform="rotate(-14 91 28)"/><ellipse cx="90" cy="29" rx="4.6" ry="3.8" fill="#7A4A26" transform="rotate(-14 91 28)"/><path d="M30 97C25.8 93.3 19.5 87.5 17 81C14.5 74.5 14.2 64.7 15 58C15.8 51.3 17.5 45.3 22 41C26.5 36.7 34 34 42 32C50 30 61.3 29.2 70 29C78.7 28.8 86.3 29.2 94 31C101.7 32.8 107.3 38.8 116 40C124.7 41.2 136.5 37.8 146 38C155.5 38.2 165.3 38.3 173 41C180.7 43.7 187.5 48 192 54C196.5 60 199.3 69.3 200 77C200.7 84.7 199.2 93.8 196 100C192.8 106.2 189.3 110.8 181 114C172.7 117.2 158.2 118.3 146 119C133.8 119.7 119 119.2 108 118C97 116.8 88.3 114.2 80 112C71.7 109.8 64.3 106.5 58 105C51.7 103.5 46.7 104.3 42 103C37.3 101.7 34.2 100.7 30 97Z" fill="#C98B4D"/><path d="M158 112C154 106.7 157 91.7 160 84C163 76.3 170.3 67.3 176 66C181.7 64.7 190.5 70.3 194 76C197.5 81.7 198.7 93.3 197 100C195.3 106.7 190.5 114 184 116C177.5 118 162 117.3 158 112Z" fill="#B47A41"/><path d="M104 44C108.3 44 121.3 44.2 130 44C138.7 43.8 148 42.2 156 43C164 43.8 174.3 48 178 49" stroke="#D69C5E" stroke-width="5" fill="none" stroke-linecap="round" opacity=".55"/><path d="M42 103C37.3 101.7 34.2 100.7 30 97C25.8 93.3 19.5 87.5 17 81C14.5 74.5 14.2 64.7 15 58C15.8 51.3 17.5 45.3 22 41C26.5 36.7 34 34 42 32C54 46 56 86 42 103Z" fill="#B67C43"/><path d="M51 49 Q57 54 63 49" stroke="#1B120B" stroke-width="2.6" fill="none" stroke-linecap="round"/><ellipse cx="22" cy="47" rx="2.9" ry="1.9" fill="#3B2414" transform="rotate(-24 22 47)"/><path d="M20 86 Q26 91 34 87" stroke="#3B2414" stroke-width="2.2" fill="none" stroke-linecap="round"/><ellipse cx="55" cy="67" rx="7.5" ry="4.4" fill="#E89A7C" opacity=".45"/><path d="M104 35 C100 58 90 88 74 109 L86 113 C99 92 110 62 115 39 Z" fill="#1D3F35"/><path d="M78 106 L72 127 L92 112 Z" fill="#1D3F35"/><path d="M108 36 L128 26 L126 41 Z" fill="#1D3F35"/><path d="M108 37 L126 45 L118 50 Z" fill="#27503F"/><circle cx="109" cy="37" r="4.6" fill="#27503F"/><g transform="translate(64 20)"><circle r="8" fill="#CEA265"/><circle cx="-2.8" cy="-2.8" r="2.6" fill="#fff" opacity=".35"/><path d="M0 -8 C4.8 -16 13.6 -15.2 15.2 -11.2 C9.6 -7.2 4 -7.2 0 -8Z" fill="#33624F"/></g></g><path d="M8 138 Q116 112 224 138 A108 30 0 0 1 8 138Z" fill="#C6DBD0"/><path d="M8 138 Q116 112 224 138" stroke="#E2EEE7" stroke-width="2.5" fill="none" stroke-linecap="round" opacity=".9"/><g class="kp-ring"><ellipse cx="50" cy="133" rx="24" ry="4.5" fill="none" stroke="#fff" stroke-width="2.5" opacity=".8"/></g><g class="kp-ring kp-ring2"><ellipse cx="50" cy="133" rx="24" ry="4.5" fill="none" stroke="#fff" stroke-width="2.5" opacity=".8"/></g><ellipse cx="116" cy="171" rx="88" ry="4" fill="rgba(0,0,0,.1)"/>');
    // his head over an edge (the bottom of the box), chin and a front paw on it; turned to face right, toward what he
    // peeks at
    if (pose === 'peek') return svg('12 16 124 90', '<g transform="matrix(-1 0 0 1 148 0)"><ellipse cx="91" cy="28" rx="9.5" ry="8.5" fill="#B0763F" transform="rotate(-14 91 28)"/><ellipse cx="90" cy="29" rx="4.6" ry="3.8" fill="#7A4A26" transform="rotate(-14 91 28)"/><path d="M42 103C37.3 101.7 34.2 100.7 30 97C25.8 93.3 19.5 87.5 17 81C14.5 74.5 14.2 64.7 15 58C15.8 51.3 17.5 45.3 22 41C26.5 36.7 34 34 42 32C50 30 61.3 29.2 70 29C78.7 28.8 86.3 29.2 94 31C101.7 32.8 107.3 38.8 116 40C124 50 132 76 134 100 L40 100 Z" fill="#C98B4D"/><path d="M42 103C37.3 101.7 34.2 100.7 30 97C25.8 93.3 19.5 87.5 17 81C14.5 74.5 14.2 64.7 15 58C15.8 51.3 17.5 45.3 22 41C26.5 36.7 34 34 42 32C54 46 56 86 42 103 Z" fill="#B67C43"/><circle cx="57" cy="49" r="4.6" fill="#1B120B"/><circle cx="58.6" cy="47.4" r="1.5" fill="#fff"/><ellipse cx="22" cy="47" rx="2.9" ry="1.9" fill="#3B2414" transform="rotate(-24 22 47)"/><path d="M20 86 Q26 91 34 87" stroke="#3B2414" stroke-width="2.2" fill="none" stroke-linecap="round"/><ellipse cx="55" cy="67" rx="7.5" ry="4.4" fill="#E89A7C" opacity=".45"/><path d="M104 35 C102 56 100 80 100 100 L112 100 C112 78 113 58 115 39 Z" fill="#1D3F35"/><path d="M108 36 L128 26 L126 41 Z" fill="#1D3F35"/><path d="M108 37 L126 45 L118 50 Z" fill="#27503F"/><circle cx="109" cy="37" r="4.6" fill="#27503F"/><rect x="61" y="88" width="24" height="13" rx="6.5" fill="#B0763F"/><circle cx="64.5" cy="101" r="3.1" fill="#B0763F"/><ellipse cx="64.5" cy="103.6" rx="1.3" ry="1" fill="#4A2E1A"/><circle cx="70" cy="101" r="3.1" fill="#B0763F"/><ellipse cx="70" cy="103.6" rx="1.3" ry="1" fill="#4A2E1A"/><circle cx="75.5" cy="101" r="3.1" fill="#B0763F"/><ellipse cx="75.5" cy="103.6" rx="1.3" ry="1" fill="#4A2E1A"/><circle cx="81" cy="101" r="3.1" fill="#B0763F"/><ellipse cx="81" cy="103.6" rx="1.3" ry="1" fill="#4A2E1A"/></g>');
    // 'bird': a maya bird resting on his head
    return svg(KVB, KAPI.stand + '<g transform="translate(66 30)"><g class="kp-bird">' + BIRD + '</g></g>');
  };
  /* Kapi asleep on the footer's hill (Carl, 4 Dec: "Kapi is on there sleeping big enough to cover ... 80%", from 10%
   * to 90% of the line; then "it doesn't even look like a capybara... it looks like a dog"). Drawn side-on like the
   * ECStay mark, because the standing Kapi's round front face on a lying body reads as a dog: a long head with a flat
   * top and no step between brow and nose, a deep blunt snout, a small ear far back, the eye high up, a loaf body
   * with a round rump and no tail, his feet lying forward on the grass (his own colour, toes, dark nails; not dark pills). He lies flat with his chin on the grass, his bandana round
   * his neck (the knot behind, the point at his throat) and a calamansi on his head, as in the home page's bath.
   * Drawn in the hill's own units (1440 wide, the dome "M0 40 C330 2 1110 2 1440 40" is the footer's mask in the
   * CSS), from x=149 to x=1294, so the two fit at every width; two z's rise (still with reduced motion).
   * Made by tools/c27_sleep.py in the redesign scratchpad. */
  S.kapiSleep = function () {
    return '<svg class="kapi-flat kp-sleep" viewBox="0 -358 1440 398" aria-hidden="true" focusable="false"><ellipse cx="494" cy="-245.3" rx="34" ry="30" fill="#B0763F" transform="rotate(-14 494 -245.3)"/><ellipse cx="490" cy="-241.3" rx="16" ry="13" fill="#7A4A26" transform="rotate(-14 494 -245.3)"/><path d="M170 15.8C162 5 153.5 -16.5 150 -36.9C146.5 -57.4 147.3 -84.1 149 -106.9C150.7 -129.6 151.5 -158.4 160 -173.6C168.5 -188.7 178.3 -191.8 200 -197.9C221.7 -204 258.3 -205.6 290 -210.3C321.7 -214.9 358.3 -220.5 390 -225.8C421.7 -231.1 446.7 -233.1 480 -242.1C513.3 -251.1 550 -267.1 590 -279.8C630 -292.5 671.7 -307.6 720 -318.5C768.3 -329.4 828.3 -340.1 880 -345.4C931.7 -350.8 986.7 -354.2 1030 -350.4C1073.3 -346.6 1108 -337.3 1140 -322.7C1172 -308.1 1199.7 -286.7 1222 -262.9C1244.3 -239.1 1262 -211.3 1274 -179.9C1286 -148.6 1291.7 -103.5 1294 -74.7C1296.3 -45.8 1293.3 -24.4 1288 -7.1C1282.7 10.3 1300 24.4 1262 29.3C1224 34.3 1143.7 24.4 1060 22.5C976.3 20.5 856.7 18 760 17.6C663.3 17.1 563.3 18.3 480 19.9C396.7 21.5 307 25.7 260 27C213 28.4 213 30.1 198 28.2C183 26.3 178 26.7 170 15.8Z" fill="#C98B4D"/><path d="M1030 15.6C997 -5.1 1028.3 -71.9 1046 -107.9C1063.7 -144 1104.3 -191.1 1136 -200.8C1167.7 -210.5 1213.7 -189.6 1236 -166.1C1258.3 -142.7 1268.7 -90.6 1270 -60.2C1271.3 -29.8 1284 3.7 1244 16.3C1204 28.9 1063 36.3 1030 15.6Z" fill="#B47A41"/><path d="M948 15.7C944.7 11.9 941.7 4.6 944 -0.4C946.3 -5.3 949.3 -11 962 -14C974.7 -17.1 1000.3 -16.9 1020 -18.7C1039.7 -20.5 1062 -20.5 1080 -24.9C1098 -29.3 1113.3 -43.7 1128 -45.2C1142.7 -46.6 1160 -41.5 1168 -33.5C1176 -25.5 1179.7 -6.8 1176 2.9C1172.3 12.5 1173.7 21.2 1146 24.6C1118.3 27.9 1040.3 23.5 1010 23.1C979.7 22.7 974.3 23.2 964 22C953.7 20.8 951.3 19.4 948 15.7Z" fill="#B0763F"/><ellipse cx="956" cy="14.8" rx="9" ry="5.5" fill="#4A2E1A"/><path d="M966.5 12.3 L969.5 -5.7" stroke="#8A5A33" stroke-width="4" stroke-linecap="round" opacity=".55"/><ellipse cx="977" cy="15.3" rx="9" ry="5.5" fill="#4A2E1A"/><path d="M987.5 12.8 L990.5 -5.2" stroke="#8A5A33" stroke-width="4" stroke-linecap="round" opacity=".55"/><ellipse cx="998" cy="15.8" rx="9" ry="5.5" fill="#4A2E1A"/><path d="M358 19.2C355 15.8 352 8.9 354 4.3C356 -0.2 359.3 -4.9 370 -8.2C380.7 -11.5 402 -12.3 418 -15.6C434 -18.9 448.7 -21.2 466 -27.8C483.3 -34.3 506.3 -52.3 522 -54.9C537.7 -57.5 553.3 -51.7 560 -43.4C566.7 -35.2 566.7 -15.7 562 -5.5C557.3 4.8 555.7 13.2 532 18C508.3 22.8 446.7 22.2 420 23.3C393.3 24.5 382.3 25.4 372 24.7C361.7 24 361 22.6 358 19.2Z" fill="#B0763F"/><ellipse cx="364" cy="18" rx="7.5" ry="5" fill="#4A2E1A"/><path d="M372.5 14.5 L375.5 -3.5" stroke="#8A5A33" stroke-width="4" stroke-linecap="round" opacity=".55"/><ellipse cx="381" cy="17.5" rx="7.5" ry="5" fill="#4A2E1A"/><path d="M389.5 13.9 L392.5 -4.1" stroke="#8A5A33" stroke-width="4" stroke-linecap="round" opacity=".55"/><ellipse cx="398" cy="16.9" rx="7.5" ry="5" fill="#4A2E1A"/><path d="M406.5 13.5 L409.5 -4.5" stroke="#8A5A33" stroke-width="4" stroke-linecap="round" opacity=".55"/><ellipse cx="415" cy="16.5" rx="7.5" ry="5" fill="#4A2E1A"/><path d="M198 28.2C183 26.3 178 26.7 170 15.8C162 5 153.5 -16.5 150 -36.9C146.5 -57.4 147.3 -84.1 149 -106.9C150.7 -129.6 151.5 -158.4 160 -173.6C168.5 -188.7 178.3 -191.8 200 -197.9C230 -157.9 242 -31.8 198 28.2Z" fill="#B67C43"/><path d="M326 -159.8 Q356 -143.8 386 -159.8" stroke="#1B120B" stroke-width="8" fill="none" stroke-linecap="round"/><ellipse cx="174" cy="-154.4" rx="11" ry="7" fill="#3B2414" transform="rotate(-24 174 -154.4)"/><path d="M160 -19.6 Q176 -8.5 194 -19.6" stroke="#3B2414" stroke-width="6" fill="none" stroke-linecap="round"/><ellipse cx="318" cy="-75.4" rx="30" ry="17" fill="#E89A7C" opacity=".45"/><path d="M560 -283.8 C550 -151.8 560 -51.8 584 20.2 L624 20.2 C600 -51.8 592 -151.8 602 -291.8 Z" fill="#1D3F35"/><path d="M558 -157.8 L588 -45.8 Q554 -33.8 506 -51.8 Z" fill="#1D3F35"/><path d="M584 -291.8 L672 -325.8 L664 -273.8 Z" fill="#1D3F35"/><path d="M582 -289.8 L660 -261.8 L632 -245.8 Z" fill="#27503F"/><circle cx="584" cy="-289.8" r="16" fill="#27503F"/><g transform="translate(300 -238.1)"><circle r="34" fill="#CEA265"/><circle cx="-11.9" cy="-11.9" r="10.9" fill="#fff" opacity=".35"/><path d="M0 -34 C20.4 -68 57.8 -64.6 64.6 -47.6 C40.8 -30.6 17 -30.6 0 -34Z" fill="#33624F"/></g><g class="kp-z" fill="#73A08B" font-family="Bricolage Grotesque, Figtree, sans-serif" font-weight="800"><text x="150" y="-244.2" font-size="56">z</text><text x="196" y="-290.2" font-size="42" class="kp-z2">z</text></g></svg>';
  };
  /* ================= A listing that builds itself =================
   * Carl, 4 Dec, about the boarding house with room photos in its windows: "what the heck is a house with a window of
   * images of the rooms?", "think of something that will make it look luxury with a motion maybe something that floats
   * and every scroll it completes a component". What a Keeper's steps make is the card renters see, so that is what
   * builds: its pieces float around an empty glass card (the name and who can stay, three photos, the price and the
   * advance, the seal) and each step brings its own pieces in. Used on Become a Keeper, the home page's Keeper band, the
   * listing editor (the Keeper's own card, filling in as they go) and the "Sent!" card.
   *   var kv = Scene.listingMount(el, o)  el: a positioned box (the stage); o: Scene.listingDefaults(photos) or the same shape
   *   Scene.listingStep(kv, n)            0 (every piece floating) to 4 (built, sealed; a renter saves it and writes)
   *   Scene.listingBuild(kv, ms, done)    steps 1 to 4 by themselves, ms apart, then done
   *   Scene.listingFill(kv, o, n)         the editor: each piece with something in it comes home (a moment apart, in the
   *                                       order of the steps); n (1-4) turns the card square to you as it nears done
   * o: { name, chips: [[icon, words], [icon, words]], photos: [up to 3 URLs, the cover first], near: [icon, words],
   *      price, per, terms: [icon, words], seal: [icon, words], save: [icon, words], msg: { av, name, when, text },
   *      fit (how much of the stage the card takes), ed (class kv-ed: a piece away from the card is out of sight),
   *      lite (class kv-lite: on a light page) }. The near and terms rows show only when their key is given; a piece with
   *      nothing in it stays empty and unseen.
   * Each piece is laid out in the card by the page (so it lands exactly where it belongs), then pushed out by --dx/--dy
   * to its spot in the stage (data-at, in % of the stage), with its own turn, size and depth; class "on" brings it home.
   * Sizes are in --u, set by Scene.listingFit so the card fits its stage. CSS: .kv in havn.css. */
  var LAT = { name: '57,7', c1: '87,25', c2: '89,38', p0: '13,24', p1: '9,52', p2: '18,79', near: '30,95', price: '88,60', terms: '86,73', seal: '80,90' };
  S.listingDefaults = function (photos) {
    var T = window.t || function (s, v) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return v && v[k] != null ? v[k] : m; }); };
    var ph = (photos || []).filter(Boolean);
    ['r-e01d08dd', 'r-46550766', 'u-6a9f6d5f'].forEach(function (id) { if (ph.length < 3) ph.push(H.photo(id, 640)); });
    return { photos: ph.slice(0, 3), name: 'Santos Ladies’ Boarding House', chips: [['buildings', T('Boarding house')], ['gender-female', T('Female only')]],
      price: H.peso(3500), per: T('/ month'), terms: ['receipt', T('1 month advance')], seal: ['shield-check', T('Checked')],
      save: ['heart', T('{n} saves', { n: 12 })], msg: { av: 'JD', name: 'Jessa', when: T('Just now'), text: T('Hi po! Is the bedspace still available?') } };
  };
  // what each piece holds ('' when there is nothing to show yet)
  S.listingParts = function (o) {
    var E = H.esc, ph = o.photos || [], cs = o.chips || [];
    var chip = function (c) { return c && c[1] ? H.duo(c[0]) + '<span>' + E(c[1]) + '</span>' : ''; };
    var img = function (u) { return u ? '<img src="' + E(u) + '" alt="" decoding="async">' : ''; };
    return { name: o.name ? '<span>' + E(o.name) + '</span>' : '', c1: chip(cs[0]), c2: chip(cs[1]), p0: img(ph[2]), p1: img(ph[1]), p2: img(ph[0]),
      seal: chip(o.seal), near: chip(o.near), price: o.price ? '<b>' + E(o.price) + '</b><span>' + E(o.per || '') + '</span>' : '', terms: chip(o.terms) };
  };
  S.listing = function (o) {
    var E = H.esc, P = S.listingParts(o);
    // g: the step that brings it in; r, s, z: its turn, size and depth while it floats; dl: its delay landing; bt: its bob
    var piece = function (k, g, cls, r, s, z, dl, bt) {
      return '<span class="kv-p ' + cls + '" data-k="' + k + '" data-g="' + g + '" data-at="' + LAT[k] + '" style="--r:' + r + 'deg;--s:' + s + ';--z:' + z + ';--dl:' + dl + 'ms;--bt:' + bt + 's;--bd:-' + (bt * .6).toFixed(1) + 's"><i class="kv-b">' + P[k] + '</i></span>';
    };
    var row = function (cls, inner) { return '<div class="kv-row ' + cls + '"><span class="kv-slot"></span>' + inner + '</div>'; };
    var chip = function (c) { return H.duo(c[0]) + '<span>' + E(c[1]) + '</span>'; };
    return '<div class="kv" data-step="0" aria-hidden="true"><span class="kv-glow"></span><span class="kv-floor"></span>' +
      '<div class="kv-float"><div class="kv-tilt"><div class="kv-card">' +
        '<div class="kv-media"><span class="kv-slot-ph">' + H.duo('camera') + '</span>' +
          piece('p0', 2, 'kv-ph', -9, .5, 90, 160, 6.2) + piece('p1', 2, 'kv-ph', 7, .46, 60, 80, 5.4) + piece('p2', 2, 'kv-ph', -4, .5, 110, 0, 5.9) +
          piece('seal', 4, 'kv-seal', -11, 1.35, 140, 0, 5.1) +
          (o.save ? '<span class="kv-x kv-save">' + chip(o.save) + '</span>' : '') +
        '</div>' +
        '<div class="kv-body">' +
          row('kv-r-name', piece('name', 1, 'kv-name', 3, 1, 70, 0, 5.7)) +
          row('kv-r-chips', piece('c1', 1, 'kv-chip', 6, 1, 90, 90, 5.2) + piece('c2', 1, 'kv-chip', -5, 1, 50, 170, 6.4)) +
          (o.near !== undefined ? row('kv-r-near', piece('near', 3, 'kv-terms kv-near', 4, 1, 80, 60, 5.8)) : '') +
          row('kv-r-price', piece('price', 3, 'kv-price', -4, 1, 100, 0, 5.5)) +
          (o.terms !== undefined ? row('kv-r-terms', piece('terms', 3, 'kv-terms', 5, 1, 60, 110, 6.1)) : '') +
        '</div>' +
        (o.msg ? '<div class="kv-x kv-msg"><span class="kv-av">' + E(o.msg.av) + '</span><div><b>' + E(o.msg.name) + '<em>' + E(o.msg.when) + '</em></b><span>' + E(o.msg.text) + '</span></div></div>' : '') +
      '</div></div></div></div>';
  };
  // a row (or the photo) with a piece home loses its empty place
  function kvRows(kv) {
    [].forEach.call(kv.querySelectorAll('.kv-row'), function (r) { r.classList.toggle('on', !!r.querySelector('.kv-p.on')); });
    var m = kv.querySelector('.kv-media'); if (m) m.classList.toggle('on', !!m.querySelector('.kv-ph.on'));
  }
  function kvTurn(kv, n) { kv.setAttribute('data-step', n); for (var i = 1; i <= 4; i++) kv.classList.toggle('s' + i, i <= n); }
  S.listingStep = function (kv, n) {
    if (!kv) return;
    kvTurn(kv, n);
    [].forEach.call(kv.querySelectorAll('.kv-p'), function (p) { p.classList.toggle('on', +p.getAttribute('data-g') <= n); });
    kvRows(kv);
  };
  S.listingBuild = function (kv, ms, done) {
    if (!kv) return;
    if (RM) { S.listingStep(kv, 4); if (done) done(); return; }
    var n = +kv.getAttribute('data-step') || 0;
    (function next() {
      if (!kv.isConnected) return;
      if (n >= 4) { if (done) setTimeout(function () { if (kv.isConnected) done(); }, 650); return; }   // once the seal has landed
      S.listingStep(kv, ++n); setTimeout(next, ms || 380);
    })();
  };
  S.listingFill = function (kv, o, n) {
    if (!kv || !kv.isConnected) return;
    var P = S.listingParts(o), changed = false;
    [].forEach.call(kv.querySelectorAll('.kv-p'), function (p) {
      var b = p.firstElementChild, h = P[p.getAttribute('data-k')] || '';
      if (b._h !== h) { b._h = h; b.innerHTML = h; changed = true; }
    });
    var land = function () {
      kvTurn(kv, n);
      var come = [];
      [].forEach.call(kv.querySelectorAll('.kv-p'), function (p) {
        if (!p.firstElementChild._h) p.classList.remove('on');
        else if (!p.classList.contains('on')) come.push(p);
      });
      kvRows(kv);
      // what just came in lands in the order of the steps (the name first), a moment apart
      var gs = [];
      come.forEach(function (p) { var g = +p.getAttribute('data-g'); if (gs.indexOf(g) < 0) gs.push(g); });
      gs.sort().forEach(function (g, i) {
        setTimeout(function () {
          come.forEach(function (p) { if (+p.getAttribute('data-g') === g && p.firstElementChild._h) p.classList.add('on'); });
          kvRows(kv);
        }, RM ? 0 : i * 280);
      });
    };
    // new words change where the pieces sit: measure again first (nothing moves while it does)
    if (changed) S.listingFit(kv, land); else land();
  };
  // size the card to its stage, then measure where each piece lands and send it out to its spot. Sizes are CSS pixels;
  // k turns screen pixels back into them (a dialog still scaling in).
  S.listingFit = function (kv, then) {
    if (!kv || !kv.isConnected) return;
    var W = kv.offsetWidth, Hh = kv.offsetHeight;
    if (!W || !Hh) { if (then) then(); return; }   // not shown yet: measured once it has a size
    var st = kv.getBoundingClientRect(), k = st.width / W || 1;
    var fit = +kv.getAttribute('data-fit') || .7, card = kv.querySelector('.kv-card');
    kv.classList.add('kv-m', 'kv-still');
    kv.style.setProperty('--u', '1px');
    var u = Math.min(W * fit * (W < 480 ? .92 : .8) / card.offsetWidth, Hh * fit / card.offsetHeight, 1.15);
    kv.style.setProperty('--u', u.toFixed(3) + 'px');
    // the spots are in % of a square around the card, 1.6 card-heights wide, cut to the stage: close to the card on a
    // wide short stage (a tablet), the whole stage on a tall one
    var ch = card.offsetHeight, vw = Math.min(W, ch * 1.6), vh = Math.min(Hh, ch * 1.6);
    var cx = st.left + st.width / 2, cy = st.top + st.height / 2;
    [].forEach.call(kv.querySelectorAll('.kv-p'), function (p) {
      // a piece with nothing in it yet is not shown (no box of its own): it is measured where it stands in its row
      var b = p.firstElementChild, r = (b.firstChild ? b : p).getBoundingClientRect(), at = p.getAttribute('data-at').split(',');
      p.style.setProperty('--dx', Math.round((at[0] / 100 - .5) * vw - (r.left + r.width / 2 - cx) / k) + 'px');
      p.style.setProperty('--dy', Math.round((at[1] / 100 - .5) * vh - (r.top + r.height / 2 - cy) / k) + 'px');
    });
    kv.classList.remove('kv-m');
    void kv.offsetWidth;
    requestAnimationFrame(function () { requestAnimationFrame(function () { kv.classList.remove('kv-still'); if (then) then(); }); });
  };
  S.listingMount = function (el, o) {
    if (!el) return null;
    el.innerHTML = S.listing(o);
    var kv = el.firstElementChild, w = 0, h = 0, tm, P = S.listingParts(o);
    [].forEach.call(kv.querySelectorAll('.kv-p'), function (p) { p.firstElementChild._h = P[p.getAttribute('data-k')] || ''; });
    if (o.fit) kv.setAttribute('data-fit', o.fit);
    if (o.ed) kv.classList.add('kv-ed');
    if (o.lite) kv.classList.add('kv-lite');
    if (RM && !o.ed) S.listingStep(kv, 4);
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
