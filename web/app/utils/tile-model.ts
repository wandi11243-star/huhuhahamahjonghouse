import { add, backend, browser, cast, conv2d, div, expandDims, image, matMul, ready, registerBackend, relu, removeBackend, reshape, setBackend, sub, tensor, tensor4d, tidy } from '@tensorflow/tfjs-core'
import type { Tensor, Tensor4D } from '@tensorflow/tfjs-core'
import { MathBackendWebGL } from '@tensorflow/tfjs-backend-webgl'
import { applyRules, findSpots, KINDS, straighten, toHand, unpack } from '~/utils/tile-reader'
import type { Guess, LocatedGuess, Spot } from '~/utils/tile-reader'

/** Bagian berat dari pembaca ubin (TensorFlow.js dan bobot model). Dimuat terpisah, hanya saat fotonya mau dibaca. */
type Weights = Record<string, Tensor>

const URL = '/ubin/model-v2.bin'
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

/** Satu pembacaan paling lama sekian milidetik. Lebih dari itu berarti kartu grafisnya macet. */
const PATIENCE = 30_000

let file: Promise<ReturnType<typeof unpack>> | null = null
let loading: Promise<Weights> | null = null
/** Modelnya sudah terpasang dan pernah dijalankan. */
let warm = false

/** Isi berkas model disimpan di memori, karena bobot di kartu grafis bisa hilang sewaktu-waktu. */
function modelFile(): Promise<ReturnType<typeof unpack>> {
  file ??= fetch(URL).then(async (res) => {
    if (!res.ok) {
      throw new Error('model')
    }
    return unpack(await res.arrayBuffer())
  }).catch((e: unknown) => {
    file = null
    throw e
  })
  return file
}

/**
 * HP (terutama iPhone) memutus akses kartu grafis halaman yang ditinggal, misalnya saat kamera dibuka.
 * Bobot yang sudah dipasang ikut hilang, jadi semuanya harus dipasang ulang.
 */
const lost = (): boolean => (backend() as MathBackendWebGL).gpgpu.gl.isContextLost()

function reset(): void {
  loading = null
  try {
    removeBackend('webgl')
  }
  catch {
    // Yang lama sudah mati, tidak ada yang perlu dibereskan.
  }
  registerBackend('webgl', () => new MathBackendWebGL(), 2)
}

async function load(practice: boolean): Promise<Weights> {
  const raw = await modelFile()
  if (!await setBackend('webgl')) {
    throw new Error('webgl')
  }
  await ready()
  const w = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, tensor(v.data, v.shape)]))
  // Pembacaan pertama paling lambat karena kartu grafis menyiapkan programnya, jadi dipancing dulu dengan gambar kosong.
  if (practice) {
    const [blank] = canvas(SIDE, SIDE)
    await look(w, blank, [0, 0, SIDE, SIDE], 1)
    await readTiles(w, blank, [{ x: 320, y: 320, w: 50, a: 0 }])
  }
  return w
}

/** Boleh dipanggil lebih awal, misalnya saat halamannya dibuka atau saat kembali dari kamera. Pancingan dilewati kalau fotonya sudah menunggu. */
export function loadTiles(practice = true): Promise<Weights> {
  if (loading && warm && lost()) {
    reset()
  }
  if (!loading) {
    warm = false
    const mine: Promise<Weights> = load(practice).then((w) => {
      warm = loading === mine
      return w
    }).catch((e: unknown) => {
      if (loading === mine) {
        loading = null
      }
      throw e
    })
    loading = mine
  }
  return loading
}

/** Gagal kalau kartu grafisnya mati di tengah jalan, karena saat itu jawabannya tidak pernah datang. */
function guard<T>(work: Promise<T>, patience: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const until = Date.now() + patience
    const t = setInterval(() => {
      if (Date.now() > until || (warm && lost())) {
        clearInterval(t)
        reject(new Error('macet'))
      }
    }, 100)
    work.then(resolve, reject).finally(() => clearInterval(t))
  })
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

async function readViews(
  w: Weights,
  photo: HTMLCanvasElement,
  spots: Spot[],
  views: ReadonlyArray<(typeof VIEWS)[number]>,
  sum: Float32Array[],
): Promise<void> {
  const n = spots.length
  const flat = straighten(spots)
  const total = n * views.length * 2
  const [c, x] = canvas(W * COLS, H * Math.ceil(total / COLS))
  x.fillStyle = '#777'
  x.fillRect(0, 0, c.width, c.height)
  views.forEach(([near, dx, dy], v) => (near ? flat : spots).forEach((s, i) => {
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
  for (let k = 0; k < batches; k++) {
    const out = tidy(() => readNet(w, tensor4d(data.subarray(k * step, (k + 1) * step), [BATCH, H, W, 3])))
    const v = await out.data().finally(() => out.dispose())
    for (let i = 0; i < BATCH && k * BATCH + i < total; i++) {
      const s = sum[(k * BATCH + i) % n]!
      for (let j = 0; j < kinds; j++) {
        s[j]! += v[i * kinds + j]! / (VIEWS.length * 2)
      }
    }
  }
}

function guessesFrom(sum: Float32Array[], scale = 1): Guess[] {
  return sum.map((v) => {
    const all = v.reduce((t, x) => t + Math.exp(x * scale), 0)
    const [a, b] = Array.from(v, (x, k) => ({ p: Math.exp(x * scale) / all, k })).sort((m, o) => o.p - m.p)
    return { tile: KINDS[a!.k] ?? null, p: a!.p, other: KINDS[b!.k] ?? null, q: b!.p }
  })
}

async function readTiles(w: Weights, photo: HTMLCanvasElement, spots: Spot[]): Promise<Guess[]> {
  const sum = spots.map(() => new Float32Array(KINDS.length + 1))
  const half = VIEWS.length / 2
  // A 14–16 tile hand fits in one GPU batch with the two centered views.
  if (spots.length >= 14 && spots.length * half * 2 <= BATCH) {
    await readViews(w, photo, spots, VIEWS.slice(0, half), sum)
    const initial = guessesFrom(sum, 2)
    if (initial.every(g => g.tile !== null && g.p >= 0.95)) {
      const hand = toHand(initial)
      if (hand.sure && !hand.doubts.length && hand.tiles.length === initial.length) {
        return initial
      }
    }
    await readViews(w, photo, spots, VIEWS.slice(half), sum)
  }
  else {
    await readViews(w, photo, spots, VIEWS, sum)
  }
  return guessesFrom(sum)
}

/** Seluruh foto dilihat sekali untuk mencari tangannya, lalu bagian itu dilihat lagi dengan ukuran ubin yang pas. */
async function readOnce(photo: HTMLCanvasElement, w: Weights): Promise<LocatedGuess[]> {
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
  const refined = await look(w, photo, box, Math.min(50 / size, SIDE / Math.max(box[2] - box[0], box[3] - box[1])))
  const spots = refined.length ? refined : first
  const guesses = await readTiles(w, photo, spots)
  const aligned = straighten(spots)
  return applyRules(guesses.map((guess, i) => ({ ...guess, spot: aligned[i]! })))
}

/** Kalau kartu grafisnya terputus, modelnya dipasang ulang dan fotonya dibaca sekali lagi. */
export async function readPhoto(photo: HTMLCanvasElement): Promise<LocatedGuess[]> {
  try {
    const w = await guard(loadTiles(false), PATIENCE)
    const guesses = await guard(readOnce(photo, w), PATIENCE)
    if (!lost()) {
      return guesses
    }
  }
  catch {
    // Dicoba lagi di bawah.
  }
  reset()
  const w = await guard(loadTiles(false), PATIENCE)
  return guard(readOnce(photo, w), PATIENCE)
}
