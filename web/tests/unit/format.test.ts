import { describe, expect, it } from 'vitest'
import { durasi, fmtPoin, parseServerTime, rupiah, seasonLabel, todayKey } from '~/utils/format'

describe('format', () => {
  it('menulis rupiah dengan titik ribuan dan tanda minus', () => {
    expect(rupiah(1500000)).toBe('Rp1.500.000')
    expect(rupiah(-25000)).toBe('-Rp25.000')
    expect(rupiah(null)).toBe('Rp0')
  })

  it('menulis poin dengan tanda plus untuk yang positif', () => {
    expect(fmtPoin(30)).toBe('+30')
    expect(fmtPoin(-5)).toBe('-5')
    expect(fmtPoin(0)).toBe('0')
  })

  it('membaca waktu server sebagai UTC bila tanpa zona', () => {
    expect(parseServerTime('2026-12-06 10:30:00.123')).toBe(Date.parse('2026-12-06T10:30:00.123Z'))
    expect(parseServerTime('2026-12-06T10:30:00+07:00')).toBe(Date.parse('2026-12-06T03:30:00Z'))
    expect(parseServerTime('2026-12-06')).toBe(Date.parse('2026-12-06T00:00:00Z'))
    expect(Number.isNaN(parseServerTime(null))).toBe(true)
  })

  it('menulis durasi dan kunci hari WIB', () => {
    expect(durasi(95)).toBe('1j 35m')
    expect(durasi(7)).toBe('7m')
    expect(todayKey(Date.parse('2026-12-06T18:00:00Z'))).toBe('2026-12-07')
  })

  it('menulis label musim', () => {
    expect(seasonLabel('2026-Q4')).toBe('Okt-Des 2026')
  })
})
