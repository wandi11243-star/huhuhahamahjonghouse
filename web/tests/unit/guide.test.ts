import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { GUIDE, guideFor, guideOf, searchGuide } from '~/utils/guide'
import { FEATURES } from '~/utils/nav'

const ids = (list: { id: string }[]): string[] => list.map(t => t.id)

describe('panduan', () => {
  it('tiap topik punya id unik, langkah, dan halaman yang benar-benar ada', () => {
    expect(new Set(ids(GUIDE)).size).toBe(GUIDE.length)
    for (const t of GUIDE) {
      expect(t.steps.length).toBeGreaterThan(0)
      const page = t.to?.split('?')[0]
      if (page) {
        expect(existsSync(`app/pages${page === '/pos' ? '/pos/index' : page}.vue`) || existsSync(`app/pages${page}/index.vue`), page).toBe(true)
      }
      if (t.feature) {
        expect(FEATURES.map(f => f.key)).toContain(t.feature)
      }
    }
  })

  it('mengikuti peran dan fitur yang dimatikan', () => {
    expect(ids(guideFor('floor'))).not.toContain('bayar')
    expect(ids(guideFor('floor'))).toContain('reservasi')
    expect(ids(guideFor('kasir'))).not.toContain('harga')
    expect(ids(guideFor('owner', ['menu', 'pesanan']))).not.toContain('menu')
  })

  it('mencari di judul dan langkah', () => {
    expect(ids(searchGuide(GUIDE, 'lupa PIN'))).toContain('member')
    expect(searchGuide(GUIDE, 'zzz')).toEqual([])
  })

  it('tombol bantuan membuka topik halaman yang sedang dibuka', () => {
    expect(guideOf(GUIDE, '/pos/meja')?.id).toBe('meja')
    expect(guideOf(GUIDE, '/pos/tagihan/12')?.id).toBe('bayar')
    expect(guideOf(GUIDE, '/pos/reservasi')?.id).toBe('reservasi')
    expect(guideOf(GUIDE, '/pos/')?.id).toBe('persiapan')
    expect(guideOf(GUIDE, '/pos/tetangga')?.id).toBe('tetangga')
  })
})
