import { expect, test } from '@playwright/test'

// Jalan setelah alur.spec.ts (butuh akun pemilik). Kalender reservasi, DP sampai terpakai, antrian, susunan halaman harga, dan panduan.
const shot = (name: string) => ({ path: `test-results/shots/${name}.png`, fullPage: true })

test('reservasi dari kalender sampai DP terpakai', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 })
  await page.goto('/pos/masuk')
  await page.getByLabel('Username').fill('pemilik')
  await page.getByLabel('Password').fill('rahasia-toko')
  await page.getByRole('button', { name: 'Masuk', exact: true }).click()
  await expect(page).toHaveURL(/\/pos\/?$/)

  const calendar = page.getByRole('region', { name: 'Jadwal meja' })
  const row = page.locator('[data-meja="Meja 6"]')

  await test.step('klik kotak kosong mengisi meja dan jamnya', async () => {
    await page.goto('/pos/reservasi')
    await expect(row).toBeVisible()
    await calendar.evaluate((el) => {
      el.scrollLeft = 0
    })
    // Kolom pertama mulai jam 04.00; 10,2 jam kemudian = 14.00 setelah dibulatkan.
    await row.click({ position: { x: 76 * 10.2, y: 20 } })
    const form = page.getByRole('dialog', { name: 'Reservasi baru' })
    await expect(form.getByLabel('Jam', { exact: true })).toHaveValue('14:00')
    await expect(form.getByRole('combobox', { name: 'Meja', exact: true }).locator('option:checked')).toContainText('Meja 6')
    await expect(form.getByRole('combobox', { name: 'Lama main' }).getByRole('option').first()).toHaveText('1 jam')
    await form.getByLabel('Nama pemesan').fill('Pak Andi')
    await form.getByRole('button', { name: 'Simpan reservasi' }).click()
    await expect(row.getByRole('button', { name: /Pak Andi/ })).toBeVisible()
  })

  await test.step('antrian tampil di jadwal sebagai perkiraan', async () => {
    await page.getByRole('tab', { name: /Antrian/ }).click()
    await page.getByLabel('Nama', { exact: true }).fill('Bu Rina')
    await page.getByRole('button', { name: 'Masukkan antrian' }).click()
    await expect(page.getByText(/antre 0 menit, perkiraan/)).toBeVisible()
    await expect(calendar.getByRole('button', { name: /1\. Bu Rina/ })).toBeVisible()
    await page.screenshot(shot('antrian'))
    await page.getByRole('tab', { name: 'Reservasi', exact: true }).click()
    await page.screenshot(shot('reservasi-kalender'))
    await page.getByRole('button', { name: '7 hari' }).click()
    await expect(page.getByText('Pak Andi')).toBeVisible()
    await page.screenshot(shot('reservasi-minggu'))
    await page.getByRole('button', { name: 'Per meja' }).click()
  })

  await test.step('DP dicatat, tamu datang, DP terpotong di tagihan', async () => {
    await row.getByRole('button', { name: /Pak Andi/ }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Catat DP' }).click()
    await page.getByLabel('Nominal DP').fill('20000')
    await page.getByRole('dialog').getByRole('button', { name: 'Catat DP' }).click()
    const detail = page.getByRole('dialog', { name: 'Reservasi' })
    await expect(detail.getByText(/DP dibayar Rp\s?20.000/)).toBeVisible()
    await page.screenshot(shot('reservasi-rincian'))
    await detail.getByRole('button', { name: 'Tamu datang' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Mulai meja' }).click()
    await expect(page).toHaveURL(/\/pos\/tagihan\/\d+/)
    await page.getByRole('button', { name: 'Selesai main, hentikan waktu' }).click()
    await page.getByRole('button', { name: /^Bayar Rp/ }).click()
    const pay = page.getByRole('dialog')
    await expect(pay.getByRole('button', { name: 'DP reservasi', exact: true }).first()).toHaveAttribute('aria-pressed', 'true')
    await expect(pay.getByText('Pas', { exact: true })).toBeVisible()
    await pay.getByRole('button', { name: 'Selesaikan pembayaran' }).click()
    await expect(page.getByRole('heading', { name: 'Lunas' })).toBeVisible()
  })

  await test.step('kotak harga yang bersebelahan sama tinggi', async () => {
    await page.goto('/pos/harga')
    for (const [left, right] of [['Simpan jenis meja', 'Simpan aturan'], ['Simpan paket', 'Simpan happy hour'], ['Simpan paket jam', 'Simpan hari libur']] as const) {
      const a = (await page.getByRole('button', { name: left, exact: true }).boundingBox())!
      const b = (await page.getByRole('button', { name: right, exact: true }).boundingBox())!
      expect(Math.abs(a.y - b.y)).toBeLessThanOrEqual(1)
    }
    await page.screenshot(shot('harga-sejajar'))
  })

  await test.step('tombol bantuan membuka panduan halaman itu', async () => {
    await page.getByRole('link', { name: 'Panduan halaman ini' }).click()
    await expect(page.getByRole('heading', { name: 'Harga, paket, dan happy hour' })).toBeVisible()
    await page.screenshot(shot('panduan'))
    await page.getByLabel('Cari panduan').fill('uang muka')
    await page.getByRole('navigation', { name: 'Daftar panduan' }).getByRole('link', { name: 'Reservasi' }).click()
    await expect(page.getByRole('heading', { name: 'Reservasi', exact: true })).toBeVisible()
  })
})
