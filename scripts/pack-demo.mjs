// Menggabungkan hasil build demo menjadi dua file HTML yang bisa dibuka langsung.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, unlinkSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
const dir = 'dist-demo/assets'
const files = readdirSync(dir)
const js = readFileSync(`${dir}/${files.find((f) => f.endsWith('.js'))}`, 'utf8').replace(/<\/script/g, '<\\/script')
const css = readFileSync(`${dir}/${files.find((f) => f.endsWith('.css'))}`, 'utf8')
const base = readFileSync('dist-demo/demo.html', 'utf8').replace(/<script[^>]*src=[^>]*><\/script>/g, '').replace(/<link[^>]*rel="stylesheet"[^>]*assets[^>]*>/g, '').replace(/<link rel="modulepreload"[^>]*>/g, '')
mkdirSync('demo-out', { recursive: true })
const page = (pre) => base.replace('</head>', () => `<style>${css}</style></head>`)
  .replace('</body>', () => `<script>${pre}</script><script type="module">${js}</script></body>`)

// 1. Buat data riwayat 30 hari sekali di Chromium, simpan sebagai database siap pakai.
const { chromium } = createRequire(import.meta.url)('playwright')
writeFileSync('demo-out/_snap.html', page('window.__HH_MAKE_SNAP=true'))
const browser = await chromium.launch()
const tab = await browser.newPage()
tab.on('pageerror', (e) => console.error('snapshot:', e.message))
await tab.goto('file://' + resolve('demo-out/_snap.html'))
await tab.waitForFunction(() => window.__HH_SNAP_OUT, null, { timeout: 180000, polling: 500 })
const snap = await tab.evaluate(() => JSON.stringify(window.__HH_SNAP_OUT))
await browser.close()
unlinkSync('demo-out/_snap.html')
console.log('data riwayat', (snap.length / 1e6).toFixed(2) + ' MB')

// 2. File akhir: database riwayat ikut di dalam, kegiatan hari ini dibuat saat dibuka.
// HH_ASM=1: versi untuk halaman Artifact (SQLite JavaScript murni, tanpa pembungkus dokumen).
const art = !!process.env.HH_ASM
for (const [view, name] of [['mobile', 'huhuhaha-mobile.html'], ['web', 'huhuhaha-web.html']]) {
  let html = page(`window.__HH_VIEW=${JSON.stringify(view)};window.__HH_SNAP=${snap.replace(/</g, '\\u003c')}`)
  if (art) html = html.replace(/<!doctype html>|<\/?html[^>]*>|<\/?head>|<\/?body>/gi, '').replace(/<meta charset[^>]*>|<meta name="viewport"[^>]*>/g, '')
    .replace('<style>', '<style>html,body{background:#084A23}</style><style>').replace(/<title>[^<]*<\/title>/, `<title>Huhuhaha ${view === 'web' ? 'Kasir' : 'Pemain'}</title>`)
  writeFileSync(`demo-out/${art ? 'artifact-' : ''}${name}`, html)
  console.log(name, (html.length / 1e6).toFixed(2) + ' MB')
}
