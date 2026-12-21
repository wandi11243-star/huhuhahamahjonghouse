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

/** Izin peran bawaan, sama dengan menu sebelum ada peran buatan. Batas uang tetap dari dasar peran. */
export const DEFAULT_PERMS: Record<StaffRole, Perms> = {
  owner: all(2),
  kasir: { ...all(0), meja: 2, pesanan: 2, reservasi: 2, game: 2, member: 2, tutup: 2, laporan: 2, aturan: 1 },
  floor: { ...all(0), meja: 2, pesanan: 2, reservasi: 2, game: 2, member: 2, aturan: 1 },
}

/** Tingkat akses staf ke satu menu. perms dari peran buatan; kosong berarti peran bawaan. */
export function levelOf(role: StaffRole, perms: Perms | null | undefined, area: string): number {
  if (role === 'owner') {
    return 2
  }
  return (perms ?? DEFAULT_PERMS[role])[area] ?? 0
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
