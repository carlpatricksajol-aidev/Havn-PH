/* ECStay — maps. MapLibre GL + OpenFreeMap (OpenStreetMap data, no API key).
 * The basemap is stripped of every shop, restaurant, hotel, bank and transit
 * icon, so the only things on the map are streets, room pins and schools. */
(function () {
  var M = (window.HavnMap = {});
  var V = '4.7.1';
  var LIB_JS = 'https://unpkg.com/maplibre-gl@' + V + '/dist/maplibre-gl.js';
  var LIB_CSS = 'https://unpkg.com/maplibre-gl@' + V + '/dist/maplibre-gl.css';
  var STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
  var DAVAO = [125.6035, 7.0760];

  var libP, styleP;
  M.load = function () {
    if (!libP) {
      libP = new Promise(function (res, rej) {
        var css = document.createElement('link');
        css.rel = 'stylesheet'; css.href = LIB_CSS;
        document.head.appendChild(css);
        var s = document.createElement('script');
        s.src = LIB_JS; s.async = true;
        s.onload = function () { window.maplibregl ? res(window.maplibregl) : rej(new Error('map library missing')); };
        s.onerror = function () { libP = null; rej(new Error('map library failed to load')); };
        document.head.appendChild(s);
      });
    }
    return libP;
  };

  // Layers we never want: points of interest (shops, food, hotels...), transit
  // icons, airport label, road shields, one-way arrows, 3D buildings.
  var DROP = /^(poi_|poi-|airport|building-3d|highway-shield|road_shield|road_one_way|aerialway)/;
  function cleanStyle(s) {
    s.layers = s.layers.filter(function (l) { return !DROP.test(l.id); });
    s.layers.forEach(function (l) {
      var p = l.paint || (l.paint = {});
      if (l.id === 'background') p['background-color'] = '#F3F4F6';
      if (l.id === 'water') p['fill-color'] = '#BFD6F6';
      if (l.id === 'park') { p['fill-color'] = '#DDEBD5'; p['fill-outline-color'] = 'rgba(0,0,0,0)'; }
      if (l.id === 'landuse_residential') p['fill-color'] = '#EEEFF2';
      if (l.id === 'landuse_school') p['fill-color'] = '#E8EEFB';
      if (l.id === 'building') {
        delete l.maxzoom;
        p['fill-color'] = '#E3E5EA';
        p['fill-outline-color'] = '#D5D8DF';
      }
    });
    // Paper palette (unslop draft, 29 Nov 2026): the map in the page's own warm colours with white streets, so the
    // price pins and school marks carry the colour instead of yellow roads and blue water.
    s.layers.forEach(function (l) {
      var p = l.paint || (l.paint = {}), id = l.id, sl = l['source-layer'] || '';
      if (l.type === 'background') p['background-color'] = '#F6F2EA';
      else if (l.type === 'fill') {
        if (/water/.test(id + sl)) { p['fill-color'] = '#CFDED6'; delete p['fill-pattern']; }
        else if (/park|wood|grass|forest|cemetery|pitch|landcover/.test(id)) { p['fill-color'] = '#E6EBDA'; p['fill-outline-color'] = 'rgba(0,0,0,0)'; delete p['fill-pattern']; }
        else if (id === 'building') {
          // Houses and buildings, where OpenStreetMap has their outline: quiet from far, clear close up, so a Keeper
          // can find their own roof and a renter can see what stands on the street.
          l.minzoom = 13.5;
          p['fill-color'] = ['interpolate', ['linear'], ['zoom'], 14, '#EBE4D7', 17, '#E5DBC8'];
          p['fill-outline-color'] = ['interpolate', ['linear'], ['zoom'], 14, '#DFD6C5', 17, '#BFB096'];
          p['fill-opacity'] = ['interpolate', ['linear'], ['zoom'], 13.5, 0, 14.5, 1];
        }
        else if (/landuse/.test(id)) p['fill-color'] = '#F1ECE2';
      } else if (l.type === 'line') {
        if (/water/.test(id + sl)) p['line-color'] = '#CFDED6';
        else if (/road|highway|bridge|tunnel|street/.test(id) && !/rail/.test(id)) p['line-color'] = /casing|outline/.test(id) ? '#D6CAB4' : '#FFFFFF';
      } else if (l.type === 'symbol' && l.layout && l.layout['text-field']) {
        p['text-color'] = /water/.test(id + sl) ? '#5C7A6C' : '#5E554A'; p['text-halo-color'] = '#F6F2EA';
        // Street names stay readable over the building shapes.
        if (/^highway-name/.test(id)) { p['text-color'] = '#4A4238'; p['text-halo-width'] = 1.5; delete p['text-halo-blur']; }
      }
    });
    return s;
  }
  function style() {
    if (!styleP) {
      // The tile service sometimes drops a first connection: try up to 3 times before giving up.
      var get = function (left) {
        return fetch(STYLE_URL).then(function (r) {
          if (!r.ok) throw new Error('map style ' + r.status);
          return r.json();
        }).catch(function (e) {
          if (left <= 0) throw e;
          return new Promise(function (res) { setTimeout(res, 1200); }).then(function () { return get(left - 1); });
        });
      };
      styleP = get(2).then(cleanStyle).catch(function (e) { styleP = null; throw e; });
    }
    return styleP;
  }

  /* opts: center, zoom, cooperative; `names` = the zoom from which small streets are named (15 unless given; the
   * Keeper's pin map names them from 14, where it opens after an area is chosen); `locate: false` leaves out the
   * map's own "my location" button; `still: true` is a picture of the map (no moving, no buttons). */
  function baseMap(el, opts) {
    return Promise.all([M.load(), style()]).then(function (r) {
      var ml = r[0], st = JSON.parse(JSON.stringify(r[1]));
      if (opts.names) st.layers.forEach(function (l) { if (l.id === 'highway-name-minor') l.minzoom = opts.names; else if (l.id === 'highway-name-path') l.minzoom = opts.names + 1; });
      var map = new ml.Map({
        container: el,
        // the map's own buttons and hints, in the chosen language
        locale: { 'NavigationControl.ZoomIn': t('Zoom in'), 'NavigationControl.ZoomOut': t('Zoom out'), 'GeolocateControl.FindMyLocation': t('Find my location'),
          'AttributionControl.ToggleAttribution': t('Toggle attribution'), 'Map.Title': t('Map'), 'Marker.Title': t('Map marker'),
          'CooperativeGesturesHandler.WindowsHelpText': t('Use Ctrl + scroll to zoom the map'), 'CooperativeGesturesHandler.MacHelpText': t('Use ⌘ + scroll to zoom the map'),
          'CooperativeGesturesHandler.MobileHelpText': t('Use two fingers to move the map') },
        style: st,
        interactive: !opts.still,
        center: opts.center || DAVAO,
        zoom: opts.zoom || 12.4,
        minZoom: 10,
        maxZoom: 18.5,
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        cooperativeGestures: !!opts.cooperative,
      });
      if (!opts.still) {
        map.touchZoomRotate.disableRotation();
        map.keyboard.disableRotation && map.keyboard.disableRotation();
        map.addControl(new ml.NavigationControl({ showCompass: false }), 'top-right');
        if (opts.locate !== false) map.addControl(new ml.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: false }), 'top-right');
      }
      map.once('load', function () { map._ecsLoaded = true; });
      map.addControl(new ml.AttributionControl({ compact: true }), 'bottom-right');
      // A map closed while it is still loading (leaving a step, a page) cancels its own requests: that "AbortError" is
      // not a fault. Every other error is still written to the console, as MapLibre does when nobody listens.
      map.on('error', function (e) { var er = e && e.error; if (er && (er.name === 'AbortError' || /aborted/i.test(er.message || ''))) return; console.error(er || e); });
      addSchools(ml, map);
      return { ml: ml, map: map };
    });
  }

  /* The Keeper page (Dec 2026, "like Airbnb's host page"): Davao with the schools, and a ring of a walk of `min`
   * minutes around the school a Keeper picks (the same walking rule as every card, H.walkMin). Returns
   * { focus(school) }; the map waits for its first focus to draw the ring. */
  M.ring = function (el, min) {
    var api = { focus: function () {} }, km = (min || 15) * 4.8 / 60 / 1.3;
    baseMap(el, { zoom: 12.2, cooperative: true, locate: false }).then(function (r) {
      var map = r.map, want = null;
      var circle = function (s) {
        var pts = [], n = 64, dLat = km / 110.574, dLng = km / (111.32 * Math.cos(s.lat * Math.PI / 180));
        for (var i = 0; i <= n; i++) { var a = i / n * 2 * Math.PI; pts.push([s.lng + dLng * Math.cos(a), s.lat + dLat * Math.sin(a)]); }
        return { type: 'Feature', geometry: { type: 'Polygon', coordinates: [pts] } };
      };
      var draw = function (s) {
        var src = map.getSource('walk');
        if (src) src.setData(circle(s));
        else {
          map.addSource('walk', { type: 'geojson', data: circle(s) });
          map.addLayer({ id: 'walk-fill', type: 'fill', source: 'walk', paint: { 'fill-color': '#1D3F35', 'fill-opacity': .08 } });
          map.addLayer({ id: 'walk-line', type: 'line', source: 'walk', paint: { 'line-color': '#1D3F35', 'line-width': 2, 'line-dasharray': [2, 1.5] } });
        }
        map.flyTo({ center: [s.lng, s.lat], zoom: el.clientWidth < 520 ? 13.3 : 14.1, duration: RM_MAP ? 0 : 900 });
      };
      api.focus = function (s) { want = s; whenLoaded(map, function () { if (want === s) draw(s); }); };
      if (api.pending) api.focus(api.pending);
    }).catch(function () { el.classList.add('map-failed'); });
    var early = function (s) { api.pending = s; };
    api.focus = early;
    return api;
  };
  var RM_MAP = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function addSchools(ml, map) {
    HAVN_SCHOOLS.forEach(function (s) {
      var el = document.createElement('div');
      el.className = 'school-pin' + (s.labelSide === 'left' ? ' left' : '');
      el.title = s.name;
      el.innerHTML = '<span class="school-dot">' + H.icon('cap') + '</span><span class="school-name">' + H.esc(s.short) + '</span>';
      new ml.Marker({ element: el, anchor: 'center' }).setLngLat([s.lng, s.lat]).addTo(map);
    });
    function zoomClass() { map.getContainer().classList.toggle('far', map.getZoom() < 13.2); }
    map.on('zoom', zoomClass); zoomClass();
  }

  /* Runs fn once the map's style has loaded. map.loaded() alone is false again whenever tiles are loading (a move, a
   * zoom), and 'load' fires only once, so a call made then waited forever: baseMap marks the map at its 'load'. */
  function whenLoaded(map, fn) { if (map._ecsLoaded || map.loaded()) fn(); else map.once('load', fn); }
  var PLACE_ICONS = { mall: 'bag', hospital: 'plus', work: 'building' };
  M.placeIcon = function (kind) { return PLACE_ICONS[kind] || 'pin'; };

  /* ---------- Browse map: price pins, clusters, popup card ---------- */
  M.browse = function (el, opts) {
    return baseMap(el, {}).then(function (b) {
      var ml = b.ml, map = b.map;
      var markers = {}, shown = {}, list = [], listKey = null, hoverId = null, selectedId = null, popup = null;
      var wantBox = null, moveT = 0, placeMarker = null;

      /* Schools on the rooms map, phones included: each keeps its name where there is room for it. Price pins come
         first, then the school the search is near, then the rest in order. A name goes to its usual side, else the
         other side, else under the mark; with no room at all the mark stays without it. A mark that a price pin or
         an earlier school sits on is not drawn (its name may still fit under the pin), and comes back on zooming in. */
      var schoolEls = Array.prototype.slice.call(el.querySelectorAll('.school-pin')), nearName = '', tidyQ = 0;
      function hits(a, b, pad) { return a.left < b.right + pad && a.right > b.left - pad && a.top < b.bottom + pad && a.bottom > b.top - pad; }
      function tidySchools() {
        tidyQ = 0;
        var box = el.getBoundingClientRect();
        var taken = Array.prototype.map.call(el.querySelectorAll('.pin > span, .cluster-pin > span'), function (p) { return p.getBoundingClientRect(); })
          .concat(Array.prototype.map.call(el.querySelectorAll('.place-dot, .place-name'), function (p) { return p.getBoundingClientRect(); }));
        var pins = el.querySelectorAll('.pin > span, .cluster-pin > span').length;
        var order = schoolEls.slice().sort(function (a, b) { return (b.title === nearName ? 1 : 0) - (a.title === nearName ? 1 : 0); });
        order.forEach(function (s) {
          var d = s.querySelector('.school-dot').getBoundingClientRect(), n = s.querySelector('.school-name').getBoundingClientRect();
          var w = n.width, h = n.height, cy = (d.top + d.bottom) / 2, cx = (d.left + d.right) / 2;
          var free = function (r, pad) { return !taken.some(function (t) { return hits(r, t, pad); }); };
          var over = taken.filter(function (t) { return hits(d, t, 1); })[0], dotOk = !over;
          // under the mark; or, when a price pin sits on the mark, under that pin's tail
          var bTop = dotOk ? d.bottom + 4 : Math.max(cy + 4, over.bottom + 11);
          var spots = {
            r: { left: d.right + 5, right: d.right + 5 + w, top: cy - h / 2, bottom: cy + h / 2 },
            l: { left: d.left - 5 - w, right: d.left - 5, top: cy - h / 2, bottom: cy + h / 2 },
            b: { left: cx - w / 2, right: cx + w / 2, top: bTop, bottom: bTop + h },
          };
          // a name with no mark makes sense under a price pin only (under another school's mark it would read as that school's)
          var tries = dotOk ? (s.classList.contains('left') ? ['l', 'r', 'b'] : ['r', 'l', 'b']) : taken.indexOf(over) < pins ? ['b'] : [], at = '';
          if (dotOk) taken.push(d);
          for (var i = 0; i < tries.length && !at; i++) {
            var r = spots[tries[i]];
            if (r.left >= box.left + 2 && r.right <= box.right - 2 && free(r, 3)) { at = tries[i]; taken.push(r); }
          }
          s.classList.toggle('sp-nodot', !dotOk);
          s.classList.toggle('sp-bare', !at);
          s.style.setProperty('--sp-b', at === 'b' ? (bTop - d.top) + 'px' : '');
          ['l', 'r', 'b'].forEach(function (k) { s.classList.toggle('sp-' + k, at === k); });
        });
      }
      function tidySoon() { if (!tidyQ) tidyQ = requestAnimationFrame(tidySchools); }
      el.classList.add('map-tidy');

      // A Premium room's brass pin is a promise ("a brass pin on the map"), so it never folds into a numbered
      // circle: Premium rooms that still have space sit in their own source, with no clustering.
      function isFeat(l) { return l.plan === 'premium' && l.status !== 'full'; }
      function notFeat(l) { return !isFeat(l); }
      function geo(items) {
        return {
          type: 'FeatureCollection',
          features: items.map(function (l) {
            return { type: 'Feature', id: l.id, properties: { id: l.id, price: l.price, full: l.status === 'full' ? 1 : 0, feat: l.plan === 'premium' ? 1 : 0 }, geometry: { type: 'Point', coordinates: [l.lng, l.lat] } };
          }),
        };
      }

      function makeMarker(f) {
        var p = f.properties, el = document.createElement('button');
        el.type = 'button';
        if (p.cluster) {
          el.className = 'cluster-pin';
          el.innerHTML = '<span>' + p.point_count + '</span>';
          el.setAttribute('aria-label', t('Zoom in to see each room') + ' (' + p.point_count + ')');
          el.addEventListener('click', function (e) {
            e.stopPropagation();
            map.getSource('rooms').getClusterExpansionZoom(p.cluster_id).then(function (z) {
              map.easeTo({ center: f.geometry.coordinates, zoom: Math.min(z + 0.3, 17) }, { fromUser: true });
            });
          });
        } else {
          var l = H.byId(p.id);
          el.className = 'pin' + (p.full ? ' full' : p.feat ? ' feat' : '');
          el.setAttribute('data-id', p.id);
          el.innerHTML = '<span>' + H.peso(p.price) + '</span>';
          el.setAttribute('aria-label', l.name + ', ' + H.peso(l.price) + ' ' + t('/ month'));
          el.addEventListener('click', function (e) { e.stopPropagation(); select(p.id); });
          el.addEventListener('mouseenter', function () { opts.onHover && opts.onHover(p.id, true); });
          el.addEventListener('mouseleave', function () { opts.onHover && opts.onHover(p.id, false); });
        }
        // a price tag is a leaf tag: its sharp bottom-left corner stands on the room's spot
        return new ml.Marker({ element: el, anchor: el.classList.contains('pin') ? 'bottom-left' : 'center' }).setLngLat(f.geometry.coordinates);
      }

      function sync() {
        if (!map.getSource('rooms') || !map.isSourceLoaded('rooms') || !map.isSourceLoaded('feat')) return;
        var feats = map.querySourceFeatures('rooms').concat(map.querySourceFeatures('feat')), next = {};
        feats.forEach(function (f) {
          var key = f.properties.cluster ? 'c' + f.properties.cluster_id : f.properties.id;
          if (next[key]) return;
          var m = markers[key] || (markers[key] = makeMarker(f));
          next[key] = m;
          if (!shown[key]) m.addTo(map);
        });
        Object.keys(shown).forEach(function (k) { if (!next[k]) shown[k].remove(); });
        shown = next;
        paintStates();
        tidySoon();
      }

      function paintStates() {
        Object.keys(shown).forEach(function (k) {
          var el = shown[k].getElement();
          if (!el.classList.contains('pin')) return;
          var id = el.getAttribute('data-id');
          el.classList.toggle('hover', id === hoverId);
          el.classList.toggle('active', id === selectedId);
          el.classList.toggle('saved', H.saved.has(id));
        });
      }

      function clearMarkers() {
        Object.keys(markers).forEach(function (k) { markers[k].remove(); });
        markers = {}; shown = {};
      }

      function pad() {
        var p = (opts.padding && opts.padding()) || {};
        return { top: (p.top || 0) + 80, bottom: (p.bottom || 0) + 72, left: 72, right: 96 };
      }

      // Fit the main group of rooms; a far-off outlier (e.g. Mintal) stays one zoom-out away
      // instead of shrinking every other pin into a cluster.
      function core(items) {
        if (items.length < 4) return items;
        var mid = function (a) { a = a.slice().sort(function (x, y) { return x - y; }); return a[Math.floor(a.length / 2)]; };
        var m = { lat: mid(items.map(function (l) { return l.lat; })), lng: mid(items.map(function (l) { return l.lng; })) };
        var c = items.filter(function (l) { return H.km(l, m) <= 6; });
        return c.length >= Math.ceil(items.length * 0.6) ? c : items;
      }

      function fit(items, animate) {
        wantBox = null;
        items = core(items);
        if (!items.length) return;
        if (items.length === 1) { map.easeTo({ center: [items[0].lng, items[0].lat], zoom: 15, duration: animate ? 500 : 0 }); return; }
        var bb = new ml.LngLatBounds();
        items.forEach(function (l) { bb.extend([l.lng, l.lat]); });
        map.fitBounds(bb, { padding: pad(), maxZoom: 15, duration: animate ? 600 : 0 });
      }

      // Show a saved map area again (from the URL, or after the map was hidden on phones).
      function fitBox(b) {
        wantBox = b;
        map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: 0, duration: 0 });
      }

      function bounds() {
        var b = map.getBounds();
        return [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()];
      }

      // Only a person dragging, zooming, tapping a cluster or asking for their location
      // changes the search. Our own fits, resizes and card pans carry no originalEvent.
      function byUser(e) { return !!(e.originalEvent || e.geolocateSource || e.fromUser); }
      map.on('movestart', function (e) { if (byUser(e)) clearTimeout(moveT); });
      map.on('moveend', function (e) {
        if (!opts.onMove || !byUser(e)) return;
        clearTimeout(moveT);
        moveT = setTimeout(function () { opts.onMove(bounds()); }, 120);
      });

      function closeCard() {
        selectedId = null;
        if (popup) { popup.remove(); popup = null; }
        var c = el.parentNode.querySelector('.map-card');
        if (c) c.remove();
        paintStates();
      }

      function select(id) {
        var l = H.byId(id);
        if (!l) return;
        closeCard();
        selectedId = id;
        paintStates();
        var html = opts.cardHtml(l);
        if (window.matchMedia('(min-width: 1024px)').matches) {
          // A tag's sharp corner is the exact spot and the tag reaches up and to the right of it (about 32 by 90px
          // at most), so a popup above, or to its right, clears the tag.
          var off = { center: [0, 0], top: [0, 10], bottom: [0, -42], left: [100, -17], right: [-12, -17],
            'top-left': [12, 10], 'top-right': [-12, 10], 'bottom-left': [12, -42], 'bottom-right': [-12, -42] };
          popup = new ml.Popup({ offset: off, closeButton: true, maxWidth: '280px', className: 'room-popup', focusAfterOpen: false })
            .setLngLat([l.lng, l.lat]).setHTML(html).addTo(map);
          popup.on('close', function () { if (selectedId === id) { selectedId = null; paintStates(); } popup = null; });
        } else {
          var card = document.createElement('div');
          card.className = 'map-card';
          card.innerHTML = html + '<button class="icon-btn map-card-x" aria-label="' + H.esc(t('Close')) + '">' + H.icon('x') + '</button>';
          card.querySelector('.map-card-x').addEventListener('click', closeCard);
          el.parentNode.appendChild(card);
          var w = map.getContainer().clientHeight;
          var pt = map.project([l.lng, l.lat]);
          if (pt.y > w - 220) map.panBy([0, pt.y - (w - 260)], { duration: 300 });
        }
        if (opts.onSelect) opts.onSelect(id);
      }

      whenLoaded(map, function () {
        map.addSource('rooms', { type: 'geojson', data: geo(list.filter(notFeat)), cluster: true, clusterRadius: 44, clusterMaxZoom: 14 });
        map.addSource('feat', { type: 'geojson', data: geo(list.filter(isFeat)) });
        map.addLayer({ id: 'rooms-hit', type: 'circle', source: 'rooms', paint: { 'circle-radius': 1, 'circle-opacity': 0 } });
        map.addLayer({ id: 'feat-hit', type: 'circle', source: 'feat', paint: { 'circle-radius': 1, 'circle-opacity': 0 } });
        map.on('render', sync);
        map.on('move', tidySoon);
        map.on('click', function () { closeCard(); });
        if (wantBox) fitBox(wantBox); else fit(list, false);
        tidySoon();
      });
      document.addEventListener('havn:saved', paintStates);

      return {
        map: map,
        // Same rooms as before → pins stay put (no flicker while the map is being moved).
        set: function (items, refit) {
          var key = items.map(function (l) { return l.id; }).sort().join(',');
          var changed = key !== listKey;
          list = items.slice(); listKey = key;
          if (selectedId && !list.some(function (l) { return l.id === selectedId; })) closeCard();
          if (changed && map.getSource('rooms')) {
            clearMarkers();
            map.getSource('rooms').setData(geo(list.filter(notFeat)));
            map.getSource('feat').setData(geo(list.filter(isFeat)));
          }
          if (refit) fit(list, true);
        },
        fit: function () { fit(list, false); },
        fitBox: fitBox,
        bounds: bounds,
        hover: function (id, on) { hoverId = on ? id : (hoverId === id ? null : hoverId); paintStates(); },
        // The mall / hospital / office the search is "near" (schools already have their own markers).
        setPlace: function (p) {
          nearName = p && !p.kind ? p.name : ''; tidySoon();
          if (placeMarker && placeMarker._havnId === (p && p.id)) return;
          if (placeMarker) { placeMarker.remove(); placeMarker = null; }
          if (!p || !p.kind) return;
          var el = document.createElement('div');
          el.className = 'place-pin';
          el.title = p.name;
          el.innerHTML = '<span class="place-dot">' + H.icon(PLACE_ICONS[p.kind] || 'pin') + '</span><span class="place-name">' + H.esc(p.short) + '</span>';
          placeMarker = new ml.Marker({ element: el, anchor: 'center' }).setLngLat([p.lng, p.lat]).addTo(map);
          placeMarker._havnId = p.id;
        },
        resize: function () { map.resize(); },
        close: closeCard,
        destroy: function () { document.removeEventListener('havn:saved', paintStates); map.remove(); },
      };
    });
  };

  /* ---------- Room map: one exact pin + schools ---------- */
  /* Landlords set the exact spot: tap the map or drag the pin. onMove(lat, lng) fires after each change. */
  M.pick = function (el, at, onMove) {
    var start = at && typeof at.lat === 'number' ? [at.lng, at.lat] : DAVAO;
    // "Use my current location" sits above this map as a button with words, so the map's own icon is left out.
    return baseMap(el, { center: start, zoom: at && typeof at.lat === 'number' ? 16.5 : 13, cooperative: !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches), names: 14, locate: false }).then(function (b) {
      var pinEl = document.createElement('div');
      pinEl.className = 'home-pin pick-pin';
      pinEl.innerHTML = '<span>' + H.icon('home') + '</span>';
      var marker = null;
      function place(lngLat, fire) {
        if (!marker) marker = new b.ml.Marker({ element: pinEl, anchor: 'bottom', draggable: true }).setLngLat(lngLat).addTo(b.map)
          .on('dragend', function () { var p = marker.getLngLat(); onMove(+p.lat.toFixed(6), +p.lng.toFixed(6)); });
        else marker.setLngLat(lngLat);
        if (fire) onMove(+lngLat[1].toFixed(6), +lngLat[0].toFixed(6));
      }
      if (at && typeof at.lat === 'number') place(start, false);
      b.map.on('click', function (e) { place([e.lngLat.lng, e.lngLat.lat], true); });
      return {
        map: b.map,
        set: function (lat, lng) { place([lng, lat], true); b.map.flyTo({ center: [lng, lat], zoom: 17 }); },
        destroy: function () { b.map.remove(); },
      };
    });
  };

  /* A still picture of where the pin is (the editor's last step): the same map and pin renters will see, not movable. */
  M.still = function (el, at) {
    return baseMap(el, { center: [at.lng, at.lat], zoom: 16, still: true, names: 14 }).then(function (b) {
      var pinEl = document.createElement('div');
      pinEl.className = 'home-pin';
      pinEl.innerHTML = '<span>' + H.icon('home') + '</span>';
      new b.ml.Marker({ element: pinEl, anchor: 'bottom' }).setLngLat([at.lng, at.lat]).addTo(b.map);
      // (The map credit stays open on this picture: the map data's licence asks for it to be visible.)
      return { map: b.map, destroy: function () { b.map.remove(); } };
    });
  };

  /* The point halfway along a line, by distance: where the walk's minutes sit. */
  function halfway(line) {
    var seg = [], total = 0, i, at = function (p) { return { lat: p[1], lng: p[0] }; };
    for (i = 1; i < line.length; i++) { var s = H.km(at(line[i - 1]), at(line[i])); seg.push(s); total += s; }
    var left = total / 2;
    for (i = 0; i < seg.length; i++) {
      if (left <= seg[i]) { var f = seg[i] ? left / seg[i] : 0; return [line[i][0] + (line[i + 1][0] - line[i][0]) * f, line[i][1] + (line[i + 1][1] - line[i][1]) * f]; }
      left -= seg[i];
    }
    return line[line.length - 1];
  }

  /* nearest: a promise of { school, min, m, w } (room.js: the school nearest on foot, its minutes and metres along the
   * streets, and w, the walk with its line when room.js asked for it), or of null when no walk could be had. Left out,
   * the map works it out itself from the saved walks or by asking for the walk to the nearest school. */
  M.room = function (el, l, nearest) {
    return baseMap(el, { center: [l.lng, l.lat], zoom: 16, cooperative: true }).then(function (b) {
      var map = b.map, gone = false, moved = false;
      var pinEl = document.createElement('div');
      pinEl.className = 'home-pin';
      pinEl.innerHTML = '<span>' + H.icon('home') + '</span>';
      pinEl.title = l.name;
      new b.ml.Marker({ element: pinEl, anchor: 'bottom' }).setLngLat([l.lng, l.lat]).addTo(map);
      var api = { map: map, walk: Promise.resolve(null), destroy: function () { gone = true; map.remove(); } };
      /* The walk to the school nearest on foot, along the streets and paths (api/walk.js; the list under the map gives
       * the same minutes): a dotted line with its minutes halfway along. It replaced a straight line, which crossed
       * buildings and places with no way through (Carl, 16 Dec 2026: "to be more truthful"). The minutes are the ones
       * saved with the listing when there are (the cards say the same); the line is asked for here. With no line (no
       * connection, the routing server down) the minutes sit over the school's pin: the walk's, or with no walk at all
       * the estimate from the straight distance. A walk over 25 minutes is not drawn: the list gives its distance. The
       * routing server's "fix the map" link is in the note under that list, not in the map's credit, which on a phone
       * would grow to three lines over the map. */
      var d = H.schoolsByWalk(l)[0];
      if (d.min > 30) return api;   // no school near enough to walk (room.js asks for no walks either)
      var fit = function (pts) {
        if (moved || gone) return;
        var lo = [180, 90], hi = [-180, -90];
        pts.forEach(function (p) { lo = [Math.min(lo[0], p[0]), Math.min(lo[1], p[1])]; hi = [Math.max(hi[0], p[0]), Math.max(hi[1], p[1])]; });
        // On a phone the map's credit opens over its bottom edge (two lines): the school's pin stays above it.
        map.fitBounds([lo, hi], { padding: { top: 84, bottom: el.clientWidth < 520 ? 88 : 56, left: 72, right: 72 }, maxZoom: 16.5, duration: 0 });
      };
      if (d.min <= 25) fit([[l.lng, l.lat], [d.school.lng, d.school.lat]]);
      map.on('movestart', function (e) { if (e && e.originalEvent) moved = true; });   // the renter moved it: leave it there
      var tag = document.createElement('div');
      tag.className = 'walk-tag';
      var say = function (min) { tag.innerHTML = H.icon('walk') + '<span>' + H.esc(window.t('About {n} min walk', { n: min })) + '</span>'; };
      var byPin = function (sc, min) { say(min); new b.ml.Marker({ element: tag, anchor: 'bottom', offset: [0, -18] }).setLngLat([sc.lng, sc.lat]).addTo(map); };
      var find = nearest || (d.road ? Promise.resolve({ school: d.school, min: d.min, m: Math.round(d.km * 1000) })
        : H.walkTo(l, d.school).then(function (w) { return w ? { school: d.school, min: w.min, m: w.m, w: w } : null; }));
      api.walk = find.then(function (best) {
        if (gone) return best;
        if (!best) { if (d.min <= 25) byPin(d.school, d.min); return best; }
        if (best.min > 25) return best;
        return (best.w ? Promise.resolve(best.w) : H.walkTo(l, best.school)).then(function (w) {
          if (gone) return best;
          if (!w) { byPin(best.school, best.min); return best; }
          whenLoaded(map, function () {
            if (gone) return;
            map.addSource('walk', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: w.line } } });
            map.addLayer({ id: 'walk', type: 'line', source: 'walk', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#1D3F35', 'line-width': 3.5, 'line-dasharray': [0.1, 2.2] } });
          });
          say(best.min);
          new b.ml.Marker({ element: tag, anchor: 'center' }).setLngLat(halfway(w.line)).addTo(map);
          fit(w.line);
          return best;
        });
      }).then(null, function () { return null; });
      return api;
    });
  };
})();
