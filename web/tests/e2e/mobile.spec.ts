import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

// Tampilan HP: beranda tamu, tab bawah, kalkulator, dan tab bawah kasir.
// Jalan setelah alur.spec.ts (butuh pemilik, shift terbuka, dan data meja).
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }
const PUBLIC_PAGES = ['/', '/ranking', '/acara', '/aturan', '/hitung', '/masuk']
const POS_PAGES = ['', '/meja', '/pesanan', '/reservasi', '/game', '/member', '/acara', '/tutup', '/laporan', '/pembukuan', '/cek', '/harga', '/menu', '/tetangga', '/loyalty', '/staf', '/pengaturan']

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
      if (!el || !node.textContent?.trim() || el.closest('svg,select,script,style,.sr-only,[aria-hidden=true]')) {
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
  await page.locator('form select').selectOption({ label: 'Pemilik, Pemilik' })
  await page.getByLabel('PIN 6 angka').fill('111111')
  await page.getByRole('button', { name: 'Masuk', exact: true }).click()
  await expect(page).toHaveURL(/\/pos\/?$/)
}

test('tamu di HP: beranda, tab bawah, dan hitung poin', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Main malam ini?' })).toBeVisible()
  await expect(page.getByText(/dari \d+ meja kosong/)).toBeVisible()
  await expect(bottom(page).getByRole('link')).toHaveText(['Beranda', 'Ranking', 'Acara', 'Aturan', 'Masuk'])
  await shot(page, 'hp-beranda-tamu')

  await bottom(page).getByRole('link', { name: 'Aturan' }).click()
  await page.getByRole('link', { name: 'Hitung poin' }).first().click()
  await expect(page.getByRole('heading', { name: 'Hitung poin' })).toBeVisible()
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

  // HK New 18: contoh dari panduan venue, 5 faan (24 poin) dari buangan, dealer pemain lain.
  await page.getByRole('button', { name: 'HK New 18 ½ pedas' }).click()
  for (const combo of ['Satu warna campur', 'Pong Naga Merah', 'Tanpa bunga']) {
    await page.getByRole('checkbox', { name: combo, exact: true }).check()
  }
  await expect(page.getByText('Pemenang dapat')).toBeVisible()
  await expect(page.locator('dl dd').first()).toContainText('120')
  await noSideScroll(page)
  await shot(page, 'hp-hitung-hk')

  await bottom(page).getByRole('link', { name: 'Ranking' }).click()
  await page.getByRole('button', { name: 'Jam bermain' }).click()
  await expect(page.getByText('Lama duduk di meja')).toBeVisible()
  await expect(page.getByRole('link', { name: /Koh Ahong/ })).toBeVisible()
  await noSideScroll(page)
  await shot(page, 'hp-ranking-jam')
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
})

test('halaman pemain tidak melebar di semua ukuran layar', async ({ browser }) => {
  for (const width of [360, 390, 768, 1024, 1366]) {
    const ctx = await browser.newContext({ viewport: { width, height: 860 } })
    const page = await ctx.newPage()
    for (const path of PUBLIC_PAGES) {
      await page.goto(path)
      await noSideScroll(page)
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
    await page.goto('/pos/pengaturan')
    await page.getByRole('button', { name: 'Member', exact: true }).click()
    await page.getByRole('button', { name: 'Game', exact: true }).click()
    await page.getByRole('button', { name: 'Simpan menu bawah' }).click()
    await expect(page.getByText('Menu bawah tersimpan.')).toBeVisible()
    await expect(bottom(page).getByRole('link')).toHaveText([/Meja/, /Pesanan/, /Game/])
    await shot(page, 'hp-kasir-pengaturan')
  })

  await test.step('tombol Lainnya membuka semua menu', async () => {
    await bottom(page).getByRole('button', { name: 'Lainnya' }).click()
    await page.getByRole('dialog').getByRole('link', { name: 'Laporan' }).click()
    await expect(page).toHaveURL(/\/pos\/laporan/)
  })

  await test.step('halaman kasir tidak melebar di 360px', async () => {
    await page.setViewportSize({ width: 360, height: 780 })
    for (const path of POS_PAGES) {
      await page.goto(`/pos${path}`)
      await expect(bottom(page)).toBeVisible()
      await noSideScroll(page)
      await shot(page, `hp360-kasir${path.replace('/', '-') || '-beranda'}`)
    }
  })
})
