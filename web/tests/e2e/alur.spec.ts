import { expect, test } from '@playwright/test'
import type { Browser, Page } from '@playwright/test'

// Alur penuh: pemilik, 4 HP pemain, kasir, dapur, TV. Meniru legacy/tests/e2e.mjs.
const TABLE = 'm1-k7q2'
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }
const errors: string[] = []

async function open(browser: Browser, opts: Parameters<Browser['newContext']>[0]): Promise<Page> {
  const ctx = await browser.newContext(opts)
  const page = await ctx.newPage()
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', e => console.error(`CSP ${e.violatedDirective} ${e.blockedURI} ${e.sample}`))
  })
  page.on('pageerror', (e) => {
    console.log('PAGEERROR', page.url(), String(e))
    errors.push(String(e))
  })
  page.on('console', (m) => {
    if (m.type() === 'error' && !/fonts\.g|Cross-Origin-Opener-Policy|ERR_|40[0-9]|Failed to load|409|422/.test(m.text())) {
      console.log('CONSOLE', page.url(), m.text())
      errors.push(m.text())
    }
  })
  page.on('dialog', d => void d.accept('uji'))
  return page
}

test('alur kasir dan pemain dari awal sampai lunas', async ({ browser }) => {
  const pos = await open(browser, { viewport: { width: 1366, height: 860 } })

  await test.step('pemilik pertama dibuat', async () => {
    await pos.goto('/pos/masuk')
    await pos.getByLabel('Nama pemilik').fill('Pemilik')
    await pos.getByLabel('Nomor HP').fill('081200000001')
    await pos.getByLabel('PIN 6 angka').fill('111111')
    await pos.getByRole('button', { name: 'Buat akun' }).click()
    await expect(pos).toHaveURL(/\/pos\/?$/)
  })

  await test.step('shift dibuka', async () => {
    await pos.goto('/pos/tutup')
    await pos.getByLabel('Modal laci').fill('300000')
    await pos.getByRole('button', { name: 'Buka shift' }).click()
    await expect(pos.getByRole('button', { name: 'Tutup shift' })).toBeVisible()
  })

  await test.step('stok awal dari catat belanja', async () => {
    await pos.goto('/pos/menu')
    for (const name of ['Wedang jahe', 'Es teh']) {
      await pos.locator('tr', { hasText: name }).getByRole('button', { name: 'Belanja' }).click()
      await pos.getByLabel('Cukup untuk berapa porsi').fill('40')
      await pos.getByLabel('Total harga belanja').fill('120000')
      await pos.getByRole('button', { name: 'Simpan belanja' }).click()
      await expect(pos.getByRole('dialog')).toBeHidden()
    }
  })

  const names = ['Koh Ahong', 'Bu Lina', 'Rudi', 'Mei']
  const players: Page[] = []
  await test.step('empat pemain daftar dari QR meja', async () => {
    for (let i = 0; i < 4; i++) {
      const p = await open(browser, PHONE)
      await p.goto(`/masuk?mode=daftar&next=/m/${TABLE}`)
      await p.getByLabel('Nama lengkap').fill(`${names[i]} Lengkap`)
      await p.getByLabel('Nama panggilan di ranking').fill(names[i]!)
      await p.getByLabel('Nomor HP').fill(`081234567${100 + i}`)
      await p.getByLabel('PIN 6 angka').fill(`12345${i}`)
      await p.getByRole('checkbox').check()
      await p.getByRole('button', { name: 'Daftar', exact: true }).click()
      await expect(p.getByText('belum dibuka')).toBeVisible()
      players.push(p)
    }
  })

  await test.step('kasir mulai meja per jam', async () => {
    await pos.goto('/pos/meja')
    await pos.locator('.tile').filter({ has: pos.getByRole('heading', { name: 'Meja 1', exact: true }) }).getByRole('button', { name: 'Mulai meja' }).click()
    const start = pos.getByRole('dialog', { name: 'Mulai Meja 1' })
    await start.getByRole('button', { name: /Jam tetap/ }).click()
    await start.getByRole('button', { name: '2j 00m' }).click()
    await start.getByRole('button', { name: 'Mulai meja', exact: true }).click()
    await expect(pos).toHaveURL(/\/pos\/tagihan\/\d+/)
  })

  await test.step('empat pemain duduk', async () => {
    await players[0]!.goto(`/m/${TABLE}`)
    await players[0]!.getByRole('button', { name: 'Duduk dan mulai' }).click()
    await expect(players[0]!.getByText('Kamu').first()).toBeVisible()
    for (const p of players.slice(1)) {
      await p.goto(`/m/${TABLE}`)
      await p.getByRole('button', { name: 'Duduk di sini' }).first().click()
      await expect(p.getByText('Kamu').first()).toBeVisible()
    }
  })

  await test.step('hand tersimpan dan semua HP melihat +48', async () => {
    const p0 = players[0]!
    await p0.getByRole('button', { name: 'Siapa yang menang?' }).click()
    await p0.getByRole('dialog').getByRole('button', { name: /Koh Ahong/ }).click()
    await p0.getByRole('button', { name: /Tarik sendiri/ }).click()
    await p0.getByRole('button', { name: 'Lanjut' }).click()
    await p0.getByRole('button', { name: 'Pilih kombinasi' }).click()
    await p0.getByLabel('4 Trio', { exact: true }).check()
    await p0.getByLabel('Trio Naga Merah').check()
    while (await p0.getByRole('button', { name: 'Lanjut' }).isVisible()) {
      await p0.getByRole('button', { name: 'Lanjut' }).click()
    }
    await expect(p0.getByText('Skor hand ini')).toBeVisible()
    await p0.getByRole('button', { name: /Simpan hand/ }).click()
    for (const p of players) {
      await expect(p.getByText('+48').first()).toBeVisible({ timeout: 15_000 })
    }
  })

  await test.step('pesanan dari HP dikonfirmasi kasir', async () => {
    const p1 = players[1]!
    await p1.goto(`/m/${TABLE}/pesan`)
    await p1.getByRole('button', { name: 'Tambah Es teh' }).click()
    await p1.getByRole('button', { name: 'Tawar' }).click()
    await p1.getByRole('button', { name: /^Tambah 1/ }).click()
    await p1.getByRole('button', { name: /Kirim pesanan/ }).click()
    await expect(p1.getByText(/Pesanan terkirim/)).toBeVisible()
    await pos.goto('/pos/pesanan')
    await pos.getByRole('button', { name: 'Terima' }).first().click()
    await expect(pos.getByRole('button', { name: 'Terima' })).toHaveCount(0)
    await expect(pos.getByText('Es teh').first()).toBeVisible()
  })

  await test.step('tagihan dibayar tunai dan lunas', async () => {
    await pos.goto('/pos/meja')
    await pos.getByRole('button', { name: /^Meja 1\b/ }).first().click()
    await expect(pos).toHaveURL(/\/pos\/tagihan\/\d+/)
    await pos.getByRole('button', { name: /Selesai main, hentikan waktu/ }).click()
    await pos.getByRole('button', { name: /^Bayar Rp/ }).click()
    await pos.getByRole('dialog').getByRole('button', { name: 'Tunai', exact: true }).first().click()
    await pos.getByRole('button', { name: 'Selesaikan pembayaran' }).click()
    await expect(pos.getByRole('heading', { name: 'Lunas' })).toBeVisible()
  })

  await test.step('papan TV dan peringkat', async () => {
    const tv = await open(browser, { viewport: { width: 1920, height: 1080 } })
    await tv.goto('/tv')
    await expect(tv.getByText('Koh Ahong').first()).toBeVisible()
    await players[3]!.goto('/ranking')
    await expect(players[3]!.getByText('Koh Ahong').first()).toBeVisible()
  })

  await test.step('staf lantai tidak melihat menu uang', async () => {
    await pos.goto('/pos/staf')
    await pos.getByRole('button', { name: 'Staf', exact: true }).click()
    const dialog = pos.getByRole('dialog', { name: 'Staf baru' })
    await dialog.getByLabel('Nama', { exact: true }).fill('Joko')
    await dialog.getByRole('button', { name: /^Staf lantai/ }).click()
    await dialog.getByLabel('PIN 6 angka').fill('444444')
    await dialog.getByRole('button', { name: 'Simpan', exact: true }).click()
    await expect(pos.getByText('Staf disimpan', { exact: true })).toBeVisible()
    const floor = await open(browser, { viewport: { width: 1280, height: 800 } })
    await floor.goto('/pos/masuk')
    await floor.getByLabel('Staf', { exact: true }).selectOption({ label: 'Joko, Staf lantai' })
    await floor.getByLabel('PIN 6 angka').fill('444444')
    await floor.getByRole('button', { name: 'Masuk', exact: true }).click()
    await expect(floor).toHaveURL(/\/pos\/?$/)
    await expect(floor.getByRole('link', { name: 'Laporan' })).toHaveCount(0)
    await expect(floor.getByRole('link', { name: 'Tutup hari' })).toHaveCount(0)
  })

  expect(errors, errors.join('\n')).toEqual([])
})
