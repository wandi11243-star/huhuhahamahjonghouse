import { describe, expect, it } from 'vitest'
import { navGroups } from '~/utils/nav'
import type { Badges } from '~/types/api'

const labels = (role: 'owner' | 'kasir' | 'floor') => navGroups(role, null).flatMap(g => g.items.map(i => i.label))

describe('navGroups', () => {
  it('memberi pemilik semua kelompok menu', () => {
    expect(navGroups('owner', null).map(g => g.title)).toEqual(['Tiap hari', 'Uang & laporan', 'Atur venue'])
    expect(labels('owner')).toContain('Perlu dicek')
  })

  it('menyembunyikan uang dari staf lantai', () => {
    const l = labels('floor')
    expect(l).not.toContain('Laporan')
    expect(l).not.toContain('Tutup hari')
    expect(l).toContain('Absen & shift')
  })

  it('memberi kasir laporan tapi bukan pengaturan venue', () => {
    const l = labels('kasir')
    expect(l).toContain('Laporan')
    expect(l).toContain('Catat biaya')
    expect(l).not.toContain('Harga & paket')
  })

  it('menjumlahkan angka lencana', () => {
    const b: Badges = { calls: 2, pending: 1, late: 3, hands: 0, queue: 4, alarm: 1, shift: null }
    const items = navGroups('owner', b).flatMap(g => g.items)
    expect(items.find(i => i.to === '/pos/meja')?.badge).toBe(3)
    expect(items.find(i => i.to === '/pos/pesanan')?.badge).toBe(4)
  })
})
