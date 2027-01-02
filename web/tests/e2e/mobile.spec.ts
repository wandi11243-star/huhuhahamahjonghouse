import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { encode } from 'uqr'

// Tampilan HP: beranda tamu, tab bawah, kalkulator, dan tab bawah kasir.
// Jalan setelah alur.spec.ts (butuh pemilik, shift terbuka, dan data meja).
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }
const PUBLIC_PAGES = ['/', '/ranking', '/acara', '/aturan', '/hitung', '/scan', '/masuk', '/belajar', '/belajar/mengenal-ubin', '/belajar/hk-new-18', '/belajar/jenis-varian', '/kamus-ubin', '/kamus-ubin/5-bulat', '/kamus-ubin/joker']
const POS_PAGES = ['', '/meja', '/pesanan', '/pesanan?bagian=rekap', '/tagihan/baru', '/reservasi', '/game', '/game?tab=hand', '/member', '/acara', '/tutup', '/laporan', '/laporan?bagian=untung', '/laporan?bagian=arus', '/laporan?bagian=catat', '/laporan?bagian=akuntan', '/cek', '/harga', '/menu', '/menu?tab=tetangga', '/menu?tab=belanja', '/tetangga', '/loyalty', '/staf', '/pengaturan', '/pengaturan?tab=profil', '/pengaturan?tab=meja', '/pengaturan?tab=bayar', '/pengaturan?tab=tamu', '/pengaturan?tab=tv', '/pengaturan?tab=foto', '/aturan', '/pengaturan?tab=struk', '/panduan']

test.use(PHONE)

const bottom = (page: Page) => page.getByRole('navigation', { name: 'Menu bawah' })
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/shots/${name}.png`, fullPage: true })

/** Halaman tidak boleh bisa digeser ke samping. Dibandingkan dengan lebar layar, bukan innerWidth yang ikut melar di HP. */
async function noSideScroll(page: Page): Promise<void> {
  await page.waitForLoadState('networkidle')
  const wide = await page.evaluate(() => document.documentElement.scrollWidth)
  expect.soft(wide, `${page.url()} melebar di layar ${page.viewportSize()!.width}px`).toBeLessThanOrEqual(page.viewportSize()!.width)
  await insideBoxes(page)
}

/** Teks dan kotak di dalam sebuah kotak (punya garis atau warna latar) tidak boleh keluar atau menempel di tepinya. */
async function insideBoxes(page: Page): Promise<void> {
  const bad = await page.evaluate(() => {
    const found = new Set<string>()
    const clear = (c: string) => c === 'transparent' || /,\s*0\)$|\/\s*0\)$/.test(c)
    const isBox = (e: Element) => {
      const c = getComputedStyle(e)
      return c.display !== 'inline' && (!clear(c.backgroundColor) || c.backgroundImage !== 'none' || (parseFloat(c.borderLeftWidth) > 0 && !clear(c.borderLeftColor)))
    }
    const skip = (e: Element) => {
      const c = getComputedStyle(e)
      return c.position === 'absolute' || c.position === 'fixed' || c.overflowX !== 'visible' || c.visibility === 'hidden' || c.opacity === '0'
    }
    const check = (from: Element, r: DOMRect, pad: number, label: string) => {
      for (let e: Element | null = from; e && e !== document.body; e = e.parentElement) {
        // Tabel yang memang digeser di dalam kotaknya sendiri.
        if (['auto', 'scroll'].includes(getComputedStyle(e).overflowX)) {
          return
        }
        if (isBox(e)) {
          const b = e.getBoundingClientRect()
          const gap = Math.min(r.left - b.left, b.right - r.right)
          const tall = Math.min(r.top - b.top, b.bottom - r.bottom)
          // Kotak selebar layar memakai padding halaman, jadi tetap diperiksa. Tinggi diberi toleransi 3px untuk ruang huruf.
          if (gap < pad || tall < -3) {
            found.add(`"${label.slice(0, 40)}" samping ${gap.toFixed(1)} atas/bawah ${tall.toFixed(1)} di <${e.tagName.toLowerCase()} class="${(e.getAttribute('class') ?? '').slice(0, 70)}">`)
          }
          return
        }
        if (skip(e)) {
          return
        }
      }
    }
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    while (walk.nextNode()) {
      const node = walk.currentNode
      const el = node.parentElement
      if (!el || !node.textContent?.trim() || el.closest('svg,select,script,style,.sr-only,[aria-hidden=true],details:not([open]) > :not(summary)')) {
        continue
      }
      const range = document.createRange()
      range.selectNodeContents(node)
      for (const r of range.getClientRects()) {
        if (r.width > 1) {
          check(el, r, 3, node.textContent.trim())
        }
      }
    }
    for (const e of document.body.querySelectorAll('button,a,input,select,textarea,.tile')) {
      const r = e.getBoundingClientRect()
      if (r.width > 1 && e.parentElement && isBox(e) && !skip(e)) {
        check(e.parentElement, r, 0, (e.textContent?.trim() || e.tagName))
      }
    }
    return [...found]
  })
  expect.soft(bad, `${page.url()} isi keluar dari garis di layar ${page.viewportSize()!.width}px`).toEqual([])
}

async function loginOwner(page: Page): Promise<void> {
  await page.goto('/pos/masuk')
  await page.getByLabel('Username').fill('pemilik')
  await page.getByLabel('Password').fill('rahasia-toko')
  await page.getByRole('button', { name: 'Masuk', exact: true }).click()
  await expect(page).toHaveURL(/\/pos\/?$/)
}

test('layar masuk POS memakai username dan password', async ({ page }) => {
  await page.goto('/pos/masuk')
  await page.getByLabel('Username').fill('pemilik')
  await page.getByLabel('Password').fill('salah-semua')
  await page.getByRole('button', { name: 'Masuk', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('Username atau password salah.')
  await noSideScroll(page)
  await shot(page, 'hp-masuk-pos')
})

test('tamu di HP: beranda, tab bawah, dan hitung poin', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Main malam ini?' })).toBeVisible()
  await expect(page.getByText(/dari \d+ meja kosong/)).toBeVisible()
  await expect(bottom(page).getByRole('link')).toHaveText(['Beranda', 'Ranking', 'Scan meja', 'Kalkulator', 'Acara'])
  const account = page.getByRole('navigation', { name: 'Akun' })
  await expect(account.getByRole('link')).toHaveText([/Masuk/, /Daftar/])
  await account.getByRole('link', { name: 'Daftar' }).click()
  await expect(page.getByLabel('Nama lengkap')).toBeVisible()
  await expect(account).toHaveCount(0)
  await page.goto('/ranking')
  await account.getByRole('link', { name: 'Masuk' }).click()
  await expect(page).toHaveURL(/\/masuk\?next=\/ranking/)
  await page.goto('/')
  await expect(page.getByText(/dari \d+ meja kosong/)).toBeVisible()
  await shot(page, 'hp-beranda-tamu')

  // Pintasan aturan di beranda membuka kalkulator; /aturan lama dialihkan ke tab Aturan.
  await page.goto('/aturan')
  await expect(page).toHaveURL(/\/hitung\?tab=aturan/)
  await expect(page.getByRole('heading', { name: 'Aturan main' })).toBeVisible()
  await page.getByRole('button', { name: 'Kalkulator', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Kalkulator faan' })).toBeVisible()
  await expect(page.getByText('Pilih 14 ubin di atas')).toBeVisible()
  for (const [tile, n] of [['1', 3], ['2', 3], ['3', 3], ['4', 3], ['5', 2]] as const) {
    for (let i = 0; i < n; i++) {
      await page.getByRole('button', { name: `${tile} Karakter`, exact: true }).click()
    }
  }
  for (const answer of ['Belum, semua di tangan', 'Tidak pernah']) {
    const button = page.getByRole('button', { name: answer })
    if (await button.count()) {
      await button.click()
    }
  }
  await expect(page.getByText('Pemenang dapat')).toBeVisible()
  await shot(page, 'hp-hitung')
  // Ubin pilihan tetap terlihat di atas saat daftar ubin digulir.
  await page.evaluate(() => window.scrollTo(0, 760))
  await page.waitForTimeout(300)
  await page.screenshot({ path: 'test-results/shots/hp-hitung-gulir.png' })

  // HK New 18: contoh dari panduan venue, 5 faan (24 poin) dari buangan, dealer pemain lain.
  await page.getByRole('combobox', { name: 'Pilih aturan main' }).selectOption({ label: 'HK New 18 ½ pedas' })
  for (const combo of ['Satu warna campur', 'Pong Naga Merah', 'Tanpa bunga']) {
    await page.getByRole('checkbox', { name: combo, exact: true }).check()
  }
  await expect(page.getByText('Pemenang dapat')).toBeVisible()
  await expect(page.locator('dl dd').first()).toContainText('120')
  await noSideScroll(page)
  await shot(page, 'hp-hitung-hk')

  // Tarkam Letra: poin tangan diketik, 10 poin dari buangan.
  await page.getByRole('combobox', { name: 'Pilih aturan main' }).selectOption({ label: 'Tarkam Letra' })
  await page.getByRole('button', { name: 'Makan buangan' }).click()
  await page.getByLabel('Poin tangan pemenang').fill('10')
  await expect(page.locator('dl dd').first()).toContainText('40')
  await page.getByRole('button', { name: 'Aturan', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Panduan Tarkam Letra' })).toBeVisible()
  await noSideScroll(page)
  await shot(page, 'hp-hitung-aturan')
  await expect(page.getByText('Tiga Naga kecil')).toBeVisible()
  await page.getByRole('combobox', { name: 'Pilih aturan main' }).selectOption({ label: 'HK New 18 ½ pedas' })
  await expect(page.getByRole('heading', { name: 'Panduan HK New 18 ½ pedas' })).toBeVisible()
  await noSideScroll(page)
  await shot(page, 'hp-hitung-aturan-hk')

  await bottom(page).getByRole('link', { name: 'Ranking' }).click()
  await page.getByRole('button', { name: 'Jam bermain' }).click()
  await expect(page.getByText('Lama duduk di meja')).toBeVisible()
  await expect(page.getByRole('link', { name: /Koh Ahong/ })).toBeVisible()
  await noSideScroll(page)
  await shot(page, 'hp-ranking-jam')
})

test('tombol tengah memindai QR meja lewat kamera atau foto', async ({ page, baseURL }) => {
  const qr = (text: string) => encode(text, { border: 4 }).data
  // Kamera tiruan yang menampilkan sebuah QR, karena mesin tes tidak punya kamera.
  await page.addInitScript((data) => {
    const draw = (rows: boolean[][]) => {
      const c = document.createElement('canvas')
      c.width = c.height = 480
      const g = c.getContext('2d')!
      const paint = () => {
        const s = 480 / rows.length
        g.fillStyle = '#fff'
        g.fillRect(0, 0, 480, 480)
        g.fillStyle = '#000'
        rows.forEach((r, y) => r.forEach((on, x) => on && g.fillRect(x * s, y * s, s + 0.5, s + 0.5)))
      }
      paint()
      setInterval(paint, 100)
      return c
    }
    Object.assign(window, { qrCanvas: draw })
    const streams: MediaStream[] = []
    Object.assign(window, { qrStreams: streams })
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: async () => {
      if (sessionStorage.getItem('tanpa-kamera')) {
        throw new DOMException('ditolak', 'NotAllowedError')
      }
      const s = draw(data).captureStream(10)
      streams.push(s)
      return s
    } } })
  }, qr(`${baseURL}/m/m5-x`))
  const code = 'm3-t8d3'
  await page.goto('/')
  await bottom(page).getByRole('link', { name: 'Scan meja' }).click()
  await expect(page).toHaveURL(/\/m\/m5-x$/)
  expect(await page.evaluate(() => (window as unknown as { qrStreams: MediaStream[] }).qrStreams.every(s => s.getTracks().every(t => t.readyState === 'ended')))).toBe(true)

  // Kamera ditolak: foto QR tetap bisa dipakai, dan QR asing tidak dibuka.
  await page.evaluate(() => sessionStorage.setItem('tanpa-kamera', '1'))
  await page.goto('/scan')
  await expect(page.getByText(/Izin kamera ditolak/)).toBeVisible()
  const photo = async (text: string) => {
    const url = await page.evaluate(d => (window as unknown as { qrCanvas: (r: boolean[][]) => HTMLCanvasElement }).qrCanvas(d).toDataURL('image/png'), qr(text))
    await page.getByLabel('Foto QR').last().setInputFiles({ name: 'qr.png', mimeType: 'image/png', buffer: Buffer.from(url.split(',')[1]!, 'base64') })
  }
  await photo('https://situs-lain.example/promo')
  await expect(page.getByRole('alert')).toHaveText(/bukan QR meja/)
  await noSideScroll(page)
  await shot(page, 'hp-scan')
  await photo(`https://alamat-lain.example/m/${code}`)
  await expect(page).toHaveURL(new RegExp(`/m/${code}$`))
  await expect(page.getByText('Meja ini belum dibuka.')).toBeVisible()
})

test('pemain pertama yang scan memulai meja sendiri', async ({ page }) => {
  await page.goto('/m/m3-t8d3')
  await expect(page.getByText('Meja ini belum dibuka.')).toBeVisible()
  await page.getByRole('link', { name: 'Masuk untuk mulai meja' }).click()
  await page.goto('/masuk?mode=daftar&next=/m/m3-t8d3')
  await page.getByLabel('Nama lengkap').fill('Tono Lengkap')
  await page.getByLabel('Nama panggilan di ranking').fill('Tono')
  await page.getByLabel('Nomor HP').fill('081234567200')
  await page.getByLabel('PIN 6 angka').fill('654321')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Daftar', exact: true }).click()
  await expect(page.getByText(/per jam/)).toBeVisible()
  await noSideScroll(page)
  await shot(page, 'hp-mulai-meja')
  await page.getByRole('button', { name: 'Mulai meja dan duduk' }).click()
  await expect(page.getByText('Kamu', { exact: true })).toBeVisible()
  await noSideScroll(page)
  await shot(page, 'hp-meja-dimulai')

  // Semua aksi langsung terlihat, dan dealer bisa mengeluarkan pemain lain.
  const aksi = page.getByRole('navigation', { name: 'Aksi meja' })
  await expect(aksi.getByRole('button', { name: 'Lainnya' })).toHaveCount(0)
  await expect(aksi.getByRole('button', { name: 'Selesai main' })).toBeVisible()
  await page.getByRole('button', { name: 'Isi tamu' }).first().click()
  await page.getByRole('dialog').getByRole('textbox').fill('Dodi')
  await page.getByRole('dialog').getByRole('button', { name: /Simpan|Tambah|Isi/ }).click()
  await expect(page.getByRole('button', { name: 'Keluarkan Dodi dari meja' })).toBeVisible()
  await noSideScroll(page)
  await shot(page, 'hp-meja-dealer')
  await page.getByRole('button', { name: 'Keluarkan Dodi dari meja' }).click()
  await page.getByRole('button', { name: 'Ya, keluarkan' }).click()
  await expect(page.getByText('Dodi')).toHaveCount(0)
  // Konfirmasinya di dalam halaman, jadi tetap jalan di browser yang tidak menampilkan window.confirm.
  await aksi.getByRole('button', { name: 'Tinggalkan kursi' }).click()
  await page.getByRole('button', { name: 'Ya, tinggalkan' }).click()
  await expect(page.getByText('Kamu', { exact: true })).toHaveCount(0)
})

test('pemilik mengubah menu peran bawaan', async ({ page }) => {
  await loginOwner(page)
  await page.goto('/pos/staf')
  await page.getByRole('button', { name: /^Kasir bawaan/ }).click()
  const modal = page.getByRole('dialog', { name: 'Hak akses Kasir' })
  await shot(page, 'hp-hak-akses')
  await modal.getByRole('radiogroup', { name: 'Akses Peringkat' }).getByRole('radio', { name: 'Lihat saja' }).click()
  await modal.getByRole('button', { name: 'Simpan hak akses' }).click()
  await expect(modal).toBeHidden()
  await expect(page.getByRole('button', { name: /^Kasir bawaan/ })).toContainText('1 menu diubah')
  await noSideScroll(page)
  await shot(page, 'hp-staf')
  await page.getByRole('button', { name: /^Kasir bawaan/ }).click()
  await modal.getByRole('button', { name: 'Kembalikan bawaan' }).click()
  await modal.getByRole('button', { name: 'Simpan hak akses' }).click()
  await expect(page.getByRole('button', { name: /^Kasir bawaan/ })).not.toContainText('menu diubah')
})

test('belajar mahjong dan kamus ubin tanpa masuk', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: /Belajar mahjong/ }).click()
  await expect(page.getByText('0 dari 24 sudah dibaca')).toBeVisible()
  await page.getByLabel('Cari pelajaran').fill('furiten')
  await page.getByRole('link', { name: /Pengenalan Riichi/ }).click()
  await expect(page.getByRole('heading', { name: 'Pengenalan Riichi', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Boleh', exact: true }).first().click()
  await expect(page.getByText('Belum tepat.')).toBeVisible()
  await page.getByRole('button', { name: 'Tandai sudah dibaca' }).click()
  await page.getByRole('link', { name: /Berikutnya/ }).click()
  await expect(page.getByRole('heading', { name: 'Memilih buangan', exact: true })).toBeVisible()
  await page.goto('/belajar')
  await expect(page.getByText('1 dari 24 sudah dibaca')).toBeVisible()

  await page.goto('/kamus-ubin')
  await page.getByLabel('Cari ubin').fill('red dragon')
  await page.getByRole('link', { name: 'Naga Merah' }).click()
  await expect(page).toHaveURL(/\/kamus-ubin\/naga-merah$/)
  await expect(page.getByText('zhōng')).toBeVisible()
  await expect(page.getByText('Pong Naga Merah').first()).toBeVisible()
  await noSideScroll(page)
  await shot(page, 'hp-kamus-naga')
})

test('foto profil: unggah, tampil di profil dan TV, lalu dihapus kasir', async ({ page, browser }) => {
  await page.goto('/masuk?mode=daftar')
  await page.getByLabel('Nama lengkap').fill('Rara Lengkap')
  await page.getByLabel('Nama panggilan di ranking').fill('Rara')
  await page.getByLabel('Nomor HP').fill('081234567300')
  await page.getByLabel('PIN 6 angka').fill('765432')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Daftar', exact: true }).click()
  await page.getByRole('button', { name: 'Ganti foto' }).click()
  const url = await page.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 600
    c.height = 900
    const g = c.getContext('2d')!
    g.fillStyle = '#7fb7e6'
    g.fillRect(0, 0, 600, 900)
    g.fillStyle = '#f2c9a0'
    g.arc(300, 450, 200, 0, 7)
    g.fill()
    return c.toDataURL('image/png')
  })
  const sheet = page.getByRole('dialog', { name: 'Foto profil' })
  await sheet.getByLabel('Pilih foto dari galeri').setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: Buffer.from(url.split(',')[1]!, 'base64') })
  await sheet.getByLabel('Perbesar').fill('1.5')
  await shot(page, 'hp-foto-potong')
  await sheet.getByRole('button', { name: 'Pakai foto ini' }).click()
  await expect(sheet).toBeHidden()
  const loaded = async (p: Page): Promise<void> => {
    await expect.poll(() => p.locator('img[src*="/public/photo/f-"]').first().evaluate(e => (e as HTMLImageElement).naturalWidth)).toBe(480)
  }
  await loaded(page)
  await shot(page, 'hp-foto-beranda')
  await page.goto('/p/Rara')
  await loaded(page)

  const pos = await (await browser.newContext({ viewport: { width: 1280, height: 860 } })).newPage()
  pos.on('dialog', d => void d.accept())
  await loginOwner(pos)
  await pos.goto('/pos/pengaturan?tab=tv')
  await pos.getByRole('button', { name: /Panggung/ }).click()
  await expect(pos.getByRole('button', { name: /Panggung/ })).toHaveAttribute('aria-pressed', 'true')
  await shot(pos, 'kasir-tema-tv')
  // Setelah PWA terpasang, /tv harus tetap papan TV dari server, bukan halaman 404 aplikasi.
  await pos.evaluate(() => navigator.serviceWorker.ready)
  await pos.goto('/tv')
  await expect(pos.locator('.th-panggung')).toBeVisible()
  await pos.goto('/pos/member')
  await pos.getByRole('link', { name: /Rara/ }).first().click()
  await pos.getByRole('button', { name: 'Hapus foto' }).click()
  await expect(pos.getByRole('button', { name: 'Hapus foto' })).toHaveCount(0)
  await page.goto('/p/Rara')
  await expect(page.getByRole('heading', { name: /Rara/ })).toBeVisible()
  await expect(page.locator('img[src*="/public/photo/f-"]')).toHaveCount(0)
})

test('halaman pemain tidak melebar di semua ukuran layar', async ({ browser }) => {
  for (const width of [360, 390, 768, 1024, 1366]) {
    const ctx = await browser.newContext({ viewport: { width, height: 860 } })
    const page = await ctx.newPage()
    for (const path of PUBLIC_PAGES) {
      await page.goto(path)
      await noSideScroll(page)
      await shot(page, `tamu${path.replaceAll('/', '-')}-${width}`)
    }
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Main malam ini?' })).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Menu samping' })).toBeVisible({ visible: width >= 768 })
    await expect(bottom(page)).toBeVisible({ visible: width < 768 })
    await shot(page, `beranda-${width}`)
    await ctx.close()
  }
})

test('kasir di HP: tab bawah, tombol Bayar tidak tertutup, dan menu bisa diatur', async ({ page }) => {
  page.on('dialog', d => void d.accept())
  await loginOwner(page)
  await expect(bottom(page).getByRole('link')).toHaveText([/Meja/, /Pesanan/, /Member/])

  await test.step('bayar meja dari HP', async () => {
    await bottom(page).getByRole('link', { name: /Meja/ }).click()
    await page.locator('.tile').filter({ has: page.getByRole('heading', { name: 'Meja 2', exact: true }) }).getByRole('button', { name: 'Mulai meja' }).click()
    const start = page.getByRole('dialog', { name: 'Mulai Meja 2' })
    await start.getByRole('button', { name: /Jam tetap/ }).click()
    await start.getByRole('button', { name: '2j 00m' }).click()
    await start.getByRole('button', { name: 'Mulai meja', exact: true }).click()
    await expect(page).toHaveURL(/\/pos\/tagihan\/\d+/)
    await page.getByRole('button', { name: /Selesai main, hentikan waktu/ }).click()
    await expect(page.getByRole('button', { name: /^Bayar Rp/ })).toBeVisible()
    await noSideScroll(page)
    await shot(page, 'hp-kasir-tagihan')

    // Digulir sampai habis, isi terakhir harus berada di atas tab bawah.
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    const content = (await page.locator('main > *').last().boundingBox())!
    const bar = (await bottom(page).boundingBox())!
    expect(content.y + content.height).toBeLessThanOrEqual(bar.y + 1)

    await page.emulateMedia({ media: 'print' })
    await expect(bottom(page)).toBeHidden()
    await page.emulateMedia({ media: 'screen' })

    await page.getByRole('button', { name: /^Bayar Rp/ }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Tunai', exact: true }).first().click()
    await page.getByRole('button', { name: 'Selesaikan pembayaran' }).click()
    await expect(page.getByRole('heading', { name: 'Lunas' })).toBeVisible()
  })

  await test.step('pemilik mengganti isi tab bawah', async () => {
    await page.goto('/pos/pengaturan?tab=fitur')
    await page.getByRole('button', { name: 'Member', exact: true }).click()
    await page.getByRole('button', { name: 'Game', exact: true }).click()
    await page.getByRole('button', { name: 'Simpan menu bawah' }).click()
    await expect(page.getByText('Menu bawah tersimpan.')).toBeVisible()
    await expect(bottom(page).getByRole('link')).toHaveText([/Meja/, /Pesanan/, /Game/])
    await shot(page, 'hp-kasir-pengaturan')
  })

  await test.step('tombol Lainnya membuka semua menu', async () => {
    await bottom(page).getByRole('button', { name: 'Lainnya' }).click()
    await page.getByRole('dialog').getByRole('link', { name: 'Laporan & keuangan' }).click()
    await expect(page).toHaveURL(/\/pos\/laporan/)
  })

  await test.step('tutup kasir: POS dan Actual per metode', async () => {
    await page.goto('/pos/tutup')
    await expect(page.getByRole('button', { name: /^Tutup kasir \d/ })).toBeDisabled()
    const posText = await page.locator('p', { hasText: /^POS/ }).first().innerText()
    const pos = posText.replace(/\D/g, '')
    expect(Number(pos)).toBeGreaterThan(200000)
    await page.getByLabel('Actual Tunai').fill(String(Number(pos) - 10000))
    await expect(page.getByText('uang kurang')).toBeVisible()
    await expect(page.getByRole('button', { name: /^Tutup kasir \d/ })).toBeDisabled()
    await noSideScroll(page)
    await shot(page, 'hp-tutup-kasir')
    await page.getByLabel('Catatan').fill('Kembalian kurang')
    await page.getByRole('button', { name: /^Tutup kasir \d/ }).click()
    await expect(page.getByText(/Ditutup Pemilik pada/)).toBeVisible()
    await page.setViewportSize({ width: 1280, height: 800 })
    await shot(page, 'tutup-kasir-selesai')
    await page.setViewportSize(PHONE.viewport)
    await page.getByRole('button', { name: 'Buka kembali' }).click()
    await expect(page.getByLabel('Actual Tunai')).toBeVisible()
  })

  await test.step('halaman kasir tidak melebar di 360px', async () => {
    await page.setViewportSize({ width: 360, height: 780 })
    for (const path of POS_PAGES) {
      await page.goto(`/pos${path}`)
      await expect(bottom(page)).toBeVisible()
      await noSideScroll(page)
      await shot(page, `hp360-kasir${path.replace(/[/?=]/g, '-') || '-beranda'}`)
    }
  })
  await test.step('pesanan dimatikan: tombol Pesan hilang dari HP pemain', async () => {
    await page.setViewportSize(PHONE.viewport)
    await page.goto('/pos/pengaturan?tab=fitur')
    const toggle = page.getByRole('switch', { name: 'Pesanan & dapur' })
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-checked', 'false')
    await expect(bottom(page).getByRole('link')).toHaveText([/Meja/, /Game/])
    await page.goto('/m/m3-t8d3')
    const actions = page.getByRole('navigation', { name: 'Aksi meja' })
    await expect(actions.getByRole('link')).toHaveText([/Tagihan/, /Aturan main/])
    await shot(page, 'hp-meja-tanpa-pesan')
    await page.goto('/m/m3-t8d3/pesan')
    await expect(page.getByRole('heading', { name: 'Tagihan meja' })).toBeVisible()
    await noSideScroll(page)
  })
})

test('foto ubin mengisi kalkulator, ubin yang diragukan ditanyakan, dan joker bisa dipilih', async ({ page }) => {
  // Layanan AI ditiru: yang diuji di sini adalah layarnya.
  await page.route('**/api/v1/public/venue', async (r) => {
    const res = await r.fetch()
    const body = await res.json() as { data: object }
    await r.fulfill({ response: res, json: { data: { ...body.data, tile_photo: true } } })
  })
  await page.route('**/api/v1/member/me', r => r.fulfill({ json: { data: { id: 1, name: 'Lina', nickname: 'Lina', avatar: 'chun' } } }))
  await page.route('**/api/v1/play/tile-photo', r => r.fulfill({ json: { data: {
    tiles: ['m9', 'm9', 'p1', 'p2', 'p3', 'm8', 'm5', 'm6', 'm5', 's4', 's9', 's5', 's8', 's9', 'f2'],
    doubts: [{ has: 's9', maybe: 's6' }],
    checked: true,
  } } }))
  await page.goto('/hitung?r=orama108')
  const png = await page.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 900
    c.height = 600
    return c.toDataURL('image/png')
  })
  // Di HP tombolnya langsung membuka kamera belakang, bukan galeri.
  await expect(page.getByLabel('Foto ubin yang menang')).toHaveAttribute('capture', 'environment')
  await page.getByLabel('Foto ubin yang menang').setInputFiles({ name: 'ubin.png', mimeType: 'image/png', buffer: Buffer.from(png.split(',')[1]!, 'base64') })
  const doubt = page.getByRole('group', { name: 'Ubin yang diragukan 1' })
  await expect(doubt).toBeVisible()
  await noSideScroll(page)
  await shot(page, 'hp-foto-ubin-ragu')
  await doubt.getByRole('button', { name: '6 Bambu' }).click()
  await expect(doubt).toHaveCount(0)
  await expect(page.getByText('Ubin ini belum membentuk tangan menang')).toBeVisible()
  await page.getByRole('button', { name: 'Joker: 5 Karakter' }).click()
  await expect(page.getByText('Joker jadi ubin apa?')).toBeVisible()
  await page.getByRole('button', { name: 'Belum, semua di tangan' }).click()
  await expect(page.getByText(/^\d+ poin$/)).toBeVisible()
  await noSideScroll(page)
  await shot(page, 'hp-foto-ubin')
  // Pilihan ubin dilipat setelah foto, dan bisa dibuka lagi untuk memperbaiki.
  await page.getByRole('button', { name: 'Hapus 1 Bulat' }).click()
  await expect(page.getByText('Kurang 1 ubin.')).toBeVisible()
  await page.getByRole('button', { name: 'Tambah ubin' }).click()
  await page.getByRole('button', { name: '1 Bulat', exact: true }).click()
  await expect(page.getByText(/^\d+ poin$/)).toBeVisible()
  await page.getByRole('button', { name: 'Kosongkan' }).click()
  await expect(page.getByRole('button', { name: 'Foto ubin' })).toBeVisible()
})

test('foto ubin dibaca di HP sendiri tanpa dikirim ke layanan AI', async ({ page }) => {
  // Mesin uji tidak punya kartu grafis, jadi modelnya jalan jauh lebih lambat daripada di HP.
  test.setTimeout(120_000)
  let sent = 0
  await page.addInitScript(() => {
    const seen: WebGL2RenderingContext[] = []
    for (const kind of [HTMLCanvasElement.prototype, OffscreenCanvas.prototype] as { getContext: (...a: unknown[]) => unknown }[]) {
      const open = kind.getContext
      kind.getContext = function (...a) {
        const c = Reflect.apply(open, this, a)
        if (c && a[0] === 'webgl2') {
          seen.push(c as WebGL2RenderingContext)
        }
        return c
      }
    }
    Object.assign(window, { cutGpu: () => seen.map(c => c.getExtension('WEBGL_lose_context')?.loseContext()).length })
  })
  await page.route('**/api/v1/member/me', r => r.fulfill({ json: { data: { id: 1, name: 'Lina', nickname: 'Lina', avatar: 'chun' } } }))
  await page.route('**/api/v1/public/venue', async (r) => {
    const response = await r.fetch()
    const body = await response.json() as { data: object }
    await r.fulfill({ response, json: { data: { ...body.data, tile_photo: true } } })
  })
  await page.route('**/api/v1/play/tile-photo', (r) => {
    sent++
    const payload = r.request().postDataJSON() as { mode?: string, photo: string }
    if (payload.mode === 'tile') {
      expect(payload.photo).toMatch(/^data:image\/jpeg;base64,/)
      expect(payload.photo.length).toBeLessThan(150_000)
      return r.fulfill({ json: { data: { tile: 'p4' } } })
    }
    return r.fulfill({ status: 503, json: { message: 'Tidak boleh terkirim' } })
  })
  const model = page.waitForResponse('**/ubin/*.bin')
  await page.goto('/hitung?r=orama108')
  await model
  // iPhone memutus kartu grafis halaman ini saat kameranya dibuka.
  await expect.poll(() => page.evaluate(() => (window as unknown as { cutGpu: () => number }).cutGpu())).toBeGreaterThan(0)
  await page.getByLabel('Foto ubin yang menang').setInputFiles('tests/e2e/ubin.jpg')
  await expect(page.getByText('Cocokkan dengan foto')).toBeVisible({ timeout: 90_000 })
  await expect(page.getByLabel('Waktu baca foto')).toHaveText(/^[\d,]+ dtk$/)
  await expect(page.getByAltText('Foto ubin yang dibaca')).toHaveAttribute('src', /^blob:/)
  await expect(page.getByRole('button', { name: /^Hapus / })).toHaveCount(14)
  // Tangan di foto ini baru menang setelah jokernya dipilih, jadi yang dicocokkan ubinnya.
  await expect(page.getByRole('button', { name: 'Hapus 7 Bambu' })).toHaveCount(2)
  await expect(page.getByRole('button', { name: 'Hapus 6 Bulat' })).toHaveCount(2)
  await expect(page.getByRole('button', { name: 'Hapus 3 Bulat' })).toHaveCount(1)
  expect(sent).toBe(0)

  await page.getByRole('button', { name: 'Baca ulang satu ubin dengan AI' }).click()
  await page.getByRole('button', { name: 'Periksa 3 Bulat', exact: true }).click()
  await expect(page.getByText('AI membaca 4 Bulat.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Hapus 3 Bulat' })).toHaveCount(1)
  await page.getByRole('button', { name: 'Ganti 3 Bulat dengan 4 Bulat' }).click()
  await expect(page.getByRole('button', { name: 'Hapus 3 Bulat' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Hapus 4 Bulat' })).toHaveCount(1)
  await expect(page.getByRole('button', { name: /^Hapus / })).toHaveCount(14)
  expect(sent).toBe(1)
})
