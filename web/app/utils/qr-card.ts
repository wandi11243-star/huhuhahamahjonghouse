import { encode } from 'uqr'

export interface QrCardInput {
  /** Nama meja, ditulis besar di bawah QR. */
  table: string
  /** Alamat yang dibuka saat QR discan. */
  url: string
  venue: string
  /** Logo venue (data URI atau alamat gambar di situs ini). */
  logo: string
}

const W = 1500
const H = 1000
const FELT = '#0f6e36'
const FELT_DEEP = '#084a23'
const TILE = '#fffcf3'
const INK = '#2a1512'
const LIGHT = '#ffffff'
const CINNABAR = '#d11f2a'
/** Unduhan 3x lebih rapat: 4500 × 3000, tajam sampai 38 × 25 cm di 300 dpi, dan masih di bawah batas kanvas iPhone (16,7 juta piksel). */
const HD = 3

/** Alamat meja dari kodenya, memakai situs yang sedang dibuka. */
export const tableUrl = (code: string): string => `${publicOrigin()}/m/${code}`

/** Nama file unduhan yang aman: "qr-meja-1.png". */
export const qrFileName = (table: string): string => `qr-${table.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'meja'}.png`

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const im = new Image()
    im.onload = () => resolve(im)
    im.onerror = () => resolve(null)
    im.src = src
  })
}

function rounded(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

/** Tulisan satu baris yang diperkecil sampai muat di lebar yang tersedia. */
function fitText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, weight: string, size: number, family: string): void {
  let s = size
  ctx.font = `${weight} ${s}px ${family}`
  while (s > 20 && ctx.measureText(text).width > max) {
    s -= 4
    ctx.font = `${weight} ${s}px ${family}`
  }
  ctx.fillText(text, x, y)
}

/** Tulisan yang dipecah jadi beberapa baris supaya muat di lebar yang tersedia. */
function wrapText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, lineH: number): number {
  let line = ''
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word
    if (ctx.measureText(next).width > max && line) {
      ctx.fillText(line, x, y)
      y += lineH
      line = word
    }
    else {
      line = next
    }
  }
  ctx.fillText(line, x, y)
  return y + lineH
}

/**
 * Kartu QR meja berbingkai Huhuhaha dalam bentuk mendatar (1500 × 1000 dikali `scale`), siap dicetak atau diunduh:
 * QR besar di kiri, logo, nama meja, dan cara pakai di kanan. Digambar di browser, jadi tidak perlu server.
 */
export async function drawQrCard(input: QrCardInput, scale = 1): Promise<HTMLCanvasElement> {
  const display = '"Baloo 2", "Plus Jakarta Sans", sans-serif'
  const sans = '"Plus Jakarta Sans", sans-serif'
  await Promise.all([document.fonts.load(`800 80px "Baloo 2"`), document.fonts.load(`600 30px "Plus Jakarta Sans"`)]).catch(() => undefined)
  const logo = await loadImage(input.logo)

  const c = document.createElement('canvas')
  c.width = W * scale
  c.height = H * scale
  const ctx = c.getContext('2d')!
  ctx.scale(scale, scale)
  ctx.imageSmoothingQuality = 'high'
  ctx.textBaseline = 'alphabetic'

  // Bingkai hijau dengan pinggir tua dan titik-titik putih di sudut.
  ctx.fillStyle = FELT_DEEP
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = FELT
  rounded(ctx, 28, 28, W - 56, H - 56, 56)
  ctx.fill()
  ctx.fillStyle = LIGHT
  for (const [x, y] of [[70, 70], [W - 70, 70], [70, H - 70], [W - 70, H - 70]] as const) {
    ctx.beginPath()
    ctx.arc(x, y, 12, 0, Math.PI * 2)
    ctx.fill()
  }

  // Kiri: kartu krem berisi QR besar.
  const card = 800
  const cx = 110
  const cy = (H - card) / 2
  ctx.fillStyle = 'rgba(0,0,0,0.18)'
  rounded(ctx, cx, cy + 14, card, card, 48)
  ctx.fill()
  ctx.fillStyle = TILE
  rounded(ctx, cx, cy, card, card, 48)
  ctx.fill()
  const qr = encode(input.url, { border: 1, ecc: 'M' })
  const n = qr.size
  const cell = Math.floor(680 / n)
  const qrW = cell * n
  const qx = cx + Math.floor((card - qrW) / 2)
  const qy = cy + Math.floor((card - qrW) / 2)
  ctx.fillStyle = '#ffffff'
  rounded(ctx, qx - 16, qy - 16, qrW + 32, qrW + 32, 24)
  ctx.fill()
  ctx.fillStyle = INK
  qr.data.forEach((row, y) => row.forEach((on, x) => {
    if (on) {
      ctx.fillRect(qx + x * cell, qy + y * cell, cell, cell)
    }
  }))

  // Kanan: logo, nama venue, nama meja di pita merah, dan cara pakai.
  const rx = cx + card + 70
  const rw = W - rx - 100
  const mid = rx + rw / 2
  ctx.textAlign = 'center'
  if (logo) {
    const box = 190
    const k = Math.min(box / logo.width, box / logo.height)
    ctx.drawImage(logo, mid - (logo.width * k) / 2, 95 + (box - logo.height * k) / 2, logo.width * k, logo.height * k)
  }
  ctx.fillStyle = TILE
  fitText(ctx, input.venue, mid, 345, rw, '800', 44, display)

  ctx.font = `800 96px ${display}`
  const tagW = Math.min(rw, Math.max(300, ctx.measureText(input.table).width + 100))
  ctx.fillStyle = CINNABAR
  rounded(ctx, mid - tagW / 2, 385, tagW, 140, 70)
  ctx.fill()
  ctx.fillStyle = '#ffffff'
  fitText(ctx, input.table, mid, 488, tagW - 60, '800', 96, display)

  ctx.textAlign = 'left'
  ctx.fillStyle = LIGHT
  fitText(ctx, 'Scan untuk main & catat skor', rx, 605, rw, '800', 40, display)
  ctx.fillStyle = TILE
  ctx.font = `600 30px ${sans}`
  let y = 665
  for (const [i, step] of ['Buka kamera HP.', 'Arahkan ke kode QR di kiri.', 'Masuk member, lalu pilih kursimu.'].entries()) {
    ctx.fillStyle = LIGHT
    ctx.beginPath()
    ctx.arc(rx + 22, y - 10, 22, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = INK
    ctx.textAlign = 'center'
    ctx.font = `800 28px ${sans}`
    ctx.fillText(String(i + 1), rx + 22, y)
    ctx.textAlign = 'left'
    ctx.fillStyle = TILE
    ctx.font = `600 30px ${sans}`
    y = wrapText(ctx, step, rx + 62, y, rw - 62, 40) + 18
  }

  ctx.globalAlpha = 0.8
  ctx.textAlign = 'center'
  fitText(ctx, input.url.replace(/^https?:\/\//, ''), mid, H - 80, rw, '600', 24, sans)
  ctx.globalAlpha = 1
  return c
}

/** Kartu QR sebagai alamat gambar PNG, untuk ditampilkan. */
export async function qrCardUrl(input: QrCardInput): Promise<string> {
  return (await drawQrCard(input)).toDataURL('image/png')
}

/** Unduh satu kartu QR sebagai PNG HD. */
export async function downloadQrCard(input: QrCardInput): Promise<void> {
  const canvas = await drawQrCard(input, HD)
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'))
  if (!blob) {
    throw new Error('Gambar QR gagal dibuat. Coba lagi.')
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = qrFileName(input.table)
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
