import { evaluateTiles, isFlower, sortTiles } from '~/utils/mahjong'
import type { Doubt } from '~/utils/tile-photo'

/**
 * Membaca ubin dari foto langsung di HP, tanpa mengirim fotonya. Ada dua model kecil buatan sendiri:
 * "cari" menemukan letak dan arah tiap ubin, "baca" mengenali satu ubin yang sudah ditegakkan.
 */
const SUITS = [...'mps'].flatMap(s => [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `${s}${n}`))
/** Urutan jenis keluaran model "baca". Jenis terakhir (di luar daftar ini) berarti bukan ubin. */
export const KINDS = [...SUITS, 'we', 'ws', 'ww', 'wn', 'dr', 'dg', 'dw', 'f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8']

/** Keluaran model "cari" per petak 8 piksel: nilai ada ubin, geser x, geser y, log lebar, cos 2a, sin 2a. */
const CELL = 8
const FIELDS = 6

/** Di bawah nilai ini ubinnya ditanyakan ke pemain. */
export const SURE = 0.7
/** Serendah ini biasanya benda lain di dekat tangan: tidak dimasukkan, hanya ditanyakan. */
const JUNK = 0.3

export interface Spot { x: number, y: number, w: number, a: number }
/** p = keyakinan pada tile, q = keyakinan pada tebakan kedua (other). */
export interface Guess { tile: string | null, p: number, other: string | null, q?: number }
export interface LocatedGuess extends Guess { spot: Spot }
export interface LocalRead { tiles: string[], doubts: Doubt[], sure: boolean }

export function tileCrop(photo: HTMLCanvasElement, spot: Spot): string {
  const canvas = document.createElement('canvas')
  canvas.width = 192
  canvas.height = 256
  const context = canvas.getContext('2d')!
  context.fillStyle = '#777'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.imageSmoothingQuality = 'high'
  context.translate(canvas.width / 2, canvas.height / 2)
  context.scale(172 / spot.w, 172 / spot.w)
  context.rotate(-(spot.a + Math.PI / 2))
  context.drawImage(photo, -spot.x, -spot.y)
  return canvas.toDataURL('image/jpeg', 0.85)
}

/** Isi berkas: panjang keterangan (4 byte), keterangan JSON, lalu skala per kanal (float) dan bobot 8 bit tiap tensor. */
export function unpack(buf: ArrayBuffer): Record<string, { data: Float32Array, shape: number[] }> {
  const size = new DataView(buf).getUint32(0, true)
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, size))) as Record<string, { at: number, shape: number[] }>
  return Object.fromEntries(Object.entries(head).map(([name, { at, shape }]) => {
    const n = shape.at(-1) ?? 1
    const start = 4 + size + at
    const scale = new Float32Array(buf.slice(start, start + n * 4))
    const raw = new Int8Array(buf, start + n * 4, shape.reduce((a, b) => a * b, 1))
    return [name, { data: Float32Array.from(raw, (v, i) => v * (scale[i % n] ?? 0)), shape }]
  }))
}

/** Puncak-puncak di keluaran model "cari", dari yang paling yakin. Ubin yang sama tidak dihitung dua kali. */
export function findSpots(out: Float32Array, h: number, w: number, scale: number, left = 0, top = 0): Spot[] {
  const at = (i: number): number => out[i] ?? 0
  const peaks: { v: number, i: number }[] = []
  for (let i = 0; i < h * w; i++) {
    if (at(i * FIELDS) > -0.85) {
      peaks.push({ v: at(i * FIELDS), i })
    }
  }
  const spots: Spot[] = []
  for (const { i } of peaks.sort((a, b) => b.v - a.v)) {
    const k = i * FIELDS
    const s: Spot = {
      x: ((i % w) + 0.5 + at(k + 1)) * CELL / scale + left,
      y: (Math.floor(i / w) + 0.5 + at(k + 2)) * CELL / scale + top,
      w: 64 * Math.exp(at(k + 3)) / scale,
      a: Math.atan2(at(k + 5), at(k + 4)) / 2,
    }
    if (!spots.some(o => Math.hypot(o.x - s.x, o.y - s.y) < 0.6 * Math.min(o.w, s.w))) {
      spots.push(s)
    }
  }
  return spots
}

const middle = (n: number[]): number => [...n].sort((a, b) => a - b)[n.length >> 1] ?? 0

/** Arah dan lebar diluruskan menurut ubin di sekitarnya, karena ubin yang berjejer hampir selalu searah. */
export function straighten(spots: Spot[]): Spot[] {
  const quarter = Math.PI / 2
  return spots.map((s) => {
    const near = spots.filter(o => Math.hypot(o.x - s.x, o.y - s.y) < 2.6 * s.w)
    const a = Math.atan2(near.reduce((n, o) => n + Math.sin(4 * o.a), 0), near.reduce((n, o) => n + Math.cos(4 * o.a), 0)) / 4
    return { ...s, a: a + Math.round((s.a - a) / quarter) * quarter, w: middle(near.map(o => o.w)) }
  })
}

/** Tangan menang berisi 14 ubin selain bunga, ditambah satu untuk tiap kuartet. */
function tooMany(tiles: string[]): boolean {
  const body = tiles.filter(t => !isFlower(t))
  return body.length > 14 + new Set(body.filter(t => body.filter(o => o === t).length === 4)).size
}

/** Tebakan kedua baru dipertimbangkan kalau keyakinannya paling sedikit sekian kali tebakan pertama. */
const CLOSE = 0.1

/** Tebakan kedua dipakai. Keyakinannya dibuat cukup untuk masuk ke tangan, tapi tetap di bawah SURE. */
const flip = <T extends Guess>(g: T): T => ({ ...g, tile: g.other, p: Math.max(g.q ?? 0, JUNK), other: g.tile, q: g.p })
const wins = (guesses: Guess[]): boolean => evaluateTiles(guesses.flatMap(g => g.tile ?? [])).ok

/**
 * Aturan main ikut memeriksa bacaan. Bunga yang sama tidak mungkin ada dua, dan foto ini tangan menang: kalau belum
 * membentuk tangan menang, satu atau dua ubin yang ragu diganti tebakan keduanya asal tangannya jadi menang.
 * Ubin yang diganti dengan keyakinan rendah tetap ditanyakan ke pemain (lihat toHand).
 */
export function applyRules<T extends Guess>(guesses: T[]): T[] {
  const list = guesses.map((g, i) => {
    const again = g.tile && isFlower(g.tile) && guesses.some((o, k) => o.tile === g.tile && (o.p > g.p || (o.p === g.p && k < i)))
    return again && g.other && isFlower(g.other) && !guesses.some(o => o.tile === g.other) ? flip(g) : g
  })
  const seen = list.filter(g => g.tile && g.p >= JUNK)
  if (seen.filter(g => !isFlower(g.tile!)).length < 14 || wins(seen)) {
    return list
  }
  const close = seen.filter(g => !isFlower(g.tile!) && g.other && !isFlower(g.other) && (g.q ?? 0) >= g.p * CLOSE)
    .sort((a, b) => b.q! / b.p - a.q! / a.p).slice(0, 8)
  const chance = (swap: T[]): number => swap.reduce((n, g) => n * g.q! / g.p, 1)
  const best = close.flatMap((a, i) => [[a], ...close.slice(i + 1).map(b => [a, b])])
    .sort((a, b) => chance(b) - chance(a))
    .find(swap => wins(seen.map(g => swap.includes(g) ? flip(g) : g)))
  return best ? list.map(g => best.includes(g) ? flip(g) : g) : list
}

/**
 * Tebakan tiap ubin dijadikan isi tangan. Yang kurang yakin, dan ubin berlebih yang paling lemah, ditanyakan ke pemain.
 * Kalau terlalu banyak yang meragukan atau jumlah ubinnya tidak masuk akal, sure = false supaya fotonya dibaca ulang oleh layanan AI.
 */
export function toHand(guesses: Guess[]): LocalRead {
  const seen: { tile: string, p: number, other: string | null }[] = []
  const doubts: Doubt[] = []
  let odd = false
  for (const { tile, p, other } of [...guesses].sort((a, b) => b.p - a.p)) {
    if (tile === null) {
      continue
    }
    if (p < JUNK) {
      doubts.push({ has: null, maybe: tile })
      continue
    }
    if (seen.filter(s => s.tile === tile).length >= (isFlower(tile) ? 1 : 4)) {
      odd = true
      continue
    }
    seen.push({ tile, p, other })
  }
  while (tooMany(seen.map(s => s.tile))) {
    const k = seen.findLastIndex(s => !isFlower(s.tile))
    doubts.push({ has: null, maybe: seen.splice(k, 1)[0]!.tile })
  }
  // Tangannya sudah menang dan tebakan keduanya malah merusaknya: tidak perlu ditanyakan lagi, asal yang ragu hanya sedikit.
  const all = seen.map(s => s.tile)
  const won = seen.filter(s => s.p < SURE).length <= 4 && evaluateTiles(all).ok
  const settled = (s: (typeof seen)[number]): boolean => won && s.p >= 0.4 && !isFlower(s.tile) && !!s.other && !isFlower(s.other)
    && !evaluateTiles(all.map((t, k) => seen[k] === s ? s.other! : t)).ok
  for (const s of seen) {
    if (s.p < SURE && !settled(s)) {
      doubts.push({ has: s.tile, maybe: s.other })
    }
  }
  const tiles = sortTiles(seen.map(s => s.tile))
  return { tiles, doubts, sure: !odd && doubts.length <= 2 && tiles.filter(t => !isFlower(t)).length >= 14 }
}
