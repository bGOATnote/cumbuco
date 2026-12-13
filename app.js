/* Cumbuco crew site. Plain JS, no build step. */
(function () {
  'use strict';

  var TZ = 'America/Fortaleza';
  var TRIP = { start: '2026-12-15', end: '2026-12-21' };
  var SPOT = { lat: -3.627, lng: -38.724 };          // Cumbuco beach, by the condo
  var SEA = { lat: -3.60, lng: -38.72 };             // just offshore, for water temp and waves

  var PLACES = {
    home: {
      lat: -3.6270522, lng: -38.7242587,
      name: 'Home (Penthouse Cumbuco)',
      address: 'R. Olinto Feitosa Costa, 32 - Praia de Cumbuco, Caucaia - CE, 61619-210, Brazil'
    },
    ijf: {
      lat: -3.7344177, lng: -38.531235,
      name: 'IJF - Instituto Dr. José Frota',
      address: 'Rua Barão do Rio Branco, 1816 - Centro, Fortaleza - CE, 60025-061, Brazil'
    },
    airport: { lat: -3.7787914, lng: -38.540554, name: 'Fortaleza Airport (FOR)' },
    kitecabana: { lat: -3.6272727, lng: -38.723977, name: 'Kitecabana' },
    lecharme: { lat: -3.626476, lng: -38.7282258, name: 'Le Charme (Fri)' },
    armadillo: { lat: -3.6259997, lng: -38.7284723, name: 'Armadillo (Sat)' },
    lasala: { lat: -3.6273067, lng: -38.7275637, name: 'La Sala (Sun)' }
  };
  var MORE = [
    { lat: -3.6263582, lng: -38.7287087, name: 'Muda' },
    { lat: -3.6265443, lng: -38.7281527, name: 'Wayra Surf Bar' },
    { lat: -3.6257576, lng: -38.728361, name: 'Exil' },
    { lat: -3.6262487, lng: -38.7277364, name: 'Casa da Francesinha' }
  ];

  var DINNERS = { '2026-12-18': 'Le Charme', '2026-12-19': 'Armadillo', '2026-12-20': 'La Sala' };
  var DAYPLANS = { '2026-12-19': 'Dune buggy to Mira' };

  /* ---------- helpers ---------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function todayISO() {
    var q = new URLSearchParams(location.search).get('today');
    if (q && /^\d{4}-\d{2}-\d{2}$/.test(q)) return q;
    return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  }
  function dayNum(iso) { var p = iso.split('-').map(Number); return Date.UTC(p[0], p[1] - 1, p[2]) / 86400000; }
  function addDays(iso, n) { var d = new Date((dayNum(iso) + n) * 86400000); return d.toISOString().slice(0, 10); }
  function prettyDate(iso) {
    var d = new Date(dayNum(iso) * 86400000);
    return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
  }
  function time12(hhmm) {
    var p = hhmm.split(':'); var h = +p[0]; var m = p[1];
    var ap = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12;
    return h + ':' + m + ' ' + ap;
  }
  function hourLabel(h) { return h === 12 ? '12p' : (h > 12 ? (h - 12) + 'p' : h + 'a'); }
  function compass(deg) {
    var pts = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
    return pts[Math.round(((deg % 360) + 360) % 360 / 22.5) % 16];
  }
  function band(kn) { return kn < 12 ? 0 : kn < 16 ? 1 : kn < 22 ? 2 : kn < 28 ? 3 : 4; }
  var VERDICT = ['Light. Foil or beach day.', 'Big kite or foil.', 'Good kite day.', 'Strong. Smaller kites.', 'Very strong. Experts only.'];
  var BAND_COLOR = ['#c3d6dd', '#8fd3d6', '#14a3a8', '#0b3a53', '#c8472a'];
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  function uberLink(p, from) {
    var pick = from
      ? '&pickup[latitude]=' + from.lat + '&pickup[longitude]=' + from.lng + '&pickup[nickname]=' + encodeURIComponent(from.name)
      : '&pickup=my_location';
    return 'https://m.uber.com/ul/?action=setPickup' + pick +
      '&dropoff[latitude]=' + p.lat + '&dropoff[longitude]=' + p.lng +
      '&dropoff[nickname]=' + encodeURIComponent(p.name) +
      '&dropoff[formatted_address]=' + encodeURIComponent(p.address);
  }
  function mapsLink(q) { return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q); }

  /* ---------- links ---------- */
  function wireLinks() {
    $all('[data-wa]').forEach(function (a) { a.href = 'https://wa.me/' + a.getAttribute('data-wa'); });
    $all('[data-maps]').forEach(function (a) { a.href = mapsLink(a.getAttribute('data-maps')); });
    $('#uber-home').href = uberLink(PLACES.home, PLACES.airport);
    $('#uber-ijf').href = uberLink(PLACES.ijf);
    $('#gmaps-home').href = mapsLink('R. Olinto Feitosa Costa, 32, Cumbuco, Caucaia - CE, Brazil');
    $('#airport-gmaps').href = mapsLink('Aeroporto Internacional de Fortaleza Pinto Martins');

    var btn = $('#copy-address');
    btn.addEventListener('click', function () {
      var text = $('#uber-address').textContent.trim();
      function done(ok) {
        btn.textContent = ok ? 'Copied ✓' : 'Press and hold the address to copy';
        setTimeout(function () { btn.textContent = 'Copy address'; }, 2200);
      }
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(fallbackCopy(text)); });
      } else { done(fallbackCopy(text)); }
    });
  }
  function fallbackCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      var ok = document.execCommand('copy'); document.body.removeChild(ta); return ok;
    } catch (e) { return false; }
  }

  /* ---------- today ---------- */
  function markToday() {
    var t = todayISO();
    var status = $('#status');
    var d0 = dayNum(TRIP.start), dt = dayNum(t);
    if (dt < d0) {
      var n = d0 - dt;
      status.textContent = 'Arriving Tuesday, Dec 15. ' + (n === 1 ? 'Tomorrow!' : n + ' days to go.');
    } else if (t === TRIP.start) {
      status.textContent = 'Arrival day! Text Brandon when you land.';
    } else if (dt <= dayNum('2026-12-20')) {
      var dinner = DINNERS[t];
      status.textContent = 'Day ' + (dt - d0 + 1) + ' in Cumbuco' + (DAYPLANS[t] ? '. ' + DAYPLANS[t] : '') + (dinner ? '. Tonight: ' + dinner : '');
    } else {
      status.textContent = 'Thanks for coming. Come back soon. 🌊';
    }
    $all('#timeline li').forEach(function (li) {
      var d = li.getAttribute('data-date');
      if (d === t) li.classList.add('today'); else if (dayNum(d) < dt) li.classList.add('past');
    });
    $all('.card[data-date]').forEach(function (c) { if (c.getAttribute('data-date') === t) c.classList.add('today'); });
  }

  /* ---------- forecast ---------- */
  var CACHE_KEY = 'cumbuco-forecast-v1';
  function forecastURL() {
    return 'https://api.open-meteo.com/v1/forecast?latitude=' + SPOT.lat + '&longitude=' + SPOT.lng +
      '&hourly=wind_speed_10m,wind_gusts_10m,wind_direction_10m' +
      '&daily=wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant,sunrise,sunset,temperature_2m_max,precipitation_probability_max,uv_index_max' +
      '&wind_speed_unit=kn&timezone=' + encodeURIComponent(TZ) +
      '&start_date=' + TRIP.start + '&end_date=' + TRIP.end;
  }
  function marineURL() {
    return 'https://marine-api.open-meteo.com/v1/marine?latitude=' + SEA.lat + '&longitude=' + SEA.lng +
      '&hourly=sea_surface_temperature&daily=wave_height_max&timezone=' + encodeURIComponent(TZ) +
      '&start_date=' + TRIP.start + '&end_date=' + marineEnd();
  }
  // the marine API only forecasts about 8 days ahead
  function marineEnd() {
    var limit = addDays(todayISO(), 7);
    return dayNum(limit) < dayNum(TRIP.end) ? (dayNum(limit) < dayNum(TRIP.start) ? TRIP.start : limit) : TRIP.end;
  }
  function getJSON(url, ms) {
    var ctrl = 'AbortController' in window ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, ms || 12000) : null;
    return fetch(url, ctrl ? { signal: ctrl.signal } : {}).then(function (r) {
      if (timer) clearTimeout(timer);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  }
  function saveCache(obj) { try { localStorage.setItem(CACHE_KEY, JSON.stringify(obj)); } catch (e) { /* private mode */ } }
  function loadCache() { try { return JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); } catch (e) { return null; } }

  function loadForecast() {
    var box = $('#forecast'), meta = $('#forecast-meta');
    var weather = getJSON(forecastURL());
    var marine = getJSON(marineURL()).catch(function () { return null; });
    Promise.all([weather, marine]).then(function (res) {
      var payload = { fetchedAt: new Date().toISOString(), weather: res[0], marine: res[1] };
      saveCache(payload);
      render(payload, false);
    }).catch(function () {
      var cached = loadCache();
      if (cached && cached.weather) { render(cached, true); return; }
      box.innerHTML = '<p class="error">Can’t reach the forecast right now. Try again with a connection, or use the Windfinder links below.</p>';
      meta.textContent = '';
    });

    function render(payload, fromCache) {
      try {
        box.innerHTML = buildDays(payload.weather, payload.marine);
        var when = new Date(payload.fetchedAt).toLocaleString('en-US', { timeZone: TZ, weekday: 'short', hour: 'numeric', minute: '2-digit' });
        meta.textContent = (fromCache ? 'Offline. Showing the forecast saved ' : 'Updated ') + when + ' Cumbuco time. Source: Open-Meteo.';
        updateSunFact(payload.weather);
      } catch (e) {
        box.innerHTML = '<p class="error">The forecast came back in an unexpected format. Use the Windfinder links below.</p>';
      }
    }
  }

  function buildDays(w, m) {
    var t = todayISO();
    var H = w.hourly, D = w.daily;
    var hourIdx = {};
    H.time.forEach(function (ts, i) { hourIdx[ts] = i; });
    var sst = {}, waves = {};
    if (m && m.hourly && m.hourly.time) {
      m.hourly.time.forEach(function (ts, i) {
        var v = m.hourly.sea_surface_temperature[i]; if (v == null) return;
        var d = ts.slice(0, 10); (sst[d] = sst[d] || []).push(v);
      });
    }
    if (m && m.daily && m.daily.time) m.daily.time.forEach(function (d, i) { waves[d] = m.daily.wave_height_max[i]; });

    return D.time.map(function (date, di) {
      var speeds = [], dirs = [], gusts = [];
      for (var h = 6; h <= 18; h++) {
        var key = date + 'T' + (h < 10 ? '0' : '') + h + ':00';
        var i = hourIdx[key];
        speeds.push(i == null ? null : H.wind_speed_10m[i]);
        gusts.push(i == null ? null : H.wind_gusts_10m[i]);
        dirs.push(i == null ? null : H.wind_direction_10m[i]);
      }
      // 9 am to 6 pm is the kite day
      var day = speeds.slice(3).filter(function (v) { return v != null; });
      var peak = day.length ? Math.max.apply(null, day) : (D.wind_speed_10m_max[di] || 0);
      var dayGusts = gusts.slice(3).filter(function (v) { return v != null; });
      var gust = dayGusts.length ? Math.max.apply(null, dayGusts) : D.wind_gusts_10m_max[di];
      var dir = D.wind_direction_10m_dominant[di];
      var b = band(Math.round(peak));

      // longest run of 14 kn or more between 9 am and 6 pm
      var best = null, run = null;
      for (var k = 3; k < speeds.length; k++) {
        if (speeds[k] != null && Math.round(speeds[k]) >= 14) { if (!run) run = { s: k, e: k }; else run.e = k; }
        else if (run) { if (!best || run.e - run.s > best.e - best.s) best = run; run = null; }
      }
      if (run && (!best || run.e - run.s > best.e - best.s)) best = run;
      var bestTxt = 'No 14 kn+ window';
      if (best) { var bs = 6 + best.s, be = Math.min(18, 6 + best.e + 1); bestTxt = bs === be ? 'Best around ' + hourLabel(bs) : 'Best ' + hourLabel(bs) + '–' + hourLabel(be); }

      var bars = speeds.map(function (v, idx) {
        if (v == null) return '<div class="bar" style="height:3px;background:#eee"></div>';
        var pct = Math.max(4, Math.min(100, v / 34 * 100));
        var lbl = (idx % 2 === 0) ? '<span>' + Math.round(v) + '</span>' : '';
        return '<div class="bar" title="' + hourLabel(6 + idx) + ': ' + Math.round(v) + ' kn" style="height:' + pct.toFixed(0) + '%;background:' + BAND_COLOR[band(Math.round(v))] + '">' + lbl + '</div>';
      }).join('');
      var hours = speeds.map(function (_, idx) { return '<div>' + (idx % 2 === 0 ? hourLabel(6 + idx) : '') + '</div>'; }).join('');

      var sr = D.sunrise[di] ? time12(D.sunrise[di].slice(11, 16)) : '';
      var ss = D.sunset[di] ? time12(D.sunset[di].slice(11, 16)) : '';
      var tC = D.temperature_2m_max[di];
      var water = sst[date] ? sst[date].reduce(function (a, c) { return a + c; }, 0) / sst[date].length : null;
      var isToday = date === t;
      var tag = isToday ? 'Today' : (DINNERS[date] ? 'Dinner: ' + DINNERS[date] : (date === TRIP.start ? 'Arrival' : ''));

      var meta = [];
      if (gust != null) meta.push('Gusts <b>' + Math.round(gust) + ' kn</b>');
      if (D.precipitation_probability_max[di] != null) meta.push('Rain <b>' + D.precipitation_probability_max[di] + '%</b>');
      if (D.uv_index_max[di] != null) meta.push('UV <b>' + Math.round(D.uv_index_max[di]) + '</b>');
      if (tC != null) meta.push('High <b>' + Math.round(tC) + '°C / ' + Math.round(tC * 9 / 5 + 32) + '°F</b>');
      if (water != null) meta.push('Water <b>' + Math.round(water) + '°C / ' + Math.round(water * 9 / 5 + 32) + '°F</b>');
      if (waves[date] != null) meta.push('Waves <b>' + waves[date].toFixed(1) + ' m</b>');
      if (sr && ss) meta.push('Sun <b>' + sr + ' – ' + ss + '</b>');

      return '<article class="day-card' + (isToday ? ' today' : '') + '" data-date="' + date + '">' +
        '<div class="day-head"><h3>' + esc(prettyDate(date)) + '</h3>' + (tag ? '<span class="tag">' + esc(tag) + '</span>' : '') + '</div>' +
        '<div class="day-main">' +
          '<div class="big">' + Math.round(peak) + ' <small>kn</small></div>' +
          '<svg class="arrow" viewBox="0 0 24 24" aria-hidden="true" style="transform:rotate(' + ((dir + 180) % 360) + 'deg)"><path d="M12 2 L19 20 L12 16 L5 20 Z"/></svg>' +
          '<div><div class="verdict">' + esc(VERDICT[b]) + '</div><div class="muted" style="font-size:14px">From ' + compass(dir) + '. ' + esc(bestTxt) + '</div></div>' +
        '</div>' +
        '<div class="bars" role="img" aria-label="Hourly wind from 6 am to 6 pm, peak ' + Math.round(peak) + ' knots">' + bars + '</div>' +
        '<div class="hours" aria-hidden="true">' + hours + '</div>' +
        '<div class="meta">' + meta.map(function (m) { return '<span>' + m + '</span>'; }).join('') + '</div>' +
      '</article>';
    }).join('');
  }

  function updateSunFact(w) {
    var li = $('#fact-sun');
    if (!li || !w || !w.daily || !w.daily.sunrise || !w.daily.sunrise.length) return;
    var sr = time12(w.daily.sunrise[0].slice(11, 16));
    var ss = time12(w.daily.sunset[0].slice(11, 16));
    li.textContent = 'At 3.6° south, sunrise and sunset barely move all year. This week: ' + sr + ' to ' + ss + '.';
  }

  /* ---------- maps ---------- */
  function initMaps() {
    if (!window.L) {
      $all('.map').forEach(function (el) {
        el.innerHTML = '<p class="error" style="margin:12px">Map needs a connection. Use the Google Maps links instead.</p>';
        el.style.height = 'auto';
      });
      return;
    }
    var tiles = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
    var attr = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
    var touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    var opts = { scrollWheelZoom: false, dragging: !touch, tap: false, zoomControl: true };

    var am = L.map('airport-map', opts).setView([PLACES.airport.lat, PLACES.airport.lng], 16);
    L.tileLayer(tiles, { maxZoom: 19, attribution: attr }).addTo(am);
    L.circleMarker([PLACES.airport.lat, PLACES.airport.lng], { radius: 9, color: '#0b3a53', weight: 3, fillColor: '#ffd166', fillOpacity: 1 })
      .addTo(am).bindTooltip('Terminal. Uber: Door 6, Level 1 curb', { permanent: true, direction: 'top', offset: [0, -8] });

    var vm = L.map('village-map', opts);
    L.tileLayer(tiles, { maxZoom: 19, attribution: attr }).addTo(vm);
    var pts = [];
    function pin(p, fill, dir) {
      pts.push([p.lat, p.lng]);
      L.circleMarker([p.lat, p.lng], { radius: 8, color: '#0b3a53', weight: 2, fillColor: fill, fillOpacity: 1 })
        .addTo(vm).bindTooltip(p.name, { permanent: true, direction: dir || 'top', offset: [0, -6] });
    }
    pin({ lat: PLACES.home.lat, lng: PLACES.home.lng, name: 'Home' }, '#ffd166', 'right');
    pin(PLACES.lecharme, '#14a3a8', 'left');
    pin(PLACES.armadillo, '#14a3a8', 'top');
    pin(PLACES.lasala, '#14a3a8', 'bottom');
    MORE.forEach(function (p) {
      pts.push([p.lat, p.lng]);
      L.circleMarker([p.lat, p.lng], { radius: 6, color: '#0b3a53', weight: 2, fillColor: '#fff', fillOpacity: 1 })
        .addTo(vm).bindTooltip(p.name, { direction: 'top', offset: [0, -5] });
    });
    vm.fitBounds(pts, { paddingTopLeft: [100, 40], paddingBottomRight: [70, 40], maxZoom: 17 });
  }

  /* ---------- boot ---------- */
  function boot() {
    wireLinks();
    markToday();
    loadForecast();
    try { initMaps(); } catch (e) { /* maps are optional */ }
    if ('serviceWorker' in navigator && location.protocol === 'https:') {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
