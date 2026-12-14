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

export interface Feature {
  key: string
  to: string
  label: string
  note: string
}

/** Fitur yang bisa ditahan pemilik. Kuncinya sama dengan SettingsService::FEATURES di API. */
export const FEATURES: Feature[] = [
  { key: 'pesanan', to: '/pos/pesanan', label: 'Pesanan & dapur', note: 'Termasuk layar dapur dan tombol Pesan di HP pemain.' },
  { key: 'menu', to: '/pos/menu', label: 'Menu & stok', note: 'Termasuk daftar makanan dan minuman di tagihan kasir.' },
  { key: 'tetangga', to: '/pos/tetangga', label: 'Tetangga', note: 'Titipan dan setoran warung tetangga.' },
  { key: 'cek', to: '/pos/cek', label: 'Perlu dicek', note: 'Daftar diskon besar, pembatalan, dan selisih kas.' },
]

export const featureList = (setting: string | null | undefined): string[] => (setting ?? '').split(',').filter(Boolean)

/** Halaman ini milik fitur yang sedang ditahan? */
export const heldPath = (path: string, off: string[]): boolean => FEATURES.some(f => off.includes(f.key) && (path === f.to || path.startsWith(`${f.to}/`)))

/** Menu samping kasir menurut peran. Urutan dan pengelompokan mengikuti aplikasi lama. */
export function navGroups(role: StaffRole, b: Badges | null, off: string[] = []): NavGroup[] {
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
        ...(money ? [item('/pos/tutup', 'Tutup kasir', 'i-lucide-lock')] : []),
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

  return groups
    .filter((g): g is NavGroup => g !== false)
    .map(g => ({ ...g, items: g.items.filter(i => !heldPath(i.to, off)) }))
    .filter(g => g.items.length > 0)
}

export const ROLE_LABEL: Record<StaffRole, string> = { owner: 'Pemilik', kasir: 'Kasir', floor: 'Staf lantai' }

export interface TabChoice {
  key: string
  to: string
  label: string
}

/** Menu yang boleh dipilih pemilik untuk tab bawah (HP dan tablet). Kuncinya sama dengan SettingsService::POS_TABS di API. */
export const TAB_CHOICES: TabChoice[] = [
  { key: 'beranda', to: '/pos', label: 'Beranda' },
  { key: 'meja', to: '/pos/meja', label: 'Meja' },
  { key: 'pesanan', to: '/pos/pesanan', label: 'Pesanan' },
  { key: 'reservasi', to: '/pos/reservasi', label: 'Reservasi' },
  { key: 'game', to: '/pos/game', label: 'Game' },
  { key: 'member', to: '/pos/member', label: 'Member' },
  { key: 'acara', to: '/pos/acara', label: 'Acara' },
  { key: 'tutup', to: '/pos/tutup', label: 'Tutup kasir' },
  { key: 'laporan', to: '/pos/laporan', label: 'Laporan' },
  { key: 'staf', to: '/pos/staf', label: 'Staf' },
]

export const DEFAULT_TABS = 'meja,pesanan,member'
export const MAX_TABS = 4

/**
 * Isi tab bawah: pilihan pemilik, disaring menurut menu yang memang boleh dilihat peran itu.
 * Bila tidak ada satu pun yang boleh dilihat, dipakai bawaan.
 */
export function bottomTabs(groups: NavGroup[], setting: string | null | undefined): NavItem[] {
  const items = groups.flatMap(g => g.items)
  const pick = (value: string): NavItem[] => value.split(',').flatMap((key) => {
    const choice = TAB_CHOICES.find(c => c.key === key)
    const item = choice && items.find(i => i.to === choice.to)
    return choice && item ? [{ ...item, label: choice.label }] : []
  }).slice(0, MAX_TABS)
  const chosen = pick(setting || DEFAULT_TABS)

  return chosen.length ? chosen : pick(DEFAULT_TABS)
}

const PLAYER = {
  home: { to: '/', label: 'Beranda', icon: 'i-lucide-home', exact: true },
  table: { to: '/main', label: 'Meja', icon: 'i-lucide-grid-2x2' },
  ranking: { to: '/ranking', label: 'Ranking', icon: 'i-lucide-trophy' },
  events: { to: '/acara', label: 'Acara', icon: 'i-lucide-calendar-days' },
  card: { to: '/kartu', label: 'Kartu', icon: 'i-lucide-credit-card' },
  rules: { to: '/aturan', label: 'Aturan', icon: 'i-lucide-book-open' },
  count: { to: '/hitung', label: 'Kalkulator', icon: 'i-lucide-calculator' },
  scan: { to: '/scan', label: 'Scan meja', icon: 'i-lucide-qr-code' },
} satisfies Record<string, NavItem>

/** Tab bawah di HP: lima, dengan Scan meja di tengah. Tombol masuk tamu ada di pojok kanan atas. */
export function playerTabs(member: boolean): NavItem[] {
  return member
    ? [PLAYER.home, PLAYER.ranking, PLAYER.scan, PLAYER.count, PLAYER.card]
    : [PLAYER.home, PLAYER.ranking, PLAYER.scan, PLAYER.count, PLAYER.rules]
}

/** Menu samping di tablet dan desktop: ruangnya cukup untuk semua halaman. */
export function playerMenu(member: boolean): NavItem[] {
  return member
    ? [PLAYER.home, PLAYER.scan, PLAYER.table, PLAYER.ranking, PLAYER.events, PLAYER.card, PLAYER.rules, PLAYER.count]
    : [PLAYER.home, PLAYER.scan, PLAYER.ranking, PLAYER.events, PLAYER.rules, PLAYER.count]
}
