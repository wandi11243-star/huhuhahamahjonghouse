// Tarif sewa meja: jenis meja, hari kerja/akhir pekan/libur, happy hour, paket, pembulatan.
// Fungsi charge() murni. snapshot() membaca database saat meja dibuka.
import { WIB, businessDay, addDays } from './lib.js'
import { all, one, settings } from './core.js'

const DAY_NAMES = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']
export const KIND_LABEL = { weekday: 'Hari kerja', weekend: 'Akhir pekan', holiday: 'Hari libur' }

export function dayKind(ms, p) {
  const day = businessDay(ms, p.cutoff)
  if (p.holidays.includes(day)) return 'holiday'
  const dow = new Date(Date.parse(day + 'T00:00:00Z')).getUTCDay()
  return dow === 0 || dow === 6 ? 'weekend' : 'weekday'
}
function rateAt(ms, p) {
  const kind = dayKind(ms, p)
  const base = { rate: p.rates[kind], label: `${p.type_name} · ${KIND_LABEL[kind]}`, hh: false, kind }
  if (kind === 'holiday') return base
  const d = new Date(ms + WIB)
  const minute = d.getUTCHours() * 60 + d.getUTCMinutes()
  for (const h of p.happy) {
    if (h.days.includes(d.getUTCDay()) && minute >= h.start_min && minute < h.end_min && h.rate) {
      return { rate: h.rate, label: h.name, hh: true, kind }
    }
  }
  return base
}

// Menit yang ditagih untuk durasi tertentu: per blok, dengan toleransi dan minimal.
export function billedMinutes(elapsed, p, withMin = true) {
  const block = Math.max(1, p.block)
  let units = Math.floor(elapsed / block)
  if (elapsed - units * block > p.grace) units++
  return Math.max(withMin ? p.min_rent : 0, units * block)
}

// Harga waktu meja dari menit ke-a sampai ke-b sejak mulai, dikelompokkan per tarif.
function priceSpan(start, fromMin, toMin, p) {
  const lines = []
  let amount = 0
  for (let m = fromMin; m < toMin; m++) {
    const r = rateAt(start + m * 60000, p)
    const last = lines[lines.length - 1]
    if (last && last.label === r.label && last.rate === r.rate) last.minutes++
    else lines.push({ label: r.label, rate: r.rate, minutes: 1, hh: r.hh })
  }
  for (const l of lines) { l.amount = Math.round((l.rate * l.minutes) / 60); amount += l.amount }
  return { lines, amount }
}

// session: { mode, planned_min, started_at, pricing }. Hasil: total, rincian, sisa waktu.
export function charge(session, endMs) {
  const p = typeof session.pricing === 'string' ? JSON.parse(session.pricing || '{}') : session.pricing
  if (!p || !p.rates) return { minutes: 0, amount: 0, lines: [], hh_amount: 0 }
  const start = session.started_at
  const elapsed = Math.max(0, (endMs - start) / 60000)
  const out = { mode: session.mode, elapsed: Math.floor(elapsed), lines: [], amount: 0 }
  if (session.mode === 'terbuka') {
    const billed = billedMinutes(elapsed, p)
    const s = priceSpan(start, 0, billed, p)
    Object.assign(out, { minutes: billed, lines: s.lines, amount: s.amount })
  } else {
    const planned = session.planned_min
    const pkg = session.mode === 'paket' ? p.package : null
    let lines = [], amount = 0
    if (pkg) {
      const kind = dayKind(start, p)
      const price = pkg.prices[kind]
      lines.push({ label: `${pkg.name} · ${KIND_LABEL[kind]}`, minutes: pkg.minutes, rate: null, amount: price, package: true })
      amount += price
    }
    const paidFrom = pkg ? pkg.minutes : 0
    if (planned > paidFrom) {
      const s = priceSpan(start, paidFrom, planned, p)
      lines.push(...s.lines); amount += s.amount
    }
    const over = elapsed - planned
    if (over > p.grace) {
      const extra = billedMinutes(over, p, false)
      const s = priceSpan(start, planned, planned + extra, p)
      for (const l of s.lines) l.label += ' (lewat waktu)'
      lines.push(...s.lines); amount += s.amount
    }
    Object.assign(out, {
      minutes: Math.max(planned, Math.ceil(elapsed)), lines, amount,
      ends_at: start + planned * 60000, remaining_min: Math.round(planned - elapsed),
    })
  }
  out.hh_amount = out.lines.filter((l) => l.hh).reduce((a, l) => a + l.amount, 0)
  return out
}

// Salinan tarif saat meja dibuka.
export async function snapshot(c, tableId, packageId) {
  const s = await settings(c)
  const t = await one(c, `SELECT t.*, ty.name AS type_name, ty.rate_weekday, ty.rate_weekend, ty.rate_holiday
    FROM tables_ t JOIN table_types ty ON ty.id=t.type_id WHERE t.id=?`, tableId)
  const today = businessDay(Date.now(), s.day_cutoff)
  const holidays = (await all(c, 'SELECT day FROM holidays WHERE day>=? AND day<=?', addDays(today, -1), addDays(today, 2))).map((h) => h.day)
  const happy = (await all(c, 'SELECT * FROM happy_hours WHERE active=1')).map((h) => {
    const rates = JSON.parse(h.rates || '{}')
    return { name: h.name, days: JSON.parse(h.days || '[]'), start_min: h.start_min, end_min: h.end_min, rate: rates[t.type_id] ? +rates[t.type_id] : 0 }
  }).filter((h) => h.rate)
  let pkg = null
  if (packageId) {
    const row = await one(c, 'SELECT * FROM packages WHERE id=? AND active=1', packageId)
    if (row) {
      const types = JSON.parse(row.type_ids || '[]')
      if (types.length && !types.includes(t.type_id)) return { error: `${row.name} tidak berlaku untuk meja ${t.type_name}.` }
      pkg = { id: row.id, name: row.name, minutes: row.minutes, prices: { weekday: row.price_weekday, weekend: row.price_weekend, holiday: row.price_holiday } }
    }
  }
  return {
    type_id: t.type_id, type_name: t.type_name,
    rates: { weekday: t.rate_weekday, weekend: t.rate_weekend, holiday: t.rate_holiday },
    happy, holidays, cutoff: s.day_cutoff, block: s.bill_block, min_rent: s.min_rent_min, grace: s.grace_min, package: pkg,
  }
}
export const dayNames = DAY_NAMES
