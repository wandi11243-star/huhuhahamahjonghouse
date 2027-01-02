import { jam, rupiah } from '~/utils/format'

/** Pesanan ke tetangga: pesan WhatsApp dan nama keadaannya. */
export type VendorState = 'belum' | 'dikirim' | 'diproses' | 'diantar' | 'dihapus'

export const VENDOR_STATE: Record<VendorState, string> = { belum: 'Belum dikirim', dikirim: 'Sudah dikirim', diproses: 'Diproses', diantar: 'Diantar', dihapus: 'Dihapus' }
export const VENDOR_TONE: Record<VendorState, 'red' | 'blue' | 'felt' | 'green' | 'soft'> = { belum: 'red', dikirim: 'blue', diproses: 'felt', diantar: 'green', dihapus: 'soft' }
export const REMOVE_REASONS = ['Habis', 'Tetangga tutup', 'Salah pesan', 'Tamu batal']
export const ORDER_TYPE: Record<string, string> = { sini: 'Makan di sini', bawa: 'Bawa pulang' }

/** Nomor WA untuk wa.me: 0812… dan 812… menjadi 62812…. Kosong kalau nomornya belum benar. */
export function waNumber(phone: string | null | undefined): string {
  const d = (phone ?? '').replace(/\D/g, '')
  const n = d.startsWith('0') ? `62${d.slice(1)}` : d.startsWith('8') ? `62${d}` : d
  return n.length >= 10 ? n : ''
}

export const waLink = (phone: string | null | undefined, text: string): string => `https://wa.me/${waNumber(phone)}?text=${encodeURIComponent(text)}`

/** "#12 Andi" untuk pesanan tanpa meja, atau nama mejanya. */
export const orderPlace = (o: { order_no?: number | null, place: string | null }): string => [o.order_no ? `#${o.order_no}` : '', o.place ?? ''].filter(Boolean).join(' ') || 'Pesanan'

export function orderMessage(o: { venue: string, place: string, type?: string | null, at: number | string, items: { qty: number, name: string, options: string | null, note: string | null }[] }): string {
  return [
    `*Pesanan ${o.venue}*`,
    `Untuk: ${o.place}${o.type && ORDER_TYPE[o.type] ? ` (${ORDER_TYPE[o.type]!.toLowerCase()})` : ''}`,
    `Jam: ${jam(o.at)}`,
    '',
    ...o.items.flatMap(i => [`${i.qty}x ${i.name}${i.options ? ` (${i.options})` : ''}`, ...(i.note ? [`   Catatan: ${i.note}`] : [])]),
    '',
    'Mohon dibalas kalau ada yang habis. Terima kasih.',
  ].join('\n')
}

export interface VendorRecap {
  id: number
  name: string
  phone: string | null
  commission_pct: number
  counts: Record<VendorState, number>
  items: { name: string, options: string | null, price: number, qty: number, total: number }[]
  gross: number
  commission: number
  payable: number
  unpaid: number
}

/** Hari usaha "2027-01-02" menjadi "Sabtu, 2 Januari 2027". */
export const dayText = (day: string): string => new Date(`${day}T00:00:00Z`).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

export function recapMessage(venue: string, day: string, p: VendorRecap): string {
  return [
    `*Rekap ${p.name}*`,
    `${venue}, ${dayText(day)}`,
    '',
    ...p.items.map(i => `${i.qty}x ${i.name}${i.options ? ` (${i.options})` : ''} = ${rupiah(i.total)}`),
    '',
    `Total penjualan: ${rupiah(p.gross)}`,
    `Komisi ${p.commission_pct}%: -${rupiah(p.commission)}`,
    `*Bagian ${p.name}: ${rupiah(p.payable)}*`,
    ...(p.counts.dihapus ? ['', `${p.counts.dihapus} pesanan dibatalkan, tidak dihitung.`] : []),
  ].join('\n')
}
