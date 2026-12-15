import { describe, expect, it } from 'vitest'
import { qrFileName } from '~/utils/qr-card'

describe('qrFileName', () => {
  it('makes a safe png name from the table name', () => {
    expect(qrFileName('Meja 1')).toBe('qr-meja-1.png')
    expect(qrFileName('VIP / Atas')).toBe('qr-vip-atas.png')
    expect(qrFileName('!!!')).toBe('qr-meja.png')
  })
})
