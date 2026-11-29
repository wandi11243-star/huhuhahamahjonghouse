// Uji dua file demo: harus termuat tanpa error dan alur utama bisa diklik.
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')
const S = process.env.SHOT, dir = process.cwd() + '/demo-out/'
const b = await chromium.launch()
const errs = []
const page = async (o, f) => { const c = await b.newContext(o); const p = await c.newPage(); p.on('pageerror', (e) => errs.push(f + ': ' + e)); p.on('console', (m) => { if (m.type() === 'error' && !/fonts|ERR_/.test(m.text())) errs.push(f + ': ' + m.text()) }); p.on('dialog', (d) => d.accept()); return p }
const shot = (p, n) => S ? p.screenshot({ path: `${S}/${n}.png` }) : null

// mobile di desktop: panduan langkah demi langkah
let p = await page({ viewport: { width: 1280, height: 920 } }, 'mobile')
await p.goto('file://' + dir + 'huhuhaha-mobile.html')
await p.getByText('Bu Lina').first().waitFor({ timeout: 30000 })
await shot(p, 'm1-profil')
await p.getByRole('button', { name: /Tempel gantungan NFC/ }).click()
await p.getByLabel('PIN 6 angka').fill('123456'); await p.getByRole('button', { name: /Masuk sebagai Bu Lina/ }).click()
await p.getByRole('button', { name: /NFC Meja 3/ }).click()
await p.getByRole('button', { name: 'Duduk di sini' }).first().evaluate((el) => el.click())
await p.getByText('Kamu').first().waitFor(); await shot(p, 'm2-meja')
await p.getByRole('button', { name: /Pemain lain mencatat hand/ }).click()
await p.getByText('+48').first().waitFor({ timeout: 10000 }); await shot(p, 'm3-hand')
await p.getByRole('button', { name: /Pesan minum dari meja/ }).click(); await p.getByText('Pesan makanan dan minuman').waitFor()
await p.getByRole('button', { name: /Lihat peringkat/ }).click(); await p.getByRole('heading', { name: 'Peringkat' }).waitFor(); await shot(p, 'm4-rank')
await p.getByRole('button', { name: /Kartu member/ }).click(); await p.getByText('Kode member').waitFor(); await shot(p, 'm5-kartu')
await p.getByRole('button', { name: /Panduan poin 108/ }).click(); await p.getByRole('heading', { name: /Panduan/ }).waitFor()
await p.getByRole('button', { name: /Daftar turnamen/ }).click(); await p.getByText('Huhu Haha Cup Desember').waitFor()

// web kasir
p = await page({ viewport: { width: 1440, height: 900 } }, 'web')
await p.goto('file://' + dir + 'huhuhaha-web.html')
await p.getByText('Hari ini di venue').waitFor({ timeout: 30000 }); await shot(p, 'w1-beranda')
for (const [link, text] of [['Meja & kasir', 'Pesanan tanpa meja'], ['Pesanan & dapur', 'Layar penuh'], ['Game & skor', 'Sedang main'], ['Member', 'Daftarkan member'],
  ['Laporan', 'Rincian omzet'], ['Pembukuan', 'Laba bersih'], ['Perlu dicek', 'Pola main'], ['Harga & paket', 'Happy hour'], ['Staf & absen', 'Akun staf'], ['Tutup hari', 'Uang tunai di laci']]) {
  await p.getByRole('link', { name: link }).click(); await p.getByText(text).first().waitFor(); await shot(p, 'w-' + link.split(' ')[0].toLowerCase())
}
await p.getByRole('link', { name: 'Pembukuan' }).click(); await p.getByRole('tab', { name: 'Neraca' }).click(); await p.getByText('Neraca seimbang.').waitFor(); await p.getByText('Deposit member cocok.').waitFor()
await p.getByRole('button', { name: 'Layar TV' }).click(); await p.getByText('Malam ini').first().waitFor(); await shot(p, 'w-tv')
console.log('errors', errs.length, errs.slice(0, 6))
await b.close()
if (errs.length) process.exit(1)
console.log('demo OK')
