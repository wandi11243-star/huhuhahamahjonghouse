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
    await pos.getByLabel('Username').fill('pemilik')
    await pos.getByLabel('Password').fill('rahasia-toko')
    await pos.getByLabel('PIN 6 angka').fill('111111')
    await pos.getByRole('button', { name: 'Buat akun' }).click()
    await expect(pos).toHaveURL(/\/pos\/?$/)
  })

  await test.step('shift dibuka', async () => {
    await pos.goto('/pos/tutup')
    await pos.getByLabel('Modal laci').fill('300000')
    await pos.getByRole('button', { name: 'Buka shift' }).click()
    await expect(pos.getByText(/Shift terbuka: Pemilik/)).toBeVisible()
  })

  await test.step('fitur yang ditahan tidak terlihat sampai dinyalakan', async () => {
    const menu = pos.getByRole('navigation', { name: 'Menu kasir' })
    for (const name of ['Pesanan & dapur', 'Harga & menu']) {
      await expect(menu.getByRole('link', { name })).toHaveCount(0)
    }
    await expect(pos.getByRole('complementary').first().getByText('Hari usaha')).toHaveCount(0)
    await pos.goto('/pos/pesanan')
    await expect(pos).toHaveURL(/\/pos\/?$/)
    await pos.screenshot({ path: 'test-results/shots/beranda-fitur-ditahan.png', fullPage: true })

    await pos.getByLabel('Pilih bulan').selectOption({ index: 2 })
    await expect(pos.getByRole('heading', { name: 'Omzet per hari' })).toBeVisible()
    await pos.screenshot({ path: 'test-results/shots/beranda-per-bulan.png', fullPage: true })
    await pos.goto('/pos/laporan')
    await pos.getByLabel('Pilih bulan').selectOption({ index: 2 })
    await expect(pos.getByLabel('Pilih bulan')).not.toHaveValue('')
    await expect(pos.getByText('Memuat laporan')).toHaveCount(0)
    await pos.screenshot({ path: 'test-results/shots/laporan-per-bulan.png', fullPage: true })
    await pos.goto('/pos/harga')
    await expect(pos.getByLabel('Tarif Regular').first()).toHaveValue('40.000')
    await pos.getByRole('button', { name: 'Simpan happy hour' }).click()
    await expect(pos.getByText('Tersimpan.')).toBeVisible()
    await pos.screenshot({ path: 'test-results/shots/harga.png', fullPage: true })
    await pos.goto('/pos/reservasi?tab=antrian')
    await expect(pos.getByRole('heading', { name: 'Tambah ke antrian' })).toBeVisible()
    await pos.screenshot({ path: 'test-results/shots/reservasi.png', fullPage: true })

    await pos.goto('/pos/meja')
    await expect(pos.getByRole('button', { name: 'Mulai meja' }).first()).toBeVisible()
    await expect(pos.getByRole('button', { name: 'Pesanan tanpa meja' })).toHaveCount(0)
    await pos.locator('.tile').filter({ has: pos.getByRole('heading', { name: 'Meja 4', exact: true }) }).getByRole('button', { name: 'Mulai meja' }).click()
    await pos.getByRole('dialog').getByRole('button', { name: 'Mulai meja', exact: true }).click()
    await expect(pos).toHaveURL(/\/pos\/tagihan\/\d+/)
    await expect(pos.getByRole('button', { name: 'Tambah biaya lain-lain' })).toBeVisible()
    await expect(pos.getByText('Pilih dari menu')).toHaveCount(0)
    await pos.getByRole('button', { name: 'Tambah biaya lain-lain' }).click()
    await pos.getByLabel('Nama item').fill('Sewa kartu')
    await pos.getByLabel('Harga').fill('10000')
    await pos.getByRole('button', { name: 'Tambah ke tagihan' }).click()
    await expect(pos.getByRole('dialog')).toBeHidden()
    await expect(pos.getByText('Sewa kartu').first()).toBeVisible()
    await pos.screenshot({ path: 'test-results/shots/tagihan-tanpa-menu.png', fullPage: true })
    await pos.getByRole('button', { name: /Selesai main, hentikan waktu/ }).click()
    await pos.getByRole('button', { name: /^Bayar Rp/ }).click()
    await pos.getByRole('dialog').locator('button[aria-pressed]', { hasText: 'Tunai' }).click()
    await pos.getByRole('button', { name: 'Selesaikan pembayaran' }).click()
    await expect(pos.getByRole('heading', { name: 'Lunas' })).toBeVisible()

    await pos.goto('/pos/pengaturan')
    await expect(pos.getByText('Gambar QRIS belum dipasang')).toBeVisible()
    await pos.screenshot({ path: 'test-results/shots/pengaturan.png', fullPage: true })
    await pos.getByRole('link', { name: /Menu yang tampil/ }).click()
    await expect(pos.getByRole('switch', { name: 'Tetangga' })).toBeVisible()
    await pos.screenshot({ path: 'test-results/shots/pengaturan-fitur.png', fullPage: true })
    for (const name of ['Pesanan & dapur', 'Menu & stok', 'Tetangga', 'Perlu dicek']) {
      const toggle = pos.getByRole('switch', { name })
      await toggle.click()
      await expect(toggle).toHaveAttribute('aria-checked', 'true')
    }
    await expect(menu.getByRole('link', { name: 'Pesanan & dapur' })).toBeVisible()
    await menu.getByRole('link', { name: 'Harga & menu' }).click()
    const strip = pos.getByRole('navigation', { name: 'Bagian Harga & menu' })
    await strip.getByRole('link', { name: 'Tetangga' }).click()
    await expect(pos).toHaveURL(/\/pos\/tetangga/)
    await expect(strip.getByRole('link', { name: 'Tetangga' })).toHaveAttribute('aria-current', 'page')
    await menu.getByRole('link', { name: 'Laporan & keuangan' }).click()
    await expect(pos.getByRole('navigation', { name: 'Bagian Laporan & keuangan' }).getByRole('link', { name: 'Perlu dicek' })).toBeVisible()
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
    // Tunggu server menerima kursinya. Kalau tidak, pemain berikutnya bisa menekan kursi yang sama dan ditolak.
    const sit = async (p: Page, button: string): Promise<void> => {
      const joined = p.waitForResponse(r => r.url().endsWith('/play/join'))
      await p.getByRole('button', { name: button }).first().click()
      expect((await joined).ok()).toBe(true)
      await expect(p.getByText('Kamu').first()).toBeVisible()
    }
    await players[0]!.goto(`/m/${TABLE}`)
    await expect(players[0]!.getByRole('link', { name: 'Lihat aturan main' })).toBeVisible()
    await players[0]!.screenshot({ path: 'test-results/shots/meja-belum-duduk.png' })
    await sit(players[0]!, 'Duduk dan mulai')
    for (const p of players.slice(1)) {
      await p.goto(`/m/${TABLE}`)
      await sit(p, 'Duduk di sini')
    }
  })

  await test.step('hand tersimpan dan semua HP melihat +48', async () => {
    const p0 = players[0]!
    await p0.getByRole('button', { name: 'Siapa yang menang?' }).click()
    await p0.getByRole('dialog').getByRole('button', { name: /Koh Ahong/ }).click()
    await p0.getByRole('button', { name: /Tarik sendiri/ }).click()
    await p0.getByRole('button', { name: 'Pilih kombinasi' }).click()
    await p0.getByLabel('4 Trio', { exact: true }).check()
    await p0.getByLabel('Trio Naga Merah').check()
    await expect(p0.getByText('Skor hand ini')).toBeVisible()
    await p0.getByRole('button', { name: /Simpan hand/ }).click()
    for (const p of players) {
      await expect(p.getByText('+48').first()).toBeVisible({ timeout: 15_000 })
    }
    await p0.screenshot({ path: 'test-results/shots/meja-duduk.png', fullPage: true })
  })

  await test.step('lembar skor: ronde diisi angka langsung, tanpa harus seimbang', async () => {
    const p0 = players[0]!
    await p0.getByRole('tab', { name: 'Lembar skor' }).click()
    const save = p0.getByRole('button', { name: 'Simpan ronde' })
    const inputs = p0.getByRole('textbox', { name: /^Skor ronde/ })
    await inputs.nth(0).fill('60')
    await inputs.nth(1).fill('20')
    await inputs.nth(2).fill('20')
    await expect(save).toBeEnabled()
    await save.click()
    await expect(p0.getByText('Ronde 3')).toBeVisible({ timeout: 15_000 })
    await p0.screenshot({ path: 'test-results/shots/lembar-skor.png', fullPage: true })
    await p0.getByRole('tab', { name: 'Daftar hand' }).click()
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

  await test.step('tagihan dibagi menurut lama duduk dan lunas', async () => {
    await pos.goto('/pos/meja')
    await pos.getByRole('button', { name: /^Meja 1\b/ }).first().click()
    await expect(pos).toHaveURL(/\/pos\/tagihan\/\d+/)
    await pos.getByRole('button', { name: 'Ada yang pulang duluan? Bayar bagiannya' }).click()
    const split = pos.getByRole('dialog', { name: 'Bagi menurut lama duduk' })
    await split.getByRole('button', { name: /^Bu Lina bayar Rp/ }).click()
    await pos.getByRole('button', { name: 'Terima pembayaran' }).click()
    // Simpanan pembagian dilambatkan: kasir yang cepat menekan tombol berikutnya tidak boleh menyimpan jam pulang lama.
    await pos.route('**/split', async (route) => {
      await new Promise(done => setTimeout(done, 800))
      await route.continue()
    })
    // Jawaban pengembalian dilambatkan sampai penyegaran otomatis (5 detik) lebih dulu menampilkan uangnya sudah kembali.
    await pos.route('**/prepay/*/cancel', async (route) => {
      const response = await route.fetch()
      await new Promise(done => setTimeout(done, 6000))
      await route.fulfill({ response })
    })
    await split.getByRole('button', { name: 'Kembalikan uang Bu Lina' }).click()
    await expect(split.getByText(/^Sudah bayar Rp/)).toHaveCount(0)
    await split.getByRole('button', { name: /^Mei bayar Rp/ }).click()
    await pos.unrouteAll({ behavior: 'wait' })
    const early = pos.getByRole('dialog', { name: 'Bayar bagian Mei' })
    await early.locator('button[aria-pressed]', { hasText: 'Tunai' }).click()
    await early.getByRole('button', { name: 'Terima pembayaran' }).click()
    await expect(split.getByText(/^Sudah bayar Rp/)).toBeVisible()
    await expect(split.getByRole('button', { name: /^Mei bayar/ })).toHaveCount(0)
    await pos.screenshot({ path: 'test-results/shots/bayar-duluan.png' })
    await pos.reload()
    await expect(pos.getByText('Mei sudah bayar')).toBeVisible()
    await pos.screenshot({ path: 'test-results/shots/tagihan-sisa.png', fullPage: true })
    await pos.getByRole('button', { name: /Selesai main, hentikan waktu/ }).click()
    await expect(pos.getByRole('button', { name: /^Bayar Rp/ })).toBeVisible()
    await pos.getByRole('button', { name: 'Bagi menurut lama duduk' }).click()
    for (const [i, name] of names.entries()) {
      await expect(split.getByLabel(`Nama orang ${i + 1}`)).toHaveValue(name)
    }
    await split.getByLabel(/^Pemilik .*Es teh/).first().selectOption({ label: 'Rudi' })
    await expect(split.getByLabel('Bagian Bu Lina')).toHaveText(await split.getByLabel('Bagian Koh Ahong').innerText())
    await pos.screenshot({ path: 'test-results/shots/bagi-tagihan.png' })
    await split.getByRole('button', { name: 'Catat 3 orang sekaligus' }).click()
    const pay = pos.getByRole('dialog')
    await expect(pay.locator('p', { hasText: 'Rudi' }).first()).toBeVisible()
    for (const cash of await pay.locator('button[aria-pressed]', { hasText: 'Tunai' }).all()) {
      await cash.click()
    }
    await pos.screenshot({ path: 'test-results/shots/bayar-per-orang.png' })
    await pos.getByRole('button', { name: 'Selesaikan pembayaran' }).click()
    await expect(pos.getByRole('heading', { name: 'Lunas' })).toBeVisible()
    await pos.screenshot({ path: 'test-results/shots/lunas-per-orang.png', fullPage: true })
  })

  await test.step('papan TV dan peringkat', async () => {
    const tv = await open(browser, { viewport: { width: 1920, height: 1080 } })
    await tv.goto('/tv')
    await expect(tv.getByRole('heading', { name: 'Poin 108 PB ORAMA' })).toBeVisible()
    await expect(tv.getByText('Koh Ahong').first()).toBeVisible()
    await tv.screenshot({ path: 'test-results/shots/tv-1.png' })
    await expect(tv.getByRole('heading', { name: 'Jam bermain' })).toBeVisible({ timeout: 18_000 })
    await expect(tv.getByRole('heading', { name: 'Skor hari ini' })).toBeVisible({ timeout: 18_000 })
    await tv.screenshot({ path: 'test-results/shots/tv-2.png' })
    await tv.setViewportSize({ width: 1280, height: 600 })
    await tv.screenshot({ path: 'test-results/shots/tv-pendek.png' })
    await players[3]!.goto('/ranking')
    await expect(players[3]!.getByText('Koh Ahong').first()).toBeVisible()
    await players[3]!.goto('/')
    await players[3]!.waitForLoadState('networkidle')
    await players[3]!.screenshot({ path: 'test-results/shots/member-beranda.png', fullPage: true })
    // Warna tema pilihan pemain: tersimpan di HP dan ikut ke halaman meja.
    for (const t of ['Merah', 'Oranye']) {
      await players[3]!.getByRole('radio', { name: t }).click()
      await expect(players[3]!.getByRole('radio', { name: t })).toHaveAttribute('aria-checked', 'true')
      await players[3]!.screenshot({ path: `test-results/shots/member-beranda-${t.toLowerCase()}.png`, fullPage: true })
    }
    await players[3]!.goto(`/m/${TABLE}`)
    await expect(players[3]!.getByText('+48').first()).toBeVisible()
    await players[3]!.screenshot({ path: 'test-results/shots/meja-oranye.png', fullPage: true })
    await players[3]!.goto('/')
    await players[3]!.getByRole('radio', { name: 'Hijau' }).click()
    await players[3]!.goto('/kartu')
    await players[3]!.waitForLoadState('networkidle')
    await players[3]!.screenshot({ path: 'test-results/shots/member-kartu.png', fullPage: true })
  })

  await test.step('pemilik mereset peringkat lalu membatalkannya', async () => {
    await pos.goto('/pos/peringkat')
    await pos.getByRole('tab', { name: 'Bulan ini' }).click()
    const board = pos.locator('section').filter({ hasText: 'member punya poin' })
    await expect(board.getByText('Koh Ahong')).toBeVisible()
    await pos.getByRole('button', { name: 'Reset semua dari 0' }).click()
    await pos.getByLabel('Alasan').fill('uji e2e')
    await pos.getByRole('button', { name: 'Reset sekarang' }).click()
    await expect(pos.getByText('Belum ada poin di peringkat ini.')).toBeVisible()
    await expect(pos.getByText('Reset dari 0 untuk semua member')).toBeVisible()
    await pos.screenshot({ path: 'test-results/shots/peringkat-reset.png', fullPage: true })
    await pos.getByRole('button', { name: 'Batalkan' }).click()
    await expect(board.getByText('Koh Ahong')).toBeVisible()
    await expect(pos.getByText(/Dibatalkan .* oleh/)).toBeVisible()
    await board.getByRole('button', { name: 'Riwayat' }).first().click()
    await expect(pos.getByRole('dialog').getByRole('button', { name: 'Hapus' }).first()).toBeVisible()
    await pos.screenshot({ path: 'test-results/shots/peringkat-riwayat.png', fullPage: true })
    await pos.getByRole('dialog').getByRole('button', { name: 'Tutup' }).click()
  })

  await test.step('laporan dan pembukuan satu halaman, saklar pengaturan tersimpan', async () => {
    await pos.goto('/pos/pembukuan')
    await expect(pos).toHaveURL(/\/pos\/laporan\?bagian=untung/)
    await expect(pos.getByText('Untung bersih', { exact: true })).toBeVisible()
    await pos.screenshot({ path: 'test-results/shots/untung-rugi.png', fullPage: true })
    await pos.getByRole('tab', { name: /Catat biaya/ }).click()
    await pos.getByLabel('Untuk biaya apa').selectOption({ index: 1 })
    await pos.getByLabel('Jumlah').fill('25000')
    await pos.getByLabel('Keterangan').fill('Token listrik')
    await pos.getByRole('button', { name: 'Simpan transaksi' }).click()
    await expect(pos.getByText(/Rp.?25\.000 tercatat/)).toBeVisible()
    await pos.screenshot({ path: 'test-results/shots/catat-biaya.png', fullPage: true })
    await pos.getByLabel('Untuk biaya apa').selectOption({ label: 'Beban lain-lain' })
    await pos.getByLabel('Jumlah').fill('5000')
    await expect(pos.getByRole('button', { name: 'Simpan transaksi' })).toBeDisabled()
    await pos.getByLabel('Nama biaya').fill('Parkir')
    await pos.screenshot({ path: 'test-results/shots/catat-biaya-lain.png', fullPage: true })
    await pos.getByRole('button', { name: 'Simpan transaksi' }).click()
    await expect(pos.getByText(/Parkir Rp.?5\.000 tercatat/)).toBeVisible()
    await pos.getByRole('tab', { name: /Untung rugi/ }).click()
    await expect(pos.getByText('Parkir', { exact: true })).toBeVisible()
    await pos.screenshot({ path: 'test-results/shots/untung-rugi-lain.png', fullPage: true })
    await pos.getByRole('tab', { name: /Uang masuk & keluar/ }).click()
    await expect(pos.getByText('Uang di akhir')).toBeVisible()
    await pos.screenshot({ path: 'test-results/shots/uang-masuk-keluar.png', fullPage: true })
    await pos.getByRole('tab', { name: /Penjualan/ }).click()
    await expect(pos.getByText('Tagihan lunas')).toBeVisible()
    await pos.screenshot({ path: 'test-results/shots/penjualan.png', fullPage: true })
    await pos.getByRole('tab', { name: /Untuk akuntan/ }).click()
    await expect(pos.getByText('Neraca seimbang.')).toBeVisible()
    await pos.screenshot({ path: 'test-results/shots/akuntan.png', fullPage: true })
    // Kode akun terisi sendiri menurut jenisnya, dan kode yang salah dijelaskan dengan contoh.
    await pos.getByRole('tab', { name: 'Daftar akun' }).click()
    await pos.getByRole('button', { name: 'Tambah akun' }).click()
    const account = pos.getByRole('dialog')
    await account.getByLabel('Jenis').selectOption('aset')
    await expect(account.getByLabel('Kode')).toHaveValue('1-300')
    await account.getByLabel('Nama').fill('Peralatan')
    await account.getByLabel('Kode').fill('1-1300')
    await account.getByRole('button', { name: 'Simpan' }).click()
    await expect(account.getByText('Kode harus 1 angka, tanda strip, lalu 3 angka. Contoh: 1-300.', { exact: true })).toBeVisible()
    await pos.screenshot({ path: 'test-results/shots/akun-kode-salah.png' })
    await account.getByLabel('Kode').fill('1-300')
    await account.getByRole('button', { name: 'Simpan' }).click()
    await expect(account).toHaveCount(0)
    await expect(pos.getByText(/1-300\s+Peralatan/)).toBeVisible()

    await pos.goto('/pos/pengaturan?tab=tamu')
    const queue = pos.getByRole('switch', { name: 'Tampilkan antrian di halaman umum' })
    await expect(queue).toHaveAttribute('aria-checked', 'false')
    await queue.click()
    await expect(queue).toHaveAttribute('aria-checked', 'true')
    await pos.reload()
    await expect(queue).toHaveAttribute('aria-checked', 'true')
    await pos.screenshot({ path: 'test-results/shots/pengaturan-tamu.png', fullPage: true })
    await pos.goto('/pos/aturan')
    await expect(pos.getByRole('combobox', { name: 'Aturan utama', exact: true })).toHaveValue('orama108')
    await pos.screenshot({ path: 'test-results/shots/aturan-main.png', fullPage: true })
    await pos.goto('/pos/pengaturan?tab=struk')
    await pos.getByLabel('Ukuran kertas struk').selectOption('80 mm (besar)')
    await pos.getByRole('button', { name: 'Simpan', exact: true }).click()
    await expect(pos.getByText('Tersimpan.')).toBeVisible()
    await pos.getByRole('link', { name: 'Semua pengaturan' }).click()
    await expect(pos.getByText('Kertas 80 mm')).toBeVisible()
  })

  await test.step('staf lantai tidak melihat menu uang', async () => {
    await pos.goto('/pos/staf')
    await pos.getByRole('button', { name: 'Staf', exact: true }).click()
    const dialog = pos.getByRole('dialog', { name: 'Staf baru' })
    await dialog.getByLabel('Nama', { exact: true }).fill('Joko')
    await dialog.getByRole('button', { name: /^Staf lantai/ }).click()
    await dialog.getByLabel('Username').fill('joko')
    await dialog.getByLabel('Password').fill('rahasia-joko')
    await dialog.getByRole('button', { name: 'Simpan', exact: true }).click()
    await expect(pos.getByText('Staf disimpan', { exact: true })).toBeVisible()
    const floor = await open(browser, { viewport: { width: 1280, height: 800 } })
    await floor.goto('/pos/masuk')
    await floor.getByLabel('Username').fill('joko')
    await floor.getByLabel('Password').fill('rahasia-joko')
    await floor.getByRole('button', { name: 'Masuk', exact: true }).click()
    await expect(floor).toHaveURL(/\/pos\/?$/)
    await expect(floor.getByRole('link', { name: 'Laporan & keuangan' })).toHaveCount(0)
    await expect(floor.getByRole('link', { name: 'Tutup kasir' })).toHaveCount(0)
  })

  expect(errors, errors.join('\n')).toEqual([])
})
