/* ECStay: the 3D Kapi on a headline's words (17 Dec 2026 design board; the same code can go into kapi3d.js).
 * The headline stays real text. Kapi is a picture placed from the word's own measurements: where its letters are and
 * how tall they are, so he sits, walks or naps exactly on top of them at any screen size and in any font.
 *
 *   <h2>Meet <span data-kw="sit" data-kw-h="3.4" data-kw-at=".5">Kapi</span></h2>
 *     data-kw    the pose: sit | walk | keys | nap | map
 *     data-kw-h  his height in em of the headline (default 3)
 *     data-kw-at where along the word his feet (or seat) are, 0 = its start, 1 = its end (default .5)
 *   KapiWords.draw()   again after a font or size change (it also runs on resize)
 *
 * sit: he sits on the tops of the letters and his legs hang down BEHIND them (the picture sits under the text), so
 *      the word stays readable. The others stand or lie on top, with a soft shadow where they touch the letters.
 */
(function () {
  'use strict';
  var POSES = {   // picture, its size, where he touches the word (cy: share of the height; cx: share of the width), feet span
    sit: { src: '/assets/kapi/sit.webp', w: 312, h: 480, cy: .808, cx: .5, span: .62, behind: true },
    walk: { src: '/assets/kapi/student.webp', w: 313, h: 520, cy: .985, cx: .44, span: .55 },
    keys: { src: '/assets/kapi/keys.webp', w: 239, h: 360, cy: .985, cx: .7, span: .3, flip: true },
    nap: { src: '/assets/kapi/sleep.webp', w: 494, h: 300, cy: .975, cx: .5, span: .82 },
    map: { src: '/assets/kapi/map.webp', w: 343, h: 640, cy: .985, cx: .46, span: .55 }
  };
  var ctx = document.createElement('canvas').getContext('2d');

  function charBoxes(sp) {   // each letter of the word: its left and right on the page
    var node = sp.firstChild, out = [], rg = document.createRange();
    if (!node || node.nodeType !== 3) return out;
    for (var i = 0; i < node.length; i++) { rg.setStart(node, i); rg.setEnd(node, i + 1); var b = rg.getBoundingClientRect(); out.push({ ch: node.data[i], l: b.left, r: b.right }); }
    return out;
  }

  function place(sp) {
    var P = POSES[sp.getAttribute('data-kw')]; if (!P) return;
    var host = sp.closest('[data-kw-host]') || sp.parentElement;
    host.style.position = 'relative'; host.style.isolation = 'isolate';
    if (host.dataset.kwPad == null) host.dataset.kwPad = getComputedStyle(host).paddingTop;
    host.style.paddingTop = host.dataset.kwPad;
    var cs = getComputedStyle(sp), fs = parseFloat(cs.fontSize);
    ctx.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
    var hr = host.getBoundingClientRect(), boxes = charBoxes(sp); if (!boxes.length) return;
    var line = sp.getClientRects(); line = line[line.length - 1] || sp.getBoundingClientRect();
    var fa = ctx.measureText('x').fontBoundingBoxAscent, base = line.top - hr.top + fa;
    var H = fs * (parseFloat(sp.getAttribute('data-kw-h')) || 3), W = H * P.w / P.h;
    var at = sp.hasAttribute('data-kw-at') ? parseFloat(sp.getAttribute('data-kw-at')) : .5;
    var wl = boxes[0].l, wr = boxes[boxes.length - 1].r, x = wl + (wr - wl) * at - hr.left;
    // the tallest letter under his feet (or his seat) sets the line he stands on
    var half = P.span * W / 2, asc = 0;
    boxes.forEach(function (b) { if (b.r - hr.left > x - half && b.l - hr.left < x + half && /\S/.test(b.ch)) asc = Math.max(asc, ctx.measureText(b.ch).actualBoundingBoxAscent); });
    if (!asc) asc = ctx.measureText('x').actualBoundingBoxAscent;
    var contact = base - asc + fs * (P.behind ? .05 : .02);         // a little into the letters, so he is on them, not over them
    var cx = P.flip ? 1 - P.cx : P.cx, left = x - cx * W, top = contact - P.cy * H;
    if (top < 0) {                                                     // room above for him: the text moves down by as much
      var d = -top + 2; host.style.paddingTop = (parseFloat(host.dataset.kwPad) + d) + 'px'; top += d; contact += d;
    }

    var k = document.createElement('img');
    k.className = 'kw-art'; k.alt = ''; k.setAttribute('aria-hidden', 'true'); k.decoding = 'async'; k.src = P.src;
    k.style.cssText = 'position:absolute;left:' + left.toFixed(1) + 'px;top:' + top.toFixed(1) + 'px;width:' + W.toFixed(1) + 'px;height:' + H.toFixed(1) +
      'px;max-width:none;pointer-events:none;z-index:' + (P.behind ? -1 : 2) + (P.flip ? ';transform:scaleX(-1)' : '');
    host.appendChild(k);
    if (!P.behind) {                                                   // a soft shadow where his feet touch the letters
      var s = document.createElement('i'); s.className = 'kw-art';
      var sw = P.span * W * 1.05, sh = fs * .16;
      s.style.cssText = 'position:absolute;left:' + (x - sw / 2).toFixed(1) + 'px;top:' + (contact - sh / 2).toFixed(1) + 'px;width:' + sw.toFixed(1) + 'px;height:' + sh.toFixed(1) +
        'px;border-radius:50%;background:radial-gradient(closest-side,rgba(8,30,24,.32),rgba(8,30,24,0));pointer-events:none;z-index:1';
      host.appendChild(s);
    }
  }

  function draw(root) {
    var r = root || document;
    r.querySelectorAll('.kw-art').forEach(function (n) { n.remove(); });
    r.querySelectorAll('[data-kw]').forEach(place);   // each picture sits inside its own headline, so later moves carry it along
  }
  var t; addEventListener('resize', function () { clearTimeout(t); t = setTimeout(function () { draw(); }, 120); });
  window.KapiWords = { draw: draw, POSES: POSES };
})();
