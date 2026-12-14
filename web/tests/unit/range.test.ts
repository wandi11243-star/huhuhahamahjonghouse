import { describe, expect, it } from 'vitest'
import { monthOptions, monthRange } from '~/utils/range'

describe('monthRange', () => {
  it('memberi tanggal awal sampai akhir bulan', () => {
    expect(monthRange('2026-11', '2026-12-14')).toEqual(['2026-11-01', '2026-11-30'])
    expect(monthRange('2028-02', '2028-06-01')).toEqual(['2028-02-01', '2028-02-29'])
  })

  it('berhenti di hari ini untuk bulan berjalan', () => {
    expect(monthRange('2026-12', '2026-12-14')).toEqual(['2026-12-01', '2026-12-14'])
  })
})

describe('monthOptions', () => {
  it('mulai dari bulan ini dan dikelompokkan per tahun', () => {
    const years = monthOptions('2026-02-10', 5)
    expect(years.map(y => [y.year, y.months.map(m => m.value)])).toEqual([
      [2026, ['2026-02', '2026-01']],
      [2025, ['2025-12', '2025-11', '2025-10']],
    ])
    expect(years[0]!.months[0]!.label).toBe('Februari 2026')
  })
})
