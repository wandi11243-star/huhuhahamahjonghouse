import { describe, expect, it } from 'vitest'
import { existsSync } from 'node:fs'
import { LESSONS, LEVELS, countHand } from '~/data/lessons'
import { TILES, searchTiles, tileByCode } from '~/data/tiles'
import { combosFor, evaluateTiles, handScores, ruleDef } from '~/utils/mahjong'

const known = new Set(TILES.map(t => t.t))

describe('pelajaran', () => {
  it('24 pelajaran di 4 level dengan alamat yang tidak kembar', () => {
    expect(LEVELS.map(l => l.lessons.length)).toEqual([6, 7, 6, 5])
    expect(new Set(LESSONS.map(l => l.slug)).size).toBe(24)
    for (const lv of LEVELS) {
      expect(lv.lessons.every(l => l.level === lv.no)).toBe(true)
    }
  })

  it.each(LESSONS.map(l => [l.slug, l] as const))('%s: isi, ubin, dan hitungannya sah', (_, l) => {
    expect(l.goals.length).toBeGreaterThan(0)
    expect(l.quiz.length).toBeGreaterThan(1)
    expect(l.faq.length).toBeGreaterThan(0)
    const check = (groups: string[][]) => {
      const flat = groups.flat()
      expect(flat.filter(t => !known.has(t))).toEqual([])
      for (const t of new Set(flat)) {
        expect(flat.filter(x => x === t).length).toBeLessThanOrEqual(tileByCode(t)!.copies)
      }
    }
    for (const q of l.quiz) {
      expect(q.options[q.answer]).toBeDefined()
      expect(new Set(q.options).size).toBe(q.options.length)
      check(q.tiles ?? [])
    }
    for (const b of l.body) {
      if ('tiles' in b) {
        check(b.tiles)
        if (b.win) {
          expect(evaluateTiles(b.tiles.flat(), { rule: 'hk18' }).ok, b.cap).toBe(true)
        }
      }
      if ('table' in b) {
        expect(b.table.rows.every(r => r.length === b.table.head.length)).toBe(true)
      }
      if ('nilai' in b) {
        expect(b.nilai.ids.filter(id => !combosFor(b.nilai.rule)[id])).toEqual([])
      }
      if ('hitung' in b) {
        check(b.hitung.tiles)
        expect(evaluateTiles(b.hitung.tiles.flat(), { rule: b.hitung.rule }).ok).toBe(true)
        expect(countHand(b.hitung)!.faan).toBeGreaterThanOrEqual(ruleDef(b.hitung.rule).minFaan)
      }
      if ('link' in b) {
        const path = b.link.split('?')[0]!
        expect(['.vue', '/index.vue'].some(e => existsSync(`app/pages${path}${e}`)), path).toBe(true)
      }
    }
  })

  it('angka yang ditulis di soal sama dengan mesin hitung', () => {
    expect(ruleDef('hk18').minFaan).toBe(3)
    expect(ruleDef('orama108').minFaan).toBe(5)
    expect(handScores('hk18', { winner: 1, faan: 3, dealer: 3 })[0]).toBe(-8)
    expect(handScores('orama108', { winner: 0, faan: 6 })[0]).toBe(48)
    expect(handScores('tarkam_letra', { winner: 0, from: 1, faan: 10 })[1]).toBe(-20)
    expect(ruleDef('tarkam_letra').kong).toEqual({ terbuka: 1, tertutup: 2 })
    expect(ruleDef('orama108').kong).toEqual({ terbuka: 3, tertutup: 6 })
  })
})

describe('kamus ubin', () => {
  it('memuat 43 jenis ubin, 148 ubin termasuk joker', () => {
    expect(TILES).toHaveLength(43)
    expect(TILES.reduce((n, t) => n + t.copies, 0)).toBe(148)
    expect(new Set(TILES.map(t => t.slug)).size).toBe(43)
  })

  it('tiap ubin lengkap dan hand-nya ada di aturan', () => {
    for (const t of TILES) {
      expect([t.look, t.role, t.tip, t.en, t.han, t.read].every(Boolean), t.name).toBe(true)
      expect(t.sets.every(s => s.tiles.includes(t.t) && s.tiles.every(x => known.has(x))), t.name).toBe(true)
      expect(t.alike.every(a => known.has(a.t) && a.t !== t.t), t.name).toBe(true)
      expect(t.hands.length && t.hands.every(id => combosFor(t.rule)[id]), t.name).toBeTruthy()
    }
  })

  it('bisa dicari dengan nama, bahasa Inggris, huruf, atau cara baca', () => {
    expect(searchTiles('naga merah').map(t => t.t)).toEqual(['dr'])
    expect(searchTiles('red dragon').map(t => t.t)).toEqual(['dr'])
    expect(searchTiles('wu wan').map(t => t.t)).toEqual(['m5'])
    expect(searchTiles('發').map(t => t.t)).toEqual(['dg'])
    expect(searchTiles('', 'angin')).toHaveLength(4)
    expect(searchTiles('zzz')).toEqual([])
  })
})
