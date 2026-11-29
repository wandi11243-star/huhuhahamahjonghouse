// Fungsi murni: waktu WIB, tarif meja, hash PIN. Tidak menyentuh database.
export const WIB = 7 * 3600e3
export const DAY = 86400e3

export function wibDate(ms) { return new Date(ms + WIB) }
export function dayKey(ms) { return wibDate(ms).toISOString().slice(0, 10) }
export function dayRange(key) {
  const start = Date.parse(key + 'T00:00:00Z') - WIB
  return [start, start + DAY]
}
// Hari usaha: transaksi sebelum jam cutoff (misalnya 04.00) masuk hari sebelumnya.
export function businessDay(ms, cutoff = 0) { return dayKey(ms - cutoff * 3600e3) }
export function businessRange(key, cutoff = 0) {
  const [a, b] = dayRange(key)
  return [a + cutoff * 3600e3, b + cutoff * 3600e3]
}
export function addDays(key, n) { return new Date(Date.parse(key + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10) }
export function weekRange(ms, offset = 0) {
  const d = wibDate(ms)
  const mondayIndex = (d.getUTCDay() + 6) % 7
  const midnight = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - WIB
  const start = midnight - mondayIndex * DAY + offset * 7 * DAY
  return [start, start + 7 * DAY]
}
export function seasonKey(ms) {
  const d = wibDate(ms)
  return `${d.getUTCFullYear()}-Q${Math.floor(d.getUTCMonth() / 3) + 1}`
}
export function seasonRange(key) {
  const m = /^(\d{4})-Q([1-4])$/.exec(key)
  if (!m) return null
  const y = +m[1], q = +m[2]
  return [Date.UTC(y, (q - 1) * 3, 1) - WIB, Date.UTC(y, q * 3, 1) - WIB]
}
export function prevSeason(key) {
  const [start] = seasonRange(key)
  return seasonKey(start - 1000)
}

// Tarif dihitung per blok: durasi dibulatkan ke atas, lalu tiap blok memakai
// tarif jam saat blok itu dimulai. Minimum berlaku untuk seluruh sesi.
export function tableCharge(startMs, endMs, s) {
  const block = Math.max(1, s.block_minutes)
  const elapsed = Math.max(0, (endMs - startMs) / 60000)
  const billed = Math.max(s.min_minutes, Math.ceil(elapsed / block - 1e-9) * block)
  let amount = 0
  for (let m = 0; m < billed; m += block) {
    const t = startMs + m * 60000
    const h = wibDate(t).getUTCHours()
    const rate = h >= s.day_start && h < s.day_end ? s.rate_day : s.rate_night
    amount += (rate * block) / 60
  }
  return { minutes: billed, amount: Math.round(amount) }
}

export function normalizePhone(raw) {
  let p = String(raw || '').replace(/\D/g, '')
  if (p.startsWith('0')) p = '62' + p.slice(1)
  if (p.startsWith('8')) p = '62' + p
  return p
}

export { hashPin, checkPin, newToken, sha256 } from './crypto.js'

// Hadiah tidak boleh bernilai uang atau bisa diuangkan.
const MONEY = /\brp\s*\d|\b(rupiah|uang|tunai|cash|voucher|saldo|transfer|deposit|ribu|juta)\b|\d[\d.,]{3,}/i
export const prizeIsMoney = (t) => MONEY.test(String(t || ''))
export function monthRange(ms, offset = 0) {
  const d = wibDate(ms)
  const start = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + offset, 1) - WIB
  const end = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + offset + 1, 1) - WIB
  return [start, end]
}
