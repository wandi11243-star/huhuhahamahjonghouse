@verbatim
<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#0F6E36">
<title>Papan TV - Huhu Haha Mahjong House</title>
<link rel="icon" href="/favicon.png" type="image/png">
<!--
  Papan TV tanpa Nuxt, supaya jalan juga di browser bawaan TV yang sudah tua (webOS, Tizen, Android TV lama).
  Hanya ES5 dan CSS lama: tanpa var(), min(), grid, atau fetch. Ukuran pakai rem; JS mengatur font-size html
  ke 1% lebar layar 16:9 yang muat, jadi isi tidak pernah keluar layar.
-->
<style>
html, body { margin: 0; padding: 0; height: 100%; overflow: hidden; }
body { font-family: "Plus Jakarta Sans", "Segoe UI", Roboto, Arial, sans-serif; -webkit-font-smoothing: antialiased; color: #fffcf3; background: #084a24; }
* { box-sizing: border-box; }
p, h1, ol { margin: 0; padding: 0; }
ol { list-style: none; }
.tv { display: -webkit-box; display: -webkit-flex; display: flex; -webkit-box-orient: vertical; -webkit-flex-direction: column; flex-direction: column; height: 100%; padding: 2.2rem 3rem; }
.tone-0 { background: #0f6b35; background-image: -webkit-radial-gradient(85% 0%, circle, #1f9a4f, #0f6b35 45%, #084a24); background-image: radial-gradient(circle at 85% 0%, #1f9a4f, #0f6b35 45%, #084a24); }
.tone-1 { background: #a81c20; background-image: -webkit-radial-gradient(85% 0%, circle, #d8322f, #a81c20 45%, #6e1014); background-image: radial-gradient(circle at 85% 0%, #d8322f, #a81c20 45%, #6e1014); }
.tone-2 { background: #5f2249; background-image: -webkit-radial-gradient(85% 0%, circle, #8a3a6b, #5f2249 45%, #3b122c); background-image: radial-gradient(circle at 85% 0%, #8a3a6b, #5f2249 45%, #3b122c); }
.tone-3 { background: #7a4d0e; background-image: -webkit-radial-gradient(85% 0%, circle, #a8701a, #7a4d0e 45%, #4c2e06); background-image: radial-gradient(circle at 85% 0%, #a8701a, #7a4d0e 45%, #4c2e06); }
.row { display: -webkit-box; display: -webkit-flex; display: flex; -webkit-box-align: center; -webkit-align-items: center; align-items: center; }
.grow { -webkit-box-flex: 1; -webkit-flex: 1 1 0; flex: 1 1 0; min-width: 0; min-height: 0; }
.fix { -webkit-flex-shrink: 0; flex-shrink: 0; }
.cut { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.bold { font-weight: 800; }
.disp, h1 { font-family: "Baloo 2", "Plus Jakarta Sans", "Segoe UI", Roboto, Arial, sans-serif; letter-spacing: -0.01em; }
.trophy { width: 1.4rem; height: 1.4rem; margin-right: .6rem; vertical-align: -.2rem; }
.gold { color: #ffc21a; }
.dim { opacity: .8; }
header { -webkit-box-pack: justify; -webkit-justify-content: space-between; justify-content: space-between; }
header img { height: 5rem; width: auto; margin-right: 1.2rem; }
.venue { font-size: 2rem; }
.clock { font-size: 3rem; line-height: 1; }
.clock small { font-size: 1.2rem; font-weight: 600; opacity: .7; }
main.row { margin: 1.8rem 0; -webkit-box-align: stretch; -webkit-align-items: stretch; align-items: stretch; }
.left { width: 43%; margin-right: 2.4rem; display: -webkit-box; display: -webkit-flex; display: flex; -webkit-box-orient: vertical; -webkit-flex-direction: column; flex-direction: column; }
.kicker { font-size: 1.5rem; font-weight: 600; opacity: .8; }
h1 { margin-top: .3rem; font-size: 4.6rem; line-height: 1.05; font-weight: 800; }
.leader { margin-top: auto; padding: 2rem; border-radius: 1.6rem; background: rgba(0, 0, 0, .25); }
.leader .info { margin-left: 2rem; }
.leader .tag { font-size: 1.4rem; font-weight: 600; }
.leader .name { font-size: 3rem; line-height: 1.2; }
.leader .score { font-size: 4rem; line-height: 1; }
.board { background: #fff; color: #2a1512; border-radius: 1.6rem; padding: 1.2rem; overflow: hidden; display: -webkit-box; display: -webkit-flex; display: flex; -webkit-box-orient: vertical; -webkit-flex-direction: column; flex-direction: column; -webkit-box-pack: center; -webkit-justify-content: center; justify-content: center; }
.board ol { -webkit-box-flex: 1; -webkit-flex: 1 1 0; flex: 1 1 0; min-height: 0; display: -webkit-box; display: -webkit-flex; display: flex; -webkit-box-orient: vertical; -webkit-flex-direction: column; flex-direction: column; }
.board li { max-height: 4.6rem; padding: 0 1rem; border-radius: .8rem; }
.board li > * { margin-right: 1rem; }
.board li > *:last-child { margin-right: 0; }
.board li.alt { background: rgba(251, 243, 232, .6); }
.board li.top { background: rgba(255, 194, 26, .3); }
.rank { width: 2.4rem; font-size: 1.9rem; color: rgba(42, 21, 18, .6); }
.rank.podium { color: #d11f2a; }
.pname { font-size: 1.7rem; font-weight: 700; }
.play { background: #0f6e36; color: #fffcf3; border-radius: 99rem; padding: 0 .8rem; font-size: 1rem; font-weight: 700; }
.detail { font-size: 1.1rem; color: rgba(42, 21, 18, .7); }
.pscore { min-width: 6rem; text-align: right; font-size: 2rem; }
.empty { text-align: center; }
.empty img { height: 12rem; width: auto; }
.empty .big { margin-top: 1.5rem; font-size: 2.4rem; }
.empty .small { font-size: 1.4rem; color: rgba(42, 21, 18, .7); }
.avatar { display: inline-block; background: #fffcf3; color: #2a1512; text-align: center; font-family: "Noto Serif CJK SC", "Noto Serif", serif; font-weight: 700; line-height: 1; position: relative; }
.avatar .haku { position: absolute; left: 22%; top: 17%; width: 56%; height: 66%; border: 2px solid #1f4fa3; }
.news { padding: .9rem 1.5rem; border-radius: 1rem; background: rgba(0, 0, 0, .25); font-size: 1.5rem; font-weight: 600; }
.foot { margin-top: 1.2rem; font-size: 1.15rem; }
.foot .dim { opacity: .85; }
.bar { width: 8rem; height: .4rem; margin: 0 2rem; border-radius: 99rem; background: rgba(255, 255, 255, .25); overflow: hidden; }
.bar span { display: block; height: 100%; width: 0; border-radius: 99rem; background: #fffcf3; }
.bar span.go { -webkit-animation-name: fill; animation-name: fill; -webkit-animation-timing-function: linear; animation-timing-function: linear; -webkit-animation-fill-mode: both; animation-fill-mode: both; }
@-webkit-keyframes fill { from { width: 0; } to { width: 100%; } }
@keyframes fill { from { width: 0; } to { width: 100%; } }
.wait { margin: auto; font-size: 2rem; text-align: center; }
</style>
@endverbatim
@if ($fonts !== '')
<style>{!! $fonts !!}</style>
@endif
@verbatim
</head>
<body>
<div id="tv" class="tv tone-0"><p class="wait" id="wait">Memuat papan...</p></div>
<script>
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
      done(body);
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
    get('/public/tv', function (d) {
      if (d) {
        failures = 0;
        var first = !data;
        data = d;
        var s = d.slide_seconds || 15;
        if (s !== seconds) { seconds = s; run(); }
        if (first) { render(); }
      } else if (++failures >= 3 && !data) {
        var w = document.getElementById('wait');
        if (w) { w.innerHTML = ''; w.appendChild(document.createTextNode('Papan belum bisa dimuat. Mencoba lagi...')); }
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
</script>
</body>
</html>
@endverbatim
