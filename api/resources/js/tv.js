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
  function avatar(id, size) {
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

  function render() {
    var list = slides();
    if (!data || !list.length) { return; }
    var at = step % list.length;
    var slide = list[at];
    var leader = slide.rows[0];
    root.className = 'tv tone-' + (at % 4);
    root.innerHTML = '';

    var clockEl = el('p', 'clock bold disp', clock(Date.now()) + ' ');
    clockEl.id = 'clock';
    add(clockEl, el('small', null, 'WIB'));
    add(root, add(el('header', 'row fix'), add(el('div', 'row'), img(venue.logo), el('p', 'venue bold', venue.name)), clockEl));

    var left = add(el('div', 'left fix'), el('p', 'kicker', 'Peringkat ' + String(slide.label).toLowerCase()), el('h1', null, slide.title));
    if (leader) {
      add(left, add(el('div', 'leader row'), avatar(leader.avatar, Math.round(unit * 8)), add(el('div', 'info grow'),
        trophyLine(), el('p', 'name bold cut', leader.nickname), el('p', 'score bold gold disp', score(slide, leader)))));
    }

    var board = el('section', 'board grow');
    board.setAttribute('aria-label', slide.title);
    if (!slide.rows.length) {
      add(board, add(el('div', 'empty'), img(venue.logo), el('p', 'big bold', 'Papan masih kosong'), el('p', 'small', 'Pemenang pertama langsung jadi peringkat 1.')));
    } else {
      var ol = el('ol');
      for (var i = 0; i < slide.rows.length; i++) {
        var r = slide.rows[i];
        var li = el('li', 'row grow' + (r.rank === 1 ? ' top' : i % 2 ? ' alt' : ''));
        add(li, el('b', 'rank fix disp' + (r.rank <= 3 ? ' podium' : ''), r.rank), avatar(r.avatar, Math.round(unit * 2.1)), el('span', 'pname grow cut', r.nickname),
          r.playing ? el('span', 'play fix', 'Main') : null, el('span', 'detail fix', detail(r)), el('b', 'pscore fix disp', score(slide, r)));
        add(ol, li);
      }
      add(board, ol);
    }
    add(root, add(el('main', 'row grow'), left, board));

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
        var first = !data;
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
