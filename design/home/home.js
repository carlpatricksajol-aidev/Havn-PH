/* ECStay home, new design (draft). Data: rooms.json (the 20 sample listings). */
{
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const peso = n => '₱' + Number(n).toLocaleString('en-PH');

  /* ---------- the door opens, once a visit (the arch grows from the middle; any tap, key or scroll skips it) ---------- */
  const intro = $('#intro');
  if (intro) {
    const end = () => {
      if (!intro.isConnected) return;
      intro.classList.add('done'); setTimeout(() => intro.parentNode && intro.parentNode.removeChild(intro), 220);
      try { sessionStorage.setItem('ecs-door', '1'); } catch (e) {}
    };
    ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(t => addEventListener(t, end, { once: true, passive: true }));
    setTimeout(() => intro.classList.add('opening'), 380);
    setTimeout(end, 380 + 1100);
  }

  const SCHOOLS = [
    { id: 'addu', short: 'AdDU', name: 'Ateneo de Davao University', lat: 7.07181, lng: 125.61342 },
    { id: 'um', short: 'UM', name: 'University of Mindanao (Main)', lat: 7.06702, lng: 125.60950 },
    { id: 'um-matina', short: 'UM Matina', name: 'University of Mindanao (Matina)', lat: 7.06715, lng: 125.59493 },
    { id: 'usep', short: 'USeP', name: 'University of Southeastern Philippines', lat: 7.08577, lng: 125.61608 },
    { id: 'spc', short: 'SPC', name: 'San Pedro College', lat: 7.07799, lng: 125.61562 },
    { id: 'hcdc', short: 'HCDC', name: 'Holy Cross of Davao College', lat: 7.07752, lng: 125.61643 },
    { id: 'ddc', short: 'DDC', name: 'Davao Doctors College', lat: 7.07190, lng: 125.60340 },
    { id: 'upmin', short: 'UP Min', name: 'UP Mindanao', lat: 7.08491, lng: 125.48581 }
  ].map(s => ({ ...s, kind: 'school' }));
  const LANDMARKS = [
    { id: 'gmall', short: 'Gmall', name: 'Gaisano Mall of Davao', kind: 'mall', lat: 7.07763, lng: 125.61415 },
    { id: 'sm-lanang', short: 'SM Lanang', name: 'SM Lanang Premier', kind: 'mall', lat: 7.09897, lng: 125.63077 },
    { id: 'abreeza', short: 'Abreeza', name: 'Abreeza Mall and Business Park', kind: 'mall', lat: 7.09150, lng: 125.61200 },
    { id: 'nccc-vp', short: 'NCCC Mall VP', name: 'NCCC Mall VP (Victoria Plaza)', kind: 'mall', lat: 7.08662, lng: 125.61176 },
    { id: 'sm-ecoland', short: 'SM Ecoland', name: 'SM City Davao (Ecoland)', kind: 'mall', lat: 7.04875, lng: 125.58881 },
    { id: 'spmc', short: 'SPMC', name: 'Southern Philippines Medical Center', kind: 'hospital', lat: 7.09978, lng: 125.61948 },
    { id: 'ddh', short: 'Davao Doctors', name: 'Davao Doctors Hospital', kind: 'hospital', lat: 7.07044, lng: 125.60441 },
    { id: 'cybergate', short: 'Robinsons Cybergate', name: 'Robinsons Cybergate Davao (offices)', kind: 'work', lat: 7.09957, lng: 125.62394 },
    { id: 'damosa', short: 'Damosa IT Park', name: 'Damosa IT Park, Lanang', kind: 'work', lat: 7.10411, lng: 125.63461 }
  ];
  const AREAS = ['Poblacion', 'Bajada', 'Obrero', 'Matina', 'Ma-a', 'Mintal', 'Buhangin', 'Lanang', 'Agdao', 'Ecoland']
    .map(a => ({ id: 'area-' + a.toLowerCase(), short: a, name: a + ', Davao City', kind: 'area' }));
  const PLACES = [...SCHOOLS, ...LANDMARKS, ...AREAS];
  const KINDS = [
    { type: 'Bedspace', say: 'A bed in a shared room' },
    { type: 'Shared room', say: 'A room for two to four' },
    { type: 'Private room', say: 'A room of your own' },
    { type: 'Studio', say: 'Your own small unit' }
  ];
  const NEAR_KM = 2;

  const km = (a, b) => {
    const R = 6371, r = Math.PI / 180, dLa = (b.lat - a.lat) * r, dLo = (b.lng - a.lng) * r;
    const x = Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLo / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(x));
  };
  const walkMin = d => Math.max(1, Math.round((d * 1.3) / 4.8 * 60));
  const low = l => Math.min(...l.rooms.map(r => r.price));
  const high = l => Math.max(...l.rooms.map(r => r.price));
  const near = (l, p) => p.kind === 'area' ? l.area.toLowerCase() === p.short.toLowerCase() : km(l, p) <= NEAR_KM;

  const ICON = {
    school: '<path d="M3 9.5 12 5l9 4.5-9 4.5z"/><path d="M7 11.5V16c3 2 7 2 10 0v-4.5"/>',
    mall: '<path d="M5 8h14l-1 12H6z"/><path d="M9 8a3 3 0 0 1 6 0"/>',
    hospital: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M12 8v8M8 12h8"/>',
    work: '<rect x="4" y="7" width="16" height="12" rx="2"/><path d="M9 7V5h6v2M4 12h16"/>',
    area: '<path d="M12 21s-6-5.6-6-10a6 6 0 0 1 12 0c0 4.4-6 10-6 10z"/><circle cx="12" cy="11" r="2.2"/>',
    walk: '<circle cx="13" cy="4.5" r="1.8"/><path d="M9.5 21l2.2-6.5M15 21l-1.6-5-2.4-2.6.8-4.4M11.8 8.5 8 10.5 7 14M12.6 9l2 2.6 3 1"/>',
    female: '<circle cx="12" cy="9" r="4.5"/><path d="M12 13.5V21M9 18h6"/>',
    male: '<circle cx="10" cy="14" r="4.5"/><path d="M13.2 10.8 19 5M14.5 5H19v4.5"/>',
    mixed: '<circle cx="8.5" cy="8" r="2.6"/><circle cx="15.5" cy="8" r="2.6"/><path d="M4 19c0-3 2-5 4.5-5s4.5 2 4.5 5M11 19c0-3 2-5 4.5-5s4.5 2 4.5 5"/>',
    cr: '<path d="M5 12h14v2a5 5 0 0 1-5 5h-4a5 5 0 0 1-5-5z"/><path d="M7 12V6a2 2 0 0 1 4 0"/>'
  };
  const ic = k => '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICON[k] + '</svg>';
  const SEAL = '<svg class="seal" viewBox="0 0 24 24" aria-label="Checked by ECStay"><path d="M12 2.5l2.4 1.8 3-.2 1 2.8 2.6 1.6-.7 2.9 1.2 2.7-2.3 1.9-.3 3-2.9.6L13.4 21 12 20.2 9.6 21.7 7.9 19.4l-2.9-.6-.3-3-2.3-1.9 1.2-2.7-.7-2.9 2.6-1.6 1-2.8 3 .2z" fill="#B98B4E"/><path d="M8.5 12.2 11 14.6l4.6-5" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  /* the kinds of room, drawn in Kapi's sticker style */
  const L = '#5B3A21', B = '#B98B4E', G = '#33624F', W = '#fff', S = '#F1E3CB';
  const ART = {
    'Bedspace': `<svg viewBox="0 0 120 90"><g stroke="${L}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">
      <rect x="20" y="10" width="7" height="74" rx="3" fill="${B}"/><rect x="93" y="10" width="7" height="74" rx="3" fill="${B}"/>
      <rect x="27" y="31" width="66" height="8" rx="3" fill="${B}"/><rect x="27" y="68" width="66" height="8" rx="3" fill="${B}"/>
      <rect x="29" y="21" width="62" height="11" rx="4" fill="${W}"/><rect x="29" y="58" width="62" height="11" rx="4" fill="${W}"/>
      <rect x="31" y="15" width="16" height="9" rx="4" fill="${S}"/><rect x="31" y="52" width="16" height="9" rx="4" fill="${S}"/>
      <path d="M50 21h41v11H50z" fill="${G}"/><path d="M50 58h41v11H50z" fill="${B}"/>
      <path d="M100 30h11M100 46h11M100 62h11M111 24v54" fill="none"/></g></svg>`,
    'Shared room': `<svg viewBox="0 0 120 90"><g stroke="${L}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">
      <rect x="10" y="34" width="10" height="44" rx="3" fill="${B}"/><rect x="20" y="52" width="36" height="14" rx="4" fill="${W}"/><path d="M30 52h26v14H30z" fill="${G}"/><rect x="21" y="46" width="12" height="8" rx="3.5" fill="${S}"/><path d="M20 66v12M56 66v12"/>
      <rect x="64" y="34" width="10" height="44" rx="3" fill="${B}"/><rect x="74" y="52" width="36" height="14" rx="4" fill="${W}"/><path d="M84 52h26v14H84z" fill="${B}"/><rect x="75" y="46" width="12" height="8" rx="3.5" fill="${S}"/><path d="M74 66v12M110 66v12"/>
      <path d="M48 12h24v16H48z" fill="${W}"/><path d="M60 12v16M48 20h24" fill="none"/></g></svg>`,
    'Private room': `<svg viewBox="0 0 120 90"><g stroke="${L}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">
      <path d="M14 12h30v24H14z" fill="${W}"/><path d="M29 12v24M14 24h30" fill="none"/>
      <rect x="22" y="40" width="12" height="40" rx="3" fill="${B}"/><rect x="34" y="56" width="62" height="16" rx="5" fill="${W}"/><path d="M50 56h46v16H50z" fill="${G}"/><rect x="36" y="48" width="16" height="10" rx="4" fill="${S}"/><path d="M34 72v8M96 72v8"/>
      <path d="M104 80V58" /><path d="M104 60c-8-2-10-10-6-16 6 2 8 9 6 16zM104 64c6-3 12-1 13 4-5 3-11 2-13-4z" fill="${G}"/></g></svg>`,
    'Studio': `<svg viewBox="0 0 120 90"><g stroke="${L}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">
      <rect x="8" y="44" width="9" height="36" rx="3" fill="${B}"/><rect x="17" y="58" width="44" height="14" rx="5" fill="${W}"/><path d="M30 58h31v14H30z" fill="${B}"/><rect x="18" y="51" width="12" height="9" rx="3.5" fill="${S}"/><path d="M17 72v8M61 72v8"/>
      <rect x="70" y="50" width="42" height="30" rx="3" fill="${W}"/><path d="M70 60h42M91 60v20" fill="none"/>
      <path d="M76 50v-6h12v6" fill="${G}"/><path d="M74 44h16" /><path d="M98 50c0-6 4-9 7-9" fill="none"/>
      <path d="M78 30c0-4 3-4 3-8M84 30c0-4 3-4 3-8" fill="none" opacity=".55"/></g></svg>`
  };

  let ROOMS = [];
  const state = { place: null, budget: 0, tab: 'addu', saved: new Set() };

  /* ---------- Kapi ---------- */
  const kapiEl = $('#kapi');
  // a seasonal layer (Drake Le's Halloween sign-in: same layout, a removable skin): in December he wears a Santa hat
  kapiEl.innerHTML = Kapi2({ pose: 'loaf', hat: new Date().getMonth() === 11 ? 'santa' : '' });
  $('#kapi-renter').innerHTML = Kapi2({ pose: 'sit', hold: 'bag' });
  $('#kapi-keeper').innerHTML = Kapi2({ pose: 'sit', hold: 'keys', eyes: 'happy' });
  $('#kapi-foot').innerHTML = Kapi2({ pose: 'sleep' });
  $('#d-leaf').innerHTML = Kapi2.leaf();
  $('#d-sprig').innerHTML = Kapi2.sprig();
  const bubble = $('#bubble'), sayEl = $('#say');
  let sayT = 0;
  function say(html, ms) {
    clearTimeout(sayT);
    bubble.classList.add('out');
    sayT = setTimeout(() => { sayEl.innerHTML = html; bubble.classList.remove('out'); if (ms) sayT = setTimeout(() => bubble.classList.add('out'), ms); }, reduce ? 0 : 140);
  }
  function cheer() {
    if (reduce) return;
    kapiEl.classList.remove('hop', 'happy'); void kapiEl.offsetWidth;
    kapiEl.classList.add('hop', 'happy');
    const eye = $('.kp-eye', kapiEl);
    if (eye) { eye.style.opacity = '0'; }
    let h = $('.kp-eye-h', kapiEl);
    if (!h) { h = document.createElementNS('http://www.w3.org/2000/svg', 'path'); h.setAttribute('class', 'kp-eye-h'); h.setAttribute('d', 'M74.5 70 q5.5 -7.5 11 0'); h.setAttribute('fill', 'none'); h.setAttribute('stroke', '#2A1A0F'); h.setAttribute('stroke-width', '3.2'); h.setAttribute('stroke-linecap', 'round'); $('svg', kapiEl).appendChild(h); }
    h.style.display = '';
    setTimeout(() => { if (eye) eye.style.opacity = ''; h.style.display = 'none'; kapiEl.classList.remove('hop', 'happy'); }, 1100);
  }
  function look(x, y) { const g = $('.kp-look', kapiEl); if (g) { g.style.setProperty('--lx', x + 'px'); g.style.setProperty('--ly', y + 'px'); } }
  const LINES = ['I’m Kapi. I’ll help you find a room.', 'Tip: visit the room before you pay.', 'Tap a school below to see rooms near it.', 'Saving rooms needs no account.'];
  let lineI = 0, lastTap = 0;
  kapiEl.addEventListener('click', () => {
    if (Date.now() - lastTap < 700) return; lastTap = Date.now();
    cheer(); say(LINES[lineI++ % LINES.length], 3600);
  });

  /* ---------- the search card ---------- */
  const q = $('#q'), sugg = $('#sugg'), ghost = $('#ghost'), clearB = $('#clear');
  function matches() {
    return ROOMS.filter(l => (!state.place || near(l, state.place)) && (!state.budget || low(l) <= state.budget));
  }
  let shown = 20;
  function setCount() {
    const n = matches().length, el = $('#count');
    $('#noun').textContent = n === 1 ? 'room' : 'rooms';
    $('#go').disabled = n === 0;
    if (n === shown) return;
    if (!reduce && el.animate) {
      const up = n > shown;
      el.animate([{ transform: 'translateY(0)', opacity: 1 }, { transform: `translateY(${up ? -8 : 8}px)`, opacity: 0 }], { duration: 110, easing: 'ease-in' }).onfinish = () => {
        el.textContent = n;
        el.animate([{ transform: `translateY(${up ? 8 : -8}px)`, opacity: 0 }, { transform: 'translateY(0)', opacity: 1 }], { duration: 180, easing: 'cubic-bezier(.23,1,.32,1)' });
      };
    } else el.textContent = n;
    shown = n;
  }
  function placeCount(p) { return ROOMS.filter(l => near(l, p)).length; }
  function react() {
    const n = matches().length, p = state.place, b = state.budget;
    const where = p ? (p.kind === 'area' ? ' in ' + esc(p.short) : ' near ' + esc(p.short)) : '';
    const cap = b ? ' up to ' + peso(b) : '';
    if (n) { say('<b>' + n + ' room' + (n > 1 ? 's' : '') + '</b>' + where + cap + '!'); cheer(); }
    else say('No rooms' + where + cap + ' yet. Try a bigger budget?');
  }

  // what you could type, typed for you while the box is empty
  const EXAMPLES = ['AdDU', 'SM Lanang', 'Matina', 'USeP', 'Abreeza', 'Bajada'];
  let gi = 0, gT = 0;
  function typeGhost() {
    if (reduce) { ghost.textContent = 'AdDU, SM Lanang, Matina…'; return; }
    const word = EXAMPLES[gi++ % EXAMPLES.length]; let i = 0;
    const tick = () => {
      if (document.activeElement === q || q.value) { gT = setTimeout(tick, 600); return; }
      ghost.textContent = word.slice(0, i);
      if (i < word.length) { i++; gT = setTimeout(tick, 85); }
      else gT = setTimeout(() => untype(word.length), 1500);
    };
    const untype = j => {
      ghost.textContent = word.slice(0, j);
      if (j > 0) gT = setTimeout(() => untype(j - 1), 40); else gT = setTimeout(typeGhost, 260);
    };
    tick();
  }
  q.placeholder = ' ';

  let act = -1, list = [];
  function renderSugg() {
    const v = q.value.trim().toLowerCase();
    clearB.hidden = !q.value;
    list = (v ? PLACES.filter(p => (p.short + ' ' + p.name).toLowerCase().includes(v)) : SCHOOLS.slice(0, 5)).slice(0, 6);
    act = -1;
    if (!list.length) { sugg.hidden = true; q.setAttribute('aria-expanded', 'false'); return; }
    sugg.innerHTML = list.map((p, i) => {
      const n = placeCount(p);
      return `<li role="option" id="s${i}" data-i="${i}" aria-selected="false"><span class="s-ic">${ic(p.kind)}</span><span><b>${esc(p.short)}</b><small>${esc(p.kind === 'area' ? 'Area' : p.name)}</small></span><span class="s-n">${n ? n + (n > 1 ? ' rooms' : ' room') : 'None yet'}</span></li>`;
    }).join('');
    sugg.hidden = false; q.setAttribute('aria-expanded', 'true');
    look(-1.4, 2);
  }
  function choose(p) {
    state.place = p; q.value = p.short; sugg.hidden = true; q.setAttribute('aria-expanded', 'false'); clearB.hidden = false;
    $$('.chip', $('#quick')).forEach(c => c.classList.toggle('on', c.dataset.id === p.id));
    setCount(); react(); look(0, 0);
  }
  // the guide arrow shows once per browser: the first tap, focus or choice sends it away for good
  const doodle = $('#doodle'), done = () => { doodle.classList.add('gone'); try { localStorage.setItem('ecs-arrow', '1'); } catch (e) {} };
  try { if (localStorage.getItem('ecs-arrow')) doodle.classList.add('gone'); } catch (e) {}
  // the arrow starts under the middle of Kapi's bubble and ends at the box, whatever the screen width
  function placeDoodle() {
    const f = $('#find').getBoundingClientRect(), bb = bubble.getBoundingClientRect();
    doodle.style.left = Math.round(bb.left + bb.width * .42 - f.left - 30) + 'px';
    doodle.style.top = Math.round(bb.bottom - f.top - 4) + 'px';
  }
  placeDoodle(); addEventListener('resize', placeDoodle);
  if (document.fonts) document.fonts.ready.then(placeDoodle);
  ['focusin', 'change', 'click'].forEach(t => $('#find').addEventListener(t, done));
  $('#quick').addEventListener('click', done);
  q.addEventListener('focus', () => { look(-1.6, 1.6); renderSugg(); });
  q.addEventListener('blur', () => setTimeout(() => { sugg.hidden = true; q.setAttribute('aria-expanded', 'false'); look(0, 0); }, 150));
  q.addEventListener('input', () => {
    if (state.place && q.value !== state.place.short) { state.place = null; setCount(); $$('.chip', $('#quick')).forEach(c => c.classList.remove('on')); }
    renderSugg();
  });
  q.addEventListener('keydown', e => {
    if (sugg.hidden) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); act = (act + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length;
      $$('li', sugg).forEach((li, i) => li.setAttribute('aria-selected', i === act)); q.setAttribute('aria-activedescendant', 's' + act);
    } else if (e.key === 'Enter' && act > -1) { e.preventDefault(); choose(list[act]); }
    else if (e.key === 'Escape') { sugg.hidden = true; }
  });
  sugg.addEventListener('mousedown', e => { const li = e.target.closest('li'); if (li) { e.preventDefault(); choose(list[+li.dataset.i]); } });
  clearB.addEventListener('click', () => { q.value = ''; state.place = null; clearB.hidden = true; setCount(); $$('.chip', $('#quick')).forEach(c => c.classList.remove('on')); q.focus(); say('Where do you study or work?'); });

  /* A selection pill that stretches like an inchworm: its leading edge reaches the new choice first and the
     trailing edge catches up (Code & Chill's nav pill: lead ~0.36 s, trail ~0.55 s), so you see where it came from.
     el = the clipped shape; [left, right] = its insets in px inside its box. */
  const ins = (e, r) => `inset(0 ${e[1]}px 0 ${e[0]}px round ${r}px)`;
  function stretch(el, to, r) {
    const from = el._at || to; el._at = to;
    if (reduce || !el.animate || (from[0] === to[0] && from[1] === to[1])) { el.style.clipPath = ins(to, r); return; }
    const right = to[0] > from[0];
    const mid = right ? [from[0] + (to[0] - from[0]) * .3, to[1]] : [to[0], from[1] + (to[1] - from[1]) * .3];
    if (el._anim) el._anim.cancel();
    el.style.clipPath = ins(to, r);
    el._anim = el.animate([{ clipPath: ins(from, r) }, { clipPath: ins(mid, r), offset: .6 }, { clipPath: ins(to, r) }], { duration: 560, easing: 'cubic-bezier(.23,1,.32,1)' });
  }
  // inset of cell i of n inside a box w wide, the pill being pw wide (or the whole cell when pw is 0)
  const cell = (i, n, w, pw) => { const c = w / n, a = i * c + (pw ? (c - pw) / 2 : 0), b = pw ? a + pw : (i + 1) * c; return [a, w - b]; };

  // budget: the white pill goes to the choice
  const seg = $('#budget'), pill = $('.seg-pill i', seg);
  const segAt = i => stretch(pill, cell(i, 4, pill.parentNode.clientWidth, 0), 11);
  seg.addEventListener('change', e => {
    segAt($$('input', seg).indexOf(e.target));
    state.budget = +e.target.value; setCount(); react();
  });
  addEventListener('resize', () => { pill._at = null; segAt($$('input', seg).findIndex(x => x.checked)); tbAt($$('a', tb).findIndex(x => x.classList.contains('on'))); });

  $('#find').addEventListener('submit', e => {
    e.preventDefault();
    const n = matches().length; if (!n) return;
    cheer();
    say('Here you go! <b>' + n + '</b> to look at.', 2600);
    const p = state.place;
    if (p && p.kind === 'school') selectTab(p.id);
    setTimeout(() => $('#h-near').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }), reduce ? 0 : 380);
  });

  /* ---------- rooms near a school ---------- */
  function card(l, p, i) {
    const d = p ? km(l, p) : 0, min = walkMin(d);
    const kinds = [...new Set(l.rooms.map(r => r.type))];
    const title = kinds[0] + (kinds.length > 1 ? ' +' + (kinds.length - 1) : '') + ' in ' + l.area;
    const price = low(l) === high(l) ? peso(low(l)) : peso(low(l)) + '–' + high(l).toLocaleString('en-PH');
    const walk = p && min <= 30 ? `<span class="fact walk">${ic('walk')}${min} min to ${esc(p.short)}</span>` : p ? `<span class="fact walk">${ic('walk')}${d.toFixed(1)} km to ${esc(p.short)}</span>` : '';
    const who = { female: ['female', 'Women'], male: ['male', 'Men'], mixed: ['mixed', 'Anyone'] }[l.gender] || ['mixed', 'Anyone'];
    const cr = l.amen.includes('own-cr') ? `<span class="fact">${ic('cr')}Own CR</span>` : '';
    const saved = state.saved.has(l.id);
    return `<article class="card in" style="--i:${i}">
      <div class="ph"><img src="img/${l.photos[0]}-640.webp" alt="${esc(title)}" loading="lazy" decoding="async" width="640" height="480">
        <span class="tag">Sample</span>
        <button class="heart" type="button" data-id="${l.id}" aria-pressed="${saved}" aria-label="Save ${esc(l.name)}"><svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg></button>
        <span class="price">${price}<small> /mo</small></span></div>
      <div class="c-body"><div class="c-title">${esc(title)}${l.plan === 'verified' || l.plan === 'premium' ? SEAL : ''}</div>
        <div class="c-house">${esc(l.name)}</div>
        <div class="c-facts">${walk}<span class="fact">${ic(who[0])}${who[1]}</span>${cr}</div></div>
    </article>`;
  }
  const tabsEl = $('#tabs'), track = $('#track'), bar = $('#bar');
  function renderTabs() {
    tabsEl.innerHTML = SCHOOLS.filter(s => s.id !== 'upmin').map(s => `<button class="tab" role="tab" type="button" data-id="${s.id}" aria-selected="${s.id === state.tab}">${esc(s.short)}<span class="t-n">${placeCount(s)}</span></button>`).join('');
  }
  function renderTrack() {
    const p = SCHOOLS.find(s => s.id === state.tab);
    const list = ROOMS.slice().sort((a, b) => km(a, p) - km(b, p)).slice(0, 8);
    track.innerHTML = list.map((l, i) => card(l, p, i)).join('');
    track.scrollLeft = 0; progress();
  }
  function selectTab(id) {
    state.tab = id; $$('.tab', tabsEl).forEach(t => t.setAttribute('aria-selected', t.dataset.id === id)); renderTrack();
    const t = $(`.tab[data-id="${id}"]`, tabsEl); if (t) t.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
  }
  tabsEl.addEventListener('click', e => { const t = e.target.closest('.tab'); if (t) selectTab(t.dataset.id); });
  function progress() {
    const max = track.scrollWidth - track.clientWidth, f = track.clientWidth / track.scrollWidth;
    bar.style.width = Math.max(12, f * 100) + '%';
    bar.style.transform = `translateX(${max > 0 ? (track.scrollLeft / max) * ((1 - f) / f) * 100 : 0}%)`;
  }
  track.addEventListener('scroll', progress, { passive: true });
  document.addEventListener('click', e => {
    const h = e.target.closest('.heart'); if (!h) return;
    const on = h.getAttribute('aria-pressed') !== 'true';
    h.setAttribute('aria-pressed', on); on ? state.saved.add(h.dataset.id) : state.saved.delete(h.dataset.id);
    if (on && !reduce) { h.classList.remove('pop'); void h.offsetWidth; h.classList.add('pop'); }
  });

  /* ---------- featured: the doorway ---------- */
  let FEAT = [], fi = 0;
  const near1 = l => [...SCHOOLS, ...LANDMARKS].map(p => ({ p, d: km(l, p) })).sort((a, b) => a.d - b.d)[0];
  function doorFacts(l) {
    const n = near1(l), min = walkMin(n.d);
    const who = { female: ['female', 'Women'], male: ['male', 'Men'], mixed: ['mixed', 'Anyone'] }[l.gender] || ['mixed', 'Anyone'];
    return `<span class="fact walk">${ic('walk')}${min <= 30 ? min + ' min to ' + esc(n.p.short) : n.d.toFixed(1) + ' km to ' + esc(n.p.short)}</span><span class="fact">${ic(who[0])}${who[1]}</span>` + (l.amen.includes('own-cr') ? `<span class="fact">${ic('cr')}Own CR</span>` : '');
  }
  function showPhoto(l, k, first) {
    const ph = $('#door-ph'), img = new Image(), old = $$('img', ph);
    img.src = `img/${l.photos[k]}-640.webp`; img.alt = ''; img.decoding = 'async';
    if (!first && !reduce) img.className = 'enter';
    img.onload = () => { ph.appendChild(img); setTimeout(() => old.forEach(o => o.parentNode && o.parentNode.removeChild(o)), 560); };
    $$('#door-thumbs button').forEach((b, i) => b.setAttribute('aria-pressed', i === k));
  }
  function door(i, first) {
    fi = i; const l = FEAT[i], d = $('#door');
    const kinds = [...new Set(l.rooms.map(r => r.type))];
    const fill = () => {
      $('#door-title').textContent = kinds.join(' or ') + ' in ' + l.area;
      $('#door-house').textContent = l.name + ' · Keeper ' + l.keeper;
      $('#door-facts').innerHTML = doorFacts(l);
      $('#door-price').innerHTML = peso(low(l)) + '<small>a month</small>';
      $("#door-thumbs").innerHTML = l.photos.slice(0, 3).map((p, k) => `<button type="button" aria-label="Photo ${k + 1}" aria-pressed="${k === 0}" data-k="${k}"><img src="img/${p}-640.webp" alt=""></button>`).join('');
      d.classList.remove('swap');
    };
    $$('#rail button').forEach((b, k) => b.setAttribute('aria-selected', k === i));
    showPhoto(l, 0, first);
    if (first || reduce) fill(); else { d.classList.add('swap'); setTimeout(fill, 200); }
  }
  function renderFeat() {
    FEAT = ROOMS.filter(l => l.plan === 'premium' || l.plan === 'verified').sort((a, b) => (b.plan === 'premium') - (a.plan === 'premium'));
    $('#rail').innerHTML = FEAT.map((l, i) => `<button type="button" role="tab" aria-selected="${i === 0}" data-i="${i}"><img src="img/${l.photos[0]}-640.webp" alt=""><span><b>${esc(l.name)}</b><span>${peso(low(l))} a month</span></span></button>`).join('');
    $('#rail').addEventListener('click', e => { const b = e.target.closest('button'); if (b && +b.dataset.i !== fi) door(+b.dataset.i); });
    $('#door-thumbs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) showPhoto(FEAT[fi], +b.dataset.k); });
    door(0, true);
  }

  /* ---------- kinds, quick places, all places ---------- */
  function renderKinds() {
    $('#kinds').innerHTML = KINDS.map(k => {
      const rs = ROOMS.flatMap(l => l.rooms).filter(r => r.type === k.type), n = ROOMS.filter(l => l.rooms.some(r => r.type === k.type)).length;
      const lo = Math.min(...rs.map(r => r.price)), hi = Math.max(...rs.map(r => r.price));
      return `<a class="kind" href="#"><span class="k-art" aria-hidden="true">${ART[k.type]}</span><b>${k.type}</b><span class="k-price">${lo === hi ? peso(lo) : peso(lo) + '–' + hi.toLocaleString('en-PH')}</span><span class="k-n">${k.say} · ${n} place${n > 1 ? 's' : ''}</span></a>`;
    }).join('');
  }
  function renderQuick() {
    const pick = ['addu', 'um', 'usep', 'spc', 'ddc', 'sm-lanang', 'abreeza', 'area-matina', 'area-poblacion'];
    $('#quick').innerHTML = pick.map(id => PLACES.find(p => p.id === id)).map(p => `<button class="chip" type="button" data-id="${p.id}"><span class="c-ic">${ic(p.kind)}</span>${esc(p.short)}<span class="c-n">${placeCount(p)}</span></button>`).join('');
    $('#quick').addEventListener('click', e => { const c = e.target.closest('.chip'); if (c) choose(PLACES.find(p => p.id === c.dataset.id)); });
  }
  function renderPlaces() {
    const group = (h, arr) => `<div class="pl-group"><h3>${h}</h3><div class="pl-list">${arr.map(p => `<a href="#">${esc(p.short)}<span>${placeCount(p)}</span></a>`).join('')}</div></div>`;
    $('#places').innerHTML = group('Schools', SCHOOLS) + group('Malls, hospitals and work', LANDMARKS) + group('Areas', AREAS.filter(a => placeCount(a)));
  }

  /* ---------- header ---------- */
  const top = $('#top');
  addEventListener('scroll', () => top.classList.toggle('scrolled', scrollY > 8), { passive: true });
  new IntersectionObserver(([en]) => top.classList.toggle('show-mini', !en.isIntersecting && en.boundingClientRect.top < 0), { threshold: 0 }).observe($('#find'));
  $$('[data-jump]').forEach(b => b.addEventListener('click', e => {
    e.preventDefault();
    $('#find').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
    setTimeout(() => q.focus({ preventScroll: true }), reduce ? 0 : 450);
  }));

  // phone tab bar: the green bubble stretches to the tab you tap (in the real site each tab is a page)
  const tb = $('.tabbar'), tbp = $('.tb-pill i', tb);
  function tbAt(i) { tbp._at = tbp._at || null; stretch(tbp, cell(i, 4, tbp.parentNode.clientWidth, 58), 17); }
  tb.addEventListener('click', e => {
    const a = e.target.closest('a'); if (!a) return; e.preventDefault();
    const i = $$('a', tb).indexOf(a);
    $$('a', tb).forEach(x => { x.classList.toggle('on', x === a); x.removeAttribute('aria-current'); });
    a.setAttribute('aria-current', 'page');
    tbAt(i);
  });
  segAt(0); tbAt(0);

  fetch('rooms.json').then(r => r.json()).then(d => {
    ROOMS = d;
    shown = ROOMS.length; $('#count').textContent = shown;
    renderFeat(); renderTabs(); renderTrack(); renderKinds(); renderQuick(); renderPlaces();
    typeGhost();
  });
}
