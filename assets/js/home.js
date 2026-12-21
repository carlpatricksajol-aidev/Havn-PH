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
        '</form>' +
        '<div id="home-featured" class="fx-host" hidden></div></section>';
  }

  /* Featured rooms: every Premium room, whatever is typed in the search above (Carl, 21 Dec 2026: Featured is the
     Premium plan only, and nothing on the home page hides one). featured.js draws it. */
  function mountFeatured(host) {
    var box = $('#home-featured', host);
    if (box && window.Featured) Featured.mount(box, Featured.turns(Featured.premium()), {});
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
  var KIND_SAY = { 'Bedspace': 'A bed in a shared room', 'Shared room': 'A room for two to four', 'Private room': 'A room of your own', 'Studio': 'Your own small unit' };
  function kindsHtml() {
    var previews=[], rows=[];
    HAVN_ROOM_TYPES.forEach(function(k){
      var listings=api.list({types:[k]});
      if(!listings.length)return;
      var prices=[];
      listings.forEach(function(l){
        var options=(l.rooms||[]).filter(function(r){return r.type===k && r.price;});
        if(!options.length) options=[l];
        options.forEach(function(r){prices.push(Number(r.price));});
      });
      var lo=Math.min.apply(null,prices),hi=Math.max.apply(null,prices);
      var range=H.peso(lo)+(hi>lo?'&ndash;'+H.peso(hi).replace(/^[^0-9]+/,''):'');
      var example=listings.find(function(l){return l.photos && l.photos.length;});
      var image=example?esc(H.photo(example.photos[0],1200)):'';
      var count=esc(t(listings.length===1?'{n} place':'{n} places',{n:listings.length}));
      var url=esc(api.url({types:[k]}));
      previews.push('<div class="kind-shot'+(rows.length?'':' active')+'">'+
        (image?'<img loading="lazy" src="'+image+'" alt="">':'')+
        '<span>'+esc(t(k))+'</span></div>');
      rows.push('<a class="kind-row" data-link href="'+url+'">'+
        (image?'<img loading="lazy" src="'+esc(H.photo(example.photos[0],640))+'" alt="">':'<i></i>')+
        '<span><b>'+esc(t(k))+'</b><small>'+esc(t(KIND_SAY[k]||k))+'</small></span>'+
        '<span class="kind-money">'+range+'<small>'+count+'</small></span><span aria-hidden="true">&#8599;</span></a>');
    });
    return rows.length?'<section class="kind-guide" aria-labelledby="hm-kinds">'+
      '<div class="kind-preview" aria-hidden="true">'+previews.join('')+'</div>'+
      '<div><h2 id="hm-kinds">'+esc(t('Compare room types'))+'</h2><p>'+esc(t('Monthly rent'))+'</p>'+rows.join('')+'</div></section>':'';
  }
  function bindKinds(host){
    var shots=$$('.kind-shot',host);
    $$('.kind-row',host).forEach(function(row,i){
      function preview(){shots.forEach(function(el,j){el.classList.toggle('active',i===j);});}
      row.addEventListener('mouseenter',preview);
      row.addEventListener('focus',preview);
    });
  }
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
    if (window.Featured) Featured.unmount($('#home-featured', host));
  };
  HV.render = function (host, a) {
    HV.leave(host);
    api = a;
    var empty = emptyHtml();
    host.innerHTML = '<div class="hm3">' + heroHtml() + (empty || nearHtml()) + (empty ? '' : kindsHtml()) + safeHtml() + whoHtml() + '</div>' + api.foot;
    bindHero(host);
    mountFeatured(host);

    reveal(host);
    bindNear(host);
    bindKinds(host);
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
    var setCount = function () {
      st.query = st.place ? '' : q.value.trim();
      var exact = places.find(function(p){ return st.query && p.short.toLowerCase()===st.query.toLowerCase(); });
      if(exact){st.place=exact.id;st.label=q.value;st.query='';}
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
