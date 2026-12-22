/* Papan TV (/tv). Hanya ES5: dijalankan juga oleh browser bawaan TV yang tua. Disajikan oleh TvController::script. */
/* Kalau ada yang gagal di browser TV, tampilkan pesannya di layar supaya bisa difoto. */
window.onerror = function (msg, src, line) {
  var w = document.getElementById('wait');
  if (w) { w.innerHTML = ''; w.appendChild(document.createTextNode('Papan gagal dimuat: ' + msg + ' (baris ' + line + ')')); }
};
(function () {
  var TILES = { chun: ['中', '#e3312b'], hatsu: ['發', '#138a3f'], haku: ['', ''], east: ['東', '#2a1512'], south: ['南', '#2a1512'], west: ['西', '#2a1512'], north: ['北', '#2a1512'] };
  var root = document.getElementById('tv');
  var data = null;
  var venue = { name: 'Huhuhaha Mahjong House', logo: '/icon-192.png' };
  var step = 0;
  var unit = 12.8;
  var timer = null;
  var seconds = 0;
  var failures = 0;

  function measure() {
    unit = Math.min(window.innerWidth / 100, window.innerHeight / 56.25);
    document.documentElement.style.fontSize = unit + 'px';
  }

  function get(path, done) {
    var x = new XMLHttpRequest();
    x.open('GET', '/api/v1' + path, true);
    x.setRequestHeader('Accept', 'application/json');
    x.onreadystatechange = function () {
      if (x.readyState !== 4) { return; }
      var body = null;
      if (x.status >= 200 && x.status < 300) {
        try { body = JSON.parse(x.responseText).data; } catch (e) { body = null; }
      }
      done(body, x.status);
    };
    x.send();
  }

  /* Waktu server: "2026-12-06 10:30:00.123" (UTC tanpa zona) atau ISO 8601. */
  function serverTime(v) {
    if (!v) { return NaN; }
    var s = String(v);
    if (!/(Z|[+-]\d{2}:?\d{2})$/.test(s)) { s = s.replace(' ', 'T') + (s.indexOf('T') > -1 || s.indexOf(' ') > -1 ? 'Z' : 'T00:00:00Z'); }
    var ms = Date.parse(s);
    if (isNaN(ms)) {
      var m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(Z|([+-])(\d{2}):?(\d{2}))$/.exec(s);
      if (!m) { return NaN; }
      ms = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0));
      if (m[7] !== 'Z') { ms -= (m[8] === '-' ? -1 : 1) * (+m[9] * 60 + +m[10]) * 60000; }
    }
    return ms;
  }

  /* WIB = UTC+7, tanpa musim panas, jadi dihitung sendiri (Intl di TV lama sering tidak lengkap). */
  function wib(ms) { return new Date(ms + 7 * 3600000); }
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function clock(ms) { var d = wib(ms); return two(d.getUTCHours()) + '.' + two(d.getUTCMinutes()); }
  var DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  var MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  function day(v) { var d = wib(serverTime(v)); return DAYS[d.getUTCDay()] + ', ' + d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()]; }

  function thousands(n) {
    var v = Math.round(Math.abs(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return (n < 0 ? '-' : '') + v;
  }
  function durasi(min) {
    var m = Math.max(0, Math.round(min));
    return m >= 60 ? Math.floor(m / 60) + 'j ' + two(m % 60) + 'm' : m + 'm';
  }
  function score(slide, r) {
    var n = Number(r.points) || 0;
    if (slide.unit === 'menit') { return durasi(n); }
    if (slide.unit === 'poin') { return thousands(n) + ' poin'; }
    return (n > 0 ? '+' : '') + thousands(n);
  }
  function detail(r) {
    var out = [];
    if (r.games) { out.push(r.games + ' game'); }
    if (r.wins) { out.push(r.wins + ' menang'); }
    return out.join(', ');
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) { e.className = cls; }
    if (text !== undefined && text !== null) { e.appendChild(document.createTextNode(String(text))); }
    return e;
  }
  function add(parent) {
    for (var i = 1; i < arguments.length; i++) { if (arguments[i]) { parent.appendChild(arguments[i]); } }
    return parent;
  }
  function img(src, cls) {
    var e = el('img', cls);
    e.src = src;
    e.alt = '';
    return e;
  }
  /* Foto profil member. Kalau gagal dimuat, diganti ubin supaya tidak ada kotak kosong di TV. */
  function photo(id, size) {
    var p = img('/api/v1/public/photo/' + id + '.jpg', 'photo fix');
    p.style.width = size + 'px';
    p.style.height = size + 'px';
    p.onerror = function () { p.onerror = null; if (p.parentNode) { p.parentNode.replaceChild(avatar('chun', size), p); } };
    return p;
  }
  function avatar(id, size) {
    if (/^f-[a-z0-9]{14}$/.test(String(id))) { return photo(id, size); }
    var t = TILES[id] || TILES.chun;
    var a = el('span', 'avatar fix', id === 'haku' ? null : t[0]);
    a.setAttribute('aria-hidden', 'true');
    a.style.width = Math.round(size * 0.78) + 'px';
    a.style.height = size + 'px';
    a.style.lineHeight = size + 'px';
    a.style.fontSize = Math.round(size * 0.52) + 'px';
    a.style.borderRadius = Math.round(size * 0.16) + 'px';
    a.style.boxShadow = '0 ' + Math.max(2, Math.round(size * 0.08)) + 'px 0 #138A3F';
    a.style.color = t[1];
    if (id === 'haku') { add(a, el('span', 'haku')); }
    return a;
  }

  /* Ikon piala (sama dengan ikon trophy di aplikasi), digambar sebagai SVG supaya tidak butuh font ikon. */
  var TROPHY = '<svg class="trophy" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
    + '<path d="M10 14.66v1.626a2 2 0 0 1-.976 1.696A5 5 0 0 0 7 21.978"/><path d="M14 14.66v1.626a2 2 0 0 0 .976 1.696A5 5 0 0 1 17 21.978"/>'
    + '<path d="M18 9h1.5a1 1 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z"/><path d="M6 9H4.5a1 1 0 0 1 0-5H6"/></svg>';
  function trophyLine() {
    var p = el('p', 'tag gold');
    p.innerHTML = TROPHY;
    p.appendChild(document.createTextNode('Peringkat 1'));
    return p;
  }

  function slides() { return (data && data.slides) || []; }
  function comingName(s) { return s.key.indexOf('bulan-') === 0 ? s.title + ' bulan ini' : s.title; }

  function news() {
    var d = data;
    var out = ['Mau namamu ada di sini? Scan QR di meja, lalu duduk.'];
    if (d.live && d.live.length) {
      var parts = [];
      for (var i = 0; i < d.live.length && i < 3; i++) {
        var m = d.live[i];
        parts.push(m.name + ': ' + m.hands + ' hand, ' + durasi(Math.max(0, Math.round((Date.now() - serverTime(m.started_at)) / 60000))));
      }
      out.push(d.live.length + ' dari ' + d.tables + ' meja sedang main. ' + parts.join(' · '));
    }
    if (d.next_event) { out.push('Acara berikutnya: ' + d.next_event.name + ', ' + day(d.next_event.starts_at)); }
    if (d.champion) { out.push('Juara musim lalu: ' + d.champion.nickname); }
    return out;
  }

  function empty(src) {
    return add(el('div', 'empty'), img(src), el('p', 'big bold', 'Papan masih kosong'), el('p', 'small', 'Pemenang pertama langsung jadi peringkat 1.'));
  }
  function rowOf(slide, r, i, size) {
    var li = el('li', 'row grow' + (r.rank === 1 ? ' top' : i % 2 ? ' alt' : ''));
    return add(li, el('b', 'rank fix disp' + (r.rank <= 3 ? ' podium' : ''), r.rank), avatar(r.avatar, Math.round(unit * size)), el('span', 'pname grow cut', r.nickname),
      r.playing ? el('span', 'play fix', 'Main') : null, el('span', 'detail fix', detail(r)), el('b', 'pscore fix disp', score(slide, r)));
  }
  function heading(slide) {
    return add(el('div', 'heading fix'), el('p', 'kicker', 'Peringkat ' + String(slide.label).toLowerCase()), el('h1', null, slide.title));
  }

  /* Tema 1, klasik: juara di kiri, papan putih di kanan. */
  function klasik(slide) {
    var leader = slide.rows[0];
    var left = add(el('div', 'left fix'), el('p', 'kicker', 'Peringkat ' + String(slide.label).toLowerCase()), el('h1', null, slide.title));
    if (leader) {
      add(left, add(el('div', 'leader row'), avatar(leader.avatar, Math.round(unit * 8)), add(el('div', 'info grow'),
        trophyLine(), el('p', 'name bold cut', leader.nickname), el('p', 'score bold gold disp', score(slide, leader)))));
    }
    var board = el('section', 'board grow');
    board.setAttribute('aria-label', slide.title);
    if (!slide.rows.length) {
      add(board, empty(venue.logo));
    } else {
      var ol = el('ol');
      for (var i = 0; i < slide.rows.length; i++) { add(ol, rowOf(slide, slide.rows[i], i, 2.1)); }
      add(board, ol);
    }
    return add(el('main', 'row grow'), left, board);
  }

  /* Tema 2, panggung juara: podium 2-1-3 dengan foto besar dan maskot, sisanya di papan kanan. */
  function panggung(slide) {
    if (!slide.rows.length) { return add(el('main', 'row grow stage-empty'), empty('/maskot.svg')); }
    var stage = el('div', 'stage grow');
    var podium = el('div', 'podiums');
    var order = [1, 0, 2];
    for (var i = 0; i < order.length; i++) {
      var place = order[i];
      var r = slide.rows[place];
      var col = el('div', 'pod pod-' + (place + 1));
      if (r) {
        add(col, place === 0 ? el('span', 'crown') : null, add(el('div', 'face'), avatar(r.avatar, Math.round(unit * (place === 0 ? 10.5 : 8)))),
          el('p', 'podname bold cut', r.nickname), el('p', 'podscore bold disp', score(slide, r)));
      }
      add(podium, add(col, el('div', 'block disp', r ? r.rank : place + 1)));
    }
    add(stage, heading(slide), img('/maskot.svg', 'mascot'), podium);
    var main = add(el('main', 'row grow'), stage);
    if (slide.rows.length > 3) {
      var ol = el('ol');
      for (var k = 3; k < slide.rows.length; k++) { add(ol, rowOf(slide, slide.rows[k], k, 2.6)); }
      add(main, add(el('section', 'board side fix'), el('p', 'sidetitle bold', 'Pengejar'), ol));
    }
    return main;
  }

  /* Tema 3, malam neon: papan skor gelap selebar layar, panjang batang mengikuti skor. */
  function neon(slide) {
    var main = add(el('main', 'neonmain grow'), heading(slide));
    if (!slide.rows.length) { return add(main, empty('/maskot.svg')); }
    var most = 1;
    var i;
    for (i = 0; i < slide.rows.length; i++) { most = Math.max(most, Number(slide.rows[i].points) || 0); }
    var ol = el('ol', 'neonlist grow');
    for (i = 0; i < slide.rows.length; i++) {
      var li = rowOf(slide, slide.rows[i], i, slide.rows.length > 7 ? 2.2 : 2.8);
      var glow = el('span', 'glow');
      glow.style.width = Math.max(2, Math.round(100 * Math.max(0, Number(slide.rows[i].points) || 0) / most)) + '%';
      li.insertBefore(glow, li.firstChild);
      add(ol, li);
    }
    return add(main, ol);
  }

  function render() {
    var list = slides();
    if (!data || !list.length) { return; }
    var at = step % list.length;
    var slide = list[at];
    var theme = data.theme === 'panggung' || data.theme === 'neon' ? data.theme : 'klasik';
    root.className = 'tv th-' + theme + ' tone-' + (at % 4);
    root.innerHTML = '';

    var clockEl = el('p', 'clock bold disp', clock(Date.now()) + ' ');
    clockEl.id = 'clock';
    add(clockEl, el('small', null, 'WIB'));
    add(root, add(el('header', 'row fix'), add(el('div', 'row'), img(venue.logo), el('p', 'venue bold', venue.name)), clockEl));

    add(root, theme === 'panggung' ? panggung(slide) : theme === 'neon' ? neon(slide) : klasik(slide));

    var lines = news();
    var foot = el('div', 'foot row');
    if (list.length > 1) {
      var coming = [];
      for (var k = 1; k < list.length; k++) { coming.push(comingName(list[(at + k) % list.length])); }
      var fill = el('span');
      var bar = add(el('span', 'bar fix'), fill);
      bar.setAttribute('aria-hidden', 'true');
      add(foot, el('p', 'dim cut grow', 'Berikutnya: ' + coming.join(' · ')), bar);
      fill.style.webkitAnimationDuration = seconds + 's';
      fill.style.animationDuration = seconds + 's';
      setTimeout(function () { fill.className = 'go'; }, 30);
    }
    add(foot, el('p', 'dim fix', 'Tanpa taruhan. Main buat seru.'));
    add(root, add(el('footer', 'fix'), el('p', 'news cut', lines[step % lines.length]), foot));
  }

  function run() {
    if (timer) { clearInterval(timer); }
    timer = setInterval(function () { step++; render(); }, seconds * 1000);
  }

  function load() {
    get('/public/tv', function (d, status) {
      if (d) {
        failures = 0;
        var first = !data || data.theme !== d.theme;
        data = d;
        var s = d.slide_seconds || 15;
        if (s !== seconds) { seconds = s; run(); }
        if (first) { render(); }
      } else if (++failures >= 2 && !data) {
        var w = document.getElementById('wait');
        if (w) { w.innerHTML = ''; w.appendChild(document.createTextNode('Papan belum bisa dimuat (kode ' + status + '). Mencoba lagi...')); }
      }
    });
  }

  measure();
  window.addEventListener('resize', function () { measure(); render(); });
  get('/public/venue', function (v) {
    if (v) {
      if (v.name) { venue.name = v.name; }
      if (v.logo) { venue.logo = v.logo; }
      render();
    }
  });
  load();
  setInterval(load, 10000);
  setInterval(function () { var c = document.getElementById('clock'); if (c && c.firstChild) { c.firstChild.nodeValue = clock(Date.now()) + ' '; } }, 10000);
  /* Muat ulang sekali sehari supaya versi baru halaman ini ikut terpasang di TV yang menyala terus. */
  setTimeout(function () { window.location.reload(); }, 24 * 3600000);
})();
