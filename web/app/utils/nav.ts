import type { Badges, StaffRole } from '~/types/api'

export interface NavItem {
  to: string
  label: string
  icon: string
  exact?: boolean
  badge?: number
  tone?: 'gold' | 'red'
}

export interface NavGroup {
  title: string
  items: NavItem[]
}

/** Menu samping kasir menurut peran. Urutan dan pengelompokan mengikuti aplikasi lama. */
export function navGroups(role: StaffRole, b: Badges | null): NavGroup[] {
  const owner = role === 'owner'
  const money = role !== 'floor'
  const item = (to: string, label: string, icon: string, o: Partial<NavItem> = {}): NavItem => ({ to, label, icon, ...o })

  const groups: Array<NavGroup | false> = [
    {
      title: 'Tiap hari',
      items: [
        item('/pos', 'Beranda', 'i-lucide-home', { exact: true }),
        item('/pos/meja', 'Meja & kasir', 'i-lucide-grid-2x2', { badge: (b?.calls ?? 0) + (b?.alarm ?? 0), tone: 'gold' }),
        item('/pos/pesanan', 'Pesanan & dapur', 'i-lucide-chef-hat', { badge: (b?.pending ?? 0) + (b?.late ?? 0) }),
        item('/pos/reservasi', 'Reservasi & antrian', 'i-lucide-calendar-days', { badge: b?.queue ?? 0, tone: 'gold' }),
        item('/pos/game', 'Game & skor', 'i-lucide-dices', { badge: b?.hands ?? 0 }),
        item('/pos/member', 'Member', 'i-lucide-users'),
        item('/pos/acara', 'Acara', 'i-lucide-trophy'),
        ...(money ? [item('/pos/tutup', 'Tutup hari', 'i-lucide-lock')] : []),
      ],
    },
    money && {
      title: 'Uang & laporan',
      items: [
        item('/pos/laporan', 'Laporan', 'i-lucide-bar-chart-3'),
        item('/pos/pembukuan', owner ? 'Pembukuan' : 'Catat biaya', 'i-lucide-book-open'),
        ...(owner ? [item('/pos/cek', 'Perlu dicek', 'i-lucide-shield-alert')] : []),
      ],
    },
    owner && {
      title: 'Atur venue',
      items: [
        item('/pos/harga', 'Harga & paket', 'i-lucide-tag'),
        item('/pos/menu', 'Menu & stok', 'i-lucide-boxes'),
        item('/pos/tetangga', 'Tetangga', 'i-lucide-soup'),
        item('/pos/loyalty', 'Loyalty & voucher', 'i-lucide-gift'),
        item('/pos/staf', 'Staf & absen', 'i-lucide-user-cog'),
        item('/pos/pengaturan', 'Pengaturan', 'i-lucide-settings'),
      ],
    },
    !owner && { title: 'Saya', items: [item('/pos/staf', 'Absen & shift', 'i-lucide-clock')] },
  ]

  return groups.filter((g): g is NavGroup => g !== false && g.items.length > 0)
}

export const ROLE_LABEL: Record<StaffRole, string> = { owner: 'Pemilik', kasir: 'Kasir', floor: 'Staf lantai' }
