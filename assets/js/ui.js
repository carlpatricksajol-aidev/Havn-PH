/* ECStay — shared helpers (formatting, distances, saved rooms, dialogs). */
(function () {
  var H = (window.H = {});

  H.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  H.icon = function (name, cls) {
    return '<svg class="i ' + (cls || '') + '" data-i="' + name + '" aria-hidden="true" focusable="false"><use href="#i-' + name + '"/></svg>';
  };
  /* A two-tone icon (Phosphor duotone, MIT, in /assets/icons/duo.svg): the line in currentColor, the fill in
   * var(--duo) at var(--duo-o). Used by the redesigned screens (Dec 2026); the line icons above stay elsewhere. */
  H.duo = function (name, cls) {
    return '<svg class="di' + (cls ? ' ' + cls : '') + '" data-i="' + name + '" aria-hidden="true" focusable="false"><use href="/assets/icons/duo.svg?v=4#d-' + name + '"/></svg>';
  };
  /* What a place costs a month: one price, or the lowest to the highest when its rooms cost different amounts
   * ("₱5,200–7,500"). Carl, 3 Dec, about "From ₱5,200": "what is this 'From (Price)' means?" */
  H.priceRange = function (l) {
    var ps = (l.rooms || []).map(function (r) { return +r.price || 0; }).filter(Boolean);
    return ps.length ? { lo: Math.min.apply(null, ps), hi: Math.max.apply(null, ps) } : { lo: l.price, hi: l.price };
  };
  H.priceText = function (l) {
    var r = H.priceRange(l);
    return r.hi > r.lo ? H.peso(r.lo) + '\u2013' + H.peso(r.hi).replace(/^[^0-9]+/, '') : H.peso(r.lo);
  };

  H.peso = function (n) { return '₱' + Number(n).toLocaleString('en-PH'); };

  H.photo = function (id, w) { return /^(https?:|data:|blob:)/.test(id) ? id : '/assets/photos/' + id + '-' + (w || 640) + '.webp'; };

  H.byId = function (id) {
    for (var i = 0; i < HAVN_LISTINGS.length; i++) if (HAVN_LISTINGS[i].id === id) return HAVN_LISTINGS[i];
    return null;
  };
  // A school or a landmark (mall, hospital, office) by id: both can be the "near" place of a search.
  H.school = function (id) {
    for (var i = 0; i < HAVN_SCHOOLS.length; i++) if (HAVN_SCHOOLS[i].id === id) return HAVN_SCHOOLS[i];
    var lm = window.HAVN_LANDMARKS || [];
    for (var j = 0; j < lm.length; j++) if (lm[j].id === id) return lm[j];
    return null;
  };
  H.landmark = function (id) { var p = H.school(id); return p && p.kind ? p : null; };

  /* Straight-line km between two points. */
  H.km = function (a, b) {
    var R = 6371, toR = Math.PI / 180;
    var dLat = (b.lat - a.lat) * toR, dLng = (b.lng - a.lng) * toR;
    var x = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(a.lat * toR) * Math.cos(b.lat * toR) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.sqrt(x));
  };
  /* Walking minutes: straight line x1.3 for streets, at 4.8 km/h. */
  H.walkMin = function (km) { return Math.max(1, Math.round((km * 1.3) / 4.8 * 60)); };
  /* The walk along the streets from a room to a school or place (api/walk.js): a promise of { m, min, line }, or null
   * when it cannot be had (no connection, the routing server is down). Each walk is asked once per page load (one that
   * failed is asked again next time), one at a time: the routing server asks for at most one request a second (answers
   * are cached for a month after the first). */
  var walks = {}, walkQ = Promise.resolve(null);
  H.walkTo = function (l, p) {
    if (!l || typeof l.lat !== 'number' || typeof l.lng !== 'number' || !p || !window.fetch) return Promise.resolve(null);
    var from = l.lat.toFixed(5) + ',' + l.lng.toFixed(5), k = from + '>' + p.id;
    if (!walks[k]) walks[k] = walkQ = walkQ.then(function () {
      return fetch('/api/walk?from=' + from + '&to=' + encodeURIComponent(p.id)).then(function (r) { return r.ok ? r.json() : null; });
    }).then(function (w) { return w && w.line && w.line.length > 1 && w.m > 0 && w.min > 0 ? w : null; }, function () { return null; });
    var got = walks[k];
    got.then(function (w) { if (!w && walks[k] === got) delete walks[k]; });
    return got;
  };

  /* A room's walks along the streets, saved with the listing when ECStay approves it (listings.walks, worked out by
   * H.workOutWalks): { pin: [lat, lng], on: 'YYYY-MM-DD', to: { <place id>: { m, min } } }. They count only while the
   * listing's pin is still the pin they were worked out from. */
  H.savedWalk = function (l, p) {
    var w = l && l.walks, x = w && w.to && p && w.to[p.id];
    if (!x || !(x.m > 0) || !(x.min > 0) || !w.pin || Math.abs(w.pin[0] - l.lat) > 1e-6 || Math.abs(w.pin[1] - l.lng) > 1e-6) return null;
    return x;
  };
  /* How far a room is from a school or place on foot: { school, km, min, mins, road }. road: along the streets (a saved
   * walk; km is then along the streets too), else the straight-line estimate above. mins (not rounded) sorts. */
  H.walkInfo = function (l, p) {
    var x = H.savedWalk(l, p);
    if (x) return { school: p, km: x.m / 1000, min: x.min, mins: x.m / 80, road: true };
    var km = H.km(l, p);
    return { school: p, km: km, min: H.walkMin(km), mins: km * 1.3 / 4.8 * 60, road: false };
  };
  /* The schools, nearest on foot first. */
  H.schoolsByWalk = function (l) {
    return HAVN_SCHOOLS.map(function (s) { return H.walkInfo(l, s); }).sort(function (a, b) { return a.mins - b.mins; });
  };
  /* Works out a room's walks along the streets to every school and place within about 30 minutes (by the estimate), one
   * at a time through api/walk.js, to save with the listing. Resolves to the walks (above); a place with no walking
   * route is left out. Rejects when the routing server cannot answer, so nothing half done is saved. step(i, n) is
   * told each place as it is asked. */
  H.workOutWalks = function (l, step) {
    if (!l || typeof l.lat !== 'number' || typeof l.lng !== 'number') return Promise.reject(new Error(t('This listing has no pin yet.')));
    var to = HAVN_SCHOOLS.concat(window.HAVN_LANDMARKS || []).filter(function (p) { return H.walkMin(H.km(l, p)) <= 30; });
    var out = { pin: [l.lat, l.lng], on: new Date().toISOString().slice(0, 10), to: {} }, i = 0;
    var next = function () {
      if (i >= to.length) return out;
      var p = to[i++];
      if (step) step(i, to.length);
      return fetch('/api/walk?from=' + l.lat.toFixed(5) + ',' + l.lng.toFixed(5) + '&to=' + encodeURIComponent(p.id)).then(function (r) {
        if (r.status === 404 || r.status === 422) return null;   // no walking route there, or too far to walk: left out
        if (!r.ok) throw new Error(t('The walking times could not be worked out. Try again in a minute.'));
        return r.json();
      }).then(function (w) { if (w && w.m > 0 && w.min > 0) out.to[p.id] = { m: w.m, min: w.min }; return next(); });
    };
    return Promise.resolve().then(next);
  };

  /* The listings could not be fetched: say that, and offer to try again. Nothing is "gone". */
  H.loadFailed = function () {
    return '<div class="empty load-failed" role="alert"><h2>' + H.esc(t('The rooms could not load')) + '</h2>' +
      '<p>' + H.esc(t('Check your connection, then try again. No room has been removed.')) + '</p>' +
      '<button type="button" class="btn btn-primary" data-reload>' + H.esc(t('Try again')) + '</button></div>';
  };
  document.addEventListener('click', function (e) { if (e.target.closest('[data-reload]')) location.reload(); });

  /* Rows shown while the listings are still on their way. */
  H.loadingRows = function (n) {
    var out = ''; for (var i = 0; i < (n || 3); i++) out += '<div class="load-row"><span class="lr-img"></span><span class="lr-t"><i></i><i></i><i></i></span></div>';
    return '<div class="load-rows" role="status" aria-label="' + H.esc(t('Loading rooms')) + '">' + out + '</div>';
  };

  H.schoolsByDistance = function (l) {
    return HAVN_SCHOOLS.map(function (s) { return { school: s, km: H.km(l, s) }; })
      .sort(function (a, b) { return a.km - b.km; });
  };

  /* "6 min walk to AdDU" / "2.4 km to USeP" / landmark: along the streets where the listing has its walks saved
   * (H.walkInfo), else the estimate. Without a place, the school nearest on foot. */
  H.nearText = function (l, schoolId, brief) {
    var d = schoolId ? H.walkInfo(l, H.school(schoolId)) : H.schoolsByWalk(l)[0];
    if (!schoolId && l.landmark && d.km > 3) return l.landmark;
    if (d.min <= 25) return t(brief ? 'About {n} min to {school}' : 'About {n} min walk to {school}', { n: d.min, school: d.school.short });
    return t('{km} km to {school}', { km: d.km.toFixed(1), school: d.school.short });
  };
  H.nearName = function (l) {
    var d = H.schoolsByWalk(l)[0];
    if (l.landmark && d.km > 3) return l.landmark;
    return d.school.short;
  };

  H.genderLabel = function (g) {
    return g === 'female' ? t('Female only') : g === 'male' ? t('Male only') : t('Mixed');
  };

  H.statusLabel = function (l) {
    if (l.status === 'full') return t('Full right now');
    if (l.status === 'few') return l.slots === 1 ? t('1 slot left') : t('{n} slots left', { n: l.slots });
    return t('Available now');
  };

  /* Storage that never throws (private mode, blocked storage). */
  H.store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  };

  var saved = H.store.get('havn-saved', []);
  H.saved = {
    has: function (id) { return saved.indexOf(id) !== -1; },
    count: function () { return saved.filter(H.byId).length; },
    ids: function () { return saved.filter(H.byId); },
    toggle: function (id) {
      var i = saved.indexOf(id);
      if (i === -1) saved.push(id); else saved.splice(i, 1);
      if (i === -1 && window.ECS && ECS.count) ECS.count(H.byId(id), 'save');
      H.store.set('havn-saved', saved);
      document.dispatchEvent(new CustomEvent('havn:saved'));
      return i === -1;
    },
  };

  var toastTimer;
  // act = { label, fn }: one thing to do about it (Undo); the note then stays longer.
  H.toast = function (msg, act) {
    var el = document.getElementById('toast');
    el.textContent = msg; el.classList.remove('toast-kapi');
    if (act) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = act.label;
      b.onclick = function () { clearTimeout(toastTimer); el.classList.remove('show'); act.fn(); };
      el.appendChild(b);
    }
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, act ? 6000 : 2400 + Math.max(0, String(msg).length - 40) * 40);
  };
  /* The same note with Kapi peeking over it, for a first time that is worth a moment (concept: Kapi's few moments).
     It stays a little longer, as it says a little more. */
  H.kapiToast = function (msg) {
    var el = document.getElementById('toast');
    if (!(window.Scene && Scene.kapiPose)) return H.toast(msg);
    el.innerHTML = '<span class="tk-kapi' + (window.Kapi3 ? ' tk-k3' : '') + '" aria-hidden="true">' + (window.Kapi3 ? Kapi3.img('peek', '', true) : Scene.kapiPose('peek')) + '</span><span>' + H.esc(msg) + '</span>';
    el.classList.add('toast-kapi', 'show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 4600);
  };

  H.copy = function (text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return fallback(); });
    }
    return Promise.resolve(fallback());
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      var ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
      ta.remove();
      return ok;
    }
  };

  H.share = function (url, title) {
    if (navigator.share) {
      navigator.share({ title: title, url: url }).catch(function () {});
      return;
    }
    H.copy(url).then(function () { H.toast(t('Link copied')); });
  };

  H.messengerUrl = function (text) {
    var u = 'https://m.me/' + encodeURIComponent(HAVN_CONFIG.messenger);
    return text ? u + '?text=' + encodeURIComponent(text) : u;
  };

  /* Body scroll lock that survives nested dialogs. */
  var locks = 0, lockY = 0;
  H.lockScroll = function (on) {
    if (on) {
      if (locks++ === 0) {
        lockY = window.scrollY;
        document.body.style.top = -lockY + 'px';
        document.body.classList.add('locked');
      }
    } else if (locks > 0 && --locks === 0) {
      document.body.classList.remove('locked');
      document.body.style.top = '';
      window.scrollTo(0, lockY);
    }
  };

  /* Modal dialog / bottom sheet. Returns { el, close }. */
  H.dialog = function (opts) {
    var opener = document.activeElement;
    var wrap = document.createElement('div');
    wrap.className = 'dlg-wrap ' + (opts.className || '');
    wrap.setAttribute('data-clarity-mask', 'true'); // dialogs hold forms and contact details: hidden in Clarity replays
    wrap.innerHTML =
      '<div class="dlg-backdrop" data-close></div>' +
      '<div class="dlg" role="dialog" aria-modal="true" aria-labelledby="dlg-title">' +
      '<div class="dlg-head"><h2 id="dlg-title">' + H.esc(opts.title) + '</h2>' +
      '<button class="icon-btn" data-close aria-label="' + H.esc(t('Close')) + '">' + H.icon('x') + '</button></div>' +
      '<div class="dlg-body">' + opts.body + '</div>' +
      (opts.foot ? '<div class="dlg-foot">' + opts.foot + '</div>' : '') +
      '</div>';
    document.body.appendChild(wrap);
    H.lockScroll(true);
    requestAnimationFrame(function () { wrap.classList.add('open'); });
    var dlg = wrap.querySelector('.dlg');
    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      if (e.key === 'Tab') trap(e, dlg);
    }
    function close() {
      document.removeEventListener('keydown', onKey);
      wrap.classList.remove('open');
      H.lockScroll(false);
      setTimeout(function () { wrap.remove(); }, 220);
      if (opener && opener.focus) opener.focus();
      if (opts.onClose) opts.onClose();
    }
    wrap.addEventListener('click', function (e) { if (e.target.closest('[data-close]')) close(); });
    document.addEventListener('keydown', onKey);
    var first = dlg.querySelector(opts.focus || '.dlg-body button, .dlg-body input, .dlg-body select, .dlg-body textarea');
    (first || dlg.querySelector('[data-close]')).focus({ preventScroll: true });
    return { el: wrap, close: close };
  };

  function trap(e, root) {
    var f = root.querySelectorAll('a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])');
    if (!f.length) return;
    var a = f[0], z = f[f.length - 1];
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
    else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  }
  H.trap = trap;

  /* Photo carousel inside a card or gallery: arrows + dots driven by scroll. */
  H.bindSlides = function (root) {
    root.querySelectorAll('[data-slides]').forEach(function (box) {
      if (box._bound) return; box._bound = true;
      var track = box.querySelector('.slides');
      var dots = box.querySelectorAll('.dots i');
      var count = box.querySelector('[data-count]');
      var n = track.children.length;
      function idx() { return Math.round(track.scrollLeft / Math.max(1, track.clientWidth)); }
      function paint() {
        var i = idx();
        dots.forEach(function (d, k) { d.classList.toggle('on', k === i); });
        if (count) count.textContent = (i + 1) + ' / ' + n;
        box.classList.toggle('at-start', i <= 0);
        box.classList.toggle('at-end', i >= n - 1);
      }
      var raf;
      track.addEventListener('scroll', function () { cancelAnimationFrame(raf); raf = requestAnimationFrame(paint); }, { passive: true });
      box.addEventListener('click', function (e) {
        var b = e.target.closest('[data-step]');
        if (!b) return;
        e.preventDefault(); e.stopPropagation();
        var to = Math.min(n - 1, Math.max(0, idx() + Number(b.getAttribute('data-step'))));
        track.scrollTo({ left: to * track.clientWidth, behavior: 'smooth' });
      });
      paint();
    });
  };

  /* Images fade in over the skeleton once loaded. */
  document.addEventListener('load', function (e) {
    if (e.target.tagName === 'IMG') e.target.classList.add('ok');
  }, true);
  /* Mobile numbers format themselves as they are typed, in every phone field: 0917 123 4567 (or +63 917 123 4567).
   * The caret stays after the same digit, so fixing a number in the middle works too. */
  H.fmtMobile = function (v) {
    var plus = /^\s*\+/.test(v), d = String(v).replace(/\D/g, '');
    var g = function (a, b) { return [d.slice(0, a), d.slice(a, b), d.slice(b)].filter(Boolean).join(' '); };
    if (plus && /^63/.test(d)) { d = d.slice(0, 12); return '+' + [d.slice(0, 2), d.slice(2, 5), d.slice(5, 8), d.slice(8)].filter(Boolean).join(' '); }
    if (plus) return '+' + d.slice(0, 15);
    if (/^63/.test(d)) { d = d.slice(0, 12); return [d.slice(0, 2), d.slice(2, 5), d.slice(5, 8), d.slice(8)].filter(Boolean).join(' '); }
    if (/^0/.test(d)) { d = d.slice(0, 11); return g(4, 7); }
    if (/^9/.test(d)) { d = d.slice(0, 10); return g(3, 6); }
    return d.slice(0, 13);
  };
  document.addEventListener('input', function (e) {
    var el = e.target;
    if (!el || el.tagName !== 'INPUT' || el.type !== 'tel') return;
    var v = el.value, pos = el.selectionStart == null ? v.length : el.selectionStart;
    var atEnd = pos >= v.length, before = v.slice(0, pos).replace(/\D/g, '').length;
    var out = H.fmtMobile(v);
    if (out === v) return;
    el.value = out;
    var at = out.length;
    if (!atEnd) { at = 0; for (var n = 0; at < out.length && n < before; at++) if (/\d/.test(out.charAt(at))) n++; }
    try { el.setSelectionRange(at, at); } catch (x) {}
  });
})();
