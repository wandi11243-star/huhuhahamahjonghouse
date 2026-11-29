// Mesin hitung skor mahjong Huhu Haha. Dipakai server (sumber kebenaran) dan HP pemain (pratinjau).
// Aturan bawaan: Poin 108 PB ORAMA (Panduan Ringkas Mahjong Sport Indonesia 2026).
// Skor hanya untuk peringkat. Tidak ada nilai uang di sini, dan memang tidak boleh ada.

// ---------- ubin ----------
// m = karakter 萬, p = bulat 筒, s = bambu 條, w = angin (e s w n), d = naga (r merah 中, g hijau 發, w putih 白),
// f1..f4 bunga merah 春夏秋冬, f5..f8 bunga hitam 梅蘭菊竹, jk = joker.
export const SUITS = ['m', 'p', 's']
export const WINDS = ['we', 'ws', 'ww', 'wn']
export const DRAGONS = ['dr', 'dg', 'dw']
export const FLOWERS = ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8']
export const TYPES = [...SUITS.flatMap((s) => [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => s + n)), ...WINDS, ...DRAGONS]
export const WIND_NAMES = ['Timur', 'Selatan', 'Barat', 'Utara']
export const WIND_HAN = ['東', '南', '西', '北']
const IDX = Object.fromEntries(TYPES.map((t, i) => [t, i]))
const NUM_HAN = ['一', '二', '三', '四', '五', '六', '七', '八', '九']

export const isSuit = (t) => SUITS.includes(t[0]) && t.length === 2
export const isHonor = (t) => WINDS.includes(t) || DRAGONS.includes(t)
export const isTerminal = (t) => isSuit(t) && (t[1] === '1' || t[1] === '9')
export const isFlower = (t) => FLOWERS.includes(t)
export const flowerNo = (t) => ((+t[1] - 1) % 4) + 1

export function tileLabel(t) {
  if (t === 'jk') return 'Joker'
  if (isFlower(t)) return ['Bunga Musim Semi', 'Bunga Musim Panas', 'Bunga Musim Gugur', 'Bunga Musim Dingin', 'Bunga Plum', 'Bunga Anggrek', 'Bunga Krisan', 'Bunga Bambu'][+t[1] - 1]
  if (WINDS.includes(t)) return `Angin ${WIND_NAMES[WINDS.indexOf(t)]}`
  if (t === 'dr') return 'Naga Merah'
  if (t === 'dg') return 'Naga Hijau'
  if (t === 'dw') return 'Naga Putih'
  return `${t[1]} ${{ m: 'Karakter', p: 'Bulat', s: 'Bambu' }[t[0]]}`
}
export function tileFace(t) {
  if (t === 'jk') return { top: 'J', bottom: 'JOKER', tone: 'red' }
  if (t[0] === 'm') return { top: NUM_HAN[+t[1] - 1], bottom: '萬', tone: 'red' }
  if (WINDS.includes(t)) return { top: WIND_HAN[WINDS.indexOf(t)], bottom: 'ESWN'[WINDS.indexOf(t)], tone: 'ink' }
  if (t === 'dr') return { top: '中', tone: 'red' }
  if (t === 'dg') return { top: '發', tone: 'green' }
  if (t === 'dw') return { top: '', frame: true, tone: 'blue' }
  if (isFlower(t)) return { top: '春夏秋冬梅蘭菊竹'[+t[1] - 1], bottom: String(flowerNo(t)), tone: +t[1] <= 4 ? 'red' : 'ink' }
  return { top: t[1], suit: t[0], tone: t[0] === 'p' ? 'blue' : 'green' }
}
export const sortTiles = (tiles) => [...tiles].sort((a, b) => order(a) - order(b))
const order = (t) => (t === 'jk' ? 200 : isFlower(t) ? 100 + +t[1] : IDX[t] ?? 300)

// ---------- daftar kombinasi ----------
// v = nilai, vj = nilai bila ada joker (kombinasi bernilai ganda), per = dihitung per unit.
export const COMBOS = [
  { id: 1, group: 'Struktur utama', name: '4 Deret Urut', en: 'All Sequences', han: '平糊', v: 2, desc: 'Empat deret (chi) dan satu pasangan. Pasangan bukan naga, bukan angin meja, bukan angin duduk.' },
  { id: 2, group: 'Struktur utama', name: '4 Trio', en: 'All Triplets', han: '對對糊', v: 3, desc: 'Empat trio (pong). Kuartet dan trio joker dihitung trio.' },
  { id: 3, group: 'Struktur utama', name: 'Setengah Seragam', en: 'Mixed Flush', han: '混一色', v: 3, desc: 'Satu jenis angka ditambah angin atau naga.' },
  { id: 4, group: 'Struktur utama', name: 'Urutan Lengkap', en: 'Pure Straight', han: '一條龍', v: 3, desc: '123, 456, 789 dari satu jenis angka, ditambah satu kelompok lain.' },
  { id: 5, group: 'Struktur utama', name: 'Campuran Terminal', en: 'Mixed Terminals', han: '混么九', v: 3, desc: 'Hanya ubin 1 dan 9 ditambah angin atau naga.' },
  { id: 6, group: 'Struktur utama', name: 'Tiga Surat Kecil', en: 'Small Three Dragons', han: '小三元', v: 3, desc: 'Dua trio naga dan pasangan naga ketiga.' },
  { id: 7, group: 'Struktur utama', name: 'Tujuh Pasangan', en: 'Seven Pairs', han: '七對子', vj: 10, v: 20, x: [24, 26], desc: 'Tujuh pasangan. Empat ubin sama yang tidak dinyatakan kuartet dihitung dua pasangan.' },
  { id: 8, group: 'Struktur utama', name: 'Seragam Lengkap', en: 'Full Flush', han: '清一色', vj: 15, v: 25, desc: 'Seluruh tangan satu jenis angka, tanpa angin dan naga.' },
  { id: 9, group: 'Struktur utama', name: 'Tiga Surat Besar', en: 'Big Three Dragons', han: '大三元', vj: 20, v: 30, x: [20, 21], desc: 'Tiga trio naga.' },
  { id: 10, group: 'Struktur utama', name: 'Semua Angin dan Surat', en: 'All Honors', han: '字一色', vj: 20, v: 30, x: [2, 20, 21, 22, 23], desc: 'Hanya angin dan naga.' },
  { id: 11, group: 'Struktur utama', name: 'Semua Terminal', en: 'All Terminals', han: '清么九', vj: 20, v: 30, desc: 'Hanya ubin 1 dan 9.' },
  { id: 12, group: 'Struktur utama', name: 'Empat Angin Kecil', en: 'Small Four Winds', han: '小四喜', vj: 25, v: 35, x: [22, 23], desc: 'Tiga trio angin dan pasangan angin keempat.' },
  { id: 13, group: 'Struktur utama', name: 'Empat Angin Besar', en: 'Big Four Winds', han: '大四喜', vj: 30, v: 40, x: [2, 22, 23], desc: 'Empat trio angin dan pasangan apa saja.' },
  { id: 14, group: 'Struktur utama', name: '13 Pusaka', en: 'Thirteen Orphans', han: '十三么', vj: 30, v: 40, desc: 'Satu dan sembilan tiap jenis, ketiga naga, keempat angin, dan satu kembaran.' },
  { id: 15, group: 'Struktur utama', name: '9 Pintu', en: 'Nine Gates', han: '九蓮寶燈', vj: 30, v: 40, x: [8], desc: '1112345678999 satu jenis dan satu ubin lagi dari jenis itu, tangan tertutup.' },
  { id: 16, group: 'Struktur utama', name: 'Semua Kuartet', en: 'All Quads', han: '十八羅漢', vj: 40, v: 50, x: [2], desc: 'Empat kuartet dan satu pasangan.' },
  { id: 17, group: 'Cara menang', name: 'Menang Sendiri', en: 'Self Drawn', han: '自摸', v: 1, desc: 'Ubin menang diambil sendiri dari dinding.' },
  { id: 18, group: 'Cara menang', name: 'Tangan Tertutup', en: 'Concealed Hand', han: '門前清', v: 1, desc: 'Tidak pernah mengambil buangan kecuali ubin menang.' },
  { id: 19, group: 'Cara menang', name: 'Menang dari Dinding Seluruhnya', en: 'Fully Concealed Self Draw', han: '門清自摸', v: 3, x: [17, 18], desc: 'Tangan tertutup dan menang sendiri. Menggantikan Menang Sendiri dan Tangan Tertutup.' },
  { id: 20, group: 'Kelompok khusus', name: 'Trio Naga Merah', en: 'Red Dragon Set', han: '中刻', v: 2, desc: 'Trio atau kuartet naga merah.' },
  { id: 21, group: 'Kelompok khusus', name: 'Trio Naga Putih atau Hijau', en: 'White or Green Dragon Set', han: '白發刻', v: 1, per: 'kelompok', desc: 'Setiap trio atau kuartet naga putih atau hijau.' },
  { id: 22, group: 'Kelompok khusus', name: 'Trio Angin Meja', en: 'Round Wind Set', han: '圈風', v: 1, desc: 'Trio atau kuartet angin putaran.' },
  { id: 23, group: 'Kelompok khusus', name: 'Trio Angin Duduk', en: 'Seat Wind Set', han: '門風', v: 1, desc: 'Trio atau kuartet angin kursi. Bisa bersama angin meja.' },
  { id: 24, group: 'Kelompok khusus', name: 'Pasangan 2 atau 8', en: 'Pair of 2 or 8', han: '二八將', v: 1, desc: 'Pasangan angka 2 atau 8, jenis apa saja.' },
  { id: 25, group: 'Joker', name: 'Setiap Joker', en: 'Each Joker', han: '百搭', v: 1, per: 'joker', desc: 'Setiap joker di tangan menang.' },
  { id: 26, group: 'Joker', name: 'Tanpa Joker', en: 'No Joker', han: '無百搭', v: 2, desc: 'Tidak ada joker di tangan menang.' },
  { id: 27, group: 'Joker', name: 'Pasangan Joker', en: 'Joker Pair', han: '百搭將', v: 10, x: [24, 25], desc: 'Dua joker sebagai pasangan.' },
  { id: 28, group: 'Joker', name: 'Trio Joker', en: 'Joker Triplet', han: '百搭刻', v: 20, x: [25], desc: 'Tiga joker sebagai trio.' },
  { id: 29, group: 'Joker', name: '4 Joker', en: 'Four Jokers', han: '四百搭', v: 10, x: [25], instant: true, desc: 'Empat joker tanpa susunan, menang langsung di giliran sendiri.' },
  { id: 30, group: 'Bunga', name: 'Bunga Merah', en: 'Red Flower', han: '紅花', v: 1, per: 'ubin', desc: 'Setiap bunga merah.' },
  { id: 31, group: 'Bunga', name: 'Bunga Sesuai Kursi', en: 'Seat Flower', han: '正花', v: 1, per: 'ubin', desc: 'Setiap bunga yang nomornya sama dengan kursi (Timur 1, Selatan 2, Barat 3, Utara 4).' },
  { id: 32, group: 'Bunga', name: '4 Bunga Hitam', en: 'Four Black Flowers', han: '一台黑花', v: 3, x: [31], desc: 'Keempat bunga hitam.' },
  { id: 33, group: 'Bunga', name: '4 Bunga Merah', en: 'Four Red Flowers', han: '一台紅花', v: 7, x: [30, 31], desc: 'Keempat bunga merah.' },
  { id: 34, group: 'Bunga', name: '8 Bunga Lengkap', en: 'All Eight Flowers', han: '八仙過海', v: 10, x: [30, 31, 32, 33], instant: true, desc: 'Kedelapan bunga, menang langsung di giliran sendiri.' },
  { id: 35, group: 'Bunga', name: 'Tanpa Bunga, Surat, dan Angin', en: 'No Flowers or Honors', han: '無花無字', v: 2, desc: 'Tidak pernah dapat bunga, dan tidak ada angin atau naga di tangan menang.' },
]
export const COMBO = Object.fromEntries(COMBOS.map((c) => [c.id, c]))

// ---------- aturan main ----------
export const RULESETS = {
  orama108: {
    key: 'orama108', name: 'Poin 108 PB ORAMA', short: 'Poin 108 · min 5 poin', minFaan: 5, faan: true, hands: 8,
    summary: 'Semua poin kombinasi dijumlah, minimal 5 poin untuk menang. Menang sendiri: pemenang 8× poin. Makan buangan: pemenang 6×, pembuang 0, dua pemain lain 1×. Skor hanya bertambah.',
    kong: { terbuka: 3, tertutup: 6 }, penalty: 5,
  },
  chicken: {
    key: 'chicken', name: 'Chicken Hand', short: 'Chicken · poin tetap', minFaan: 0, faan: false, hands: 8,
    summary: 'Menang dengan bentuk apa saja, faan tidak dihitung. Menang sendiri: +6 dari tiap pemain lain. Makan buangan: pembuang -6, dua pemain lain -4.',
    kong: null, penalty: 0,
  },
  manual: {
    key: 'manual', name: 'Skor bebas', short: 'Skor diisi tiap pemain', minFaan: 0, faan: false, manual: true, hands: 0,
    summary: 'Tiap ronde semua pemain mengisi skornya sendiri dan totalnya harus nol. Untuk aturan rumah yang tidak ada di daftar.',
    kong: null, penalty: 0,
  },
}

// Perpindahan skor satu hand menang. seats = 4. Hasil array 4 angka.
export function handScores(rule, { winner, from, faan, players = 4 }) {
  const out = Array(4).fill(0)
  const r = RULESETS[rule] || RULESETS.orama108
  if (r.key === 'orama108') {
    if (from === null || from === undefined) out[winner] = 8 * faan
    else {
      out[winner] = 6 * faan
      for (let i = 0; i < 4; i++) if (i !== winner && i !== from && i < players) out[i] = faan
    }
  } else if (r.key === 'chicken') {
    const others = [0, 1, 2, 3].filter((i) => i !== winner && i < players)
    if (from === null || from === undefined) { for (const i of others) out[i] = -6; out[winner] = 6 * others.length }
    else { for (const i of others) out[i] = i === from ? -6 : -4; out[winner] = -others.reduce((a, i) => a + out[i], 0) }
  }
  return out
}
export function kongScores(rule, seat, kind) {
  const out = Array(4).fill(0)
  const r = RULESETS[rule]
  if (r?.kong) out[seat] = r.kong[kind] || 0
  return out
}
export function penaltyScores(rule, seat, players = 4) {
  const out = Array(4).fill(0)
  const r = RULESETS[rule]
  if (r?.penalty) for (let i = 0; i < players; i++) if (i !== seat) out[i] = r.penalty
  return out
}

// ---------- hitung dari daftar kombinasi ----------
// picks: { [id]: jumlah }. jokers: dipakai untuk memilih nilai ganda.
export function scoreCombos(picks, { jokers = 0 } = {}) {
  const ids = Object.keys(picks).map(Number).filter((id) => picks[id] > 0 && COMBO[id])
  const blocked = new Set(ids.flatMap((id) => COMBO[id].x || []))
  const lines = []
  for (const id of ids.sort((a, b) => a - b)) {
    if (blocked.has(id)) continue
    const c = COMBO[id]
    const unit = c.vj && jokers > 0 ? c.vj : c.v
    const n = c.per ? picks[id] : 1
    lines.push({ id, name: c.name, han: c.han, n, points: unit * n })
  }
  return { lines, faan: lines.reduce((a, l) => a + l.points, 0), dropped: ids.filter((id) => blocked.has(id)) }
}

// ---------- baca tangan dari ubin ----------
// ctx: { selfDrawn, concealed, seatWind (0-3), roundWind (0-3), noFlowers (pemain menyatakan tidak pernah dapat bunga) }
export function evaluateTiles(tiles, ctx = {}) {
  const flowers = tiles.filter(isFlower)
  const body = tiles.filter((t) => !isFlower(t))
  const jokers = body.filter((t) => t === 'jk').length
  const real = body.filter((t) => t !== 'jk')
  const counts = Array(TYPES.length).fill(0)
  for (const t of real) { if (IDX[t] === undefined) return { ok: false, reason: `Ubin ${t} tidak dikenal.` }; counts[IDX[t]]++ }
  if (counts.some((n) => n > 4)) return { ok: false, reason: 'Ada ubin yang lebih dari 4.' }
  if (jokers > 4) return { ok: false, reason: 'Joker paling banyak 4.' }
  const quads = body.length - 14
  if (body.length < 14) return { ok: false, need: 14 - body.length, reason: `Kurang ${14 - body.length} ubin.` }
  if (quads > 4) return { ok: false, reason: 'Ubinnya terlalu banyak.' }

  const base = flowerCombos(flowers, ctx.seatWind ?? 0)
  const candidates = []
  const add = (picks, form) => {
    const all = { ...picks, ...base }
    if (ctx.selfDrawn) all[17] = 1
    const closedForm = form === 'pairs' || form === 'orphans' || picks[15]
    if (ctx.concealed && !closedForm) {
      if (ctx.selfDrawn) all[19] = 1
      else all[18] = 1
    }
    if (jokers > 0) all[25] = jokers
    else all[26] = 1
    if (ctx.noFlowers && !flowers.length && !body.some((t) => isHonor(t))) all[35] = 1
    const s = scoreCombos(all, { jokers })
    candidates.push({ ...s, picks: all, form })
  }

  if (quads === 0) {
    const pairs = sevenPairs(counts, jokers)
    if (pairs) add({ 7: 1, ...flushPicks(real, pairs.honorsOnly) }, 'pairs')
    const orphans = thirteenOrphans(counts, jokers)
    if (orphans) add({ 14: 1, 5: 1 }, 'orphans')
  }
  for (const d of decompose(counts, jokers, quads)) add(structurePicks(d, real, counts, jokers, ctx), 'standard')
  if (!candidates.length) return { ok: false, reason: 'Ubin ini belum membentuk tangan menang. Cek lagi ubinnya.' }
  candidates.sort((a, b) => b.faan - a.faan)
  return { ok: true, ...candidates[0], jokers, flowers: flowers.length }
}

function flowerCombos(flowers, seat) {
  const red = flowers.filter((f) => +f[1] <= 4)
  const black = flowers.filter((f) => +f[1] >= 5)
  const out = {}
  if (flowers.length === 8) return { 34: 1 }
  if (red.length === 4) out[33] = 1
  else if (red.length) out[30] = red.length
  if (black.length === 4) out[32] = 1
  const seatFlowers = flowers.filter((f) => flowerNo(f) === seat + 1 && !(red.length === 4 && +f[1] <= 4) && !(black.length === 4 && +f[1] >= 5))
  if (seatFlowers.length) out[31] = seatFlowers.length
  return out
}

function flushPicks(real, honorsOnly) {
  const suits = new Set(real.filter(isSuit).map((t) => t[0]))
  const honors = real.some(isHonor)
  const out = {}
  if (honorsOnly || (!suits.size && honors)) out[10] = 1
  else if (suits.size === 1 && honors) out[3] = 1
  else if (suits.size === 1 && !honors) out[8] = 1
  if (real.length && real.every((t) => isTerminal(t) || isHonor(t))) {
    if (real.some(isHonor) && real.some(isTerminal)) out[5] = 1
    else if (real.every(isTerminal)) out[11] = 1
  }
  return out
}

function sevenPairs(counts, jokers) {
  let singles = 0
  for (const n of counts) singles += n % 2
  if (singles > jokers) return null
  return { honorsOnly: counts.every((n, i) => !n || isHonor(TYPES[i])) && counts.some((n) => n) }
}
function thirteenOrphans(counts, jokers) {
  const need = TYPES.filter((t) => isTerminal(t) || isHonor(t))
  if (counts.some((n, i) => n && !need.includes(TYPES[i]))) return false
  if (need.some((t) => counts[IDX[t]] > 2)) return false
  const missing = need.filter((t) => !counts[IDX[t]]).length
  const dup = need.some((t) => counts[IDX[t]] === 2)
  if (need.filter((t) => counts[IDX[t]] === 2).length > 1) return false
  return missing + (dup ? 0 : 1) <= jokers
}

// Semua cara memecah ubin jadi 4 kelompok dan 1 pasangan. Joker mengisi kekurangan.
function decompose(counts, jokers, quads) {
  const out = []
  const c = [...counts]
  const sets = []
  let pair = null
  const seen = new Set()
  const walk = (j, q) => {
    const i = c.findIndex((n) => n > 0)
    if (i === -1) {
      // Sisa joker jadi kelompok joker murni.
      const needSets = 4 - sets.length
      let rest = j
      const extra = []
      let p = pair
      if (!p) { if (rest < 2) return; p = { type: 'jk', jokers: 2 }; rest -= 2 }
      for (let k = 0; k < needSets; k++) {
        if (q > 0 && rest >= 4) { extra.push({ kind: 'kong', type: 'jk', jokers: 4 }); rest -= 4; q-- } else if (rest >= 3) { extra.push({ kind: 'pong', type: 'jk', jokers: 3 }); rest -= 3 } else return
      }
      if (rest !== 0 || q !== 0) return
      const all = [...sets, ...extra]
      const key = JSON.stringify([all.map((s) => s.kind + s.type + s.jokers).sort(), p.type + p.jokers])
      if (seen.has(key)) return
      seen.add(key)
      out.push({ sets: all, pair: p })
      return
    }
    const t = TYPES[i]
    if (sets.length < 4) {
      // kuartet
      if (q > 0) for (let r = Math.min(4, c[i]); r >= 1; r--) {
        if (4 - r > j) continue
        c[i] -= r; sets.push({ kind: 'kong', type: t, jokers: 4 - r }); walk(j - (4 - r), q - 1); sets.pop(); c[i] += r
      }
      // trio
      for (let r = Math.min(3, c[i]); r >= 1; r--) {
        if (3 - r > j) continue
        c[i] -= r; sets.push({ kind: 'pong', type: t, jokers: 3 - r }); walk(j - (3 - r), q); sets.pop(); c[i] += r
      }
      // deret
      if (isSuit(t) && +t[1] <= 7) {
        const a = i, b = i + 1, d = i + 2
        const useB = c[b] > 0 ? 1 : 0, useD = c[d] > 0 ? 1 : 0
        const need = 2 - useB - useD
        if (need <= j) {
          c[a]--; c[b] -= useB; c[d] -= useD
          sets.push({ kind: 'chi', type: t, jokers: need }); walk(j - need, q); sets.pop()
          c[a]++; c[b] += useB; c[d] += useD
        }
      }
      // deret di mana ubin ini di tengah atau belakang, dengan joker di depan
      if (isSuit(t) && j > 0) {
        for (const start of [+t[1] - 1, +t[1] - 2]) {
          if (start < 1 || start > 7) continue
          const s0 = IDX[t[0] + start]
          const idx = [s0, s0 + 1, s0 + 2]
          if (idx.some((k) => k < i && c[k] > 0)) continue
          const use = idx.map((k) => (k >= i && c[k] > 0 ? 1 : 0))
          if (!use[idx.indexOf(i)]) continue
          const need = 3 - use.reduce((x, y) => x + y, 0)
          if (need > j || need === 0) continue
          idx.forEach((k, n) => { c[k] -= use[n] })
          sets.push({ kind: 'chi', type: TYPES[s0], jokers: need }); walk(j - need, q); sets.pop()
          idx.forEach((k, n) => { c[k] += use[n] })
        }
      }
    }
    if (!pair) {
      for (let r = Math.min(2, c[i]); r >= 1; r--) {
        if (2 - r > j) continue
        c[i] -= r; pair = { type: t, jokers: 2 - r }; walk(j - (2 - r), q); pair = null; c[i] += r
      }
    }
  }
  walk(jokers, quads)
  return out
}

function structurePicks(d, real, counts, jokers, ctx) {
  const { sets, pair } = d
  const picks = {}
  const roundWind = WINDS[ctx.roundWind ?? 0]
  const seatWind = WINDS[ctx.seatWind ?? 0]
  const pongs = sets.filter((s) => s.kind !== 'chi' && s.type !== 'jk')
  const chis = sets.filter((s) => s.kind === 'chi')
  if (chis.length === 4 && !DRAGONS.includes(pair.type) && pair.type !== roundWind && pair.type !== seatWind) picks[1] = 1
  if (sets.every((s) => s.kind !== 'chi')) picks[2] = 1
  Object.assign(picks, flushPicks(real, false))
  for (const suit of SUITS) {
    const starts = chis.filter((s) => s.type[0] === suit).map((s) => +s.type[1])
    if ([1, 4, 7].every((n) => starts.includes(n))) picks[4] = 1
  }
  const dragonSets = pongs.filter((s) => DRAGONS.includes(s.type))
  const windSets = pongs.filter((s) => WINDS.includes(s.type))
  if (dragonSets.length === 2 && DRAGONS.includes(pair.type)) picks[6] = 1
  if (dragonSets.length === 3) picks[9] = 1
  if (windSets.length === 3 && WINDS.includes(pair.type)) picks[12] = 1
  if (windSets.length === 4) picks[13] = 1
  if (sets.filter((s) => s.kind === 'kong').length === 4) picks[16] = 1
  if (dragonSets.some((s) => s.type === 'dr')) picks[20] = 1
  const other = dragonSets.filter((s) => s.type !== 'dr').length
  if (other) picks[21] = other
  if (windSets.some((s) => s.type === roundWind)) picks[22] = 1
  if (windSets.some((s) => s.type === seatWind)) picks[23] = 1
  if (isSuit(pair.type) && (pair.type[1] === '2' || pair.type[1] === '8')) picks[24] = 1
  if (pair.type === 'jk') picks[27] = 1
  if (sets.some((s) => s.type === 'jk' && s.kind === 'pong')) picks[28] = 1
  // 9 Pintu: satu jenis, tertutup, pola 1112345678999 plus satu.
  if (ctx.concealed !== false && picks[8]) {
    const suit = real.find(isSuit)?.[0]
    const pattern = [3, 1, 1, 1, 1, 1, 1, 1, 3]
    const deficit = pattern.reduce((a, n, k) => a + Math.max(0, n - counts[IDX[suit + (k + 1)]]), 0)
    if (deficit <= jokers && real.length + jokers === 14) picks[15] = 1
  }
  return picks
}

// Tangan instan tanpa susunan.
export function instantHand(kind, ctx = {}) {
  const picks = kind === '4joker' ? { 29: 1 } : { 34: 1 }
  return { ok: true, ...scoreCombos(picks), picks, form: kind, selfDrawn: true }
}

// Pertanyaan yang benar-benar mengubah skor: tangan tertutup atau tidak.
export function questionsFor(tiles, ctx) {
  const q = []
  const ask = (key, yes, no) => {
    const a = evaluateTiles(tiles, { ...ctx, [key]: yes })
    const b = evaluateTiles(tiles, { ...ctx, [key]: no })
    if (a.ok && b.ok && a.faan !== b.faan) q.push({ key, yes: a.faan, no: b.faan })
  }
  ask('concealed', true, false)
  if (!tiles.some(isFlower)) ask('noFlowers', true, false)
  return q
}
