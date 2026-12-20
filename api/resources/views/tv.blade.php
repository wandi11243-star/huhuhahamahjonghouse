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
<script src="/tv.js"></script>
</body>
</html>
@endverbatim
