/** Format tampilan: rupiah, poin, waktu WIB, durasi, kunci hari dan musim. */

export const ZONE = 'Asia/Jakarta'

export function rupiah(n: number | null | undefined): string {
  const v = Math.round(n ?? 0)
  return `${v < 0 ? '-' : ''}Rp${Math.abs(v).toLocaleString('id-ID')}`
}

export function fmtPoin(n: number | null | undefined): string {
  const v = n ?? 0
  return `${v > 0 ? '+' : ''}${v.toLocaleString('id-ID')}`
}

/**
 * Waktu dari server: "2026-12-06 10:30:00.123" (UTC tanpa zona) atau ISO 8601. Hasilnya milidetik sejak epoch.
 */
export function parseServerTime(value: string | number | null | undefined): number {
  if (value === null || value === undefined || value === '') {
    return Number.NaN
  }
  if (typeof value === 'number') {
    return value
  }
  const hasZone = /(?:Z|[+-]\d{2}:?\d{2})$/.test(value)
  return Date.parse(hasZone ? value : `${value.replace(' ', 'T')}${value.includes('T') || value.includes(' ') ? 'Z' : 'T00:00:00Z'}`)
}

export function jam(value: string | number | null | undefined): string {
  const ms = parseServerTime(value)
  return Number.isNaN(ms) ? '-' : new Date(ms).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: ZONE })
}

export function tanggal(value: string | number | null | undefined): string {
  const ms = parseServerTime(value)
  return Number.isNaN(ms) ? '-' : new Date(ms).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', timeZone: ZONE })
}

export function durasi(minutes: number): string {
  const m = Math.max(0, Math.round(minutes))
  return m >= 60 ? `${Math.floor(m / 60)}j ${String(m % 60).padStart(2, '0')}m` : `${m}m`
}

/** Hari kalender WIB (Y-m-d). Hari usaha dengan cutoff dihitung server. */
export function todayKey(now: number = Date.now()): string {
  return new Date(now + 7 * 3600e3).toISOString().slice(0, 10)
}

export function seasonLabel(key: string): string {
  const [y, q] = key.split('-Q')
  const names = ['Jan-Mar', 'Apr-Jun', 'Jul-Sep', 'Okt-Des']
  return `${names[Number(q) - 1] ?? key} ${y}`
}
