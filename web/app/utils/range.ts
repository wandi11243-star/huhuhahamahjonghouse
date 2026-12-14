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

/** Satu bulan (YYYY-MM) sebagai rentang. Bulan berjalan berhenti di hari ini. */
export function monthRange(month: string, today: string): [string, string] {
  const [y, m] = month.split('-').map(Number) as [number, number]
  const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)
  return [`${month}-01`, last > today ? today : last]
}

/** Bulan yang bisa dipilih, dikelompokkan per tahun, dari yang terbaru. */
export function monthOptions(today: string, count = 36): { year: number, months: { value: string, label: string }[] }[] {
  const [y, m] = today.split('-').map(Number) as [number, number]
  const years: { year: number, months: { value: string, label: string }[] }[] = []
  for (let i = 0; i < count; i++) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1))
    const year = d.getUTCFullYear()
    if (years.at(-1)?.year !== year) {
      years.push({ year, months: [] })
    }
    years.at(-1)!.months.push({ value: d.toISOString().slice(0, 7), label: d.toLocaleDateString('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' }) })
  }
  return years
}

/** Unduh baris sebagai CSV (dengan BOM supaya Excel membaca UTF-8). */
export function downloadCsv(name: string, rows: (string | number | null | undefined)[][]): void {
  const csv = rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([String.fromCharCode(0xFEFF) + csv], { type: 'text/csv' }))
  a.download = name
  a.click()
}
