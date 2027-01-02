/** Satu akun dan saldonya di laporan keuangan. */
export interface Line { code: string, name: string, balance: number }
export interface Account { code: string, name: string, type: string, active: boolean, system?: boolean, balance?: number }

/** Asal catatan keuangan, ditulis dengan bahasa sehari-hari. */
export const REF: Record<string, string> = {
  tagihan: 'Penjualan', bayar_duluan: 'Bayar duluan', batal_tagihan: 'Batal tagihan', topup: 'Isi deposit', refund: 'Pengembalian deposit',
  pembelian: 'Belanja bahan', batal_beli: 'Batal belanja', stok: 'Koreksi stok', setor_tetangga: 'Setor tetangga', selisih_kas: 'Selisih kas',
  biaya: 'Biaya', modal: 'Setor modal', prive: 'Ambil uang pemilik', pindah: 'Pindah kas dan bank', pendapatan: 'Pendapatan lain', manual: 'Jurnal manual',
}

/** "14 Desember 2026" atau "1 Desember 2026 sampai 14 Desember 2026". */
export function periodText(from: string, to: string): string {
  const day = (d: string): string => new Date(`${d}T00:00:00Z`).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
  return from === to ? day(from) : `${day(from)} sampai ${day(to)}`
}

/** Angka depan kode akun menurut jenisnya. Yang pertama dipakai untuk saran kode. */
export const CODE_PREFIX: Record<string, string[]> = { aset: ['1'], kewajiban: ['2'], modal: ['3'], pendapatan: ['4'], beban: ['6', '5'] }

/** Kode akun pertama yang belum dipakai untuk satu jenis: ratusan dulu (1-300), lalu puluhan (6-110). */
export function suggestCode(type: string, used: string[]): string {
  const prefix = CODE_PREFIX[type]?.[0] ?? '6'
  for (const step of [100, 10, 1]) {
    for (let n = 100; n <= 999; n += step) {
      if (!used.includes(`${prefix}-${n}`)) {
        return `${prefix}-${n}`
      }
    }
  }
  return `${prefix}-`
}

/** Yang salah dari kode akun baru dan cara membetulkannya, atau kosong kalau sudah benar. */
export function codeProblem(code: string, type: string, typeName: string, used: string[]): string {
  const example = suggestCode(type, used)
  if (!/^\d-\d{3}$/.test(code)) {
    return `Kode harus 1 angka, tanda strip, lalu 3 angka. Contoh: ${example}.`
  }
  const prefix = CODE_PREFIX[type] ?? []
  if (!prefix.includes(code[0]!)) {
    return `Kode untuk jenis ${typeName} diawali angka ${[...prefix].sort().join(' atau ')}. Contoh: ${example}.`
  }
  return used.includes(code) ? `Kode ${code} sudah dipakai. Coba ${example}.` : ''
}
