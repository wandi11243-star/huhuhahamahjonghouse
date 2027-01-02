import type { RuleDef } from '~/utils/mahjong'

/** Tampilan game dari server (`/play/table/{kode}` dan layar staf). */
export interface Seat {
  seat: number
  empty: boolean
  member_id: number | null
  nickname: string | null
  guest: string | null
  avatar: string | null
  name: string
  wind: number
  dealer: boolean
  total: number
  you: boolean
}

export interface HandLine { id: number, name: string, han?: string, n: number, points: number }

export interface HandRow {
  id: number
  number: number
  kind: string
  status: string
  faan: number
  scores: number[]
  /** Nama pemain tiap kursi saat hand ini dimainkan. */
  names: string[]
  void_reason: string
  occurred_at: string
  lines: HandLine[]
  tiles: string[] | null
  /** Ubin pilihan untuk tiap joker. null berarti dibaca otomatis. */
  joker_as?: string[] | null
  winner: number | null
  from: number | null
  dealer: number | null
  round_wind: number | null
  title: string
  by: string
  mine: boolean
}

export interface GameView {
  id: number
  status: string
  event_id?: number | null
  ruleset: string
  rule: { key: string, name: string, short: string, min: number, faan: boolean, manual: boolean, def?: RuleDef }
  table: { name: string, code: string } | null
  started_at: string
  first_dealer: number
  position: { number: number, per: number, in_babak: number, round_wind: number, dealer: number, wind_name: string }
  seats: Seat[]
  hands: HandRow[]
}

export interface TablePage {
  table: { id: number, name: string, code: string, type: string | null }
  running: boolean
  started_at: string | null
  /** Terisi hanya saat meja belum dibuka: boleh atau tidaknya pemain memulai sendiri. */
  self_start: { allowed: boolean, reason: string | null, rate: number | null, min_minutes: number | null } | null
  game: GameView | null
  me: { nickname: string, avatar: string } | null
  seated: boolean
  guest_order: boolean
  /** Layar pesanan ditahan pemilik: tombol Pesan tidak ditampilkan. */
  orders_held?: boolean
  calls: { kind: string, occurred_at: string }[]
  rules: { key: string, name: string, short: string }[]
  venue: string
}

/** Isian hand yang dikirim ke `/play/hand`. */
export type HandInput = Record<string, unknown>

/** Satu game di daftar game untuk staf. */
export interface GameListRow { id: number, table_id: number | null, table_name: string | null, status: 'main' | 'selesai' | 'batal', ruleset: string, event_id: number | null, started_at: string, hands: number, players: string[] }
