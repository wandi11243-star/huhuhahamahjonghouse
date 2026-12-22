import type { HandContext } from '~/utils/mahjong'

/** Isi pelajaran di /belajar. Teks boleh memakai **tebal**. Angka skor dihitung mesin yang sama dengan meja (blok faan dan skor). */
export type Block
  = | { h: string }
    | { p: string }
    | { ul: string[] }
    | { ol: string[] }
    | { tip: string }
    | { table: { head: string[], rows: string[][] } }
    /** Contoh ubin. win: susunan ini harus sah sebagai tangan menang (diperiksa tes). */
    | { tiles: string[][], cap?: string, win?: boolean }
    /** Tabel poin per faan milik satu aturan HK. */
    | { faan: string }
    /** Contoh perpindahan skor. Kursi 0-3; from kosong berarti tarik sendiri. */
    | { skor: { rule: string, faan: number, winner: number, from?: number, dealer?: number }, cap: string }
    /** Nilai beberapa jenis hand dari daftar aturan, dengan nilai yang berlaku di mesin hitung. */
    | { nilai: { rule: string, ids: number[] } }
    /** Tangan yang dihitung mesin, lengkap dengan rinciannya. Poin 108 dibaca dari ubinnya; HK dari picks (id hand), sama seperti di kalkulator. */
    | { hitung: { rule: string, tiles: string[][], ctx?: Omit<HandContext, 'rule'>, picks?: number[] }, cap: string }
    | { link: string, label: string }

export interface Quiz { q: string, tiles?: string[][], options: string[], answer: number, why: string }

export interface Lesson {
  slug: string
  level: 1 | 2 | 3 | 4
  title: string
  sub: string
  /** Perkiraan menit membaca. */
  min: number
  goals: string[]
  body: Block[]
  quiz: Quiz[]
  faq: [string, string][]
}
