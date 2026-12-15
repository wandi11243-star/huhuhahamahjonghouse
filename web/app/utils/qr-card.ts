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

const W = 1080
const H = 1500
const FELT = '#0f6e36'
const FELT_DEEP = '#084a23'
const TILE = '#fffcf3'
const INK = '#2a1512'
const GOLD = '#ffc21a'
const CINNABAR = '#d11f2a'

/** Alamat meja dari kodenya, memakai situs yang sedang dibuka. */
export const tableUrl = (code: string): string => `${window.location.origin}/m/${code}`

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

/**
 * Kartu QR meja berbingkai Huhuhaha, siap dicetak atau diunduh (PNG 1080 × 1500).
 * Digambar di browser, jadi tidak perlu server untuk membuatnya.
 */
export async function drawQrCard(input: QrCardInput): Promise<HTMLCanvasElement> {
  const display = '"Baloo 2", "Plus Jakarta Sans", sans-serif'
  const sans = '"Plus Jakarta Sans", sans-serif'
  await Promise.all([document.fonts.load(`800 80px "Baloo 2"`), document.fonts.load(`600 30px "Plus Jakarta Sans"`)]).catch(() => undefined)
  const logo = await loadImage(input.logo)

  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const ctx = c.getContext('2d')!
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'

  // Bingkai hijau dengan pinggir tua dan titik-titik emas di sudut.
  ctx.fillStyle = FELT_DEEP
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = FELT
  rounded(ctx, 28, 28, W - 56, H - 56, 56)
  ctx.fill()
  ctx.fillStyle = GOLD
  for (const [x, y] of [[70, 70], [W - 70, 70], [70, H - 70], [W - 70, H - 70]] as const) {
    ctx.beginPath()
    ctx.arc(x, y, 12, 0, Math.PI * 2)
    ctx.fill()
  }

  // Logo utuh, tidak dipotong.
  if (logo) {
    const box = 230
    const k = Math.min(box / logo.width, box / logo.height)
    const w = logo.width * k
    const h = logo.height * k
    ctx.drawImage(logo, (W - w) / 2, 70 + (box - h) / 2, w, h)
  }
  ctx.fillStyle = TILE
  fitText(ctx, input.venue, W / 2, 370, W - 200, '800', 58, display)

  // Kartu krem berisi QR.
  const cardY = 410
  const cardH = 900
  ctx.fillStyle = 'rgba(0,0,0,0.18)'
  rounded(ctx, 90, cardY + 12, W - 180, cardH, 48)
  ctx.fill()
  ctx.fillStyle = TILE
  rounded(ctx, 90, cardY, W - 180, cardH, 48)
  ctx.fill()

  ctx.fillStyle = INK
  fitText(ctx, 'Scan untuk main & catat skor', W / 2, cardY + 90, W - 280, '700', 44, display)

  const qr = encode(input.url, { border: 1, ecc: 'M' })
  const n = qr.size
  const area = 600
  const cell = Math.floor(area / n)
  const qrW = cell * n
  const qx = (W - qrW) / 2
  const qy = cardY + 130
  ctx.fillStyle = '#ffffff'
  rounded(ctx, qx - 16, qy - 16, qrW + 32, qrW + 32, 24)
  ctx.fill()
  ctx.fillStyle = INK
  qr.data.forEach((row, y) => row.forEach((on, x) => {
    if (on) {
      ctx.fillRect(qx + x * cell, qy + y * cell, cell, cell)
    }
  }))

  ctx.fillStyle = INK
  ctx.globalAlpha = 0.7
  fitText(ctx, 'Arahkan kamera HP ke kode ini, lalu pilih kursimu.', W / 2, qy + qrW + 80, W - 280, '600', 30, sans)
  ctx.globalAlpha = 1

  // Nama meja di pita merah.
  ctx.font = `800 84px ${display}`
  const tagW = Math.min(W - 160, Math.max(360, ctx.measureText(input.table).width + 120))
  const tagY = cardY + cardH - 40
  ctx.fillStyle = CINNABAR
  rounded(ctx, (W - tagW) / 2, tagY, tagW, 130, 65)
  ctx.fill()
  ctx.fillStyle = '#ffffff'
  fitText(ctx, input.table, W / 2, tagY + 95, tagW - 80, '800', 84, display)

  ctx.fillStyle = TILE
  ctx.globalAlpha = 0.8
  fitText(ctx, input.url.replace(/^https?:\/\//, ''), W / 2, H - 70, W - 240, '600', 26, sans)
  ctx.globalAlpha = 1
  return c
}

/** Kartu QR sebagai alamat gambar PNG, untuk ditampilkan atau diunduh. */
export async function qrCardUrl(input: QrCardInput): Promise<string> {
  return (await drawQrCard(input)).toDataURL('image/png')
}

/** Unduh satu kartu QR sebagai PNG. */
export function downloadPng(dataUrl: string, name: string): void {
  const a = document.createElement('a')
  a.href = dataUrl
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
}
