import type { StaffRole } from '~/types/api'

/** Tingkat akses satu menu: 0 tidak bisa, 1 lihat saja, 2 kelola. */
export type Level = 0 | 1 | 2
export type Perms = Record<string, number>

/** Menu yang izinnya bisa diatur per peran. Kuncinya sama dengan App\Auth\Access::AREAS di API. */
export const AREAS: [string, string, string][] = [
  ['meja', 'Meja & kasir', 'Buka meja, tagihan, bayar'],
  ['pesanan', 'Pesanan & dapur', 'Pesanan masuk dan layar dapur'],
  ['reservasi', 'Reservasi & antrian', 'Jadwal meja dan daftar tunggu'],
  ['game', 'Game & acara', 'Skor meja dan turnamen'],
  ['peringkat', 'Peringkat', 'Reset dan koreksi peringkat'],
  ['aturan', 'Aturan main', 'Lihat panduan, kelola: ubah aturan'],
  ['member', 'Member', 'Data member, deposit, NFC'],
  ['loyalty', 'Poin, hadiah & voucher', 'Hadiah dan tingkat member'],
  ['tutup', 'Tutup kasir', 'Hitung kas akhir hari'],
  ['laporan', 'Laporan & keuangan', 'Penjualan, kas, pembukuan'],
  ['cek', 'Perlu dicek', 'Diskon besar, pembatalan, selisih'],
  ['harga', 'Harga, menu & tetangga', 'Tarif meja, menu, stok'],
  ['pengaturan', 'Pengaturan', 'Profil, meja, struk, QRIS'],
]

export const LEVEL_LABEL = ['Tidak bisa', 'Lihat saja', 'Kelola'] as const

const all = (n: number): Perms => Object.fromEntries(AREAS.map(([k]) => [k, n]))

/** Menu uang tidak bisa diberikan ke peran tanpa uang; server menolaknya. Sama dengan Access::MONEY_AREAS di API. */
export const MONEY_AREAS = ['tutup', 'laporan']

/** Izin peran bawaan selama pemilik belum mengubahnya. Batas uang tetap dari dasar peran. */
export const DEFAULT_PERMS: Record<StaffRole, Perms> = {
  owner: all(2),
  kasir: { ...all(0), meja: 2, pesanan: 2, reservasi: 2, game: 2, member: 2, tutup: 2, laporan: 2, aturan: 1 },
  floor: { ...all(0), meja: 2, pesanan: 2, reservasi: 2, game: 2, member: 2, aturan: 1 },
}

/**
 * Menu yang bawaannya hanya terbuka sebagian: bagian khusus pemilik baru terbuka kalau izinnya diberikan.
 * Isinya: apa yang ditambah di luar bawaan.
 */
export const PARTIAL_AREAS: Record<string, string> = {
  game: 'Kelola penuh: juga membuat dan mengatur acara',
  member: 'Kelola penuh: juga blokir, refund deposit, dan koreksi poin',
  laporan: 'Lihat saja dan Kelola penuh membuka semua laporan, termasuk untung rugi',
}

/** Pilihan izin satu menu untuk peran bawaan. null: ikut bawaan. Kosong: menu ini tidak bisa diberikan. */
export function builtinChoices(role: 'kasir' | 'floor', area: string): [number | null, string][] {
  if (role === 'floor' && MONEY_AREAS.includes(area)) {
    return []
  }
  const base = DEFAULT_PERMS[role][area] ?? 0
  if (PARTIAL_AREAS[area] && base) {
    return [[0, 'Tidak bisa'], [1, 'Lihat saja'], [null, 'Bawaan'], [2, 'Kelola penuh']]
  }
  return LEVEL_LABEL.map((label, lv) => [lv === base ? null : lv, label])
}

/** Tingkat akses staf ke satu menu. Peran buatan mengisi semua menu; peran bawaan hanya menu yang diubah pemilik. */
export function levelOf(role: StaffRole, perms: Perms | null | undefined, area: string): number {
  if (role === 'owner') {
    return 2
  }
  return perms?.[area] ?? DEFAULT_PERMS[role][area] ?? 0
}

/** Menu untuk halaman kasir, dipakai untuk menahan halaman yang tidak boleh dibuka dan menandai mode lihat saja. */
export const PAGE_AREA: [string, string][] = [
  ['/pos/meja', 'meja'], ['/pos/tagihan', 'meja'], ['/pos/pesanan', 'pesanan'], ['/pos/reservasi', 'reservasi'],
  ['/pos/game', 'game'], ['/pos/acara', 'game'], ['/pos/peringkat', 'peringkat'], ['/pos/aturan', 'aturan'],
  ['/pos/member', 'member'], ['/pos/loyalty', 'loyalty'], ['/pos/tutup', 'tutup'], ['/pos/laporan', 'laporan'],
  ['/pos/pembukuan', 'laporan'], ['/pos/cek', 'cek'], ['/pos/harga', 'harga'], ['/pos/menu', 'harga'],
  ['/pos/tetangga', 'harga'], ['/pos/pengaturan', 'pengaturan'],
]

export function areaOf(path: string): string | null {
  const here = path.replace(/\/$/, '')
  return PAGE_AREA.find(([p]) => here === p || here.startsWith(`${p}/`))?.[1] ?? null
}
