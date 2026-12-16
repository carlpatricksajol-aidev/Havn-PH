/* ECStay: icons that move like the thing they show, and buttons that answer with a small sound.
 * Carl, 2-3 Dec 2026, after jiggicons.com: "we don't need their icons. What I'm saying is for you to copy and create
 * it for our icons", and "buttons too should have an effect and sounds". So the idea is theirs, the work is ours:
 * the motions below are written for ECStay's own icons (the two-tone set and the line set), and every sound is made
 * in the browser with Web Audio from a few tones and a little noise. Nothing is downloaded.
 *
 *  - Pressing a button: it gives a little (CSS :active), its icon plays its motion, and a short sound plays that
 *    fits what the button does: a heartbeat for saving, a ring for Call, a bubble for a message, a swoosh for Text
 *    and Share, a tick up when a filter goes on and a tick down when it goes off, a pop for a main button, a low
 *    tock for closing, a soft tap for the rest. The sound sits left or right with the button on the screen.
 *  - With a mouse, hovering a button plays its icon's motion, without sound.
 *  - Saving a room also sends out a few small hearts' worth of dots (once, from the heart).
 *  - Reduced motion: no motion. The Sound switch in the footer turns sound off for this browser.
 *  - Sound starts only after the first tap or key press (a browser rule), never late, and quick repeats are softer.
 * Icons carry their name (ui.js: data-i), which picks the motion. */
(function () {
  var M = (window.Motion = {});
  var RM = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var FINE = window.matchMedia ? window.matchMedia('(hover: hover) and (pointer: fine)') : { matches: false };

  function soundOn() { try { return localStorage.getItem('ecs-sound') !== '0'; } catch (e) { return true; } }
  M.soundOn = soundOn;
  M.setSound = function (on) {
    try { localStorage.setItem('ecs-sound', on ? '1' : '0'); } catch (e) {}
    document.dispatchEvent(new CustomEvent('ecs:sound'));
    if (on) M.sound('chime');
  };
  M.played = [];   // the names of the last sounds played (the checks read it)

  /* ================= sound ================= */
  var ctx = null, out = null, lastAt = -1, noiseBuf = null;
  function audio() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC(); } catch (e) { return null; }
      var comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -20; comp.ratio.value = 4;
      out = ctx.createGain(); out.gain.value = 0.3;   // quiet: under a phone's own sounds
      out.connect(comp); comp.connect(ctx.destination);
    }
    return ctx;
  }
  function noise(c) {
    if (!noiseBuf) {
      noiseBuf = c.createBuffer(1, Math.floor(c.sampleRate * 0.6), c.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    var s = c.createBufferSource(); s.buffer = noiseBuf; return s;
  }
  // A tone: an oscillator gliding from f0 to f1, with a quick rise and a soft fall.
  function tone(c, dest, t, o) {
    var osc = c.createOscillator(), g = c.createGain(), end = t + o.dur;
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f0, t);
    if (o.f1) osc.frequency.exponentialRampToValueAtTime(o.f1, t + o.dur * 0.85);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.gain, t + (o.attack || 0.006));
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    osc.connect(g); g.connect(dest);
    osc.start(t); osc.stop(end + 0.02);
  }
  // A breath of noise through a filter: taps, ticks and swooshes.
  function hiss(c, dest, t, o) {
    var s = noise(c), f = c.createBiquadFilter(), g = c.createGain(), end = t + o.dur;
    f.type = o.filter || 'bandpass'; f.Q.value = o.q || 1.1;
    f.frequency.setValueAtTime(o.f0, t);
    if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, end);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.gain, t + (o.attack || 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    s.connect(f); f.connect(g); g.connect(dest);
    s.start(t, Math.random() * 0.4); s.stop(end + 0.02);
  }
  var SOUNDS = {
    // a fingertip on a soft key
    tap: function (c, d, t) { hiss(c, d, t, { f0: 1700, dur: 0.035, gain: 0.45, q: 0.9 }); tone(c, d, t, { f0: 540, f1: 380, dur: 0.05, gain: 0.16 }); },
    // a filter going on (up) or off (down)
    tickUp: function (c, d, t) { tone(c, d, t, { type: 'triangle', f0: 1200, f1: 1750, dur: 0.06, gain: 0.3 }); hiss(c, d, t, { f0: 4200, dur: 0.02, gain: 0.18 }); },
    tickDown: function (c, d, t) { tone(c, d, t, { type: 'triangle', f0: 1150, f1: 740, dur: 0.065, gain: 0.24 }); },
    // a main button: a rounded pop
    pop: function (c, d, t) { tone(c, d, t, { f0: 360, f1: 880, dur: 0.09, gain: 0.48, attack: 0.004 }); tone(c, d, t + 0.01, { type: 'triangle', f0: 720, f1: 1440, dur: 0.06, gain: 0.1 }); },
    // saving: a heartbeat, two soft thumps
    thump: function (c, d, t) {
      tone(c, d, t, { f0: 120, f1: 58, dur: 0.15, gain: 0.85 }); hiss(c, d, t, { filter: 'lowpass', f0: 700, dur: 0.05, gain: 0.22 });
      tone(c, d, t + 0.18, { f0: 105, f1: 55, dur: 0.13, gain: 0.5 });
    },
    // a message: two rising bubbles
    bubble: function (c, d, t) { tone(c, d, t, { f0: 470, f1: 980, dur: 0.08, gain: 0.36 }); tone(c, d, t + 0.075, { f0: 640, f1: 1260, dur: 0.07, gain: 0.22 }); },
    // Call: a small ring, three quick strikes of two bells
    ring: function (c, d, t) {
      for (var i = 0; i < 3; i++) { tone(c, d, t + i * 0.075, { f0: 1318, dur: 0.065, gain: 0.17 }); tone(c, d, t + i * 0.075, { f0: 1975, dur: 0.05, gain: 0.08 }); }
    },
    // Text, Share: air going past
    swoosh: function (c, d, t) { hiss(c, d, t, { f0: 450, f1: 3600, dur: 0.21, gain: 0.32, q: 1.5, attack: 0.03 }); },
    // day and night, sound back on: two warm notes
    chime: function (c, d, t) {
      tone(c, d, t, { type: 'triangle', f0: 784, dur: 0.36, gain: 0.24 });
      tone(c, d, t + 0.09, { type: 'triangle', f0: 1175, dur: 0.46, gain: 0.2 });
      tone(c, d, t + 0.09, { f0: 2350, dur: 0.2, gain: 0.035 });
    },
    // closing: a low wooden tock
    tock: function (c, d, t) { tone(c, d, t, { f0: 330, f1: 185, dur: 0.075, gain: 0.34 }); hiss(c, d, t, { filter: 'lowpass', f0: 1100, dur: 0.03, gain: 0.18 }); },
  };
  M.sounds = Object.keys(SOUNDS);

  // Plays a sound; at = the element it comes from (left or right with it). Only inside a tap or a key press.
  M.sound = function (name, at) {
    if (!soundOn() || !SOUNDS[name]) return;
    var c = audio(); if (!c) return;
    var run = function () {
      var now = c.currentTime, level = now - lastAt < 0.12 ? 0.5 : 1;
      lastAt = now;
      var g = c.createGain(); g.gain.value = level;
      if (c.createStereoPanner && at && at.getBoundingClientRect) {
        var r = at.getBoundingClientRect(), p = c.createStereoPanner(), w = window.innerWidth || 1;
        p.pan.value = Math.max(-0.55, Math.min(0.55, ((r.left + r.width / 2) / w) * 1.1 - 0.55));
        g.connect(p); p.connect(out);
      } else g.connect(out);
      SOUNDS[name](c, g, now + 0.004);
      M.played.push(name); if (M.played.length > 30) M.played.shift();
    };
    if (c.state === 'running') { run(); return; }
    var asked = performance.now();
    c.resume().then(function () { if (c.state === 'running' && performance.now() - asked < 300) run(); }, function () {});
  };

  /* ================= motion ================= */
  // Keyframes for each icon, moving like the thing it shows. A transform on the whole icon; '--duo-o' (registered in
  // the CSS) also lights its second tone for a moment.
  var OVER = 'cubic-bezier(.34,1.56,.64,1)', OUT = 'cubic-bezier(.23,1,.32,1)', IO = 'cubic-bezier(.77,0,.175,1)';
  function rot(list, ms) { return { ms: ms || 560, ease: 'ease-out', k: list.map(function (d) { return { transform: 'rotate(' + d + 'deg)' }; }) }; }
  var hop = { ms: 460, ease: OUT, k: [{ transform: 'translateY(0) scale(1)' }, { transform: 'translateY(-4px) scale(1.04,.96)', offset: 0.35 }, { transform: 'translateY(0) scale(1.05,.94)', offset: 0.6 }, { transform: 'translateY(0) scale(1)' }] };
  var bubble = { ms: 520, ease: OVER, k: [{ transform: 'scale(1) rotate(0)' }, { transform: 'scale(.78) rotate(-10deg)', offset: 0.22 }, { transform: 'scale(1.14) rotate(4deg)', offset: 0.6 }, { transform: 'scale(1) rotate(0)' }] };
  var lift = { ms: 520, ease: OUT, k: [{ transform: 'translateY(0)' }, { transform: 'translateY(-5px)', offset: 0.4 }, { transform: 'translateY(1px)', offset: 0.75 }, { transform: 'translateY(0)' }] };
  var flyOff = { ms: 640, ease: IO, k: [{ transform: 'translate(0,0)', opacity: 1 }, { transform: 'translate(10px,-10px) scale(.7)', opacity: 0, offset: 0.4 }, { transform: 'translate(-8px,8px) scale(.7)', opacity: 0, offset: 0.42 }, { transform: 'translate(0,0) scale(1)', opacity: 1 }] };
  var spin = function (deg, ms) { return { ms: ms || 620, ease: OVER, k: [{ transform: 'rotate(0) scale(1)' }, { transform: 'rotate(' + (-deg / 4) + 'deg) scale(.9)', offset: 0.2 }, { transform: 'rotate(' + deg + 'deg) scale(1)' }] }; };
  var popIn = { ms: 520, ease: OVER, k: [{ transform: 'scale(1) rotate(0)' }, { transform: 'scale(.8) rotate(-12deg)', offset: 0.25 }, { transform: 'scale(1.18) rotate(6deg)', offset: 0.6 }, { transform: 'scale(1) rotate(0)' }] };
  var bump = { ms: 340, ease: OUT, k: [{ transform: 'scale(1)' }, { transform: 'scale(.86)', offset: 0.3 }, { transform: 'scale(1.08)', offset: 0.65 }, { transform: 'scale(1)' }] };
  var glow = function (base) { return { ms: 560, ease: 'ease-out', k: [{ transform: 'scale(1)', '--duo-o': base }, { transform: 'scale(1.1)', '--duo-o': 0.95, offset: 0.35 }, { transform: 'scale(1)', '--duo-o': base }] }; };
  var MOTIONS = {
    // the heart beats twice, its fill flushing
    heart: { ms: 640, ease: 'ease-out', k: [{ transform: 'scale(1)' }, { transform: 'scale(1.32)', offset: 0.17 }, { transform: 'scale(.9)', offset: 0.33 }, { transform: 'scale(1.17)', offset: 0.5 }, { transform: 'scale(.97)', offset: 0.7 }, { transform: 'scale(1)' }] },
    // a phone rings: a shaking wiggle that dies down
    phone: rot([0, -18, 15, -13, 10, -7, 4, 0], 600),
    // a message pops up from its tail
    'chat-circle-dots': bubble, 'chat-circle-text': bubble, message: bubble,
    // a paper plane flies off and comes back
    'paper-plane-tilt': flyOff, send: flyOff,
    // share: lifts
    export: lift, share: lift, 'upload-simple': lift, 'arrow-up-right': lift, external: lift,
    // houses and rooms hop
    house: hop, home: hop, 'house-line': hop, building: hop, buildings: hop, 'building-apartment': hop, bed: hop, bunk: hop, couch: hop, door: hop, 'door-open': hop, users: hop, 'users-three': hop, user: hop, 'user-circle': hop,
    // a map unfolds
    'map-trifold': { ms: 560, ease: OVER, k: [{ transform: 'scaleX(1)' }, { transform: 'scaleX(.5)', offset: 0.32 }, { transform: 'scaleX(1.08)', offset: 0.7 }, { transform: 'scaleX(1)' }] },
    map: { ms: 560, ease: OVER, k: [{ transform: 'scaleX(1)' }, { transform: 'scaleX(.5)', offset: 0.32 }, { transform: 'scaleX(1.08)', offset: 0.7 }, { transform: 'scaleX(1)' }] },
    // a pin drops onto the map
    'map-pin': { ms: 560, ease: OVER, k: [{ transform: 'translateY(0)' }, { transform: 'translateY(-7px)', offset: 0.35 }, { transform: 'translateY(1px) scale(1.06,.92)', offset: 0.7 }, { transform: 'translateY(0)' }] },
    pin: { ms: 560, ease: OVER, k: [{ transform: 'translateY(0)' }, { transform: 'translateY(-7px)', offset: 0.35 }, { transform: 'translateY(1px) scale(1.06,.92)', offset: 0.7 }, { transform: 'translateY(0)' }] },
    // the glass looks around
    'magnifying-glass': rot([0, -16, 12, -5, 0], 520), search: rot([0, -16, 12, -5, 0], 520),
    // the sliders slide
    'sliders-horizontal': { ms: 520, ease: OUT, k: [{ transform: 'translateX(0)' }, { transform: 'translateX(-2.5px)', offset: 0.3 }, { transform: 'translateX(2.5px)', offset: 0.62 }, { transform: 'translateX(0)' }] },
    sliders: { ms: 520, ease: OUT, k: [{ transform: 'translateX(0)' }, { transform: 'translateX(-2.5px)', offset: 0.3 }, { transform: 'translateX(2.5px)', offset: 0.62 }, { transform: 'translateX(0)' }] },
    // the list slides in again
    list: { ms: 420, ease: OUT, k: [{ transform: 'translateX(0)', opacity: 1 }, { transform: 'translateX(-4px)', opacity: 0.4, offset: 0.35 }, { transform: 'translateX(0)', opacity: 1 }] },
    'squares-four': spin(90, 560),
    // a star twirls
    star: spin(144, 700), sparkle: spin(90, 600),
    // a page of the calendar turns over
    'calendar-check': { ms: 600, ease: IO, k: [{ transform: 'perspective(40px) rotateX(0)' }, { transform: 'perspective(40px) rotateX(-180deg)', offset: 0.5 }, { transform: 'perspective(40px) rotateX(-360deg)' }] },
    'calendar-blank': { ms: 600, ease: IO, k: [{ transform: 'perspective(40px) rotateX(0)' }, { transform: 'perspective(40px) rotateX(-180deg)', offset: 0.5 }, { transform: 'perspective(40px) rotateX(-360deg)' }] },
    // walking: two steps
    'person-simple-walk': { ms: 560, ease: 'linear', k: [{ transform: 'translate(0,0) rotate(0)' }, { transform: 'translate(1.5px,-2px) rotate(-6deg)', offset: 0.25 }, { transform: 'translate(3px,0) rotate(0)', offset: 0.5 }, { transform: 'translate(4.5px,-2px) rotate(6deg)', offset: 0.75 }, { transform: 'translate(0,0) rotate(0)' }] },
    walk: { ms: 560, ease: 'linear', k: [{ transform: 'translate(0,0) rotate(0)' }, { transform: 'translate(1.5px,-2px) rotate(-6deg)', offset: 0.25 }, { transform: 'translate(3px,0) rotate(0)', offset: 0.5 }, { transform: 'translate(4.5px,-2px) rotate(6deg)', offset: 0.75 }, { transform: 'translate(0,0) rotate(0)' }] },
    // checks and seals stamp
    'check-circle': popIn, 'seal-check': popIn, check: popIn, 'shield-check': popIn,
    // close turns away
    x: spin(90, 420), 'x-circle': spin(90, 420),
    // sort flips
    'arrows-down-up': { ms: 520, ease: OVER, k: [{ transform: 'scaleY(1)' }, { transform: 'scaleY(-1)', offset: 0.5 }, { transform: 'scaleY(1)' }] },
    // sound
    'speaker-high': { ms: 520, ease: OUT, k: [{ transform: 'scale(1)' }, { transform: 'scale(1.16)', offset: 0.25 }, { transform: 'scale(.96)', offset: 0.5 }, { transform: 'scale(1.06)', offset: 0.75 }, { transform: 'scale(1)' }] },
    'speaker-slash': rot([0, -10, 8, -4, 0], 420),
    // the day and the night
    sun: spin(90, 700), moon: rot([0, -24, 10, 0], 700), 'moon-stars': rot([0, -24, 10, 0], 700),
    snowflake: spin(120, 700), fan: spin(360, 700), 'wifi-high': glow(0.55),
    'gender-female': hop, 'gender-male': hop, toilet: hop, shower: hop,
    'arrow-left': { ms: 420, ease: OUT, k: [{ transform: 'translateX(0)' }, { transform: 'translateX(-4px)', offset: 0.4 }, { transform: 'translateX(0)' }] },
    'arrow-right': { ms: 420, ease: OUT, k: [{ transform: 'translateX(0)' }, { transform: 'translateX(4px)', offset: 0.4 }, { transform: 'translateX(0)' }] },
    'chev-left': { ms: 360, ease: OUT, k: [{ transform: 'translateX(0)' }, { transform: 'translateX(-3px)', offset: 0.4 }, { transform: 'translateX(0)' }] },
    'chev-right': { ms: 360, ease: OUT, k: [{ transform: 'translateX(0)' }, { transform: 'translateX(3px)', offset: 0.4 }, { transform: 'translateX(0)' }] },
    'frame-corners': { ms: 480, ease: OVER, k: [{ transform: 'scale(1)' }, { transform: 'scale(.8)', offset: 0.3 }, { transform: 'scale(1.15)', offset: 0.65 }, { transform: 'scale(1)' }] },
    images: lift, 'image-square': lift, camera: bump, 'plus': spin(90, 420), minus: bump, 'pencil-simple': rot([0, -14, 8, 0], 460),
    bell: rot([0, 16, -14, 10, -6, 0], 640), 'envelope-simple': lift, 'google-logo': bump, 'sign-out': lift,
  };
  M.motions = Object.keys(MOTIONS);
  var running = typeof WeakMap === 'function' ? new WeakMap() : null;

  // Plays the motion of the icon in el (or el itself when it is the icon). name picks a motion; else the icon's own.
  M.play = function (el, name) {
    if (!el || RM.matches) return null;
    var svg = el.matches && el.matches('svg') ? el : el.querySelector && el.querySelector('svg[data-i]');
    if (!svg || typeof svg.animate !== 'function') return null;
    var m = MOTIONS[name || svg.getAttribute('data-i')] || bump;
    if (running && running.get(svg)) { try { running.get(svg).cancel(); } catch (e) {} }
    var a;
    try { a = svg.animate(m.k, { duration: m.ms, easing: m.ease || 'ease-out' }); }
    catch (e) { a = svg.animate(m.k.map(function (f) { var g = {}; for (var k in f) if (k.indexOf('--') !== 0) g[k] = f[k]; return g; }), { duration: m.ms, easing: m.ease || 'ease-out' }); }
    if (running) { running.set(svg, a); a.onfinish = a.oncancel = function () { if (running.get(svg) === a) running.delete(svg); }; }
    return a;
  };

  // Saving a room: six dots fly out of the heart, once.
  function burst(b) {
    if (RM.matches) return;
    var box = document.createElement('span');
    box.className = 'mo-burst'; box.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < 6; i++) {
      var d = document.createElement('i'), a = (i / 6) * Math.PI * 2 - Math.PI / 2;
      d.style.setProperty('--x', Math.round(Math.cos(a) * 22) + 'px');
      d.style.setProperty('--y', Math.round(Math.sin(a) * 22) + 'px');
      box.appendChild(d);
    }
    b.appendChild(box);
    setTimeout(function () { if (box.parentNode) box.parentNode.removeChild(box); }, 700);
  }

  /* ================= which sound a control makes ================= */
  var CONTROL = 'button, [role="button"], a.xb, a.xc, a.btn, a.x-see, a.hm-np, a.fbar-item, .bottom-nav a, .acct-menu a, .kx nav a, a.sc-pin, a.hz-btn, a.ya-btn';
  function pressed(b) { return b.getAttribute('aria-pressed') === 'true' || b.getAttribute('aria-checked') === 'true' || b.classList.contains('on'); }
  function soundFor(b) {
    var s = b.getAttribute('data-snd');
    if (s) return s === 'none' ? null : s;
    if (b.matches('[data-sound]')) return null;   // the switch plays its own chime when sound comes back on
    if (b.matches('[data-save]')) return pressed(b) ? 'tap' : 'thump';
    if (b.matches('[data-contact]')) return 'bubble';
    if (b.matches('[data-reach="tel"]')) return 'ring';
    if (b.matches('[data-reach="sms"], [data-share]')) return 'swoosh';
    if (b.matches('.sc-toggle')) return 'chime';
    if (b.matches('[data-close], [data-x], .map-card-x, .maplibregl-popup-close-button, .sf-clear')) return 'tock';
    if (b.matches('.cluster-pin')) return 'pop';
    if (b.matches('.pin')) return 'tickUp';
    if (b.matches('.chip, .xc, .hm-kchip, .e9-tile, [aria-pressed], [role="switch"], [role="tab"], [aria-checked]')) return pressed(b) ? 'tickDown' : 'tickUp';
    if (b.matches('.xb:not(.xb-line):not(.xb-ghost):not(.xb-light), .btn-primary, .sf-go, [type="submit"], [data-next], [data-f-apply]')) return 'pop';
    return 'tap';
  }

  // What finds a control again when the page draws it anew after a press (the filter chips, the bottom bar).
  var KEYS = ['data-tab', 'data-save', 'data-type', 'data-gender', 'data-amen', 'data-toggle', 'data-kind', 'data-f-place', 'data-f-type', 'data-f-gender', 'data-f-amen', 'href'];
  function keyOf(b) {
    for (var i = 0; i < KEYS.length; i++) {
      if (b.hasAttribute(KEYS[i])) return '[' + KEYS[i] + '="' + String(b.getAttribute(KEYS[i])).replace(/["\\]/g, '\\$&') + '"]';
    }
    return null;
  }

  // capture: read the state before the page's own handler changes it (saved or not, a filter on or off)
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest(CONTROL) : null;
    if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true' || b.closest('[data-quiet]')) return;
    var name = soundFor(b);
    if (name) M.sound(name, b);
    M.play(b);
    if (b.matches('[data-save]') && !pressed(b)) burst(b);
    // drawn again by the page's own handler: play on the new one
    var key = keyOf(b), scope = b.closest('[id]'), scopeId = scope && scope.id;
    if (key) setTimeout(function () {
      if (b.isConnected) return;
      var root = (scopeId && document.getElementById(scopeId)) || document, nb = root.querySelector(key);
      if (nb) M.play(nb);
    }, 0);
  }, true);

  // a mouse over a control plays its icon's motion, once per visit, without sound
  var over = null;
  document.addEventListener('pointerover', function (e) {
    if (e.pointerType !== 'mouse' || !FINE.matches) return;
    var b = e.target && e.target.closest ? e.target.closest(CONTROL) : null;
    if (b === over) return;
    over = b;
    if (b && !b.disabled) M.play(b);
  }, { passive: true });

  /* A selection pill that stretches like an inchworm (Code & Chill's nav pill; the organic-web-design skill): its
     leading edge reaches the new choice first and the trailing edge catches up, so the eye sees where it came from.
     el = the clipped shape (its colour; a drop-shadow goes on its parent, as a clip-path cuts a box-shadow);
     to = [left, right] insets in px inside its box; r = corner radius. Reduced motion: it jumps. */
  var ins = function (e, r) { return 'inset(0 ' + e[1] + 'px 0 ' + e[0] + 'px round ' + r + 'px)'; };
  M.stretch = function (el, to, r) {
    if (!el) return;
    var from = el._at || to; el._at = to;
    if (RM.matches || !el.animate || (from[0] === to[0] && from[1] === to[1])) { el.style.clipPath = ins(to, r); return; }
    var right = to[0] > from[0];
    var mid = right ? [from[0] + (to[0] - from[0]) * .3, to[1]] : [to[0], from[1] + (to[1] - from[1]) * .3];
    if (el._anim) el._anim.cancel();
    el.style.clipPath = ins(to, r);
    el._anim = el.animate([{ clipPath: ins(from, r) }, { clipPath: ins(mid, r), offset: .6 }, { clipPath: ins(to, r) }], { duration: 560, easing: 'cubic-bezier(.23,1,.32,1)' });
  };
  // the insets of cell i of n in a box w wide; pw = the pill's own width (0 = the whole cell)
  M.cell = function (i, n, w, pw) { var c = w / n, a = i * c + (pw ? (c - pw) / 2 : 0), b = pw ? a + pw : (i + 1) * c; return [a, w - b]; };

  if (window.AudioContext || window.webkitAudioContext) document.documentElement.classList.add('mo-on');
})();
