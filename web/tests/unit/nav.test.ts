import { describe, expect, it } from 'vitest'
import { bottomTabs, navGroups, playerMenu, playerTabs } from '~/utils/nav'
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

describe('bottomTabs', () => {
  const tabs = (role: 'owner' | 'kasir' | 'floor', setting?: string) => bottomTabs(navGroups(role, null), setting).map(t => t.label)

  it('memakai bawaan bila belum diatur', () => {
    expect(tabs('kasir')).toEqual(['Meja', 'Pesanan', 'Member'])
  })

  it('mengikuti urutan pilihan pemilik, paling banyak empat', () => {
    expect(tabs('owner', 'game,meja')).toEqual(['Game', 'Meja'])
    expect(tabs('owner', 'game,meja,member,acara,laporan')).toHaveLength(4)
  })

  it('tidak menampilkan menu uang kepada staf lantai', () => {
    expect(tabs('floor', 'laporan,tutup,meja')).toEqual(['Meja'])
  })

  it('kembali ke bawaan bila tidak ada pilihan yang bisa dipakai', () => {
    expect(tabs('floor', 'laporan,tidak-ada')).toEqual(['Meja', 'Pesanan', 'Member'])
  })

  it('membawa lencana dari menu', () => {
    const b: Badges = { calls: 2, pending: 0, late: 0, hands: 0, queue: 0, alarm: 0, shift: null }
    expect(bottomTabs(navGroups('kasir', b), 'meja')[0]?.badge).toBe(2)
  })
})

describe('menu pemain', () => {
  it('memberi tamu jalan masuk, dan member meja serta kartunya', () => {
    expect(playerTabs(false).map(i => i.to)).toEqual(['/', '/ranking', '/acara', '/aturan', '/masuk'])
    expect(playerTabs(true).map(i => i.to)).toEqual(['/', '/main', '/ranking', '/acara', '/kartu'])
  })

  it('menu samping memuat semua tab bawah ditambah kalkulator', () => {
    for (const member of [true, false]) {
      const menu = playerMenu(member).map(i => i.to)
      expect(menu).toEqual(expect.arrayContaining(playerTabs(member).map(i => i.to)))
      expect(menu).toContain('/hitung')
    }
  })
})
