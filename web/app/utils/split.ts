import { parseServerTime } from '~/utils/format'

export interface Sitter { member_id: number | null, name: string, joined_at: string, left_at: string | null }
/**
 * Satu orang dan waktu duduknya. Akhir null = masih duduk.
 * `key` menandai orang dari catatan kursi, `edited` berarti jamnya sudah diubah kasir.
 */
export interface SplitPerson { name: string, memberId: number | null, spans: [number, number | null][], key?: string | null, edited?: boolean | null }
/** Pembagian yang disimpan di tagihan. `seen` = catatan kursi yang sudah dikenal, supaya yang dihapus kasir tidak muncul lagi. */
export interface SplitState { people: SplitPerson[], owners: Record<number, number>, seen: string[] }
/** Uang yang sudah dibayar duluan atas nama satu orang. */
export interface PaidShare { id: number, name: string, amount: number, at: number }
export interface DueShare { share: number, paid: number, due: number }
export interface SplitItem { amount: number, owner: number | null }

const WIB = 7 * 3600e3
const DAY = 864e5
const MINUTE = 60e3
/** Pembulatan bagian tiap orang. Sisanya masuk ke bagian terbesar, jadi jumlahnya selalu pas. */
const ROUND = 100
/** Scan dalam 10 menit pertama dihitung duduk sejak meja mulai, supaya yang scan duluan tidak menanggung menit awal sendirian. */
const GRACE = 10 * MINUTE

/** Gabungkan catatan kursi per orang. Duduk kurang dari satu menit (salah ketuk) diabaikan. */
export function groupSitters(rows: Sitter[], start: number): SplitPerson[] {
  const people = new Map<string, SplitPerson>()
  for (const r of rows) {
    const joined = parseServerTime(r.joined_at)
    const to = r.left_at ? parseServerTime(r.left_at) : null
    if (to !== null && to - joined < MINUTE) {
      continue
    }
    const from = joined - start <= GRACE ? start : joined
    const key = r.member_id ? `m${r.member_id}` : `t${r.name.trim().toLowerCase()}`
    const p = people.get(key) ?? { name: r.name, memberId: r.member_id, spans: [], key }
    p.spans.push([from, to])
    people.set(key, p)
  }
  return [...people.values()]
}

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v))

/** Waktu duduk yang benar-benar di dalam masa sewa. */
export function spansWithin(p: SplitPerson, start: number, end: number): [number, number][] {
  return p.spans.map(([a, b]): [number, number] => [clamp(a, start, end), clamp(b ?? end, start, end)]).filter(([a, b]) => b > a)
}

export const minutesOf = (p: SplitPerson, start: number, end: number): number =>
  Math.round(spansWithin(p, start, end).reduce((n, [a, b]) => n + b - a, 0) / MINUTE)

/**
 * Bobot sewa meja: tiap potongan waktu dibagi rata hanya di antara yang sedang duduk.
 * Dengan begitu bagian orang yang sudah pulang tidak berubah karena yang lain lanjut main.
 */
export function seatWeights(people: SplitPerson[], start: number, end: number): number[] {
  const spans = people.map(p => spansWithin(p, start, end))
  const cuts = [...new Set(spans.flat(2))].sort((a, b) => a - b)
  const out = people.map(() => 0)
  for (let i = 1; i < cuts.length; i++) {
    const a = cuts[i - 1]!
    const b = cuts[i]!
    const here = spans.flatMap((s, k) => (s.some(([x, y]) => x <= a && y >= b) ? [k] : []))
    for (const k of here) {
      out[k]! += (b - a) / here.length
    }
  }
  return out
}

export interface SplitBill { start: number, end: number, total: number, table: number, items: SplitItem[] }

/** Bagian kotor: sewa meja menurut waktu duduk, pesanan ke pemiliknya atau dibagi rata. */
function rawShares(people: SplitPerson[], bill: SplitBill): number[] {
  const n = people.length
  const weights = seatWeights(people, bill.start, bill.end)
  const sum = weights.reduce((a, b) => a + b, 0)
  const raw = weights.map(w => (sum ? bill.table * w / sum : bill.table / n))
  for (const i of bill.items) {
    if (i.owner !== null && i.owner < n) {
      raw[i.owner]! += i.amount
    }
    else {
      raw.forEach((_, k) => {
        raw[k]! += i.amount / n
      })
    }
  }
  return raw
}

/** Bagi sejumlah uang menurut perbandingan. Pas sampai rupiah terakhir. */
function allocate(total: number, raw: number[]): number[] {
  if (!raw.length) {
    return []
  }
  const gross = raw.reduce((a, b) => a + b, 0)
  const out = raw.map(v => (gross ? Math.floor(total * v / gross / ROUND + 1e-9) * ROUND : 0))
  const top = raw.indexOf(Math.max(...raw))
  out[top]! += total - out.reduce((a, b) => a + b, 0)
  return out
}

/** Bagian tiap orang. Potongan dan pajak mengikuti perbandingan bagian masing-masing. */
export const splitBill = (people: SplitPerson[], bill: SplitBill): number[] =>
  (people.length ? allocate(bill.total, rawShares(people, bill)) : [])

const same = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase()
export const paidBy = (p: SplitPerson, paid: PaidShare[]): PaidShare[] => paid.filter(x => same(x.name, p.name))
/** Jam pulang, atau null kalau masih duduk. */
export const leftAt = (p: SplitPerson): number | null => (p.spans.some(s => s[1] === null) ? null : Math.max(...p.spans.map(s => s[1]!)))

/**
 * Bagian, yang sudah dibayar, dan yang masih harus dibayar tiap orang.
 * Orang yang sudah membayar lalu pulang tidak ditagih lagi; sisanya ditanggung yang lain.
 * Yang membayar tapi lanjut main hanya menambah kekurangannya. Jumlah sisa selalu sama dengan sisa tagihan.
 */
export function dueShares(people: SplitPerson[], bill: SplitBill, payments: PaidShare[]): DueShare[] {
  if (!people.length) {
    return []
  }
  const raw = rawShares(people, bill)
  const mine = people.map(p => paidBy(p, payments))
  const paid = mine.map(l => l.reduce((a, x) => a + x.amount, 0))
  const done = people.map((p, k) => mine[k]!.length > 0 && (leftAt(p) ?? bill.end) <= Math.max(...mine[k]!.map(x => x.at)) + MINUTE)
  const all = payments.reduce((a, x) => a + x.amount, 0)

  for (;;) {
    const rest = people.map((_, k) => k).filter(k => !done[k])
    if (!rest.length) {
      break
    }
    const settled = paid.reduce((a, v, k) => a + (done[k] ? v : 0), 0)
    const shares = allocate(Math.max(0, bill.total - settled), rest.map(k => raw[k]!))
    const over = rest.filter((k, i) => paid[k]! > shares[i]!)
    if (!over.length) {
      const share = new Map(rest.map((k, i) => [k, shares[i]!]))
      return people.map((_, k) => ({ share: share.get(k) ?? paid[k]!, paid: paid[k]!, due: share.has(k) ? share.get(k)! - paid[k]! : 0 }))
    }
    over.forEach((k) => {
      done[k] = true
    })
  }
  // Semua sudah bayar: tagihan yang bertambah setelah itu dibagi lagi.
  const extra = allocate(Math.max(0, bill.total - all), raw)
  return people.map((_, k) => ({ share: paid[k]! + extra[k]!, paid: paid[k]!, due: extra[k]! }))
}

/** Uang dikembalikan: kalau jam pulangnya terisi karena pembayaran itu, orangnya dihitung masih duduk lagi. */
export const undoLeave = (state: SplitState, payment: PaidShare): SplitState => ({
  ...state,
  people: state.people.map(p => (same(p.name, payment.name) && Math.abs((leftAt(p) ?? 0) - payment.at) < MINUTE
    ? { ...p, spans: p.spans.map(([a, b]) => [a, b === leftAt(p) ? null : b] as [number, number | null]) }
    : p)),
})

const MAX = 10

/** Gabungkan pembagian yang disimpan kasir dengan catatan kursi terbaru dan orang yang sudah bayar. */
export function currentPeople(state: SplitState | null, sitters: Sitter[], start: number, paid: PaidShare[], first: { name: string, memberId: number | null }): SplitPerson[] {
  const fresh = groupSitters(sitters, start)
  let people: SplitPerson[]
  if (state) {
    people = state.people.map((p) => {
      const now = p.key && !p.edited ? fresh.find(f => f.key === p.key) : undefined
      return { ...p, name: p.name ?? '', spans: (now ?? p).spans.map(s => [...s] as [number, number | null]) }
    })
    people.push(...fresh.filter(f => !state.seen.includes(f.key!)))
  }
  else if (fresh.length) {
    people = fresh
  }
  else {
    // Tidak ada yang scan: mulai dari empat orang yang duduk penuh, kasir tinggal mengubah.
    people = [0, 1, 2, 3].map(i => ({ name: i === 0 && first.name ? first.name : `Pemain ${i + 1}`, memberId: i === 0 ? first.memberId : null, spans: [[start, null]] }))
  }
  for (const x of paid) {
    if (!people.some(p => same(p.name, x.name))) {
      people.push({ name: x.name, memberId: null, spans: [[start, Math.max(start, x.at)]], edited: true })
    }
  }
  return people.slice(0, MAX)
}

/** Jam WIB (JJ:MM) untuk kotak isian jam. */
export const toClock = (ms: number): string => new Date(ms + WIB).toISOString().slice(11, 16)

/** Baca jam WIB sebagai saat pertama sejak meja mulai, jadi lewat tengah malam tetap benar. */
export function fromClock(v: string, start: number): number {
  const [h, m] = v.split(':').map(Number) as [number, number]
  const first = Math.floor(start / MINUTE) * MINUTE
  const at = Math.floor((first + WIB) / DAY) * DAY - WIB + (h * 60 + m) * MINUTE
  return Math.max(start, at < first ? at + DAY : at)
}
