/* ECStay renter home */
(function () {
  var HV = (window.HomeView = {});
  var esc = function (s) { return H.esc(s); };
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  var RM = window.matchMedia('(prefers-reduced-motion: reduce)');

  // The header shell still asks for room-type tabs; the home page has none.
  HV.tabs = function () { return ''; };
  // The home page draws and binds its own search card (app.js skips its own search binding).
  HV.ownSearch = true;

  var BUDGETS = [0, 3500, 5000, 8000];
  var st = { place: '', label: '', max: 0, tab: '', type:'', query:'', featured:'' };
  var api = null;

  function placeList() {
    var out = [];
    HAVN_SCHOOLS.forEach(function (p) { out.push({ id: 'school:' + p.id, short: p.short, name: p.name, kind: 'school' }); });
    (window.HAVN_LANDMARKS || []).forEach(function (p) { out.push({ id: 'school:' + p.id, short: p.short, name: p.name, kind: p.kind }); });
    (window.HAVN_AREAS || []).forEach(function (a) { out.push({ id: 'area:' + a, short: a, name: t('Area in Davao City'), kind: 'area' }); });
    return out;
  }
  function want(extra) { var s = {}; if (st.type) s.types = [st.type]; if (st.query) s.q = st.query; if (st.place) s.place = st.place; if (st.max) s.max = st.max; return Object.assign(s, extra || {}); }
  var KIND_ICON = { school: 'graduation-cap', mall: 'shopping-bag-open', hospital: 'hospital', work: 'briefcase', area: 'map-pin' };

  /* ---------------- 1. The hero ---------------- */
  function railControls(extra){
    function arrow(label,path){
      return '<button type="button" aria-label="'+esc(t(label))+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg></button>';
    }
    return '<div class="rent-nav'+extra+'" hidden>'+arrow('Previous room','M15 5l-7 7 7 7')+
      arrow('Next room','M9 5l7 7-7 7')+'</div>';
  }
  function updateRail(track,nav,buttons){
    var max=track.scrollWidth-track.clientWidth;
    nav.hidden=max<2;
    if(nav.hidden || track.children.length<2)return;
    buttons[0].disabled=track.scrollLeft<2;
    buttons[1].disabled=track.scrollLeft>=max-2;

  }

  function heroHtml() {
    var n = api.count(want());
    return '<section class="atlas" aria-labelledby="hm-t"><header class="atlas-top"><h1 id="hm-t">'+esc(t('Rooms for rent in Davao City'))+'</h1><img src="/assets/kapi/keys.webp" alt="Kapi"></header>'+
      '<form id="search" class="atlas-search" role="search" autocomplete="off">'+
      '<div class="atlas-place"><label for="q">'+esc(t('Where'))+'</label>'+
          '<div class="h3-field">' + H.icon('search') +
            '<input id="q" name="q" type="text" inputmode="search" enterkeyhint="search" spellcheck="false" autocapitalize="off" placeholder=" " role="combobox" aria-autocomplete="list" aria-controls="h3-sugg" aria-expanded="false" aria-label="' + esc(t('A school, mall or area')) + '">' +
            '<span class="h3-ghost" id="h3-ghost" aria-hidden="true"></span>' +
            '<button type="button" class="h3-clear" id="h3-clear" aria-label="' + esc(t('Clear')) + '" hidden>' + H.icon('x') + '</button>' +
          '</div>' +
          '<ul class="h3-sugg" id="h3-sugg" role="listbox" hidden></ul>' +
          '</div><label>'+esc(t('Room type'))+'<select name="kind">'+
          [''].concat(HAVN_ROOM_TYPES).map(function(k){return '<option value="'+esc(k)+'">'+esc(t(k||'Any'))+'</option>';}).join('')+
          '</select></label><label>'+esc(t('Budget a month'))+'<select name="budget">'+
          BUDGETS.map(function(n){return '<option value="'+n+'">'+(n?H.peso(n):esc(t('Any')))+'</option>';}).join('')+
          '</select></label>'+
          '<button class="h3-go" type="submit" id="h3-go"><span class="h3-yes">' + esc(t('Show')) + ' <b id="h3-count">' + n + '</b> <span id="h3-noun">' + esc(n === 1 ? t('room') : t('rooms')) + '</span></span><span class="h3-none">' + esc(t('No rooms match yet')) + '</span>' + H.icon('arrow-right') + '</button>' +
        '</form></section>';
  }

  function featList() {
    var base = api.list(st.type ? { types: [st.type] } : {});
    return base.filter(function (l) { return l.photos && l.photos.length>1 && l.status !== 'full' && (l.plan === 'premium' || l.plan === 'verified'); });
  }
  var gridMode=false;
  function nearHtml() {
    var total=api.count({});
    return '<section class="h3-sec h3-near" aria-labelledby="hm-near">'+
      '<div class="catalog-head"><h2 id="hm-near">'+esc(t('Rooms in Davao City'))+' <span>'+total+'</span></h2>'+
      '<div class="catalog-modes"><button data-grid="0">'+esc(t('By place'))+'</button><button data-grid="1">'+esc(t('All rooms'))+'</button></div></div>'+
      api.sampleNote+'<div id="room-catalog"></div></section>';
  }
  function placeRows(){
    var all=api.list({}), assigned=new Set();
    var groups=['school','mall','work','hospital'].map(function(kind){
      return HAVN_SCHOOLS.concat(window.HAVN_LANDMARKS||[]).filter(function(p){return (p.kind||'school')===kind;});
    });
    var rows=[];
    while(groups.some(function(g){return g.length;})){
      groups.forEach(function(g){
        var p=g.shift(); if(!p)return;
        var filters={place:'school:'+p.id};
        var list=api.list(filters).sort(function(a,b){return H.walkInfo(a,p).mins-H.walkInfo(b,p).mins;});
        if(list.length)rows.push({p:p,list:list,filters:filters,primary:[]});
      });
    }
    // Give every listing one home in the feed, then fill short rows with nearby alternatives.
    all.forEach(function(l){
      var nearest, distance=Infinity;
      rows.forEach(function(row){
        if(row.list.indexOf(l)<0)return;
        var d=H.walkInfo(l,row.p).mins;
        if(d<distance){nearest=row;distance=d;}
      });
      if(nearest){nearest.primary.push(l);assigned.add(l.id);}
    });
    var rest=all.filter(function(l){return !assigned.has(l.id);});
    if(rest.length)rows.push({list:rest,primary:rest,filters:{}});
    return rows.map(function(row){
      var p=row.p;
      var list=row.list.filter(function(l){return row.primary.includes(l);});
      var extra=row.list.filter(function(l){return !row.primary.includes(l);});
      list=list.concat(extra.slice(0,Math.max(0,6-list.length)));
      var title=p?t('Rooms near {place}',{place:p.short}):t('More rooms');
      return '<section class="place-row"><div class="h3-head"><h3>'+esc(title)+'</h3>'+
        '<a class="h3-all" href="'+api.url(row.filters)+'" data-link>'+esc(t('See all'))+' ('+row.list.length+') &rarr;</a>'+
        railControls(' near-nav')+'</div>'+
        '<div class="h3-track">'+list.map(function(l){return '<div class="h3-cardw">'+api.card(l,false,{school:p&&p.id,single:true})+'</div>';}).join('')+'</div></section>';
    }).join('');
  }

  /* ---------------- 4-8. The rest ---------------- */
  function whoHtml() {
    return '<div class="atlas-host"><a data-link href="/list">'+esc(t('I have rooms to rent'))+' &rarr;</a></div>';
  }
  function safeHtml() {
    function item(title,body){
      return '<li><strong>'+esc(t(title))+'</strong><p>'+esc(t(body))+'</p></li>';
    }
    return '<section class="safe-guide" aria-labelledby="hm-safe"><div class="safe-in">'+
      '<div class="safe-title"><img loading="lazy" src="/assets/kapi/map.webp" alt="Kapi">'+
      '<div><h2 id="hm-safe">'+esc(t('Rent safely'))+'</h2><a href="/help#stay-safe" data-link>'+esc(t('More ways to stay safe'))+' &rarr;</a></div></div><ol>'+
      item('Visit before you pay', "See the room and meet the Keeper first. Never pay a reservation fee to someone you haven't met.")+
      item('Ask for a receipt','For the deposit and the advance, every time.')+
      item('Report anything off','Every room page has a report link. We check each one.')+'</ol></div></section>';
  }
  function emptyHtml() {
    var all = api.list({});
    if (!all.length && window.ECS && !ECS.listingsLoaded) return '<div class="h3-sec">' + H.loadingRows(3) + '</div>';
    if (!all.length && window.ECS && ECS.listingsFailed) return '<div class="h3-sec">' + H.loadFailed() + '</div>';
    if (!all.length) return '<section class="h3-sec h3-first"><h2>' + esc(t('The first boarding houses are being added')) + '</h2><p>' + esc(t('We review every listing before it goes live. Have a place to rent out? You can list it now.')) + '</p><a class="h3-dgo" href="/list" data-link>' + esc(t('Become a Keeper')) + '</a></section>';
    return '';
  }

  HV.leave = function(host){
    var track=$('#room-catalog',host);
    if(track && track.sizing)track.sizing.disconnect();
    var stage = $('.fbud',host);
    if(stage && stage.stop) stage.stop();
  };
  HV.render = function (host, a) {
    HV.leave(host);
    api = a;
    var empty = emptyHtml();
    host.innerHTML = '<div class="hm3">' + heroHtml() + (empty ? '' : budgetHtml()) + (empty || nearHtml()) + safeHtml() + whoHtml() + '</div>' + api.foot;
    bindHero(host);

    reveal(host);
    bindNear(host);
  };

  /* ---------------- Behaviour ---------------- */
  // Each part below the first screen rises in as it scrolls into view, one after another (Carl, 16 Dec 2026, after
  // assistantly.com: "their smooth scrolling on each section is actually good"). Scene.reveal does the watching.
  function reveal(host) {
    if (!(window.Scene && Scene.reveal)) return;
    $$('.h3-feat .h3-head, .h3-feat .fcd-nav, .h3-why-in > *, .h3-kinds .h3-head, .h3-kgrid > *, .h3-who .h3-head, .h3-wgrid > *, .h3-safe .h3-head, .h3-safe ol > li, .h3-places .h3-head, .h3-pg, .h3-first > *', host)
      .forEach(function (el) { el.setAttribute('data-rv', ''); });
    Scene.reveal(host);
  }
  function bindHero(host) {
    var form = $('#search', host); if (!form) return;
    var q = $('#q', form), sugg = $('#h3-sugg', form), ghost = $('#h3-ghost', form), clear = $('#h3-clear', form);
    var shown=api.count(want()),places=placeList(),act=-1,list=[];
    q.value=st.label||st.query;
    clear.hidden=!q.value;
    var type=form.elements.kind, budget=form.elements.budget;
    type.value=st.type;
    budget.value=st.max;
    var updateStage=bindBudget(host);
    var setCount = function () {
      st.query = st.place ? '' : q.value.trim();
      var exact = places.find(function(p){ return st.query && p.short.toLowerCase()===st.query.toLowerCase(); });
      if(exact){st.place=exact.id;st.label=q.value;st.query='';}
      updateStage();
      var n = api.count(want()), el = $('#h3-count', form), go = $('#h3-go', form);
      $('#h3-noun', form).textContent = n === 1 ? t('room') : t('rooms');
      go.disabled = n === 0;
      if (n === shown) return;
      if (!RM.matches && el.animate) {
        var up = n > shown;
        el.animate([{ transform: 'translateY(0)', opacity: 1 }, { transform: 'translateY(' + (up ? -8 : 8) + 'px)', opacity: 0 }], { duration: 110, easing: 'ease-in' }).onfinish = function () {
          el.textContent = n; el.animate([{ transform: 'translateY(' + (up ? 8 : -8) + 'px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 180, easing: 'cubic-bezier(.23,1,.32,1)' });
        };
      } else el.textContent = n;
      shown = n;
    };
    setCount();
    type.onchange=budget.onchange=function(){
      st.type=type.value;
      st.max=Number(budget.value);
      setCount();
    };
    ghost.textContent=t('A school, mall or area');
    var paintSugg = function () {
      var v = q.value.trim().toLowerCase();
      clear.hidden = !q.value;
      list = (v ? places.filter(function (p) { return (p.short + ' ' + p.name).toLowerCase().indexOf(v) !== -1; }) : places.filter(function (p) { return p.kind === 'school'; }).slice(0, 5)).slice(0, 6);
      act = -1;
      if (!list.length) { sugg.hidden = true; q.setAttribute('aria-expanded', 'false'); return; }
      sugg.innerHTML = list.map(function (p, i) {
        var n = api.count({ place: p.id });
        return '<li role="option" id="h3s' + i + '" data-i="' + i + '" aria-selected="false"><span class="h3-sic2">' + H.duo(KIND_ICON[p.kind] || 'map-pin') + '</span><span><b>' + esc(p.short) + '</b><small>' + esc(p.name) + '</small></span><span class="h3-sn">' + esc(n ? t(n === 1 ? '{n} room' : '{n} rooms', { n: n }) : t('None yet')) + '</span></li>';
      }).join('');
      sugg.hidden = false; q.setAttribute('aria-expanded', 'true');
    };
    var choose = function (p) {
      st.place = p.id; st.label = p.short; q.value = p.short; sugg.hidden = true; q.setAttribute('aria-expanded', 'false'); clear.hidden = false;
      $$('.h3-chip', host).forEach(function (c) { c.classList.toggle('on', c.getAttribute('data-place') === p.id); });
      setCount();
    };
    q.addEventListener('focus', function () {  paintSugg(); });
    q.addEventListener('blur', function () { setTimeout(function () { sugg.hidden = true; q.setAttribute('aria-expanded', 'false');  }, 150); });
    q.addEventListener('input', function () {
      if (st.place && q.value !== st.label) { st.place = ''; st.label = ''; $$('.h3-chip', host).forEach(function (c) { c.classList.remove('on'); }); }
      setCount(); paintSugg();
    });
    q.addEventListener('keydown', function (e) {
      if (sugg.hidden) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault(); act = (act + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length;
        $$('li', sugg).forEach(function (li, i) { li.setAttribute('aria-selected', i === act); }); q.setAttribute('aria-activedescendant', 'h3s' + act);
      } else if (e.key === 'Enter' && act > -1) { e.preventDefault(); choose(list[act]); }
      else if (e.key === 'Escape') {sugg.hidden = true;q.setAttribute('aria-expanded','false');q.removeAttribute('aria-activedescendant');}
    });
    sugg.addEventListener('click',function(e){ var li=e.target.closest('li');if(li)choose(list[+li.dataset.i]); });
    sugg.addEventListener('mousedown', function (e) { var li = e.target.closest('li'); if (li) { e.preventDefault(); choose(list[+li.getAttribute('data-i')]); } });
    clear.onclick=function(){st.place=st.label=q.value='';clear.hidden=true;setCount();q.focus();};
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!api.count(want())) return;
      var s = want(); if (!st.place && q.value.trim()) s.q = q.value.trim();

      setTimeout(function () { App.go(api.url(s)); }, 0);
    });
  }
  /* ---------------- 2. What does your budget get you? ----------------
   * Carl, 21 Dec 2026: the three big "Featured tours" cards read as an ad ("I'll just scroll down"), and with 20 paid
   * rooms a row cannot hold them. Now the renter sets a budget (and a place if they want) and the paid rooms that fit
   * answer: one big with its photos playing, up to five more under it, the rest behind "See all". Order: with a place,
   * nearest on foot (WALK minutes at most); without one, rooms priced at 60% of the budget or more go first, premium
   * before verified, and each group starts one room further on every visit so every Keeper gets the big spot in turn.
   * The room types light up as the budget reaches them (this replaces "Compare room types"). */
  var WALK = 30, SLOTS = 6;
  function allPlaces() { return HAVN_SCHOOLS.concat(window.HAVN_LANDMARKS || []); }
  function mins(l, p) { return H.walkInfo(l, p).mins; }
  function budgetHtml() {
    if (!featList().length && !st.type) return '';
    var prices = [], starts = [];
    HAVN_ROOM_TYPES.forEach(function (k) {
      var own = [];
      api.list({ types: [k] }).forEach(function (l) {
        var options = (l.rooms || []).filter(function (r) { return r.type === k && r.price; });
        (options.length ? options : [l]).forEach(function (r) { own.push(Number(r.price)); });
      });
      if (own.length) { starts.push({ k: k, from: Math.min.apply(null, own) }); prices = prices.concat(own); }
    });
    if (!prices.length) return '';
    starts.sort(function (a, b) { return a.from - b.from; });
    var lo = Math.floor(Math.min.apply(null, prices) / 100) * 100, hi = Math.ceil(Math.max.apply(null, prices) / 100) * 100;
    var paid = featList(), start = Math.min(hi, Math.max(lo, st.max || 6000));
    var chips = allPlaces().filter(function (p) { return paid.some(function (l) { return mins(l, p) <= WALK; }); });
    return '<section class="fbud" aria-labelledby="fbud-t"><div class="fbud-ask">' +
      '<h2 id="fbud-t">' + esc(t('What does your budget get you?')) + '</h2>' +
      '<p class="fbud-money"><output id="fbud-num" for="fbud-range"></output> <span>' + esc(t('a month')) + '</span></p>' +
      '<div class="fbud-dial"><img class="fbud-kapi" src="/assets/kapi/sit.webp" alt=""><div class="fbud-track"><i></i></div>' +
      '<input id="fbud-range" type="range" min="' + lo + '" max="' + hi + '" step="100" value="' + start + '" aria-label="' + esc(t('Your budget a month')) + '">' +
      '<ol class="fbud-types">' + starts.map(function (s) { return '<li data-from="' + s.from + '"><b>' + esc(t(s.k)) + '</b><span></span></li>'; }).join('') + '</ol></div>' +
      (chips.length ? '<p class="fbud-nearl" id="fbud-nearl">' + esc(t('Near')) + '</p><div class="fbud-near" role="group" aria-labelledby="fbud-nearl">' +
        '<button type="button" data-id="" aria-pressed="true">' + esc(t('Anywhere')) + '</button>' +
        chips.map(function (p) { return '<button type="button" data-id="' + esc(p.id) + '" aria-pressed="false">' + esc(p.short) + '</button>'; }).join('') + '</div>' : '') +
      '<p class="fbud-count"><span></span> <a data-link href="/rooms">' + esc(t('Show them all')) + '</a></p></div>' +
      '<div class="fbud-answer"></div></section>';
  }
  function bindBudget(host) {
    var sec = $('.fbud', host);
    if (!sec) return function () {};
    var range = $('#fbud-range', sec), dial = $('.fbud-dial', sec), num = $('#fbud-num', sec), answer = $('.fbud-answer', sec), near = $('.fbud-near', sec);
    var lo = +range.min, hi = +range.max, place = null, pick = null, shown = null, play = null, seen = new Set(), wait = null, inView = false;
    var lastMax = st.max, lastPlace = st.place, lastType = st.type;
    // Fair turns: the order starts one room further on with every visit (once per browser session).
    var turn = 0;
    try {
      turn = +(localStorage.getItem('ecs-feat-turn') || 0);
      if (!sessionStorage.getItem('ecs-feat-turn')) { sessionStorage.setItem('ecs-feat-turn', '1'); localStorage.setItem('ecs-feat-turn', String(++turn)); }
    } catch (e) {}
    function turns(list) {
      function rot(a) { var k = a.length ? turn % a.length : 0; return a.slice(k).concat(a.slice(0, k)); }
      return rot(list.filter(function (l) { return l.plan === 'premium'; })).concat(rot(list.filter(function (l) { return l.plan !== 'premium'; })));
    }
    function fitting(v, p) {
      var list = featList().filter(function (l) { return l.price <= v && (!p || mins(l, p) <= WALK); });
      if (p) return list.sort(function (a, b) { return mins(a, p) - mins(b, p); });
      return turns(list.filter(function (l) { return l.price >= v * .6; })).concat(turns(list.filter(function (l) { return l.price < v * .6; })));
    }
    function signal(kind, id) { host.dispatchEvent(new CustomEvent('ecstay:featured', { bubbles: true, detail: { kind: kind, id: id } })); }
    // An impression counts when the big room has been on screen for a second.
    function impress() {
      clearTimeout(wait);
      if (!shown || !inView || seen.has(shown.id)) return;
      var id = shown.id;
      wait = setTimeout(function () { if (shown && shown.id === id && inView && !document.hidden && sec.isConnected) { seen.add(id); signal('impression', id); } }, 1000);
    }
    var watch = new IntersectionObserver(function (es) { inView = es[0].intersectionRatio >= .5; if (inView) impress(); else clearTimeout(wait); }, { threshold: .5 });
    watch.observe(answer);
    sec.stop = function () { clearInterval(play); clearTimeout(wait); watch.disconnect(); };
    function filters(v) { var f = { max: v }; if (place) f.place = 'school:' + place.id; if (st.type) f.types = [st.type]; return f; }
    function show(l) {
      clearInterval(play);
      var shots = l.photos.slice(0, 4), k = 0;
      answer.innerHTML = '<div class="fbud-room' + (shown ? ' in' : '') + '" data-room="' + esc(l.id) + '">' +
        shots.map(function (id, j) { return '<img' + (j ? ' loading="lazy"' : '') + ' src="' + esc(H.photo(id, 1200)) + '" alt=""' + (j ? '' : ' class="on"') + '>'; }).join('') +
        '<div class="fbud-bars" aria-hidden="true">' + shots.map(function () { return '<i></i>'; }).join('') + '</div>' +
        '<span class="fbud-tag">' + esc([t('Sponsored'), l.sample ? t('Sample') : ''].filter(Boolean).join(' · ')) + '</span>' +
        '<div class="fbud-say"><p class="fbud-where"></p><h3>' + esc(App.cardTitle(l)) + '</h3>' +
        '<span class="fbud-price">' + esc(H.priceText(l)) + ' ' + esc(t('a month')) + '</span><span class="fbud-left"></span>' +
        '<ul class="fbud-facts">' + [(l.gender === 'female' || l.gender === 'male') && H.genderLabel(l.gender), t(l.bath === 'own' ? 'Own CR' : 'Shared CR'),
          (l.amenities || []).indexOf('wifi') > -1 && t('Wi-Fi'), (l.amenities || []).indexOf('aircon') > -1 && t('Aircon')].filter(Boolean).slice(0, 3)
          .map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' +
        '<div class="fbud-go"><button type="button" class="fbud-pill cream" data-tour="' + esc(l.id) + '">&#9654; ' + esc(t('Photo tour')) + '</button>' +
        '<a class="fbud-pill ghost" data-link href="/room/' + esc(l.id) + '">' + esc(t('See this room')) + '</a></div></div></div>' +
        '<p class="fbud-fit"></p><div class="fbud-more"></div><div hidden class="fbud-queue"></div>';
      var imgs = $$('.fbud-room > img', answer), bars = $$('.fbud-bars i', answer);
      function step(n) {
        k = n % imgs.length;
        imgs.forEach(function (im, j) { im.classList.toggle('on', j === k); });
        bars.forEach(function (b, j) { b.className = j < k ? 'done' : j === k ? (RM.matches ? 'done' : 'now') : ''; });
      }
      step(0);
      if (!RM.matches && imgs.length > 1) play = setInterval(function () { if (!document.hidden && inView) step(k + 1); }, 2800);
      shown = l; impress();
    }
    function draw() {
      var v = +range.value;
      dial.style.setProperty('--p', hi > lo ? (v - lo) / (hi - lo) : 0);
      num.textContent = H.peso(v); range.setAttribute('aria-valuetext', H.peso(v));
      $$('.fbud-types li', sec).forEach(function (li) {
        var from = +li.dataset.from, on = v >= from;
        li.classList.toggle('on', on);
        $('span', li).textContent = on ? t('from {price}', { price: H.peso(from) }) : t('{price} more', { price: H.peso(from - v) });
      });
      var n = api.count({ max: v }), all = api.url(filters(v));
      $('.fbud-count span', sec).textContent = t(n === 1 ? '{n} room in Davao City fits.' : '{n} rooms in Davao City fit.', { n: n });
      $('.fbud-count a', sec).href = api.url({ max: v });
      // A place with no paid room inside this budget is greyed, so no tap ends in nothing.
      if (near) $$('button', near).forEach(function (b) {
        if (!b.dataset.id) return;
        var p = H.school(b.dataset.id);
        b.disabled = p !== place && !fitting(v, p).length;
      });
      var fits = fitting(v, place), total = featList().length;
      if (pick && fits.indexOf(pick) < 0) pick = null;
      var main = pick || fits[0];
      if (!main) {
        clearInterval(play); clearTimeout(wait); shown = null;
        var first = featList().sort(function (a, b) { return a.price - b.price; })[0];
        answer.innerHTML = '<div class="fbud-none"><img src="/assets/kapi/eyes.webp" alt=""><b>' +
          esc(place ? t('No featured room this close to {place} yet', { place: place.short }) : t('No featured room this low yet')) + '</b><p>' +
          esc(place || !first ? t('Not within {n} minutes on foot at {price}.', { n: WALK, price: H.peso(v) }) : t('The first one starts at {price}.', { price: H.peso(first.price) })) + ' ' +
          (api.count(filters(v)) ? esc(t('Other rooms fit.')) + '</p><a class="fbud-pill cream" data-link href="' + esc(all) + '">' + esc(t('Show the rooms that fit')) + '</a>' : '</p>') + '</div>';
        return;
      }
      if (main !== shown) show(main);
      $('.fbud-where', answer).textContent = place ? t('{n} min on foot to {place}', { n: Math.round(mins(main, place)), place: place.short }) : H.nearText(main, null, true);
      var left = v - main.price;
      $('.fbud-left', answer).textContent = left > 0 ? t('{price} left over', { price: H.peso(left) }) : t('Right on budget');
      var row = fits.slice(0, SLOTS); if (row.indexOf(main) < 0) row[SLOTS - 1] = main;
      $('.fbud-fit', answer).innerHTML = '<span>' + esc(place ? t('{n} of {total} featured rooms fit near {place}', { n: fits.length, total: total, place: place.short }) : t('{n} of {total} featured rooms fit', { n: fits.length, total: total })) + '</span>' +
        (fits.length > row.length ? '<a data-link href="' + esc(all) + '">' + esc(t('See all {n}', { n: fits.length })) + '</a>' : '');
      $('.fbud-more', answer).innerHTML = fits.length > 1 ? row.map(function (l) {
        return '<button type="button" aria-pressed="' + (l === main) + '" data-pick="' + esc(l.id) + '"><img loading="lazy" src="' + esc(H.photo(l.photos[0], 640)) + '" alt=""><span><b>' + esc(H.peso(l.price)) + '</b>' + esc(App.cardTitle(l)) +
          (place ? '<small>' + esc(t('{n} min on foot', { n: Math.round(mins(l, place)) })) + '</small>' : '') + '</span></button>';
      }).join('') : '';
      // The photo tour's "Next tour" walks the other rooms that fit.
      $('.fbud-queue', answer).innerHTML = fits.filter(function (l) { return l !== main; }).map(function (l) { return '<i data-tour="' + esc(l.id) + '"></i>'; }).join('');
    }
    function setPlace(id) {
      place = id ? H.school(id) : null; pick = null;
      if (near) $$('button', near).forEach(function (c) { c.setAttribute('aria-pressed', String(c.dataset.id === (place ? place.id : ''))); });
    }
    answer.addEventListener('click', function (e) {
      var b = e.target.closest('[data-pick]');
      if (b) { pick = featList().filter(function (l) { return l.id === b.dataset.pick; })[0] || null; draw(); return; }
      if (e.target.closest('a[href^="/room/"]') && shown) signal('click', shown.id);
    });
    if (near) near.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b || b.disabled) return;
      setPlace(b.dataset.id); draw();
    });
    range.addEventListener('input', function () { pick = null; draw(); });
    ['pointerdown', 'touchstart'].forEach(function (ev) { range.addEventListener(ev, function () { dial.classList.add('drag'); }, { passive: true }); });
    ['pointerup', 'pointercancel', 'touchend', 'blur'].forEach(function (ev) { range.addEventListener(ev, function () { dial.classList.remove('drag'); }); });
    draw();
    // The search card on top leads: a budget, place or room type chosen there carries down here.
    return function () {
      if (st.max !== lastMax) { lastMax = st.max; if (st.max) { range.value = Math.min(hi, Math.max(lo, st.max)); pick = null; } }
      if (st.place !== lastPlace) {
        lastPlace = st.place;
        var id = st.place.indexOf('school:') === 0 ? st.place.slice(7) : '';
        if (!id || (near && $('button[data-id="' + id + '"]', near))) setPlace(id);
      }
      if (st.type !== lastType) { lastType = st.type; pick = null; }
      draw();
    };
  }

  function bindNear(host){
    var catalog=$('#room-catalog',host);
    if(!catalog)return;
    var modes=$$('.catalog-modes button',host);
    catalog.sizing=new ResizeObserver(function(entries){
      entries.forEach(function(entry){entry.target.updateArrows();});
    });
    function renderCatalog(){
      catalog.sizing.disconnect();
      modes.forEach(function(btn){btn.setAttribute('aria-pressed',String(Boolean(+btn.dataset.grid)===gridMode));});
      catalog.classList.toggle('catalog-grid',gridMode);
      catalog.innerHTML=gridMode?api.list({}).map(function(l){return api.card(l,false,{single:true});}).join(''):placeRows();
      $$('.place-row',catalog).forEach(function(row){
        var track=$('.h3-track',row), nav=$('.near-nav',row), buttons=$$('button',nav);
        track.updateArrows=function(){updateRail(track,nav,buttons);};
        buttons.forEach(function(button,i){
          button.onclick=function(){
            track.scrollBy({left:(i?1:-1)*(track.clientWidth+parseFloat(getComputedStyle(track).gap)),behavior:RM.matches?'instant':'smooth'});
          };
        });
        track.onscroll=track.updateArrows;
        catalog.sizing.observe(track);
      });
    }
    modes.forEach(function(btn){btn.onclick=function(){
      var next=Boolean(+btn.dataset.grid);
      if(gridMode!==next){gridMode=next;renderCatalog();}
    };});
    renderCatalog();
  }

  /* Phones: the bottom bar slides away while scrolling down the home page and comes back on the way up. */
  var lastY = 0;
  window.addEventListener('scroll', function () {
    var nav = document.getElementById('bottom-nav'), home = document.getElementById('view-home');
    if (!nav) return;
    if (!home || home.hidden || !home.querySelector('.hm3')) { nav.classList.remove('away'); return; }
    var y = window.scrollY; if (Math.abs(y - lastY) < 6) return;
    nav.classList.toggle('away', y > lastY && y > 240); lastY = y;
  }, { passive: true });

  /* ---------------- The street plan (About page) ----------------
   * /assets/scene/davao-streets.webp: the real streets of central Davao (OpenStreetMap), drawn without labels in the
   * page's own colours, between these corners. Price pins, school marks and walk lines are placed from the same
   * coordinates the listings and schools use, so what it shows is true. A walk line only points to the school nearest
   * on foot (the caption says so); its minutes are the walk along the streets when the listing has its walks saved
   * (H.walkInfo), else the estimate from the straight distance. */
  var PLAN = { w: 125.59006277473048, s: 7.06030449360577, e: 125.63093722526759, n: 7.094694865678051 };
  var PLAN_LABELS = ['usep', 'addu', 'um', 'ddc', 'spc', 'nccc-vp', 'city-hall'];
  function mercY(lat) { return Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)); }
  function onPlan(p) {
    return { x: (p.lng - PLAN.w) / (PLAN.e - PLAN.w) * 100, y: (mercY(PLAN.n) - mercY(p.lat)) / (mercY(PLAN.n) - mercY(PLAN.s)) * 100 };
  }
  function plan(api, list) {
    var pc = function (n) { return n.toFixed(2) + '%'; }, shown = [];
    list.forEach(function (l) {
      if (typeof l.lat !== 'number') return;
      var a = onPlan(l); if (a.x < 7 || a.x > 93 || a.y < 9 || a.y > 93) return;
      var d = H.schoolsByWalk(l)[0], b = onPlan(d.school), min = d.min;
      var walk = min <= 25 && b.x > 3 && b.x < 97 && b.y > 4 && b.y < 96;
      shown.push({ l: l, a: a, b: b, min: min, road: d.road, school: walk ? d.school : null });
    });
    var placed = [], pins = '', walked = {};
    var near = function (s) { return Math.sqrt(Math.pow(s.a.x - s.b.x, 2) + Math.pow(s.a.y - s.b.y, 2)) < 11 && s.a.y > 20; }, under = {};
    var down = function (s) { return !!s.school && near(s) && s.b.y < s.a.y - 2 && s.a.y < 86; };
    shown.forEach(function (s) { if (s.school) { walked[s.school.id] = true; if (near(s) && s.b.y >= s.a.y - 2) under[s.school.id] = true; } });
    Object.keys(walked).concat(PLAN_LABELS).forEach(function (id, n, all) {
      if (all.indexOf(id) !== n) return;
      var p = H.school(id); if (!p) return;
      var q = onPlan(p); if (q.x < 4 || q.x > 96 || q.y < 5 || q.y > 95) return;
      for (var i = 0; i < placed.length; i++) if (Math.abs(placed[i].x - q.x) < 14 && Math.abs(placed[i].y - q.y) < 6) return;
      if (!walked[id]) for (var k = 0; k < shown.length; k++) if (Math.abs(shown[k].a.x - q.x) < 12 && Math.abs(shown[k].a.y - q.y) < 8) return;
      placed.push(q);
      pins += '<span class="plan-pin' + (q.x > 82 ? ' flip' : '') + (walked[id] ? ' on' : '') + (under[id] ? ' under' : '') + '" style="left:' + pc(q.x) + ';top:' + pc(q.y) + '"><i></i>' + esc(p.short) + '</span>';
    });
    var lines = '', marks = '';
    shown.forEach(function (s) {
      var l = s.l;
      if (s.school) {
        lines += '<line data-for="' + l.id + '" x1="' + s.b.x.toFixed(2) + '" y1="' + s.b.y.toFixed(2) + '" x2="' + s.a.x.toFixed(2) + '" y2="' + s.a.y.toFixed(2) + '" vector-effect="non-scaling-stroke"/>';
        var close = near(s);
        marks += '<span class="plan-walk' + (close ? ' by-pin' : '') + (down(s) ? ' below' : '') + '" data-for="' + l.id + '" style="left:' + pc(close ? s.a.x : (s.a.x + s.b.x) / 2) + ';top:' + pc(close ? s.a.y : (s.a.y + s.b.y) / 2) + '">' + H.icon('walk') + esc(t('About {n} min', { n: s.min })) + '</span>';
      }
      marks += '<a class="plan-price' + (down(s) ? ' down' : '') + '" data-for="' + l.id + '" href="/room/' + l.id + '" data-link style="left:' + pc(s.a.x) + ';top:' + pc(s.a.y) + '" aria-label="' + esc(App.cardTitle(l) + ', ' + H.peso(l.price) + ' ' + t('/ month')) + '"><b>' + H.peso(l.price) + '</b></a>';
    });
    return '<figure class="plan" aria-label="' + esc(t('Street map of central Davao')) + '">' +
      '<div class="plan-map"><img class="plan-img" src="/assets/scene/davao-streets-920.webp" srcset="/assets/scene/davao-streets-920.webp 920w, /assets/scene/davao-streets.webp 1840w" sizes="(min-width: 1024px) 480px, 100vw" width="920" height="780" alt="" loading="lazy" decoding="async">' +
      '<div class="plan-pins" aria-hidden="true">' + pins + '</div>' +
      '<svg class="plan-route" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">' + lines + '</svg>' + marks + '</div>' +
      '<figcaption class="plan-cap">' + (lines ? '<span class="plan-est">' + esc(t(shown.every(function (s) { return !s.school || s.road; })
        ? 'Walking times follow the streets. A line points to the nearest school; it is not the route.'
        : 'Walking times are estimates. A line points to the nearest school; it is not the route.')) + '</span>' : '') +
      '<a class="plan-open" href="' + api.url({}) + '" data-link>' + esc(t('Open the full map')) + H.icon('arrow-right') + '</a>' +
      '<a class="plan-credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a></figcaption>' +
    '</figure>';
  }
  HV.streetPlan = function (list) { return plan({ url: function () { return '/rooms'; } }, list || []); };
})();

/* Shared photo tour for sponsored rooms on home and search. */
(function(){
  function openTour(trigger){
    var rail=trigger.closest('.fbud-answer, .featured-track, .spot-track');
    if(!rail)return;
    var rooms=Array.from(rail.querySelectorAll('[data-tour]'),function(b){
      return HAVN_LISTINGS.find(function(l){return l.id===b.dataset.tour;});
    }).filter(Boolean);
    var index=rooms.findIndex(function(l){return l.id===trigger.dataset.tour;});
    if(index<0)return;
    var dialog=document.createElement('dialog'), esc=H.esc;
    var photo=0, timer, playing=false, start, reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    var find=function(sel){return dialog.querySelector(sel);};
    function emit(kind){
      dialog.dispatchEvent(new CustomEvent('ecstay:featured',{bubbles:true,detail:{kind:kind,id:rooms[index].id,photo:photo+1}}));
    }
    dialog.className='room-tour';
    dialog.setAttribute('aria-labelledby','tour-name');
    function icon(path){
      return '<svg aria-hidden="true" viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>';
    }
    var arrow=icon('M4 12h16m-7-7 7 7-7 7');
    dialog.innerHTML='<div class="tour-gallery"><div class="tour-frame"><img alt="">'+
      '<div class="tour-controls"><button class="tour-prev" aria-label="'+esc(t('Previous photo'))+'">'+icon('M15 5l-7 7 7 7')+'</button>'+
      '<button class="tour-next" aria-label="'+esc(t('Next photo'))+'">'+icon('M9 5l7 7-7 7')+'</button>'+
      '<button class="tour-toggle"><i></i><span></span></button></div></div><div class="tour-film"></div></div>'+
      '<div class="tour-sheet"><div class="tour-top"><small></small>'+
      '<button class="tour-save">'+icon('M12 21 3.6 12.7C-1.7 7.4 5.2-.7 12 5.9 18.8-.7 25.7 7.4 20.4 12.7Z')+'<span data-save-label></span></button>'+
      '<button class="tour-close" aria-label="'+esc(t('Close'))+'">'+icon('M6 6l12 12M18 6 6 18')+'</button></div>'+
      '<h2 id="tour-name"></h2><p class="tour-meta"></p>'+
      '<select hidden aria-label="'+esc(t('Room type'))+'"></select><div class="tour-types"></div>'+
      '<div class="tour-price" aria-live="polite"></div><dl></dl><p class="tour-note">'+esc(t('Confirm fees and utilities with the Keeper.'))+'</p>'+
      '<div class="tour-actions"><a data-link>'+esc(t('View room'))+arrow+'</a><button>'+esc(t('Next tour'))+icon('M9 5l7 7-7 7')+'</button></div></div>';
    document.body.appendChild(dialog);
    function costs(){
      var l=rooms[index], rent=Number(find('select').value);
      function line(key,n){return '<div><dt>'+esc(t(key))+'</dt><dd>'+esc(n==null?t('Ask the Keeper'):H.peso(n))+'</dd></div>';}
      var adv=l.advance==null?null:rent*l.advance, dep=l.deposit==null?null:rent*l.deposit;
      find('.tour-price').innerHTML='<b>'+esc(H.peso(rent))+'</b> '+esc(t('a month'));
      find('.tour-types').querySelectorAll('button').forEach(function(b,k){b.setAttribute('aria-pressed',k===find('select').selectedIndex);});
      find('dl').innerHTML=line('Advance',adv)+line('Deposit',dep)+line('Move-in estimate',adv==null||dep==null?null:adv+dep);
    }
    function run(on){
      clearTimeout(timer);
      playing=on;
      find('.tour-toggle i').innerHTML=icon(on?'M8 5v14M16 5v14':'M7 4l12 8-12 8Z');
      find('.tour-toggle').setAttribute('aria-label',t(on?'Pause tour':'Play tour'));
      if(on)timer=setTimeout(function(){
        if(photo+1>=rooms[index].photos.length||document.hidden){run(false);return;}
        show(photo+1,true);
      },3600);
    }
    function show(n,auto){
      var l=rooms[index], count=l.photos.length;
      if(!count){find('img').hidden=true;run(false);return;}
      photo=(n+count)%count;
      var img=find('img');
      img.hidden=false;
      img.src=H.photo(l.photos[photo],1200);
      img.alt=l.name+' '+(photo+1)+' / '+count;
      find('.tour-controls span').textContent=(photo+1)+' / '+count;
      var film=find('.tour-film');
      Array.from(film.children).forEach(function(b,k){b.setAttribute('aria-current',k===photo);});
      var current=film.children[photo];
      if(current)film.scrollLeft=current.offsetLeft-(film.clientWidth-current.offsetWidth)/2;
      if(!reduced)img.animate([{opacity:.6,transform:'scale(1.035)'},{opacity:1,transform:'none'}],{duration:480,easing:'ease-out'});
      run(auto&&count>1);
    }
    function render(){
      var l=rooms[index], options=(l.rooms||[]).filter(function(r){return r.price;});
      if(!options.length)options=[l];
      find('small').textContent=[t('Sponsored'),l.sample?t('Sample'):''].filter(Boolean).join(' · ');
      find('h2').textContent=l.name;
      find('.tour-meta').textContent=[l.area,H.nearText(l,null,true),t(l.bath==='own'?'Own CR':'Shared CR')].filter(Boolean).join(' · ');
      find('select').innerHTML=options.map(function(r){return '<option value="'+Number(r.price)+'">'+esc(t(r.type))+'</option>';}).join('');
      find('.tour-types').innerHTML=options.map(function(r){
        var tag=options.length===1?'span':'button';
        return '<'+tag+'>'+esc(t(r.type))+'</'+tag+'>';
      }).join('');
      find('.tour-types').querySelectorAll('button').forEach(function(b,k){
        b.onclick=function(){find('select').selectedIndex=k;costs();emit('tour_cost');};
      });
      var film=find('.tour-film');
      film.innerHTML=l.photos.map(function(id,k){
        return '<button aria-label="'+esc(l.name)+' '+(k+1)+' / '+l.photos.length+'"><img alt="" src="'+esc(H.photo(id,640))+'"></button>';
      }).join('');
      Array.from(film.children).forEach(function(b,k){b.onclick=function(){step(k-photo);};});
      var save=find('.tour-save'), saved=H.saved.has(l.id);
      save.dataset.save=l.id;
      save.setAttribute('aria-pressed',String(saved));
      find('[data-save-label]').textContent=t(saved?'Saved':'Save');
      find('a').href='/room/'+l.id;
      find('.tour-actions button').hidden=rooms.length===1;
      find('.tour-controls').hidden=l.photos.length<2;
      costs();show(0,false);
      dialog.scrollTop=0;
      emit('tour_open');
    }
    function step(d){show(photo+d,false);emit('tour_photo');}
    find('.tour-close').onclick=function(){dialog.close();};
    find('.tour-next').onclick=function(){step(1);};
    find('.tour-prev').onclick=function(){step(-1);};
    find('.tour-toggle').onclick=function(){
      if(!playing&&photo===rooms[index].photos.length-1)show(0,true);else run(!playing);
    };
    find('.tour-save').onclick=function(){emit('tour_save_toggle');};
    find('select').onchange=function(){costs();emit('tour_cost');};
    find('.tour-actions button').onclick=function(){index=(index+1)%rooms.length;render();};
    find('a').onclick=function(e){emit('tour_detail');if(!e.ctrlKey&&!e.metaKey)dialog.close();};
    dialog.onkeydown=function(e){
      if(e.target.tagName==='SELECT')return;
      if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();step(e.key==='ArrowRight'?1:-1);}
    };
    var frame=find('.tour-frame');
    frame.ontouchstart=function(e){start=e.touches[0];};
    frame.ontouchend=function(e){
      var end=e.changedTouches[0], dx=start.clientX-end.clientX;
      if(Math.abs(dx)>Math.max(45,Math.abs(start.clientY-end.clientY)))step(Math.sign(dx));
    };
    dialog.onclose=function(){clearTimeout(timer);H.lockScroll(false);dialog.remove();};
    H.lockScroll(true);dialog.showModal();render();
  }
  document.addEventListener('click',function(e){
    var button=e.target.closest('[data-tour]');
    if(button)openTour(button);
  });
})();
