import { add, browser, cast, conv2d, div, expandDims, image, matMul, ready, relu, reshape, setBackend, sub, tensor, tensor4d, tidy } from '@tensorflow/tfjs-core'
import type { Tensor, Tensor4D } from '@tensorflow/tfjs-core'
import '@tensorflow/tfjs-backend-webgl'
import { findSpots, KINDS, straighten, unpack } from '~/utils/tile-reader'
import type { Guess, Spot } from '~/utils/tile-reader'

/** Bagian berat dari pembaca ubin (TensorFlow.js dan bobot model). Dimuat terpisah, hanya saat fotonya mau dibaca. */
type Weights = Record<string, Tensor>

const URL = '/ubin/model-v1.bin'
/** Ukuran satu ubin yang dibaca, dan lebar ubin di dalamnya. */
const W = 64
const H = 88
const FIT = 58
const COLS = 16
/** Ukuran masukan selalu sama, karena tiap ukuran baru membuat kartu grafis menyiapkan programnya lagi (bisa beberapa detik). */
const SIDE = 640
const BATCH = 64
/** Potongan yang dibaca untuk tiap ubin: [pakai arah tetangga, geser x, geser y]. Hasilnya dirata-rata. */
const VIEWS = [[0, 0, 0], [1, 0, 0], [1, 0.07, 0.05], [1, -0.07, -0.05]] as const

let loading: Promise<Weights> | null = null

async function load(): Promise<Weights> {
  if (!await setBackend('webgl')) {
    throw new Error('webgl')
  }
  await ready()
  const res = await fetch(URL)
  if (!res.ok) {
    throw new Error('model')
  }
  const w = Object.fromEntries(Object.entries(unpack(await res.arrayBuffer())).map(([k, v]) => [k, tensor(v.data, v.shape)]))
  // Pembacaan pertama paling lambat karena kartu grafis menyiapkan programnya, jadi dipancing dulu dengan gambar kosong.
  const [blank] = canvas(SIDE, SIDE)
  await look(w, blank, [0, 0, SIDE, SIDE], 1)
  await readTiles(w, blank, [{ x: 320, y: 320, w: 50, a: 0 }])
  return w
}

/** Boleh dipanggil lebih awal, misalnya saat tombol kamera ditekan. */
export function loadTiles(): Promise<Weights> {
  loading ??= load().catch((e: unknown) => {
    loading = null
    throw e
  })
  return loading
}

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const x = c.getContext('2d')!
  x.imageSmoothingQuality = 'high'
  return [c, x]
}

/** Lapisan konvolusi bernama n: bobot n.w dan geseran n.b. */
const layer = (w: Weights, x: Tensor, n: string, stride: number): Tensor => add(conv2d(x as Tensor4D, w[`${n}.w`] as Tensor4D, stride, 'same'), w[`${n}.b`]!)
const norm = (x: Tensor): Tensor => sub(div(x, 80), 1.5)

function findNet(w: Weights, photo: Tensor): Tensor {
  const go = (x: Tensor, n: string, s = 1): Tensor => relu(layer(w, x, n, s))
  const skip = (x: Tensor, a: string, b: string): Tensor => relu(add(x, layer(w, go(x, a), b, 1)))
  const c = skip(skip(go(go(go(norm(photo), 'l.a', 2), 'l.b', 2), 'l.c', 2), 'l.c1', 'l.c2'), 'l.c3', 'l.c4')
  const d = skip(skip(go(c, 'l.d', 2), 'l.d1', 'l.d2'), 'l.d3', 'l.d4')
  const up = image.resizeNearestNeighbor(layer(w, d, 'l.u', 1) as Tensor4D, [c.shape[1]!, c.shape[2]!])
  return layer(w, go(go(relu(add(c, up)), 'l.e'), 'l.e1'), 'l.h', 1)
}

function readNet(w: Weights, tiles: Tensor): Tensor {
  let x = norm(tiles)
  for (let i = 0; i < 8; i++) {
    x = relu(layer(w, x, `c.${i}`, i % 2 + 1))
  }
  return add(matMul(reshape(x, [x.shape[0]!, -1]), w['c.f.w']!), w['c.f.b']!)
}

/** Cari ubin di satu bagian foto yang diperbesar atau diperkecil sebanyak scale. */
async function look(w: Weights, photo: HTMLCanvasElement, [l, t, r, b]: [number, number, number, number], scale: number): Promise<Spot[]> {
  const [c, x] = canvas(SIDE, SIDE)
  x.fillStyle = '#777'
  x.fillRect(0, 0, SIDE, SIDE)
  x.beginPath()
  x.rect(0, 0, (r - l) * scale, (b - t) * scale)
  x.clip()
  x.drawImage(photo, -l * scale, -t * scale, photo.width * scale, photo.height * scale)
  const out = tidy(() => findNet(w, expandDims(cast(browser.fromPixels(c), 'float32'))))
  const data = await out.data() as Float32Array
  out.dispose()
  return findSpots(data, SIDE / 8, SIDE / 8, scale, l, t)
}

async function readTiles(w: Weights, photo: HTMLCanvasElement, spots: Spot[]): Promise<Guess[]> {
  const n = spots.length
  const flat = straighten(spots)
  const total = n * VIEWS.length * 2
  const [c, x] = canvas(W * COLS, H * Math.ceil(total / COLS))
  x.fillStyle = '#777'
  x.fillRect(0, 0, c.width, c.height)
  VIEWS.forEach(([near, dx, dy], v) => (near ? flat : spots).forEach((s, i) => {
    for (const flip of [0, 1]) {
      const k = (v * 2 + flip) * n + i
      x.save()
      x.beginPath()
      x.rect(k % COLS * W, Math.floor(k / COLS) * H, W, H)
      x.clip()
      x.translate((k % COLS + 0.5) * W, (Math.floor(k / COLS) + 0.5) * H)
      x.scale(FIT / s.w, FIT / s.w)
      x.rotate(-(s.a + Math.PI / 2) + flip * Math.PI)
      x.translate(-s.x - dx * s.w, -s.y - dy * s.w)
      x.drawImage(photo, 0, 0)
      x.restore()
    }
  }))
  const px = x.getImageData(0, 0, c.width, c.height).data
  const batches = Math.ceil(total / BATCH)
  const data = new Float32Array(batches * BATCH * W * H * 3)
  let j = 0
  for (let k = 0; k < total; k++) {
    for (let r = 0; r < H; r++) {
      const from = ((Math.floor(k / COLS) * H + r) * c.width + k % COLS * W) * 4
      for (let i = from; i < from + W * 4; i += 4) {
        data[j++] = px[i]!
        data[j++] = px[i + 1]!
        data[j++] = px[i + 2]!
      }
    }
  }
  const kinds = KINDS.length + 1
  const step = BATCH * W * H * 3
  const sum = Array.from({ length: n }, () => new Float32Array(kinds))
  for (let k = 0; k < batches; k++) {
    const out = tidy(() => readNet(w, tensor4d(data.subarray(k * step, (k + 1) * step), [BATCH, H, W, 3])))
    const v = await out.data()
    out.dispose()
    for (let i = 0; i < BATCH && k * BATCH + i < total; i++) {
      const s = sum[(k * BATCH + i) % n]!
      for (let j = 0; j < kinds; j++) {
        s[j]! += v[i * kinds + j]! / (VIEWS.length * 2)
      }
    }
  }
  return sum.map((v) => {
    const all = v.reduce((t, x) => t + Math.exp(x), 0)
    const [a, b] = Array.from(v, (x, k) => ({ p: Math.exp(x) / all, k })).sort((m, o) => o.p - m.p)
    return { tile: KINDS[a!.k] ?? null, p: a!.p, other: KINDS[b!.k] ?? null }
  })
}

/** Seluruh foto dilihat sekali untuk mencari tangannya, lalu bagian itu dilihat lagi dengan ukuran ubin yang pas. */
export async function readPhoto(photo: HTMLCanvasElement): Promise<Guess[]> {
  const w = await loadTiles()
  const all: [number, number, number, number] = [0, 0, photo.width, photo.height]
  const fit = Math.min(1, SIDE / Math.max(photo.width, photo.height))
  let first = await look(w, photo, all, fit)
  if (first.length < 14) {
    // Foto yang sangat dekat: ubinnya terlalu besar untuk dikenali, jadi dilihat lagi dengan ukuran lebih kecil.
    const small = await look(w, photo, all, fit * 0.6)
    first = small.length > first.length ? small : first
  }
  if (!first.length) {
    return []
  }
  const size = first.map(s => s.w).sort((a, b) => a - b)[first.length >> 1]!
  const pad = size * 1.2
  const xs = first.map(s => s.x)
  const ys = first.map(s => s.y)
  const box: [number, number, number, number] = [Math.max(0, Math.min(...xs) - pad), Math.max(0, Math.min(...ys) - pad), Math.min(photo.width, Math.max(...xs) + pad), Math.min(photo.height, Math.max(...ys) + pad)]
  const spots = await look(w, photo, box, Math.min(50 / size, SIDE / Math.max(box[2] - box[0], box[3] - box[1])))
  return readTiles(w, photo, spots.length ? spots : first)
}
