import { describe, expect, it } from 'vitest'
import { clampCrop, cropRect, isPhoto, photoUrl } from '../../app/utils/photo'

describe('foto profil', () => {
  it('membedakan kode foto dari nama ubin', () => {
    expect(isPhoto('f-abcdefgh123456')).toBe(true)
    expect(isPhoto('chun')).toBe(false)
    expect(isPhoto(null)).toBe(false)
    expect(photoUrl('f-abcdefgh123456')).toBe('/api/v1/public/photo/f-abcdefgh123456.jpg')
  })

  it('memotong tengah gambar saat belum digeser', () => {
    expect(cropRect({ zoom: 1, x: 0, y: 0 }, 1000, 500, 250)).toEqual({ x: 250, y: 0, side: 500 })
  })

  it('tidak pernah menggeser keluar dari gambar', () => {
    const c = clampCrop({ zoom: 9, x: 9999, y: -9999 }, 1000, 500, 250)
    const r = cropRect(c, 1000, 500, 250)
    expect(c.zoom).toBe(4)
    expect(r.x).toBeCloseTo(0)
    expect(r.y + r.side).toBeCloseTo(500)
  })
})
