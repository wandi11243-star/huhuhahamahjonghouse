// Mesin hitung skor mahjong Huhu Haha untuk pratinjau di HP/POS. Sumber kebenaran tetap server (PHP);
// kedua implementasi harus lolos fixtures/mahjong.json yang sama. Skor hanya untuk peringkat, bukan uang.

import { reactive } from 'vue'

export const SUITS = ['m', 'p', 's'] as const
export const WINDS = ['we', 'ws', 'ww', 'wn'] as const
export const DRAGONS = ['dr', 'dg', 'dw'] as const
export const FLOWERS = ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8'] as const
export const TYPES: string[] = [
  ...SUITS.flatMap(s => [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => s + n)),
  ...WINDS,
  ...DRAGONS,
]
export const WIND_NAMES = ['Timur', 'Selatan', 'Barat', 'Utara']

const IDX: Record<string, number> = Object.fromEntries(TYPES.map((t, i) => [t, i]))
const idxOf = (t: string): number => IDX[t] ?? -1

const has = (list: readonly string[], t: string): boolean => list.includes(t)
const digit = (t: string): number => Number(t.charAt(1))

export const isSuit = (t: string): boolean => t.length === 2 && has(SUITS, t.charAt(0)) && /\d/.test(t.charAt(1))
export const isHonor = (t: string): boolean => has(WINDS, t) || has(DRAGONS, t)
export const isTerminal = (t: string): boolean => isSuit(t) && (t.charAt(1) === '1' || t.charAt(1) === '9')
export const isFlower = (t: string): boolean => has(FLOWERS, t)
export const flowerNo = (t: string): number => ((digit(t) - 1) % 4) + 1

export function tileLabel(t: string): string {
  if (t === 'jk') {
    return 'Joker'
  }
  if (isFlower(t)) {
    return ['Bunga Musim Semi', 'Bunga Musim Panas', 'Bunga Musim Gugur', 'Bunga Musim Dingin', 'Bunga Plum', 'Bunga Anggrek', 'Bunga Krisan', 'Bunga Bambu'][digit(t) - 1] ?? t
  }
  if (has(WINDS, t)) {
    return `Angin ${WIND_NAMES[WINDS.indexOf(t as typeof WINDS[number])]}`
  }
  if (t === 'dr') {
    return 'Naga Merah'
  }
  if (t === 'dg') {
    return 'Naga Hijau'
  }
  if (t === 'dw') {
    return 'Naga Putih'
  }
  const suit: Record<string, string> = { m: 'Karakter', p: 'Bulat', s: 'Bambu' }
  return `${t.charAt(1)} ${suit[t.charAt(0)] ?? ''}`
}

const order = (t: string): number => (t === 'jk' ? 200 : isFlower(t) ? 100 + digit(t) : IDX[t] ?? 300)
export const sortTiles = (tiles: string[]): string[] => [...tiles].sort((a, b) => order(a) - order(b))

// ---------- daftar kombinasi ----------
// v = nilai, vj = nilai bila ada joker, per = dihitung per unit, x = kombinasi yang digugurkan.
export interface HandPattern { id: number, name: string, en: string | null, v: number, tiles: string[], honorPair: boolean }
export interface Combo {
  id: number
  name: string
  v: number
  vj?: number
  per?: boolean
  x?: number[]
  /** Hanya sah untuk tarik sendiri (zimo) atau makan buangan (buang). */
  win?: 'zimo' | 'buang'
  /** Hanya untuk dealer, atau hanya untuk yang bukan dealer. */
  seat?: 'dealer' | 'other'
}

export const COMBOS: Combo[] = [
  { id: 1, name: '4 Deret Urut', v: 2 },
  { id: 2, name: '4 Trio', v: 3 },
  { id: 3, name: 'Setengah Seragam', v: 3 },
  { id: 4, name: 'Urutan Lengkap', v: 3 },
  { id: 5, name: 'Campuran Terminal', v: 3 },
  { id: 6, name: 'Tiga Surat Kecil', v: 3 },
  { id: 7, name: 'Tujuh Pasangan', v: 20, vj: 10, x: [24, 26] },
  { id: 8, name: 'Seragam Lengkap', v: 25, vj: 15, x: [26] },
  { id: 9, name: 'Tiga Surat Besar', v: 30, vj: 20, x: [20, 21, 26] },
  { id: 10, name: 'Semua Angin dan Surat', v: 30, vj: 20, x: [2, 20, 21, 22, 23, 26] },
  { id: 11, name: 'Semua Terminal', v: 30, vj: 20, x: [26] },
  { id: 12, name: 'Empat Angin Kecil', v: 35, vj: 25, x: [22, 23, 26] },
  { id: 13, name: 'Empat Angin Besar', v: 40, vj: 30, x: [2, 22, 23, 26] },
  { id: 14, name: '13 Pusaka', v: 40, vj: 30, x: [5, 26] },
  { id: 15, name: '9 Pintu', v: 40, vj: 30, x: [8, 26] },
  { id: 16, name: 'Semua Kuartet', v: 50, vj: 40, x: [2, 26] },
  { id: 17, name: 'Menang Sendiri', v: 1 },
  { id: 18, name: 'Tangan Tertutup', v: 1 },
  { id: 19, name: 'Menang dari Dinding Seluruhnya', v: 3, x: [17, 18] },
  { id: 20, name: 'Trio Naga Merah', v: 2 },
  { id: 21, name: 'Trio Naga Putih atau Hijau', v: 1, per: true },
  { id: 22, name: 'Trio Angin Meja', v: 1 },
  { id: 23, name: 'Trio Angin Duduk', v: 1 },
  { id: 24, name: 'Pasangan 2 atau 8', v: 1 },
  { id: 25, name: 'Setiap Joker', v: 1, per: true },
  { id: 26, name: 'Tanpa Joker', v: 2 },
  { id: 27, name: 'Pasangan Joker', v: 10, x: [24] },
  { id: 28, name: 'Trio Joker', v: 20 },
  { id: 29, name: '4 Joker', v: 10, x: [25] },
  { id: 30, name: 'Bunga Merah', v: 1, per: true },
  { id: 31, name: 'Bunga Sesuai Kursi', v: 1, per: true },
  { id: 32, name: '4 Bunga Hitam', v: 3, x: [31] },
  { id: 33, name: '4 Bunga Merah', v: 7, x: [30, 31] },
  { id: 34, name: '8 Bunga Lengkap', v: 10, x: [30, 31, 32, 33] },
  { id: 35, name: 'Tanpa Bunga, Surat, dan Angin', v: 2 },
]
const COMBO: Record<number, Combo> = Object.fromEntries(COMBOS.map(c => [c.id, c]))

/**
 * Combo HK New 18 (id 101 ke atas). Sumber: panduan aturan venue di huhu.tilerank.id.
 * Harus sama dengan Scoring::HK_COMBOS di api/.
 */
export const HK_COMBOS: Combo[] = [
  { id: 101, name: 'Semua Chi', v: 1 },
  { id: 102, name: 'Semua Pong', v: 3 },
  { id: 103, name: 'Satu warna campur', v: 3 },
  { id: 104, name: 'Satu warna', v: 7, x: [103] },
  { id: 105, name: 'Semua 1, 9 + Angin/Naga', v: 1 },
  { id: 106, name: 'Tiga Naga kecil', v: 5, x: [141, 142, 143] },
  { id: 107, name: 'Tiga Naga besar', v: 8, x: [106, 141, 142, 143] },
  { id: 108, name: 'Empat Angin kecil', v: 10 },
  { id: 109, name: 'Tujuh pasang', v: 4, x: [124, 154] },
  { id: 110, name: 'Semua Hijau', v: 10, x: [103, 104] },
  { id: 111, name: 'Naga Hijau', v: 13, x: [103, 104, 142] },
  { id: 112, name: 'Naga Merah', v: 13, x: [103, 104, 141] },
  { id: 113, name: 'Naga Putih', v: 13, x: [103, 104, 143] },
  { id: 114, name: 'Semua Angin & Naga', v: 10, x: [102] },
  { id: 115, name: 'Semua 1 & 9', v: 18, x: [102, 139] },
  { id: 116, name: 'Sembilan gerbang', v: 15, x: [124, 154] },
  { id: 117, name: 'Empat Angin besar', v: 15, x: [108] },
  { id: 118, name: 'Semua Kong', v: 12 },
  { id: 119, name: 'Tiga belas yatim', v: 13, x: [124, 154] },
  { id: 120, name: 'Semua Angka 2–8', v: 1 },
  { id: 121, name: 'Kurang Satu Jenis', v: 1 },
  { id: 122, name: 'Pasangan 2/5/8', v: 1 },
  { id: 123, name: 'Tunggu Satu Ubin', v: 1 },
  { id: 124, name: 'Tertutup & Tarik Sendiri', v: 3, x: [153, 154], win: 'zimo' },
  { id: 125, name: 'Lima Jenis Lengkap', v: 1 },
  { id: 126, name: 'Chi Kembar', v: 1 },
  { id: 127, name: 'Empat Jadi Satu', v: 1 },
  { id: 128, name: 'Chi 1-2-3 & 7-8-9', v: 1 },
  { id: 129, name: 'Pong 1 & 9', v: 1 },
  { id: 130, name: 'Semua dari Buangan', v: 2, win: 'buang' },
  { id: 131, name: 'Tiga Pong Tertutup', v: 2 },
  { id: 132, name: 'Tiga Pong Berurutan', v: 2 },
  { id: 133, name: 'Naga Lurus 1–9', v: 3, x: [128] },
  { id: 134, name: 'Chi Tiga Jenis', v: 3 },
  { id: 135, name: 'Pong Tiga Jenis', v: 3 },
  { id: 136, name: 'Empat Pong Berurutan', v: 8, x: [132] },
  { id: 137, name: 'Dua Pasang Chi Kembar', v: 10, x: [126] },
  { id: 138, name: '1, 9 atau Angin/Naga di Tiap Set', v: 3 },
  { id: 139, name: '1 atau 9 di Tiap Set', v: 5 },
  { id: 140, name: 'Semua Pong Tertutup', v: 10, x: [124, 154] },
  { id: 141, name: 'Pong Naga Merah', v: 1 },
  { id: 142, name: 'Pong Naga Hijau', v: 1 },
  { id: 143, name: 'Pong Naga Putih', v: 1 },
  { id: 144, name: 'Pong angin kursi', v: 1 },
  { id: 145, name: 'Pong angin putaran', v: 1 },
  { id: 146, name: 'Tanpa bunga', v: 1 },
  { id: 147, name: 'Bunga sendiri', v: 1 },
  { id: 148, name: 'Musim sendiri', v: 1 },
  { id: 149, name: 'Satu set bunga', v: 2, x: [147] },
  { id: 150, name: 'Satu set musim', v: 2, x: [148] },
  { id: 151, name: 'Tujuh Bunga', v: 3 },
  { id: 152, name: 'Semua 8 Bunga & Musim', v: 8, x: [147, 148, 149, 150] },
  { id: 153, name: 'Tarik sendiri', v: 1, win: 'zimo' },
  { id: 154, name: 'Semua di tangan', v: 1 },
  { id: 155, name: 'Rampok kong', v: 1, win: 'buang' },
  { id: 156, name: 'Ubin terakhir dinding', v: 1 },
  { id: 157, name: 'Menang dari tangan awal', v: 10, win: 'zimo', seat: 'dealer' },
  { id: 158, name: 'Menang di giliran pertama', v: 10, win: 'buang', seat: 'other' },
  { id: 159, name: 'Menang buangan putaran pertama', v: 10, x: [158], win: 'buang', seat: 'other' },
  { id: 160, name: 'Menang dari ganti kong', v: 2, win: 'zimo' },
  { id: 161, name: 'Menang dari ganti bunga', v: 1, win: 'zimo' },
  { id: 162, name: 'Kong dobel', v: 5, x: [160], win: 'zimo' },
]
const HK_COMBO: Record<number, Combo> = Object.fromEntries(HK_COMBOS.map(c => [c.id, c]))
/** Tarik sendiri HK, ditambahkan otomatis saat zimo. */
export const HK_SELF_DRAW = 153
/** Poin setengah pedas per faan (indeks = faan, 0 sampai 13). */
export const HK_HALF_SPICY = [1, 2, 4, 8, 16, 24, 32, 48, 64, 96, 128, 192, 256, 384]
/** Tabel poin HK per faan (lihat Scoring::HK_TABLES): half = ½ pedas, full = full pedas, plain = biasa. */
export const HK_TABLES: Record<Exclude<HkTable, 'custom'>, number[]> = {
  half: HK_HALF_SPICY,
  full: [1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048, 4096, 8192],
  plain: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13],
}
export const HK_TABLE_NAMES: Record<HkTable, string> = { half: '½ pedas', full: 'full pedas', plain: 'biasa', custom: 'buatan sendiri' }
/** custom = tabel buatan pemilik, poinnya di RuleDef.points (0 sampai 13 faan). */
export type HkTable = 'half' | 'full' | 'plain' | 'custom'

// ---------- aturan main ----------
/**
 * Satu aturan = daftar kombinasi (combos) + cara bayar (pay) + angka dasar. Aturan buatan pemilik (kunci "c{id}")
 * datang dari /public/rules dan didaftarkan lewat registerRules. Sama dengan Scoring::RULESETS dan RuleBook di api/.
 * maxFaan 0 berarti tanpa batas. dealerStays: never = dealer selalu pindah, win = tetap bila dealer menang,
 * win_or_draw = tetap bila dealer menang atau seri. table: tabel poin HK. start: saldo awal tiap pemain.
 * combos entry: poin tangan diisi langsung oleh wasit.
 */
export interface RuleDef {
  key: string
  name: string
  short?: string
  summary?: string
  minFaan: number
  maxFaan: number
  hands: number
  kong: Record<string, number> | null
  penalty: number
  combos: 'orama' | 'hk' | 'entry' | 'none'
  pay: 'orama' | 'hk' | 'saldo' | 'chicken' | 'manual'
  table?: HkTable
  /** Poin untuk 0 sampai 13 faan bila table = custom. */
  points?: number[] | null
  start?: number
  mult: Record<string, number>
  dealerStays: 'never' | 'win' | 'win_or_draw'
  patterns?: HandPattern[]
  values: Record<number, { v: number, vj?: number }>
  off: number[]
  custom?: boolean
  unit?: string
}

/** Pengali bawaan tiap cara bayar (lihat Scoring::PAY_DEFAULTS). */
export const PAY_DEFAULTS: Record<string, Record<string, number>> = {
  orama: { self: 8, win: 6, other: 1 },
  hk: { from: 2, dealer: 2 },
  chicken: { self: 6, from: 6, other: 4 },
  saldo: { self: 1, from: 2, other: 1 },
}

/** Tabel poin HK milik aturan ini (½ pedas bila tidak disebut). */
export function hkTable(rule: string | RuleDef): number[] {
  const d = ruleDef(rule)
  if (d.table === 'custom' && d.points?.length === 14) {
    return d.points
  }
  return HK_TABLES[(d.table ?? 'half') as Exclude<HkTable, 'custom'>] ?? HK_HALF_SPICY
}

const base = (key: string, name: string, x: Partial<RuleDef>): RuleDef => ({
  key, name, minFaan: 0, maxFaan: 0, hands: 4, kong: null, penalty: 0, combos: 'orama', pay: 'orama',
  mult: PAY_DEFAULTS[x.pay ?? 'orama'] ?? {}, dealerStays: 'never', values: {}, off: [], ...x,
})

/**
 * Semua aturan yang dikenal layar ini. Reaktif: aturan buatan masuk setelah /public/rules dimuat.
 * Pemula dan Skor bebas sudah tidak bisa dipilih (RuleBook::RETIRED), tapi tetap ada supaya game lama terbaca.
 */
export const RULESETS: Record<string, RuleDef> = reactive({
  orama108: base('orama108', 'Poin 108 PB ORAMA', { minFaan: 5, kong: { terbuka: 3, tertutup: 6 }, penalty: 5, dealerStays: 'win' }),
  hk18: base('hk18', 'HK New 18 ½ pedas', { minFaan: 3, maxFaan: 13, combos: 'hk', pay: 'hk', table: 'half' }),
  hk18_biasa: base('hk18_biasa', 'HK New 18 biasa', { minFaan: 3, maxFaan: 13, combos: 'hk', pay: 'hk', table: 'plain' }),
  hk18_full: base('hk18_full', 'HK New 18 full pedas', { minFaan: 3, maxFaan: 13, combos: 'hk', pay: 'hk', table: 'full' }),
  tarkam_letra: base('tarkam_letra', 'Tarkam Letra', { kong: { terbuka: 1, tertutup: 2 }, penalty: 5, combos: 'entry', pay: 'saldo', start: 200 }),
  orama108_pemula: base('orama108_pemula', 'Poin 108 pemula', { kong: { terbuka: 3, tertutup: 6 }, penalty: 5, dealerStays: 'win' }),
  chicken: base('chicken', 'Chicken Hand', { hands: 8, combos: 'none', pay: 'chicken' }),
  manual: base('manual', 'Skor bebas', { hands: 0, combos: 'none', pay: 'manual', mult: {} }),
})

/** Aturan bawaan yang tidak bisa dipilih lagi untuk game baru (lihat RuleBook::RETIRED). */
export const RETIRED_RULES = ['orama108_pemula', 'manual']

/** Aturan bawaan yang masih bisa dipilih, sebelum daftar dari server dimuat. */
export const activeRules = (): RuleDef[] => Object.values(RULESETS).filter(r => !RETIRED_RULES.includes(r.key))

/** Daftarkan aturan dari server (bawaan ikut diperbarui, buatan pemilik ditambahkan). */
export function registerRules(defs: RuleDef[]): void {
  for (const d of defs) {
    RULESETS[d.key] = d
  }
}

/** Aturan lengkap dari kunci, atau aturan lengkap apa adanya. Kunci tak dikenal jatuh ke Poin 108. */
export function ruleDef(rule: string | RuleDef | undefined): RuleDef {
  if (rule && typeof rule === 'object') {
    return rule
  }
  return RULESETS[rule ?? ''] ?? RULESETS.orama108!
}

/** Daftar combo milik satu aturan, dengan nilai ubahan pemilik dan tanpa combo yang dimatikan. */
export function combosFor(rule: string | RuleDef): Record<number, Combo> {
  const d = ruleDef(rule)
  const off = new Set(d.off ?? [])
  const out: Record<number, Combo> = {}
  const source = d.combos === 'hk' ? HK_COMBO : d.combos === 'orama' ? COMBO : {}
  for (const [id, c] of Object.entries(source)) {
    if (off.has(Number(id))) {
      continue
    }
    const val = d.values?.[Number(id)]
    out[Number(id)] = val ? { ...c, v: val.v, ...(c.vj !== undefined && val.vj !== undefined ? { vj: val.vj } : {}) } : c
  }
  for (const pattern of d.patterns ?? []) {
    out[pattern.id] = { id: pattern.id, name: pattern.name, v: pattern.v }
  }
  return out
}

/** Aturan berdaftar kombinasi Poin 108: bisa dicatat dengan ketuk ubin. */
export const isOrama = (rule?: string | RuleDef): boolean => ruleDef(rule).combos === 'orama'

/** Faan yang dipakai untuk skor: dipotong di batas aturan bila ada. Cara bayar HK selalu berhenti di 13. */
export function capFaan(rule: string | RuleDef, faan: number): number {
  const d = ruleDef(rule)
  let max = d.maxFaan ?? 0
  if (d.pay === 'hk') {
    const top = hkTable(d).length - 1
    max = max > 0 ? Math.min(max, top) : top
  }
  return max > 0 ? Math.min(faan, max) : faan
}

export interface HandMove { winner: number, from?: number | null, faan: number, players?: number, dealer?: number | null }

/** Perpindahan skor satu hand menang: 4 angka, satu per kursi. dealer hanya dipakai cara bayar HK. */
export function handScores(rule: string | RuleDef, { winner, from, faan, players = 4, dealer = null }: HandMove): number[] {
  const out = [0, 0, 0, 0]
  const d = ruleDef(rule)
  const m = { ...PAY_DEFAULTS[d.pay], ...d.mult }
  const selfDrawn = from === null || from === undefined
  if (d.pay === 'hk') {
    const unit = hkTable(d)[Math.max(0, capFaan(d, faan))] ?? 0
    for (let i = 0; i < players && i < 4; i++) {
      if (i === winner) {
        continue
      }
      const times = (!selfDrawn && i === from ? m.from! : 1) * (i === dealer || winner === dealer ? m.dealer! : 1)
      out[i] = -unit * times
      out[winner] = (out[winner] ?? 0) + unit * times
    }
  }
  else if (d.pay === 'orama') {
    if (selfDrawn) {
      out[winner] = m.self! * faan
    }
    else {
      out[winner] = m.win! * faan
      for (let i = 0; i < 4; i++) {
        if (i !== winner && i !== from && i < players) {
          out[i] = m.other! * faan
        }
      }
    }
  }
  else if (d.pay === 'saldo') {
    for (let i = 0; i < players && i < 4; i++) {
      if (i === winner) {
        continue
      }
      const times = selfDrawn ? m.self! : i === from ? m.from! : m.other!
      out[i] = -faan * times
      out[winner] = (out[winner] ?? 0) + faan * times
    }
  }
  else if (d.pay === 'chicken') {
    const others = [0, 1, 2, 3].filter(i => i !== winner && i < players)
    if (selfDrawn) {
      for (const i of others) {
        out[i] = -m.self!
      }
      out[winner] = m.self! * others.length
    }
    else {
      for (const i of others) {
        out[i] = i === from ? -m.from! : -m.other!
      }
      out[winner] = -others.reduce((a, i) => a + (out[i] ?? 0), 0)
    }
  }
  return out.map(n => n + 0)
}

/** Kong: biasanya langsung ke pemiliknya; di cara bayar saldo tiap lawan yang membayar. */
export function kongScores(rule: string | RuleDef, seat: number, kind: string, players = 4): number[] {
  const out = [0, 0, 0, 0]
  const d = ruleDef(rule)
  if (!d.kong) {
    return out
  }
  const v = d.kong[kind] ?? 0
  if (d.pay !== 'saldo') {
    out[seat] = v
    return out
  }
  for (let i = 0; i < players && i < 4; i++) {
    if (i !== seat) {
      out[i] = -v
      out[seat] = (out[seat] ?? 0) + v
    }
  }
  return out.map(n => n + 0)
}

export function penaltyScores(rule: string | RuleDef, seat: number, players = 4): number[] {
  const out = [0, 0, 0, 0]
  const d = ruleDef(rule)
  const penalty = d.penalty ?? 0
  if (penalty > 0) {
    for (let i = 0; i < players; i++) {
      if (i !== seat) {
        out[i] = penalty
        // Cara bayar saldo: pelaku membayar semua yang diterima lawan.
        if (d.pay === 'saldo') {
          out[seat] = (out[seat] ?? 0) - penalty
        }
      }
    }
  }
  return out
}

// ---------- hitung dari daftar kombinasi ----------
export type Picks = Record<number, number>
export interface ScoreLine { id: number, name: string, n: number, points: number }
export interface ComboScore { lines: ScoreLine[], faan: number, dropped: number[] }

/** Combo milik aturan lain diabaikan. faan = jumlah mentah; batas dipasang lewat capFaan. */
export function scoreCombos(picks: Picks, { jokers = 0, rule = 'orama108' }: { jokers?: number, rule?: string | RuleDef } = {}): ComboScore {
  const catalog = combosFor(rule)
  const ids = Object.keys(picks).map(Number).filter(id => (picks[id] ?? 0) > 0 && catalog[id])
  const blocked = new Set(ids.flatMap(id => catalog[id]?.x ?? []))
  const lines: ScoreLine[] = []
  for (const id of [...ids].sort((a, b) => a - b)) {
    const c = catalog[id]
    if (blocked.has(id) || !c) {
      continue
    }
    const unit = c.vj && jokers > 0 ? c.vj : c.v
    let n = c.per ? (picks[id] ?? 0) : 1
    if (id === 25) {
      // Joker yang jadi pasangan atau trio joker tidak dapat poin Setiap Joker lagi.
      const used = (ids.includes(27) ? 2 : 0) + (ids.includes(28) ? 3 : 0)
      n = Math.min(n, Math.max(jokers, n) - used)
      if (n <= 0) {
        blocked.add(id)
        continue
      }
    }
    lines.push({ id, name: c.name, n, points: unit * n })
  }
  return { lines, faan: lines.reduce((a, l) => a + l.points, 0), dropped: ids.filter(id => blocked.has(id)) }
}

/** Tangan Poin 108 yang pasti tertutup: Tujuh Pasangan, 13 Pusaka, 9 Pintu. */
const CLOSED_HANDS = [7, 14, 15]

/** Tangan tertutup yang menang sendiri menjadi Menang dari Dinding Seluruhnya. Sama dengan Scoring::withWinType di api/. */
function withWinType(picks: Picks, selfDrawn: boolean): Picks {
  const closed = [18, 19, ...CLOSED_HANDS].some(id => picks[id])
  const out = { ...picks }
  delete out[17]
  delete out[18]
  delete out[19]
  if (closed) {
    out[selfDrawn ? 19 : 18] = 1
  }
  else if (selfDrawn) {
    out[17] = 1
  }
  return out
}

/** Sah untuk cara menang dan kursi ini? Sama dengan HandComputer::picks di api/. */
export function comboAllowed(c: Combo, selfDrawn: boolean, isDealer: boolean): boolean {
  return !((c.win === 'zimo' && !selfDrawn) || (c.win === 'buang' && selfDrawn) || (c.seat === 'dealer' && !isDealer) || (c.seat === 'other' && isDealer))
}

/** Combo pilihan yang dipakai server: yang tidak sah dibuang, tarik sendiri ditambahkan saat zimo. */
export function effectivePicks(rule: string | RuleDef, picks: Picks, selfDrawn: boolean, isDealer: boolean): Picks {
  const catalog = combosFor(rule)
  const out: Picks = {}
  for (const [k, v] of Object.entries(picks)) {
    const c = catalog[Number(k)]
    if (c && v > 0 && comboAllowed(c, selfDrawn, isDealer)) {
      out[Number(k)] = Math.min(8, v)
    }
  }
  if (ruleDef(rule).combos === 'hk') {
    if (selfDrawn) {
      out[HK_SELF_DRAW] = 1
    }
    return out
  }
  if (!selfDrawn) {
    delete out[19]
  }
  return withWinType(out, selfDrawn)
}

// ---------- baca tangan dari ubin ----------
export interface HandContext {
  selfDrawn?: boolean
  concealed?: boolean
  seatWind?: number
  roundWind?: number
  noFlowers?: boolean
  /** Aturan yang nilai combonya dipakai (bawaan Poin 108). */
  rule?: string | RuleDef
  /**
   * Ubin yang dipilih pemain untuk joker, satu per joker. Joker yang tidak dipilih dibaca otomatis.
   * Tangan tetap dihitung "dengan joker", jadi Tanpa Joker dan nilai tanpa joker tidak berlaku.
   */
  jokerAs?: string[]
}
export type HandResult
  = | { ok: false, reason: string, need?: number }
    | (ComboScore & { ok: true, picks: Picks, form: string, jokers: number, flowers: number, jokerAs: string[] })

interface SetShape { kind: 'kong' | 'pong' | 'chi', type: string, jokers: number }
interface PairShape { type: string, jokers: number }
interface Split { sets: SetShape[], pair: PairShape }

export function evaluateTiles(tiles: string[], ctx: HandContext = {}): HandResult {
  const flowers = tiles.filter(isFlower)
  const body = tiles.filter(t => !isFlower(t))
  const allJokers = body.filter(t => t === 'jk').length
  // Joker yang sudah dipilih jadi ubin tertentu dibaca sebagai ubin itu. Sisanya bebas dibaca otomatis.
  const fixed = (ctx.jokerAs ?? []).filter(t => IDX[t] !== undefined).slice(0, allJokers)
  const jokers = allJokers - fixed.length
  const real = [...body.filter(t => t !== 'jk'), ...fixed]
  const counts: number[] = Array.from({ length: TYPES.length }, () => 0)
  for (const t of real) {
    const i = IDX[t]
    if (i === undefined) {
      return { ok: false, reason: `Ubin ${t} tidak dikenal.` }
    }
    counts[i] = (counts[i] ?? 0) + 1
  }
  if (counts.some(n => n > 4)) {
    return { ok: false, reason: fixed.length ? 'Joker tidak bisa jadi ubin yang sudah ada 4.' : 'Ada ubin yang lebih dari 4.' }
  }
  if (allJokers > 4) {
    return { ok: false, reason: 'Joker paling banyak 4.' }
  }
  const quads = body.length - 14
  if (body.length < 14) {
    return { ok: false, need: 14 - body.length, reason: `Kurang ${14 - body.length} ubin.` }
  }
  if (quads > 4) {
    return { ok: false, reason: 'Ubinnya terlalu banyak.' }
  }

  const base = flowerCombos(flowers, ctx.seatWind ?? 0)
  const patterns = ruleDef(ctx.rule).patterns ?? []
  const candidates: (ComboScore & { picks: Picks, form: string, jokerAs: string[] })[] = []
  const add = (picks: Picks, form: string, jokerAs: string[]): void => {
    const all = withWinType({ ...picks, ...base, 18: ctx.concealed ? 1 : 0 }, !!ctx.selfDrawn)
    if (allJokers > 0) {
      all[25] = allJokers
    }
    else {
      all[26] = 1
    }
    if (ctx.noFlowers && !flowers.length && !real.some(isHonor)) {
      all[35] = 1
    }
    if (patterns.length) {
      const available = new Map<string, number>()
      for (const t of [...real, ...jokerAs]) {
        available.set(t, (available.get(t) ?? 0) + 1)
      }
      for (const pattern of patterns) {
        const matches = pattern.honorPair
          ? pattern.tiles.some(t => available.get(t) === 2)
          : pattern.tiles.every((t, i) => (available.get(t) ?? 0) >= pattern.tiles.slice(0, i + 1).filter(x => x === t).length)
        if (matches) {
          all[pattern.id] = 1
        }
      }
    }
    candidates.push({ ...scoreCombos(all, { jokers: allJokers, rule: ctx.rule }), picks: all, form, jokerAs: sortTiles([...fixed, ...jokerAs]) })
  }

  const splits = decompose(counts, jokers, quads)
  const standard = splits.map(d => structurePicks(d, real, counts, jokers, ctx))
  if (quads === 0) {
    const pairs = sevenPairs(counts, jokers)
    if (pairs) {
      // Pasangan yang juga terbaca sebagai empat deret (223344 667788 99) ikut dapat 4 Deret Urut.
      const runs: Picks = standard.some(p => p[1]) ? { 1: 1 } : {}
      const odd = TYPES.filter((_, i) => (counts[i] ?? 0) % 2 === 1)
      add({ 7: 1, ...runs, ...flushPicks(real, pairs.honorsOnly) }, 'pairs', padJokers(odd, jokers))
    }
    if (thirteenOrphans(counts, jokers)) {
      const missing = TYPES.filter(t => (isTerminal(t) || isHonor(t)) && !(counts[idxOf(t)] ?? 0))
      add({ 14: 1 }, 'orphans', padJokers(missing, jokers))
    }
  }
  standard.forEach((picks, i) => {
    add(picks, 'standard', splitJokers(splits[i]!, real))
  })

  const best = [...candidates].sort((a, b) => b.faan - a.faan)[0]
  if (!best) {
    return { ok: false, reason: 'Ubin ini belum membentuk tangan menang. Cek lagi ubinnya.' }
  }
  return { ok: true, ...best, jokers: allJokers, flowers: flowers.length }
}

/** Ubin yang digantikan joker: isi lengkap tiap kelompok dikurangi ubin asli. Sisa 'jk' berarti joker berdiri sendiri (pasangan atau trio joker). */
function splitJokers(d: Split, real: string[]): string[] {
  const full: string[] = [d.pair.type, d.pair.type]
  for (const s of d.sets) {
    if (s.kind === 'chi') {
      const i = idxOf(s.type)
      full.push(TYPES[i] ?? '', TYPES[i + 1] ?? '', TYPES[i + 2] ?? '')
    }
    else {
      full.push(...Array<string>(s.kind === 'kong' ? 4 : 3).fill(s.type))
    }
  }
  const left = [...real]
  const out: string[] = []
  for (const t of full) {
    const k = left.indexOf(t)
    if (k >= 0) {
      left.splice(k, 1)
    }
    else {
      out.push(t)
    }
  }
  return sortTiles(out)
}

function padJokers(tiles: string[], jokers: number): string[] {
  const out = tiles.slice(0, jokers)
  while (out.length < jokers) {
    out.push('jk')
  }
  return sortTiles(out)
}

/** Kalimat singkat untuk pemain: joker menggantikan ubin apa saja. Kosong bila tidak ada joker. */
export function jokerText(jokerAs: string[]): string {
  if (!jokerAs.length) {
    return ''
  }
  const named = jokerAs.filter(t => t !== 'jk').map(tileLabel)
  const free = jokerAs.length - named.length
  const parts = [...named, ...(free ? [free === 2 ? 'pasangan joker' : free === 3 ? 'trio joker' : free === 4 ? 'kuartet joker' : `${free} joker bebas`] : [])]
  return `Joker jadi: ${parts.join(', ')}`
}

function flowerCombos(flowers: string[], seat: number): Picks {
  const red = flowers.filter(f => digit(f) <= 4)
  const black = flowers.filter(f => digit(f) >= 5)
  if (flowers.length === 8) {
    return { 34: 1 }
  }
  const out: Picks = {}
  if (red.length === 4) {
    out[33] = 1
  }
  else if (red.length) {
    out[30] = red.length
  }
  if (black.length === 4) {
    out[32] = 1
  }
  const seatFlowers = flowers.filter(f => flowerNo(f) === seat + 1 && !(red.length === 4 && digit(f) <= 4) && !(black.length === 4 && digit(f) >= 5))
  if (seatFlowers.length) {
    out[31] = seatFlowers.length
  }
  return out
}

function flushPicks(real: string[], honorsOnly: boolean): Picks {
  const suits = new Set(real.filter(isSuit).map(t => t.charAt(0)))
  const honors = real.some(isHonor)
  const out: Picks = {}
  if (honorsOnly || (!suits.size && honors)) {
    out[10] = 1
  }
  else if (suits.size === 1 && honors) {
    out[3] = 1
  }
  else if (suits.size === 1 && !honors) {
    out[8] = 1
  }
  if (real.length && real.every(t => isTerminal(t) || isHonor(t))) {
    if (real.some(isHonor) && real.some(isTerminal)) {
      out[5] = 1
    }
    else if (real.every(isTerminal)) {
      out[11] = 1
    }
  }
  return out
}

function sevenPairs(counts: number[], jokers: number): { honorsOnly: boolean } | null {
  const singles = counts.reduce((a, n) => a + (n % 2), 0)
  if (singles > jokers) {
    return null
  }
  return { honorsOnly: counts.every((n, i) => !n || isHonor(TYPES[i] ?? '')) && counts.some(n => n) }
}

function thirteenOrphans(counts: number[], jokers: number): boolean {
  const need = TYPES.filter(t => isTerminal(t) || isHonor(t))
  if (counts.some((n, i) => n && !need.includes(TYPES[i] ?? ''))) {
    return false
  }
  const at = (t: string): number => counts[idxOf(t)] ?? 0
  if (need.some(t => at(t) > 2)) {
    return false
  }
  const missing = need.filter(t => !at(t)).length
  const pairs = need.filter(t => at(t) === 2).length
  if (pairs > 1) {
    return false
  }
  return missing + (pairs ? 0 : 1) <= jokers
}

/** Semua cara memecah ubin jadi 4 kelompok dan 1 pasangan. Joker mengisi kekurangan. */
function decompose(counts: number[], jokers: number, quads: number): Split[] {
  const out: Split[] = []
  const c = [...counts]
  const sets: SetShape[] = []
  let pair: PairShape | null = null
  const seen = new Set<string>()
  const at = (k: number): number => c[k] ?? 0
  const bump = (k: number, d: number): void => {
    c[k] = at(k) + d
  }

  const finish = (j: number, qIn: number): void => {
    let q = qIn
    const needSets = 4 - sets.length
    let rest = j
    const extra: SetShape[] = []
    let p = pair
    if (!p) {
      if (rest < 2) {
        return
      }
      p = { type: 'jk', jokers: 2 }
      rest -= 2
    }
    for (let k = 0; k < needSets; k++) {
      if (q > 0 && rest >= 4) {
        extra.push({ kind: 'kong', type: 'jk', jokers: 4 })
        rest -= 4
        q--
      }
      else if (rest >= 3) {
        extra.push({ kind: 'pong', type: 'jk', jokers: 3 })
        rest -= 3
      }
      else {
        return
      }
    }
    if (rest !== 0 || q !== 0) {
      return
    }
    const all = [...sets, ...extra]
    const key = JSON.stringify([all.map(s => s.kind + s.type + s.jokers).sort((a, b) => a.localeCompare(b)), p.type + p.jokers])
    if (seen.has(key)) {
      return
    }
    seen.add(key)
    out.push({ sets: all, pair: p })
  }

  const walk = (j: number, q: number): void => {
    const i = c.findIndex(n => n > 0)
    if (i === -1) {
      finish(j, q)
      return
    }
    const t = TYPES[i] ?? ''
    if (sets.length < 4) {
      if (q > 0) {
        for (let r = Math.min(4, at(i)); r >= 1; r--) {
          if (4 - r > j) {
            continue
          }
          bump(i, -r)
          sets.push({ kind: 'kong', type: t, jokers: 4 - r })
          walk(j - (4 - r), q - 1)
          sets.pop()
          bump(i, r)
        }
      }
      for (let r = Math.min(3, at(i)); r >= 1; r--) {
        if (3 - r > j) {
          continue
        }
        bump(i, -r)
        sets.push({ kind: 'pong', type: t, jokers: 3 - r })
        walk(j - (3 - r), q)
        sets.pop()
        bump(i, r)
      }
      if (isSuit(t) && digit(t) <= 7) {
        const b = i + 1
        const d = i + 2
        const useB = at(b) > 0 ? 1 : 0
        const useD = at(d) > 0 ? 1 : 0
        const need = 2 - useB - useD
        if (need <= j) {
          bump(i, -1)
          bump(b, -useB)
          bump(d, -useD)
          sets.push({ kind: 'chi', type: t, jokers: need })
          walk(j - need, q)
          sets.pop()
          bump(i, 1)
          bump(b, useB)
          bump(d, useD)
        }
      }
      if (isSuit(t) && j > 0) {
        for (const start of [digit(t) - 1, digit(t) - 2]) {
          if (start < 1 || start > 7) {
            continue
          }
          const s0 = idxOf(t.charAt(0) + start)
          const idx = [s0, s0 + 1, s0 + 2]
          if (idx.some(k => k < i && at(k) > 0)) {
            continue
          }
          const use: number[] = idx.map(k => (k >= i && at(k) > 0 ? 1 : 0))
          if (!use[idx.indexOf(i)]) {
            continue
          }
          const need = 3 - use.reduce((x, y) => x + y, 0)
          if (need > j || need === 0) {
            continue
          }
          idx.forEach((k, n) => bump(k, -(use[n] ?? 0)))
          sets.push({ kind: 'chi', type: TYPES[s0] ?? '', jokers: need })
          walk(j - need, q)
          sets.pop()
          idx.forEach((k, n) => bump(k, use[n] ?? 0))
        }
      }
    }
    if (!pair) {
      for (let r = Math.min(2, at(i)); r >= 1; r--) {
        if (2 - r > j) {
          continue
        }
        bump(i, -r)
        pair = { type: t, jokers: 2 - r }
        walk(j - (2 - r), q)
        pair = null
        bump(i, r)
      }
    }
  }
  walk(jokers, quads)
  return out
}

/**
 * Susun ubin tangan jadi kelompok yang sebenarnya (pasangan, deret, trio, kuartet) untuk ditampilkan.
 * Isi tiap kelompok adalah nomor urut ubin di `tiles`; joker mengisi lubang di kelompoknya.
 * Kelompok diurutkan menurut ubin pertamanya, jadi pasangan 1 Karakter tampil paling depan.
 * Null bila ubin belum lengkap atau belum membentuk tangan menang.
 */
export function arrangeTiles(tiles: string[], jokerAs: string[] = []): number[][] | null {
  const items = tiles.map((t, i) => ({ t, i })).filter(x => !isFlower(x.t))
  const allJokers = items.filter(x => x.t === 'jk').length
  const quads = items.length - 14
  if (quads < 0 || quads > 4 || allJokers > 4) {
    return null
  }
  const fixed = jokerAs.filter(t => IDX[t] !== undefined).slice(0, allJokers)
  const real = [...items.filter(x => x.t !== 'jk').map(x => x.t), ...fixed]
  const counts: number[] = Array.from({ length: TYPES.length }, () => 0)
  for (const t of real) {
    counts[idxOf(t)] = (counts[idxOf(t)] ?? 0) + 1
  }
  if (counts.some(n => n > 4)) {
    return null
  }
  const jokers = allJokers - fixed.length
  let shapes: string[][] | null = null
  const splits = decompose(counts, jokers, quads)
  // Pilih susunan dengan joker paling sedikit di kelompok campuran, supaya ubin asli tetap berkumpul.
  const split = [...splits].sort((a, b) => a.sets.filter(s => s.type === 'jk').length - b.sets.filter(s => s.type === 'jk').length)[0]
  if (split) {
    shapes = [[split.pair.type, split.pair.type]]
    for (const s of split.sets) {
      const i = idxOf(s.type)
      shapes.push(s.kind === 'chi' ? [TYPES[i] ?? '', TYPES[i + 1] ?? '', TYPES[i + 2] ?? ''] : Array<string>(s.kind === 'kong' ? 4 : 3).fill(s.type))
    }
  }
  else if (quads === 0 && sevenPairs(counts, jokers)) {
    shapes = []
    const odd: string[] = []
    TYPES.forEach((t, i) => {
      const n = counts[i] ?? 0
      for (let k = 0; k + 1 < n; k += 2) {
        shapes!.push([t, t])
      }
      if (n % 2) {
        odd.push(t)
      }
    })
    for (const t of odd) {
      shapes.push([t, t])
    }
    while (shapes.length < 7) {
      shapes.push(['jk', 'jk'])
    }
  }
  if (!shapes) {
    return null
  }
  // Isi tiap tempat dengan ubin asli yang cocok; kalau tidak ada, pakai joker.
  const pool = [...items]
  const take = (t: string): number => {
    let k = t === 'jk' ? -1 : pool.findIndex(x => x.t === t)
    if (k < 0) {
      k = pool.findIndex(x => x.t === 'jk')
    }
    return k < 0 ? -1 : pool.splice(k, 1)[0]!.i
  }
  const groups = shapes.map(shape => ({ first: Math.min(...shape.map(t => (t === 'jk' ? 999 : idxOf(t)))), tiles: shape.map(take) }))
  if (pool.length || groups.some(g => g.tiles.includes(-1))) {
    return null
  }
  return groups.sort((a, b) => a.first - b.first).map(g => g.tiles)
}

function structurePicks(d: Split, real: string[], counts: number[], jokers: number, ctx: HandContext): Picks {
  const { sets, pair } = d
  const picks: Picks = {}
  const roundWind = WINDS[ctx.roundWind ?? 0] ?? 'we'
  const seatWind = WINDS[ctx.seatWind ?? 0] ?? 'we'
  const pongs = sets.filter(s => s.kind !== 'chi' && s.type !== 'jk')
  const chis = sets.filter(s => s.kind === 'chi')
  if (chis.length === 4 && !has(DRAGONS, pair.type) && pair.type !== roundWind && pair.type !== seatWind) {
    picks[1] = 1
  }
  if (sets.every(s => s.kind !== 'chi')) {
    picks[2] = 1
  }
  Object.assign(picks, flushPicks(real, false))
  for (const suit of SUITS) {
    const starts = chis.filter(s => s.type.charAt(0) === suit).map(s => digit(s.type))
    if ([1, 4, 7].every(n => starts.includes(n))) {
      picks[4] = 1
    }
  }
  const dragonSets = pongs.filter(s => has(DRAGONS, s.type))
  const windSets = pongs.filter(s => has(WINDS, s.type))
  if (dragonSets.length === 2 && has(DRAGONS, pair.type)) {
    picks[6] = 1
  }
  if (dragonSets.length === 3) {
    picks[9] = 1
  }
  if (windSets.length === 3 && has(WINDS, pair.type)) {
    picks[12] = 1
  }
  if (windSets.length === 4) {
    picks[13] = 1
  }
  if (sets.filter(s => s.kind === 'kong').length === 4) {
    picks[16] = 1
  }
  if (dragonSets.some(s => s.type === 'dr')) {
    picks[20] = 1
  }
  const other = dragonSets.filter(s => s.type !== 'dr').length
  if (other) {
    picks[21] = other
  }
  if (windSets.some(s => s.type === roundWind)) {
    picks[22] = 1
  }
  if (windSets.some(s => s.type === seatWind)) {
    picks[23] = 1
  }
  if (isSuit(pair.type) && (pair.type.charAt(1) === '2' || pair.type.charAt(1) === '8')) {
    picks[24] = 1
  }
  if (pair.type === 'jk') {
    picks[27] = 1
  }
  if (sets.some(s => s.type === 'jk' && s.kind === 'pong')) {
    picks[28] = 1
  }
  // 9 Pintu: satu jenis, pola 1112345678999 plus satu ubin.
  if (ctx.concealed !== false && picks[8]) {
    const suit = real.find(isSuit)?.charAt(0)
    if (suit) {
      const pattern = [3, 1, 1, 1, 1, 1, 1, 1, 3]
      const deficit = pattern.reduce((a, n, k) => a + Math.max(0, n - (counts[idxOf(suit + (k + 1))] ?? 0)), 0)
      if (deficit <= jokers && real.length + jokers === 14) {
        picks[15] = 1
      }
    }
  }
  return picks
}

/** Tangan instan tanpa susunan: '4joker' atau '8bunga'. */
export function instantHand(kind: string, rule: string | RuleDef = 'orama108'): ComboScore {
  return scoreCombos(kind === '4joker' ? { 29: 1 } : { 34: 1 }, { rule })
}

// ---------- wajah ubin untuk tampilan ----------
const WIND_HAN = ['東', '南', '西', '北']
const NUM_HAN = ['一', '二', '三', '四', '五', '六', '七', '八', '九']

export interface TileFace { top: string, bottom?: string, tone: 'red' | 'green' | 'blue' | 'ink', suit?: string, frame?: boolean }

export function tileFace(t: string): TileFace {
  if (t === 'jk') {
    return { top: 'J', bottom: 'JOKER', tone: 'red' }
  }
  if (t.charAt(0) === 'm') {
    return { top: NUM_HAN[Number(t.charAt(1)) - 1] ?? '', bottom: '萬', tone: 'red' }
  }
  if (has(WINDS, t)) {
    const i = WINDS.indexOf(t as typeof WINDS[number])
    return { top: WIND_HAN[i] ?? '', bottom: 'ESWN'.charAt(i), tone: 'ink' }
  }
  if (t === 'dr') {
    return { top: '中', tone: 'red' }
  }
  if (t === 'dg') {
    return { top: '發', tone: 'green' }
  }
  if (t === 'dw') {
    return { top: '', frame: true, tone: 'blue' }
  }
  if (isFlower(t)) {
    return { top: '春夏秋冬梅蘭菊竹'.charAt(digit(t) - 1), bottom: String(flowerNo(t)), tone: digit(t) <= 4 ? 'red' : 'ink' }
  }
  return { top: t.charAt(1), suit: t.charAt(0), tone: t.charAt(0) === 'p' ? 'blue' : 'green' }
}

export interface HandQuestion { key: 'concealed', yes: number, no: number }

/** Pertanyaan yang benar-benar mengubah skor: tangan tertutup atau tidak. Bunga dibaca dari ubin yang diketuk. */
export function questionsFor(tiles: string[], ctx: HandContext): HandQuestion[] {
  const q: HandQuestion[] = []
  const ask = (key: HandQuestion['key']): void => {
    const a = evaluateTiles(tiles, { noFlowers: true, ...ctx, [key]: true })
    const b = evaluateTiles(tiles, { noFlowers: true, ...ctx, [key]: false })
    if (a.ok && b.ok && a.faan !== b.faan) {
      q.push({ key, yes: a.faan, no: b.faan })
    }
  }
  ask('concealed')
  return q
}
