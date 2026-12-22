import type { Badges, StaffRole } from '~/types/api'
import { levelOf } from '~/utils/access'
import type { Perms } from '~/utils/access'

export interface NavItem {
  to: string
  label: string
  /** Nama pendek untuk tombol di atas halaman. */
  short?: string
  icon: string
  exact?: boolean
  badge?: number
  tone?: 'gold' | 'red'
  /** Halaman yang digabung di bawah satu menu. Pindahnya lewat tombol di atas halaman. */
  pages?: NavItem[]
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

/** Semua halaman di menu, termasuk yang digabung di bawah satu menu. */
export const navPages = (groups: NavGroup[]): NavItem[] => groups.flatMap(g => g.items.flatMap(i => i.pages ?? [i]))

/** Halaman ini bagian dari menu tersebut? */
export function onItem(item: NavItem, path: string): boolean {
  const here = path.replace(/\/$/, '')
  return (item.pages ?? [item]).some(i => here === i.to || (!i.exact && here.startsWith(`${i.to}/`)))
}

/** Gabungkan halaman yang masih boleh dibuka. Kalau tinggal satu, menunya memakai nama halaman itu sendiri. */
function merge(item: NavItem, off: string[]): NavItem[] {
  if (!item.pages) {
    return heldPath(item.to, off) ? [] : [item]
  }
  const pages = item.pages.filter(p => !heldPath(p.to, off))
  if (pages.length < 2) {
    return pages
  }
  return [{ ...item, to: pages[0]!.to, badge: pages.reduce((a, p) => a + (p.badge ?? 0), 0), pages }]
}

/** Menu samping kasir menurut izin peran. Halaman yang sejenis digabung supaya daftarnya pendek. */
export function navGroups(role: StaffRole, b: Badges | null, off: string[] = [], perms: Perms | null = null): NavGroup[] {
  const owner = role === 'owner'
  const lv = (area: string): number => levelOf(role, perms, area)
  const item = (to: string, label: string, icon: string, o: Partial<NavItem> = {}): NavItem => ({ to, label, icon, ...o })
  const when = (ok: boolean, ...items: NavItem[]): NavItem[] => (ok ? items : [])
  // Yang boleh mengubah aturan melihatnya di kelompok pengaturan; yang lain cukup panduannya di menu harian.
  const rulesItem = item('/pos/aturan', 'Aturan main', 'i-lucide-book-open')
  const manageRules = lv('aturan') >= 2

  const game = [
    ...when(lv('game') > 0, item('/pos/game', 'Game & skor', 'i-lucide-dices', { badge: b?.hands ?? 0 }), item('/pos/acara', 'Acara', 'i-lucide-trophy')),
    ...when(lv('peringkat') > 0, item('/pos/peringkat', 'Peringkat', 'i-lucide-medal')),
  ]
  const members = [
    ...when(lv('member') > 0, item('/pos/member', 'Member', 'i-lucide-users')),
    ...when(lv('loyalty') > 0, item('/pos/loyalty', 'Poin, hadiah & voucher', 'i-lucide-gift')),
  ]
  const reports = [
    ...when(lv('laporan') > 0, item('/pos/laporan', 'Laporan & keuangan', 'i-lucide-bar-chart-3', { short: 'Laporan' })),
    ...when(lv('cek') > 0, item('/pos/cek', 'Perlu dicek', 'i-lucide-shield-alert')),
  ]
  const prices = when(lv('harga') > 0,
    item('/pos/harga', 'Harga & paket', 'i-lucide-tag'),
    item('/pos/menu', 'Menu & stok', 'i-lucide-boxes'),
    item('/pos/tetangga', 'Tetangga', 'i-lucide-soup'),
  )
  const settings = [
    ...when(lv('pengaturan') > 0, item('/pos/pengaturan', 'Pengaturan', 'i-lucide-settings')),
    ...when(owner, item('/pos/staf', 'Staf', 'i-lucide-user-cog')),
  ]
  const group = (to: string, label: string, icon: string, pages: NavItem[], o: Partial<NavItem> = {}): NavItem[] =>
    pages.length > 1 ? [item(to, label, icon, { ...o, pages })] : pages
  const money = reports.length > 0
  const setup = prices.length + settings.length > 0 || manageRules

  const groups: Array<NavGroup | false> = [
    {
      title: 'Tiap hari',
      items: [
        item('/pos', 'Beranda', 'i-lucide-home', { exact: true }),
        ...when(lv('meja') > 0, item('/pos/meja', 'Meja & kasir', 'i-lucide-grid-2x2', { badge: (b?.calls ?? 0) + (b?.alarm ?? 0), tone: 'gold' })),
        ...when(lv('pesanan') > 0, item('/pos/pesanan', 'Pesanan & dapur', 'i-lucide-chef-hat', { badge: (b?.pending ?? 0) + (b?.late ?? 0) })),
        ...when(lv('reservasi') > 0, item('/pos/reservasi', 'Reservasi & antrian', 'i-lucide-calendar-days', { badge: b?.queue ?? 0, tone: 'gold' })),
        ...group('/pos/game', 'Game & acara', 'i-lucide-dices', game),
        ...when(!manageRules && lv('aturan') > 0, rulesItem),
        ...group('/pos/member', 'Member & hadiah', 'i-lucide-users', members),
        ...when(lv('tutup') > 0, item('/pos/tutup', 'Tutup kasir', 'i-lucide-lock')),
      ],
    },
    (money || setup) && {
      title: money && setup ? 'Uang & pengaturan' : money ? 'Uang' : 'Pengaturan',
      items: [
        ...group('/pos/laporan', 'Laporan & keuangan', 'i-lucide-bar-chart-3', reports),
        ...group('/pos/harga', 'Harga & menu', 'i-lucide-tag', prices),
        ...when(manageRules, rulesItem),
        ...group('/pos/pengaturan', 'Pengaturan & staf', 'i-lucide-settings', settings),
      ],
    },
    { title: 'Bantuan & layar', items: [item('/pos/panduan', 'Panduan', 'i-lucide-circle-help')] },
  ]

  return groups
    .filter((g): g is NavGroup => g !== false)
    .map(g => ({ ...g, items: g.items.flatMap(i => merge(i, off)) }))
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
  const items = navPages(groups)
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
  count: { to: '/hitung', label: 'Kalkulator', icon: 'i-lucide-calculator' },
  learn: { to: '/belajar', label: 'Belajar', icon: 'i-lucide-graduation-cap' },
  tiles: { to: '/kamus-ubin', label: 'Kamus Ubin', icon: 'i-lucide-book-a' },
  scan: { to: '/scan', label: 'Scan meja', icon: 'i-lucide-qr-code' },
} satisfies Record<string, NavItem>

/** Tab bawah di HP: lima, dengan Scan meja di tengah. Tombol masuk tamu ada di pojok kanan atas. */
export function playerTabs(member: boolean): NavItem[] {
  return member
    ? [PLAYER.home, PLAYER.ranking, PLAYER.scan, PLAYER.count, PLAYER.card]
    : [PLAYER.home, PLAYER.ranking, PLAYER.scan, PLAYER.count, PLAYER.events]
}

/** Menu samping di tablet dan desktop: ruangnya cukup untuk semua halaman. */
export function playerMenu(member: boolean): NavItem[] {
  return member
    ? [PLAYER.home, PLAYER.scan, PLAYER.table, PLAYER.ranking, PLAYER.events, PLAYER.card, PLAYER.count, PLAYER.learn, PLAYER.tiles]
    : [PLAYER.home, PLAYER.scan, PLAYER.ranking, PLAYER.events, PLAYER.count, PLAYER.learn, PLAYER.tiles]
}
