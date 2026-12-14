/** Jadwal meja: letak reservasi, meja yang sedang main, dan perkiraan antrian di garis waktu satu hari usaha. Waktu dalam milidetik. */

export const HOUR = 3600e3
/** Lama main yang diandaikan untuk tamu antrian, hanya untuk perkiraan. */
export const QUEUE_HOURS = 2

export interface Slot {
  key: string
  kind: 'reservasi' | 'datang' | 'main' | 'antrian'
  table: number | null
  start: number
  end: number
  title: string
  sub: string
}

export interface PlacedSlot extends Slot { lane: number }

/** Satu hari usaha: dari jam pergantian hari (bawaan 04.00 WIB) sampai jam yang sama besoknya. */
export function dayWindow(day: string, cutoff: number): { from: number, to: number } {
  const from = Date.parse(`${day}T00:00:00+07:00`) + cutoff * HOUR
  return { from, to: from + 24 * HOUR }
}

/** Hari usaha dari satu saat, dalam WIB. */
export const businessDay = (at: number, cutoff: number): string => new Date(at + (7 - cutoff) * HOUR).toISOString().slice(0, 10)

/** Yang waktunya bertabrakan ditaruh di baris berbeda supaya tidak saling menutupi. */
export function placeSlots(slots: Slot[]): { slots: PlacedSlot[], lanes: number } {
  const ends: number[] = []
  const out = [...slots].sort((a, b) => a.start - b.start || a.end - b.end).map((s) => {
    const open = ends.findIndex(e => e <= s.start)
    const lane = open < 0 ? ends.length : open
    ends[lane] = s.end
    return { ...s, lane }
  })
  return { slots: out, lanes: Math.max(1, ends.length) }
}

/** Waktu yang diklik di garis waktu, dibulatkan ke bawah per 30 menit. */
export function snapTime(from: number, hours: number): number {
  return from + Math.floor(Math.min(Math.max(hours, 0), 23.5) * 2) * HOUR / 2
}

export interface QueueGuest { id: number, name: string, pax: number, type_id: number | null }
/** `busyUntil`: null = jalan tanpa batas waktu, jadi tidak bisa diperkirakan. 0 = kosong. */
export interface QueueTable { id: number, type_id: number | null, busyUntil: number | null }
export interface QueueGuess { guest: QueueGuest, table: number, start: number, end: number }

/**
 * Perkiraan meja dan jam untuk tiap tamu antrian, menurut urutan. Meja yang sebentar lagi dipakai reservasi dilewati.
 * Tamu yang tidak bisa diperkirakan tidak ikut di hasil.
 */
export function queueForecast(guests: QueueGuest[], tables: QueueTable[], booked: { table: number | null, start: number, end: number }[], now: number): QueueGuess[] {
  const length = QUEUE_HOURS * HOUR
  const ready = new Map<number, number>()
  for (const t of tables) {
    if (t.busyUntil !== null) {
      ready.set(t.id, Math.max(now, t.busyUntil))
    }
  }
  const out: QueueGuess[] = []
  for (const guest of guests) {
    let best: { table: number, start: number } | undefined
    for (const t of tables) {
      let start = ready.get(t.id)
      if (start === undefined || (guest.type_id !== null && t.type_id !== guest.type_id)) {
        continue
      }
      for (const b of booked.filter(x => x.table === t.id).sort((a, c) => a.start - c.start)) {
        if (b.start < start + length && b.end > start) {
          start = b.end
        }
      }
      if (!best || start < best.start) {
        best = { table: t.id, start }
      }
    }
    if (best) {
      ready.set(best.table, best.start + length)
      out.push({ guest, ...best, end: best.start + length })
    }
  }
  return out
}
