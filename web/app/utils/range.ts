/** Geser kunci tanggal (YYYY-MM-DD) sejumlah hari. */
export const addDay = (key: string, n: number): string => new Date(Date.parse(`${key}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10)

/** Rentang siap pakai untuk laporan dan pembukuan: [kunci, label, dari, sampai]. */
export function rangePresets(today: string): [string, string, string, string][] {
  const m = today.slice(0, 7)
  const firstPrev = `${addDay(`${m}-01`, -1).slice(0, 7)}-01`
  return [
    ['hari', 'Hari ini', today, today],
    ['kemarin', 'Kemarin', addDay(today, -1), addDay(today, -1)],
    ['7', '7 hari', addDay(today, -6), today],
    ['bulan', 'Bulan ini', `${m}-01`, today],
    ['lalu', 'Bulan lalu', firstPrev, addDay(`${m}-01`, -1)],
    ['30', '30 hari', addDay(today, -29), today],
  ]
}

/** Unduh baris sebagai CSV (dengan BOM supaya Excel membaca UTF-8). */
export function downloadCsv(name: string, rows: (string | number | null | undefined)[][]): void {
  const csv = rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([String.fromCharCode(0xFEFF) + csv], { type: 'text/csv' }))
  a.download = name
  a.click()
}
