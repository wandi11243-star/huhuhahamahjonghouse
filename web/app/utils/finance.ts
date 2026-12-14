/** Satu akun dan saldonya di laporan keuangan. */
export interface Line { code: string, name: string, balance: number }
export interface Account { code: string, name: string, type: string, active: boolean, system?: boolean, balance?: number }

/** Asal catatan keuangan, ditulis dengan bahasa sehari-hari. */
export const REF: Record<string, string> = {
  tagihan: 'Penjualan', bayar_duluan: 'Bayar duluan', batal_tagihan: 'Batal tagihan', topup: 'Isi deposit', refund: 'Pengembalian deposit',
  pembelian: 'Belanja bahan', stok: 'Koreksi stok', setor_tetangga: 'Setor tetangga', selisih_kas: 'Selisih kas',
  biaya: 'Biaya', modal: 'Setor modal', prive: 'Ambil uang pemilik', pindah: 'Pindah kas dan bank', pendapatan: 'Pendapatan lain', manual: 'Jurnal manual',
}

/** "14 Desember 2026" atau "1 Desember 2026 sampai 14 Desember 2026". */
export function periodText(from: string, to: string): string {
  const day = (d: string): string => new Date(`${d}T00:00:00Z`).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
  return from === to ? day(from) : `${day(from)} sampai ${day(to)}`
}
