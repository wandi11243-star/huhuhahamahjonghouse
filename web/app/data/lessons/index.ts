import { LEVEL1 } from './level1'
import { LEVEL2 } from './level2'
import { LEVEL3 } from './level3'
import { LEVEL4 } from './level4'
import type { Block, Lesson } from './types'
import { evaluateTiles, scoreCombos } from '~/utils/mahjong'
import type { ComboScore } from '~/utils/mahjong'

export type { Block, Lesson, Quiz } from './types'

export const LEVELS = [
  { no: 1, title: 'Kenalan', text: 'Belum pernah main? Mulai di sini.', lessons: LEVEL1 },
  { no: 2, title: 'Cara main', text: 'Dari duduk di meja sampai menyebut Hu.', lessons: LEVEL2 },
  { no: 3, title: 'Skor', text: 'Menghitung nilai tangan di tiap aturan.', lessons: LEVEL3 },
  { no: 4, title: 'Strategi dan etika', text: 'Bermain lebih baik, dan jadi teman meja yang enak.', lessons: LEVEL4 },
] as const

/** Semua pelajaran sesuai urutan belajar. */
export const LESSONS: Lesson[] = LEVELS.flatMap(l => l.lessons)

export const lessonBySlug = (slug: string): Lesson | undefined => LESSONS.find(l => l.slug === slug)

/** Semua tulisan satu pelajaran, untuk kotak cari. */
export function lessonText(l: Lesson): string {
  return `${l.title} ${l.sub} ${JSON.stringify(l.body)} ${l.quiz.map(q => q.q).join(' ')} ${l.faq.flat().join(' ')}`.toLowerCase()
}

/** Hitung contoh tangan di pelajaran. null bila tangannya tidak sah. */
export function countHand(h: Extract<Block, { hitung: unknown }>['hitung']): ComboScore | null {
  if (h.picks) {
    return scoreCombos(Object.fromEntries(h.picks.map(id => [id, 1])), { rule: h.rule })
  }
  const r = evaluateTiles(h.tiles.flat(), { ...h.ctx, rule: h.rule })
  return r.ok ? r : null
}
