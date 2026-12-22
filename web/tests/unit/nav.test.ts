import { describe, expect, it } from 'vitest'
import { builtinChoices } from '~/utils/access'
import { bottomTabs, featureList, heldPath, navGroups, navPages, onItem, playerMenu, playerTabs } from '~/utils/nav'
import type { Badges } from '~/types/api'

const labels = (role: 'owner' | 'kasir' | 'floor') => navPages(navGroups(role, null)).map(i => i.label)

describe('navGroups', () => {
  it('memberi pemilik semua kelompok menu', () => {
    expect(navGroups('owner', null).map(g => g.title)).toEqual(['Tiap hari', 'Uang & pengaturan', 'Bantuan & layar'])
    expect(labels('owner')).toContain('Perlu dicek')
  })

  it('menyembunyikan uang dari staf lantai', () => {
    const l = labels('floor')
    expect(l).not.toContain('Laporan & keuangan')
    expect(l).not.toContain('Tutup kasir')
    expect(l).not.toContain('Staf')
    expect(l).toContain('Panduan')
  })

  it('memberi kasir laporan tapi bukan pengaturan venue', () => {
    const l = labels('kasir')
    expect(l).toContain('Laporan & keuangan')
    expect(l).not.toContain('Perlu dicek')
    expect(l).not.toContain('Harga & paket')
  })

  it('memindahkan aturan main ke pengaturan untuk yang boleh mengubahnya', () => {
    expect(labels('owner')).toContain('Aturan main')
    expect(navGroups('owner', null)[1]?.items.map(i => i.label)).toContain('Aturan main')
    expect(navGroups('kasir', null)[0]?.items.map(i => i.label)).toContain('Aturan main')
  })

  it('mengikuti izin peran buatan pemilik', () => {
    const perms = { meja: 1, harga: 2, pengaturan: 0, laporan: 0, game: 0, aturan: 0 }
    const groups = navGroups('floor', null, [], perms)
    const l = navPages(groups).map(i => i.label)
    expect(l).toContain('Meja & kasir')
    expect(l).toContain('Harga & paket')
    expect(l).not.toContain('Game & skor')
    expect(l).not.toContain('Staf')
    expect(l).not.toContain('Aturan main')
    expect(groups[1]?.title).toBe('Pengaturan')
  })

  it('peran bawaan: hanya menu yang diubah pemilik yang berbeda', () => {
    const l = navPages(navGroups('kasir', null, [], { harga: 1, reservasi: 0 })).map(i => i.label)
    expect(l).toContain('Harga & paket')
    expect(l).toContain('Meja & kasir')
    expect(l).toContain('Tutup kasir')
    expect(l).not.toContain('Reservasi & antrian')
    expect(l).not.toContain('Pengaturan')
  })

  it('pilihan izin peran bawaan', () => {
    expect(builtinChoices('floor', 'laporan')).toEqual([])
    expect(builtinChoices('kasir', 'harga')).toEqual([[null, 'Tidak bisa'], [1, 'Lihat saja'], [2, 'Kelola']])
    expect(builtinChoices('kasir', 'laporan').map(([v]) => v)).toEqual([0, 1, null, 2])
  })

  it('menjumlahkan angka lencana', () => {
    const b: Badges = { calls: 2, pending: 1, late: 3, hands: 0, queue: 4, alarm: 1, shift: null }
    const items = navGroups('owner', b).flatMap(g => g.items)
    expect(items.find(i => i.to === '/pos/meja')?.badge).toBe(3)
    expect(items.find(i => i.to === '/pos/pesanan')?.badge).toBe(4)
  })
})

describe('menu gabungan', () => {
  const items = (off: string[] = [], b: Badges | null = null) => navGroups('owner', b, off).flatMap(g => g.items)

  it('menjumlahkan lencana halaman di dalamnya dan menyala di semua halamannya', () => {
    const game = items([], { calls: 0, pending: 0, late: 0, hands: 3, queue: 0, alarm: 0, shift: null }).find(i => i.to === '/pos/game')!
    expect(game.badge).toBe(3)
    expect(onItem(game, '/pos/acara')).toBe(true)
    expect(onItem(game, '/pos/game/12')).toBe(true)
    expect(onItem(game, '/pos/member')).toBe(false)
  })

  it('kembali menjadi satu halaman biasa bila yang lain ditahan', () => {
    const harga = items(['menu', 'tetangga']).find(i => i.to === '/pos/harga')!
    expect(harga.label).toBe('Harga & paket')
    expect(harga.pages).toBeUndefined()
    expect(items(['menu']).find(i => i.to === '/pos/harga')?.pages?.map(p => p.to)).toEqual(['/pos/harga', '/pos/tetangga'])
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

describe('fitur yang ditahan', () => {
  const off = featureList('pesanan,menu,tetangga,cek')

  it('hilang dari menu samping dan tab bawah', () => {
    const groups = navGroups('owner', null, off)
    const to = navPages(groups).map(i => i.to)
    for (const path of ['/pos/pesanan', '/pos/menu', '/pos/tetangga', '/pos/cek']) {
      expect(to).not.toContain(path)
    }
    expect(to).toContain('/pos/laporan')
    expect(bottomTabs(groups, 'meja,pesanan,member').map(t => t.label)).toEqual(['Meja', 'Member'])
  })

  it('menutup alamatnya tanpa menyentuh halaman lain', () => {
    expect(heldPath('/pos/pesanan', off)).toBe(true)
    expect(heldPath('/pos/menu/1', off)).toBe(true)
    expect(heldPath('/pos/meja', off)).toBe(false)
    expect(heldPath('/pos/pesanan', featureList(''))).toBe(false)
  })
})

describe('menu pemain', () => {
  it('memberi member meja dan kartunya, tamu halaman umum saja', () => {
    expect(playerTabs(false).map(i => i.to)).toEqual(['/', '/ranking', '/scan', '/hitung', '/acara'])
    expect(playerTabs(true).map(i => i.to)).toEqual(['/', '/ranking', '/scan', '/hitung', '/kartu'])
  })

  it('menu samping memuat semua tab bawah ditambah kalkulator', () => {
    for (const member of [true, false]) {
      const menu = playerMenu(member).map(i => i.to)
      expect(menu).toEqual(expect.arrayContaining(playerTabs(member).map(i => i.to)))
      expect(menu).toContain('/hitung')
      expect(menu).toContain('/acara')
    }
  })
})
