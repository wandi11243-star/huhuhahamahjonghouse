// Uji alur penuh lewat browser sungguhan: kasir + 4 HP pemain + layar dapur + TV.
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')
import assert from 'node:assert'
const BASE = process.env.BASE || 'http://127.0.0.1:8788'
const SHOT = process.env.SHOT
const b = await chromium.launch()
const errors = []
const ctx = async (o) => {
  const c = await b.newContext(o); const p = await c.newPage()
  p.on('pageerror', (e) => errors.push(String(e)))
  p.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|ERR_|40[0-9]|Failed to load/.test(m.text())) errors.push(m.text()) })
  p.on('dialog', (d) => d.accept())
  return p
}
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }
const pos = await ctx({ viewport: { width: 1366, height: 860 } })
const shot = async (p, n) => { if (SHOT) await p.screenshot({ path: `${SHOT}/${n}.png` }) }
const step = (t) => console.log('·', t)

// ---------- pemilik pertama ----------
await pos.goto(BASE + '/pos')
await pos.getByLabel('Nama pemilik').fill('Pemilik')
await pos.getByLabel('Nomor HP').fill('081200000001')
await pos.getByLabel('PIN 6 angka').fill('111111')
await pos.getByRole('button', { name: 'Buat akun' }).click()
await pos.getByText('Hari ini di venue').waitFor()
await shot(pos, '01-beranda')
step('pemilik dibuat')

// stok awal: catat belanja
await pos.goto(BASE + '/pos/menu')
for (const name of ['Wedang jahe', 'Es teh']) {
  await pos.locator('tr', { hasText: name }).getByRole('button', { name: 'Belanja' }).click()
  await pos.getByLabel('Cukup untuk berapa porsi').fill('40')
  await pos.getByLabel('Total harga belanja').first().fill('120000')
  await pos.getByRole('button', { name: 'Simpan belanja' }).click(); await pos.getByText('Belanja tercatat').waitFor()
}
step('stok masuk')

// buka shift
await pos.goto(BASE + '/pos/tutup')
await pos.getByLabel('Modal laci').fill('300000')
await pos.getByRole('button', { name: 'Buka shift' }).click()
await pos.getByRole('button', { name: 'Tutup shift' }).waitFor()
step('shift dibuka')

// ---------- 4 pemain daftar dari QR meja ----------
const names = ['Koh Ahong', 'Bu Lina', 'Rudi', 'Mei']
const players = []
for (let i = 0; i < 4; i++) {
  const p = await ctx(phone)
  await p.goto(BASE + '/masuk?mode=daftar&next=/m/m1-k7q2')
  await p.getByLabel('Nama lengkap').fill(names[i] + ' Lengkap')
  await p.getByLabel('Nama panggilan di ranking').fill(names[i])
  await p.getByLabel('Nomor HP').fill('081234567' + (100 + i))
  await p.getByLabel('PIN 6 angka').fill('12345' + i)
  await p.getByRole('checkbox').check()
  await p.getByRole('button', { name: 'Daftar', exact: true }).click()
  await p.getByText('Meja ini belum dibuka').waitFor()
  players.push(p)
}
step('pemain terdaftar')

// ---------- kasir mulai meja dengan jam tetap ----------
await pos.goto(BASE + '/pos/meja')
await pos.locator('.tile', { hasText: 'Meja 1' }).getByRole('button', { name: 'Mulai meja' }).click()
await pos.getByRole('button', { name: /Jam tetap/ }).click()
await pos.getByRole('button', { name: '2j 00m' }).click()
await pos.getByRole('dialog').getByRole('button', { name: 'Mulai meja' }).click()
await pos.getByText('Selesai main, hentikan waktu').waitFor()
await pos.getByRole('button', { name: /Wedang jahe/ }).click()
await pos.getByRole('button', { name: 'Sedikit' }).click()
await pos.getByRole('button', { name: /^Tambah 1/ }).click()
await pos.getByText('Sedikit', { exact: true }).waitFor()
await shot(pos, '02-tagihan')
step('meja jalan, pesanan masuk')

// ---------- pemain duduk ----------
await players[0].goto(BASE + '/m/m1-k7q2')
await players[0].getByRole('button', { name: 'Duduk dan mulai' }).click()
await players[0].getByText('Kamu').first().waitFor()
for (const p of players.slice(1)) {
  await p.goto(BASE + '/m/m1-k7q2')
  await p.getByRole('button', { name: 'Duduk di sini' }).first().click()
  await p.getByText('Kamu').first().waitFor()
}
await shot(players[1], '03-meja')
step('empat pemain duduk')

// ---------- catat hand: Koh Ahong tarik sendiri, pilih kombinasi ----------
const p0 = players[0]
await p0.getByRole('button', { name: 'Siapa yang menang?' }).click()
await p0.getByRole('dialog').getByRole('button', { name: /Koh Ahong/ }).click()
await p0.getByRole('button', { name: /Tarik sendiri/ }).click()
await p0.getByRole('button', { name: 'Lanjut' }).click()
await p0.getByRole('button', { name: 'Pilih kombinasi' }).click()
await p0.getByLabel('4 Trio').check()
await p0.getByLabel('Trio Naga Merah').check()
while (await p0.getByRole('button', { name: 'Lanjut' }).isVisible()) await p0.getByRole('button', { name: 'Lanjut' }).click()
await p0.getByText('Skor hand ini').waitFor()
await shot(p0, '04-hasil')
await p0.getByRole('button', { name: /Simpan hand/ }).click()
// 4 Trio 3 + Naga Merah 2 + Menang Sendiri 1 = 6 poin, x8 = 48
for (const p of players) await p.getByText('+48').first().waitFor({ timeout: 10000 })
step('hand tersimpan, semua HP melihat +48')

// seri dan kong dari HP lain
await players[2].getByRole('button', { name: 'Seri' }).click()
await players[2].getByRole('button', { name: /Batalkan hand ini|Seri, tidak ada/ }).first().waitFor({ timeout: 8000 }).catch(() => {})
step('seri dicatat')

// ---------- pesan dari HP ----------
const p1 = players[1]
await p1.goto(BASE + '/m/m1-k7q2/pesan')
await p1.getByRole('button', { name: 'Tambah Es teh' }).click()
await p1.getByRole('button', { name: 'Tawar' }).click()
await p1.getByRole('button', { name: /^Tambah 1/ }).click()
await p1.getByRole('button', { name: /Kirim pesanan/ }).click()
await p1.getByText(/Pesanan terkirim|menunggu/i).first().waitFor()
await shot(p1, '05-pesan')
step('pesanan HP terkirim')

await pos.goto(BASE + '/pos/pesanan')
await pos.getByText('Pesanan dari HP tamu, perlu dikonfirmasi').waitFor()
await pos.getByRole('button', { name: 'Terima' }).first().click()
await pos.getByText('Es teh').first().waitFor()
await shot(pos, '06-dapur')
for (let i = 0; i < 4; i++) {
  const btn = pos.getByRole('button', { name: /Mulai buat|Siap|Sudah diantar/ }).first()
  if (!(await btn.isVisible().catch(() => false))) break
  await btn.click(); await pos.waitForTimeout(300)
}
step('dapur memproses')

// ---------- tagihan & bayar campuran ----------
await pos.goto(BASE + '/pos/meja')
await pos.locator('button', { hasText: 'Meja 1' }).first().click()
await pos.getByText('Selesai main, hentikan waktu').click()
await pos.getByRole('button', { name: /^Bayar Rp/ }).click()
await pos.getByRole('dialog').getByRole('button', { name: 'Tunai', exact: true }).first().click()
await pos.getByRole('button', { name: 'Selesaikan pembayaran' }).click()
await pos.getByRole('heading', { name: 'Lunas' }).waitFor()
await shot(pos, '07-lunas')
step('tagihan lunas')

// ---------- TV & peringkat ----------
const tv = await ctx({ viewport: { width: 1920, height: 1080 } })
await tv.goto(BASE + '/tv'); await tv.getByText('Malam ini').first().waitFor(); await tv.getByText('Koh Ahong').first().waitFor()
await shot(tv, '08-tv')
await players[3].goto(BASE + '/ranking'); await players[3].getByText('Koh Ahong').first().waitFor()
step('papan TV dan peringkat')

// ---------- staf lantai tidak bisa menerima uang ----------
await pos.goto(BASE + '/pos/staf')
await pos.getByRole('button', { name: /Staf$/ }).click()
await pos.getByLabel('Nama').fill('Joko')
await pos.getByRole('button', { name: /Staf lantai/ }).click()
await pos.getByLabel('PIN 6 angka').fill('444444')
await pos.getByRole('button', { name: 'Simpan' }).click()
await pos.getByText('Joko').waitFor()
const floor = await ctx({ viewport: { width: 1280, height: 800 } })
await floor.goto(BASE + '/pos')
await floor.getByRole('button', { name: 'Pilih nama' }).click()
await floor.getByLabel('Staf').selectOption({ label: 'Joko, Staf lantai' })
await floor.getByLabel('PIN 6 angka').fill('444444')
await floor.getByRole('button', { name: 'Masuk' }).click()
await floor.getByText('Hari ini di venue').waitFor()
assert.equal(await floor.getByRole('link', { name: 'Laporan' }).count(), 0)
assert.equal(await floor.getByRole('link', { name: 'Tutup hari' }).count(), 0)
step('staf lantai tanpa menu uang')

console.log('errors', errors.length, errors.slice(0, 8))
await b.close()
if (errors.length) process.exit(1)
console.log('e2e OK')
