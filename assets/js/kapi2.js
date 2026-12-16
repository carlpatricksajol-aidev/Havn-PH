/* Kapi, kawaii 2D (ECStay; Carl, 16 Dec 2026: "we need the capybara inside the website", flat, not 3D). Side-on, facing left, flat sticker style with a soft brown outline.
 *   Kapi2({ pose: 'loaf' | 'sleep' | 'peek' | 'sit', eyes: 'open' | 'happy' | 'closed', fruit: true|false, hold: 'keys'|'bag'|'',
 *           hat: 'santa'|'', flip: true (faces right) })   Kapi2.bath()   Kapi2.leaf()   Kapi2.sprig()
 * Loaded after scene.js: Scene.kapi / kapiPose / kapiSleep / kapiStage draw this Kapi everywhere the site used the old one.
 * Parts carry classes for motion: .kp-body (breathes), .kp-eye (blinks / looks), .kp-ear (twitches), .kp-fruit (wobbles).
 */
(function () {
  var C = {
    fur: '#D99D60', shade: '#C4834A', muzzle: '#BC7C45', line: '#5B3A21',
    earIn: '#EBA88E', blush: '#F2A08C', eye: '#2A1A0F', nose: '#4A2D19',
    fruit: '#E2B04B', fruitHi: '#F3D27E', leaf: '#33624F', scarf: '#1D3F35', brass: '#B98B4E'
  };
  // each pose: viewBox, body path, head features (eye, nose, mouth, blush, ear, fruit), feet, muzzle patch
  var P = {
    loaf: {
      vb: '20 12 224 150',
      body: 'M42 66 C48 56 60 51 74 50 C88 49 100 47 110 44 C134 34 168 31 192 40 C214 48 226 72 225 100 C224 130 208 149 184 150 L86 150 C68 150 58 142 56 130 C48 126 42 119 39 110 C36 101 35 86 36 76 C37 70 39 68 42 66 Z',
      muzzle: 'M30 62 C44 54 58 54 63 62 C69 72 67 104 60 117 C52 127 37 123 30 112 Z',
      eye: [80, 68], nose: [44.5, 73], mouth: [41, 101], blush: [91, 84], ear: [111, 40], fruit: [82, 40],
      feet: [[80, 149, 14, 3], [186, 148, 13, 0]], shadow: [134, 153, 92],
      belly: [140, 162, 104, 26], hi: 'M124 48 C148 39 174 39 194 48'
    },
    sit: {
      vb: '16 24 150 154',
      body: 'M37 62 C43 52 54 48 66 47 C78 46 88 45 98 46 C114 52 122 66 126 82 C144 96 154 120 152 142 C150 162 136 171 114 171 L78 171 C62 171 52 160 50 146 C48 132 50 122 46 112 C40 108 35 101 33 93 C30 85 30 73 32 69 C33 65 35 63 37 62 Z',
      muzzle: 'M24 58 C38 52 52 52 57 60 C63 70 61 102 54 115 C46 123 30 119 24 108 Z',
      eye: [61, 67], nose: [39, 69], mouth: [35, 96], blush: [72, 82], ear: [96, 43], fruit: [66, 38],
      feet: [[118, 170, 15, 3]], legs: [[64, 158, 62, 170, 2]], shadow: [100, 173, 58],
      belly: [100, 190, 66, 34], hi: 'M106 60 C118 70 128 88 134 104'
    },
    peek: {
      vb: '24 22 120 82',
      body: 'M40 96 C37 90 35 84 36 76 C37 70 39 68 42 66 C48 56 60 51 74 50 C88 49 100 47 110 44 C122 46 132 58 134 72 C135 82 134 90 132 96 Z',
      muzzle: 'M30 62 C44 54 58 54 63 62 C69 72 67 104 60 117 C52 127 37 123 30 112 Z',
      eye: [80, 68], nose: [44.5, 73], mouth: null, blush: [91, 84], ear: [111, 40], fruit: [82, 40],
      paws: [[58, 96], [88, 96]], shadow: null, belly: null, hi: null
    }
  };
  P.sleep = Object.assign({}, P.loaf);

  function kapi(o) {
    o = o || {};
    var pose = P[o.pose] ? o.pose : 'loaf', g = P[pose];
    var c = Object.assign({}, C, o.colors || {}), L = c.line;
    var id = 'k' + Math.random().toString(36).slice(2, 7);
    var eyesKind = o.eyes || (pose === 'sleep' ? 'closed' : 'open');
    var ex = g.eye[0], ey = g.eye[1];
    var eyes = eyesKind === 'happy'
      ? '<path class="kp-eye-h" d="M' + (ex - 5.5) + ' ' + (ey + 2) + ' q5.5 -7.5 11 0" fill="none" stroke="' + c.eye + '" stroke-width="3.2" stroke-linecap="round"/>'
      : eyesKind === 'closed'
      ? '<path d="M' + (ex - 5.5) + ' ' + ey + ' q5.5 5 11 0" fill="none" stroke="' + c.eye + '" stroke-width="3" stroke-linecap="round"/>'
      : '<g class="kp-eye" style="transform-origin:' + ex + 'px ' + ey + 'px"><g class="kp-look"><ellipse cx="' + ex + '" cy="' + ey + '" rx="5.4" ry="6.4" fill="' + c.eye + '"/><circle cx="' + (ex - 1.8) + '" cy="' + (ey - 2.7) + '" r="2.1" fill="#fff"/><circle cx="' + (ex + 2.4) + '" cy="' + (ey + 2.8) + '" r=".9" fill="#fff"/></g></g>';
    var fx = g.fruit[0], fy = g.fruit[1];
    // December: a Santa hat in place of the calamansi (a seasonal layer; the page never changes for it)
    var hat = o.hat !== 'santa' ? '' :
      '<g class="kp-fruit" style="transform-origin:' + fx + 'px ' + (fy + 8) + 'px">' +
      '<path d="M' + (fx - 15) + ' ' + (fy + 3) + ' C' + (fx - 13) + ' ' + (fy - 12) + ' ' + (fx + 2) + ' ' + (fy - 25) + ' ' + (fx + 20) + ' ' + (fy - 25) + ' C' + (fx + 31) + ' ' + (fy - 25) + ' ' + (fx + 39) + ' ' + (fy - 16) + ' ' + (fx + 41) + ' ' + (fy - 6) +
      ' C' + (fx + 35) + ' ' + (fy - 10) + ' ' + (fx + 27) + ' ' + (fy - 10) + ' ' + (fx + 23) + ' ' + (fy - 4) + ' C' + (fx + 21) + ' ' + (fy - 1) + ' ' + (fx + 20) + ' ' + (fy + 1) + ' ' + (fx + 19) + ' ' + (fy + 2) + ' Z" fill="#C8414A" stroke="' + L + '" stroke-width="2.4" stroke-linejoin="round"/>' +
      '<rect x="' + (fx - 18) + '" y="' + (fy + 1) + '" width="40" height="10" rx="5" transform="rotate(-6 ' + (fx + 2) + ' ' + (fy + 6) + ')" fill="#FFF8EE" stroke="' + L + '" stroke-width="2.4"/>' +
      '<circle cx="' + (fx + 41) + '" cy="' + (fy - 5) + '" r="6" fill="#FFF8EE" stroke="' + L + '" stroke-width="2.4"/></g>';
    var fruit = o.hat === 'santa' ? hat : o.fruit === false ? '' :
      '<g class="kp-fruit" style="transform-origin:' + fx + 'px ' + (fy + 10) + 'px"><circle cx="' + fx + '" cy="' + fy + '" r="10.5" fill="' + c.fruit + '" stroke="' + L + '" stroke-width="2.4"/>' +
      '<circle cx="' + (fx - 3.4) + '" cy="' + (fy - 3.4) + '" r="3" fill="' + c.fruitHi + '"/>' +
      '<path d="M' + (fx + 1) + ' ' + (fy - 10) + ' C' + (fx + 4) + ' ' + (fy - 18) + ' ' + (fx + 12) + ' ' + (fy - 20) + ' ' + (fx + 17) + ' ' + (fy - 17) + ' C' + (fx + 13) + ' ' + (fy - 11) + ' ' + (fx + 7) + ' ' + (fy - 9) + ' ' + (fx + 1) + ' ' + (fy - 10) + ' Z" fill="' + c.leaf + '" stroke="' + L + '" stroke-width="2" stroke-linejoin="round"/></g>';
    var foot = function (f) {
      var x = f[0], y = f[1], rx = f[2], toes = f[3], t = '';
      for (var i = 0; i < toes; i++) t += '<path d="M' + (x - rx + 3.5 + i * 3.6) + ' ' + (y - 1.5) + ' q-1.6 3 0 6" fill="none" stroke="' + L + '" stroke-width="1.5" stroke-linecap="round"/>';
      return '<ellipse cx="' + x + '" cy="' + y + '" rx="' + rx + '" ry="6.6" fill="' + c.shade + '" stroke="' + L + '" stroke-width="2.6"/>' + t;
    };
    var leg = function (l) {
      // a short slim front leg from the chest (x1,y1) down to its foot at (x2,y2), the foot pointing forward (left)
      var x1 = l[0], y1 = l[1], x2 = l[2], y2 = l[3];
      return '<path d="M' + (x1 - 5) + ' ' + y1 + ' C' + (x1 - 5) + ' ' + (y1 + 14) + ' ' + (x2 - 6) + ' ' + (y2 - 12) + ' ' + (x2 - 6) + ' ' + (y2 - 3) +
        ' L' + (x2 + 5) + ' ' + (y2 - 3) + ' C' + (x2 + 5) + ' ' + (y2 - 14) + ' ' + (x1 + 6) + ' ' + (y1 + 12) + ' ' + (x1 + 6) + ' ' + y1 + ' Z" fill="' + c.shade + '" stroke="' + L + '" stroke-width="2.6" stroke-linejoin="round"/>' +
        foot([x2 - 6, y2, 9, 3]);
    };
    var paw = function (p) {
      var x = p[0], y = p[1];
      return '<g class="kp-paw"><ellipse cx="' + x + '" cy="' + y + '" rx="10" ry="6.5" fill="' + c.fur + '" stroke="' + L + '" stroke-width="2.6"/>' +
        '<path d="M' + (x - 3.5) + ' ' + (y - 1) + ' v4.5 M' + (x + 1) + ' ' + (y - 1.5) + ' v5" stroke="' + L + '" stroke-width="1.5" stroke-linecap="round"/></g>';
    };
    var ear = '<g class="kp-ear" style="transform-origin:' + g.ear[0] + 'px ' + (g.ear[1] + 6) + 'px"><ellipse cx="' + g.ear[0] + '" cy="' + g.ear[1] + '" rx="9.5" ry="8" transform="rotate(-20 ' + g.ear[0] + ' ' + g.ear[1] + ')" fill="' + c.muzzle + '" stroke="' + L + '" stroke-width="2.6"/>' +
      '<ellipse cx="' + (g.ear[0] + .5) + '" cy="' + (g.ear[1] + 1) + '" rx="4.8" ry="3.8" transform="rotate(-20 ' + g.ear[0] + ' ' + g.ear[1] + ')" fill="' + c.earIn + '"/></g>';
    var hold = '';
    if (o.hold === 'keys' && pose === 'sit') {
      hold = '<g class="kp-hold" style="transform-origin:37px 99px"><path d="M37 99 v6" stroke="' + c.brass + '" stroke-width="2.4" stroke-linecap="round"/>' +
        '<circle cx="37" cy="111" r="6.5" fill="none" stroke="' + c.brass + '" stroke-width="3"/>' +
        '<path d="M33 116 l-5 16 M28.6 126 l-4 -1 M27 130 l-4 -1" fill="none" stroke="' + c.brass + '" stroke-width="3" stroke-linecap="round"/>' +
        '<path d="M41 116 l4 13 M44 125 l4 -1" fill="none" stroke="#9A7B4C" stroke-width="3" stroke-linecap="round"/></g>';
    }
    if (o.hold === 'bag' && pose === 'sit') {
      hold = '<g class="kp-hold"><path d="M112 82 C128 76 146 86 150 102 L153 132 C154 141 147 145 139 143 L118 137 C110 135 107 128 108 120 Z" fill="' + c.leaf + '" stroke="' + L + '" stroke-width="2.6" stroke-linejoin="round"/>' +
        '<path d="M120 112 C128 110 138 112 146 116 L147 128 C140 128 128 126 120 123 Z" fill="#27503F" stroke="' + L + '" stroke-width="2" stroke-linejoin="round"/>' +
        '<circle cx="134" cy="120" r="2.4" fill="' + c.brass + '"/>' +
        '<path d="M114 86 C96 92 76 104 58 126" fill="none" stroke="' + L + '" stroke-width="5.4" stroke-linecap="round"/>' +
        '<path d="M114 86 C96 92 76 104 58 126" fill="none" stroke="' + c.leaf + '" stroke-width="3" stroke-linecap="round"/></g>';
    }
    var z = pose === 'sleep' ? '<g class="kp-z" fill="' + c.line + '" font-family="Figtree, system-ui, sans-serif" font-weight="800"><text x="110" y="34" font-size="16">z</text><text x="124" y="22" font-size="11">z</text></g>' : '';
    var vb = g.vb.split(' ').map(Number), flip = o.flip ? '<g transform="matrix(-1 0 0 1 ' + (2 * vb[0] + vb[2]) + ' 0)">' : '';
    return '<svg class="kapi2 kp-' + pose + (o.flip ? ' kp-flip' : '') + '" viewBox="' + g.vb + '" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">' + flip +
      '<defs><clipPath id="' + id + 'c"><path d="' + g.body + '"/></clipPath></defs>' +
      (g.shadow ? '<ellipse cx="' + g.shadow[0] + '" cy="' + g.shadow[1] + '" rx="' + g.shadow[2] + '" ry="6" fill="#000" opacity=".08"/>' : '') +
      (g.feet || []).map(foot).join('') +
      ear +
      '<g class="kp-body">' +
        '<path d="' + g.body + '" fill="' + c.fur + '"/>' +
        '<g clip-path="url(#' + id + 'c)">' +
          (g.belly ? '<ellipse cx="' + g.belly[0] + '" cy="' + g.belly[1] + '" rx="' + g.belly[2] + '" ry="' + g.belly[3] + '" fill="' + c.shade + '" opacity=".5"/>' : '') +
          (g.hi ? '<path d="' + g.hi + '" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".22"/>' : '') +
          '<path d="' + g.muzzle + '" fill="' + c.muzzle + '"/>' +
        '</g>' +
        '<path d="' + g.body + '" fill="none" stroke="' + L + '" stroke-width="3.2" stroke-linejoin="round"/>' +
      '</g>' +
      (g.legs || []).map(leg).join('') +
      '<ellipse cx="' + g.nose[0] + '" cy="' + g.nose[1] + '" rx="3.4" ry="2.3" transform="rotate(-25 ' + g.nose[0] + ' ' + g.nose[1] + ')" fill="' + c.nose + '"/>' +
      (g.mouth ? '<path d="M' + g.mouth[0] + ' ' + g.mouth[1] + ' q4 4.5 9 1.5" fill="none" stroke="' + L + '" stroke-width="2.2" stroke-linecap="round"/>' : '') +
      eyes +
      '<ellipse cx="' + g.blush[0] + '" cy="' + g.blush[1] + '" rx="9" ry="5.5" fill="' + c.blush + '" opacity=".6"/>' +
      fruit + hold + z +
      (g.paws || []).map(paw).join('') +
      (flip ? '</g>' : '') + '</svg>';
  }
  /* In the hot spring (the capybara's best-known picture, with a citrus on his head: here a calamansi). */
  kapi.bath = function (o) {
    o = o || {};
    var s = kapi(Object.assign({}, o, { pose: 'loaf', eyes: o.eyes || 'closed', flip: false }));
    var cut = s.indexOf('>') + 1, head = s.slice(0, cut), body = s.slice(cut, s.lastIndexOf('</svg>'));
    var id = 'kb' + Math.random().toString(36).slice(2, 7), L = C.line;
    head = head.replace('kp-loaf', 'kp-bath').replace(/viewBox="[^"]*"/, 'viewBox="4 -8 258 170"');
    var steam = function (x) { return '<path d="M' + x + ' 26 q-7 -9 0 -18 q7 -9 0 -18" fill="none" stroke="#C6DBD0" stroke-width="4" stroke-linecap="round"/>'; };
    return head + '<defs><clipPath id="' + id + '"><rect x="0" y="-40" width="280" height="160"/></clipPath></defs>' +
      '<g class="kp-steam">' + steam(150) + steam(182) + steam(214) + '</g>' +
      '<g clip-path="url(#' + id + ')">' + body.replace(/<ellipse cx="134" cy="153"[^>]*\/>/, '') + '</g>' +
      '<path d="M10 120 C60 110 206 110 256 120 C258 134 250 152 226 156 L40 156 C16 152 8 134 10 120 Z" fill="#CFE3DA" stroke="' + L + '" stroke-width="2.6" stroke-linejoin="round"/>' +
      '<path d="M26 128 q14 -5 28 0 M196 130 q14 -5 28 0 M110 140 q12 -4 24 0" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" opacity=".8"/></svg>';
  };

  /* Kapi's world, in the same sticker style: a banana leaf and a calamansi sprig for the edges of a page */
  kapi.leaf = function (fill) {
    var L = C.line, f = fill || '#33624F';
    return '<svg class="kleaf" viewBox="0 0 160 112" aria-hidden="true" focusable="false">' +
      '<path d="M6 106 C22 50 76 10 154 6 C126 58 74 100 6 106 Z" fill="' + f + '" stroke="' + L + '" stroke-width="2.6" stroke-linejoin="round"/>' +
      '<path d="M8 104 C50 72 100 36 150 8" fill="none" stroke="' + L + '" stroke-width="2.2" stroke-linecap="round" opacity=".7"/>' +
      '<path d="M40 82 L56 54 M64 64 L84 36 M90 46 L110 22 M46 80 L72 76 M72 60 L100 56 M98 42 L124 38" fill="none" stroke="' + L + '" stroke-width="1.8" stroke-linecap="round" opacity=".4"/></svg>';
  };
  kapi.sprig = function () {
    var L = C.line, G = '#33624F';
    var fruit = function (x, y, r) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + C.fruit + '" stroke="' + L + '" stroke-width="2.2"/><circle cx="' + (x - r * .34) + '" cy="' + (y - r * .34) + '" r="' + (r * .3) + '" fill="' + C.fruitHi + '"/>'; };
    return '<svg class="ksprig" viewBox="0 0 120 120" aria-hidden="true" focusable="false">' +
      '<path d="M12 114 C38 88 62 62 104 22" fill="none" stroke="' + L + '" stroke-width="3" stroke-linecap="round"/>' +
      '<path d="M40 86 C22 72 18 54 26 42 C42 52 48 70 40 86 Z" fill="' + G + '" stroke="' + L + '" stroke-width="2.2" stroke-linejoin="round"/>' +
      '<path d="M70 54 C88 58 100 72 98 88 C82 84 72 72 70 54 Z" fill="' + G + '" stroke="' + L + '" stroke-width="2.2" stroke-linejoin="round"/>' +
      '<path d="M98 28 C94 12 102 2 114 0 C116 14 108 24 98 28 Z" fill="' + G + '" stroke="' + L + '" stroke-width="2.2" stroke-linejoin="round"/>' +
      fruit(84, 42, 10) + fruit(56, 72, 8.5) + '</svg>';
  };
  window.Kapi2 = kapi;

  if (window.Scene) {
    Scene.kapi = function (wave) { return kapi({ pose: 'sit', eyes: wave ? 'happy' : 'open' }); };
    Scene.kapiPose = function (pose) {
      if (pose === 'bath') return kapi.bath();
      if (pose === 'peek') return kapi({ pose: 'peek', flip: true });
      if (pose === 'nap' || pose === 'sleep') return kapi({ pose: 'sleep' });
      return kapi({ pose: 'sit' });
    };
    Scene.kapiSleep = function () { return kapi({ pose: 'sleep' }); };
    Scene.kapiStage = function () { return kapi({ pose: 'loaf' }); };
  }
})();
