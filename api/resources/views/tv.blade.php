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
.tone-3 { background: #1f4fa3; background-image: -webkit-radial-gradient(85% 0%, circle, #3a6cc8, #1f4fa3 45%, #132f66); background-image: radial-gradient(circle at 85% 0%, #3a6cc8, #1f4fa3 45%, #132f66); }
.row { display: -webkit-box; display: -webkit-flex; display: flex; -webkit-box-align: center; -webkit-align-items: center; align-items: center; }
.grow { -webkit-box-flex: 1; -webkit-flex: 1 1 0; flex: 1 1 0; min-width: 0; min-height: 0; }
.fix { -webkit-flex-shrink: 0; flex-shrink: 0; }
.cut { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.bold { font-weight: 800; }
.disp, h1 { font-family: "Baloo 2", "Plus Jakarta Sans", "Segoe UI", Roboto, Arial, sans-serif; letter-spacing: -0.01em; }
.trophy { width: 1.4rem; height: 1.4rem; margin-right: .6rem; vertical-align: -.2rem; }
.gold { color: #ffffff; }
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
.photo { display: inline-block; border-radius: 24%; background: #fffcf3; border: .18rem solid #fffcf3; }
.leader .photo { border-width: .35rem; }

/* Tema 2: panggung juara. Lampu sorot, podium, dan maskot. */
.th-panggung { background: #8e1219; background-image: -webkit-radial-gradient(35% 15%, circle, #e8453c, #a81c20 40%, #4d0a10); background-image: radial-gradient(circle at 35% 15%, #e8453c, #a81c20 40%, #4d0a10); }
.th-panggung.tone-1 { background: #0d6431; background-image: -webkit-radial-gradient(35% 15%, circle, #2fb364, #0f6b35 40%, #05341a); background-image: radial-gradient(circle at 35% 15%, #2fb364, #0f6b35 40%, #05341a); }
.th-panggung.tone-2 { background: #1f3f8f; background-image: -webkit-radial-gradient(35% 15%, circle, #4f82e6, #1f4fa3 40%, #0d2250); background-image: radial-gradient(circle at 35% 15%, #4f82e6, #1f4fa3 40%, #0d2250); }
.th-panggung.tone-3 { background: #a34a14; background-image: -webkit-radial-gradient(35% 15%, circle, #e08430, #a34a14 40%, #5a270a); background-image: radial-gradient(circle at 35% 15%, #e08430, #a34a14 40%, #5a270a); }
.th-panggung main.row { margin: 1rem 0 1.4rem; }
.stage { position: relative; overflow: hidden; }
.stage h1 { font-size: 3.4rem; margin-top: 0; }
.stage .kicker { font-size: 1.3rem; }
.mascot { position: absolute; left: 0; bottom: 0; width: 12.5rem; height: auto; -webkit-animation: bounce 2.4s ease-in-out infinite; animation: bounce 2.4s ease-in-out infinite; }
@-webkit-keyframes bounce { 0%, 100% { -webkit-transform: translateY(0); } 50% { -webkit-transform: translateY(-.7rem); } }
@keyframes bounce { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-.7rem); } }
.podiums { position: absolute; left: 13rem; right: 0; bottom: 0; display: -webkit-box; display: -webkit-flex; display: flex; -webkit-box-align: end; -webkit-align-items: flex-end; align-items: flex-end; }
.pod { position: relative; width: 33.33%; padding: 0 .5rem; text-align: center; }
.face { line-height: 1; }
.pod .photo { border-width: .45rem; border-color: #ffd65a; border-radius: 50%; }
.pod-2 .photo { border-color: #e4e8ee; }
.pod-3 .photo { border-color: #e2a067; }
.crown { display: block; width: 0; height: 0; margin: 0 auto .5rem; border-left: 1.8rem solid transparent; border-right: 1.8rem solid transparent; border-bottom: 1.4rem solid #ffd65a; }
.podname { margin-top: .7rem; font-size: 1.8rem; line-height: 1.25; }
.podscore { font-size: 2.3rem; line-height: 1.15; }
.pod-1 .podname { font-size: 2.2rem; }
.pod-1 .podscore { font-size: 3rem; }
.block { margin-top: .6rem; border-radius: 1rem 1rem 0 0; font-size: 3.4rem; font-weight: 800; line-height: 1; padding-top: .7rem; color: #5b3a00; background: #ffd65a; height: 9rem; }
.pod-2 .block { height: 6.4rem; background: #dfe4ea; color: #39424e; }
.pod-3 .block { height: 4.8rem; background: #dd9b62; color: #4b2607; }
.side { width: 36%; margin-left: 2rem; -webkit-box-pack: start; -webkit-justify-content: flex-start; justify-content: flex-start; }
.side .detail { display: none; }
.side .pname { font-size: 1.6rem; }
.side .pscore { min-width: 0; font-size: 1.8rem; }
.side li { max-height: 5.4rem; }
.sidetitle { font-size: 1.5rem; padding: .3rem 1rem .8rem; }
.stage-empty { -webkit-box-pack: center; -webkit-justify-content: center; justify-content: center; }
.stage-empty .empty { margin: auto; }
.stage-empty .small, .th-neon .empty .small { color: inherit; opacity: .8; }

/* Tema 3: malam neon. Gelap, garis menyala, batang skor. Warna menyala berganti tiap papan. */
.th-neon { background: #07091a; background-image: none; color: #eaf6ff; }
.th-neon .clock, .th-neon h1 { color: #4df3ff; text-shadow: 0 0 1.2rem rgba(77, 243, 255, .7); }
.th-neon .kicker { color: #ff7fd0; opacity: 1; text-transform: uppercase; letter-spacing: .18em; font-size: 1.2rem; }
.neonmain { display: -webkit-box; display: -webkit-flex; display: flex; -webkit-box-orient: vertical; -webkit-flex-direction: column; flex-direction: column; margin: 1rem 0 1.4rem; }
.neonmain h1 { margin: 0 0 .8rem; font-size: 3.6rem; }
.neonmain .empty { margin: auto; }
.neonlist { display: -webkit-box; display: -webkit-flex; display: flex; -webkit-box-orient: vertical; -webkit-flex-direction: column; flex-direction: column; }
.neonlist li { position: relative; max-height: 5rem; margin-bottom: .4rem; padding: 0 1.2rem; border-radius: .6rem; border: .12rem solid rgba(77, 243, 255, .35); background: rgba(255, 255, 255, .04); overflow: hidden; }
.neonlist li > * { position: relative; margin-right: 1.2rem; }
.neonlist li > *:last-child { margin-right: 0; }
.neonlist li > .glow { position: absolute; left: 0; top: 0; bottom: 0; margin: 0; background: rgba(77, 243, 255, .2); border-right: .25rem solid #4df3ff; }
.neonlist li.top { border-color: #ff5fc4; box-shadow: 0 0 1.4rem rgba(255, 95, 196, .55); }
.neonlist li.top > .glow { background: rgba(255, 95, 196, .28); border-right-color: #ff5fc4; }
.th-neon .rank, .th-neon .rank.podium { color: #ffe45c; }
.th-neon .detail { color: rgba(234, 246, 255, .75); }
.th-neon .pscore { color: #ffffff; min-width: 8rem; }
.th-neon .play { background: #ffe45c; color: #07091a; }
.th-neon .photo { border-color: #4df3ff; }
.th-neon .news { background: transparent; border: .12rem solid rgba(255, 95, 196, .6); }
.th-neon .bar span { background: #4df3ff; }
.th-neon.tone-1 .clock, .th-neon.tone-1 h1 { color: #7dff8a; text-shadow: 0 0 1.2rem rgba(125, 255, 138, .7); }
.th-neon.tone-2 .clock, .th-neon.tone-2 h1 { color: #ffb14a; text-shadow: 0 0 1.2rem rgba(255, 177, 74, .7); }
.th-neon.tone-3 .clock, .th-neon.tone-3 h1 { color: #c99bff; text-shadow: 0 0 1.2rem rgba(201, 155, 255, .7); }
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
