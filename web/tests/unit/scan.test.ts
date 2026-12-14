import { describe, expect, it } from 'vitest'
import { tableCode } from '~/utils/scan'

describe('tableCode', () => {
  it('membaca QR meja dari alamat mana pun', () => {
    expect(tableCode('https://contoh.com/m/m1-k7q2')).toBe('m1-k7q2')
    expect(tableCode('http://localhost:8001/m/M1-K7Q2/ ')).toBe('m1-k7q2')
  })

  it('menolak QR lain', () => {
    for (const t of ['', 'halo', 'm1-k7q2', 'https://contoh.com/', 'https://contoh.com/m/', 'https://contoh.com/m/a/pesan', 'https://contoh.com/k/abc', 'javascript:alert(1)']) {
      expect(tableCode(t), t).toBeNull()
    }
  })
})
