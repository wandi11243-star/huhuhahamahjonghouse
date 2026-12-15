import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { capFaan, effectivePicks, evaluateTiles, handScores, instantHand, jokerText, kongScores, penaltyScores, scoreCombos } from '~/utils/mahjong'
import type { HandContext, Picks } from '~/utils/mahjong'

// Fixture yang sama dengan Pest di api/ (fixtures/mahjong.json di akar repo).
const fixture = JSON.parse(readFileSync(resolve(process.cwd(), '../fixtures/mahjong.json'), 'utf8'))

describe('evaluateTiles', () => {
  it.each(fixture.hands)('$name', (c: { tiles: string[], ctx: HandContext, ok: boolean, faan?: number, ids?: number[], points?: number[], jokers?: number, flowers?: number }) => {
    const r = evaluateTiles(c.tiles, c.ctx)
    expect(r.ok).toBe(c.ok)
    if (r.ok) {
      expect(r.faan).toBe(c.faan)
      expect(r.lines.map(l => l.id)).toEqual(c.ids)
      expect(r.lines.map(l => l.points)).toEqual(c.points)
      expect(r.jokers).toBe(c.jokers)
      expect(r.flowers).toBe(c.flowers)
    }
  })
})

describe('skor', () => {
  it.each(fixture.handScores)('handScores $rule', (c: { rule: string, args: { winner: number, from: number | null, faan: number, players?: number, dealer?: number }, scores: number[] }) => {
    expect(handScores(c.rule, c.args)).toEqual(c.scores)
  })

  it('kong dan penalti', () => {
    for (const c of fixture.kongScores) {
      expect(kongScores(c.rule, c.seat, c.kind)).toEqual(c.scores)
    }
    for (const c of fixture.penaltyScores) {
      expect(penaltyScores(c.rule, c.seat, c.players)).toEqual(c.scores)
    }
  })

  it.each(fixture.combos)('scoreCombos', (c: { rule?: string, picks: Picks, jokers: number, faan: number, ids: number[], dropped: number[] }) => {
    const r = scoreCombos(c.picks, { jokers: c.jokers, rule: c.rule })
    expect(r.faan).toBe(c.faan)
    expect(r.lines.map(l => l.id)).toEqual(c.ids)
    expect(r.dropped).toEqual(c.dropped)
  })

  it('tangan instan', () => {
    for (const c of fixture.instant) {
      expect(instantHand(c.kind).faan).toBe(c.faan)
    }
  })
})

describe('combo yang dipakai server', () => {
  it('HK: tarik sendiri otomatis, combo yang tidak sah dibuang', () => {
    expect(effectivePicks('hk18', { 102: 1 }, true, false)).toEqual({ 102: 1, 153: 1 })
    expect(effectivePicks('hk18', { 103: 1, 124: 1, 153: 1, 130: 1 }, false, false)).toEqual({ 103: 1, 130: 1 })
    expect(effectivePicks('hk18', { 157: 1, 9: 1 }, true, false)).toEqual({ 153: 1 })
    expect(effectivePicks('hk18', { 157: 1 }, true, true)).toEqual({ 157: 1, 153: 1 })
    expect(effectivePicks('hk18', { 158: 1 }, false, true)).toEqual({})
  })

  it('ORAMA: menang sendiri otomatis, kecuali dari dinding seluruhnya', () => {
    expect(effectivePicks('orama108', { 1: 1 }, true, false)).toEqual({ 1: 1, 17: 1 })
    expect(effectivePicks('orama108', { 19: 1 }, true, false)).toEqual({ 19: 1 })
    expect(effectivePicks('orama108', { 17: 1, 19: 1, 3: 9 }, false, false)).toEqual({ 3: 8 })
    // Tujuh Pasangan, 13 Pusaka, dan 9 Pintu pasti tertutup; tertutup dan tarik sendiri jadi no. 19.
    expect(effectivePicks('orama108_pemula', { 7: 1 }, false, false)).toEqual({ 7: 1, 18: 1 })
    expect(effectivePicks('orama108', { 14: 1 }, true, false)).toEqual({ 14: 1, 19: 1 })
    expect(effectivePicks('orama108', { 3: 1, 18: 1 }, true, false)).toEqual({ 3: 1, 19: 1 })
  })

  it('batas faan hanya untuk HK', () => {
    expect(capFaan('hk18', 19)).toBe(13)
    expect(capFaan('hk18', 5)).toBe(5)
    expect(capFaan('orama108', 60)).toBe(60)
  })
})

describe('joker menggantikan ubin apa', () => {
  it('menyebut ubin yang diisi joker di deret dan pasangan', () => {
    // 1-2-3 karakter tanpa 2 (joker), lalu pasangan 9 bulat dari satu 9 bulat + joker.
    const r = evaluateTiles(['m1', 'jk', 'm3', 'm4', 'm5', 'm6', 'p2', 'p3', 'p4', 's7', 's7', 's7', 'p9', 'jk'])
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.jokerAs).toEqual(['m2', 'p9'])
      expect(jokerText(r.jokerAs)).toBe('Joker jadi: 2 Karakter, 9 Bulat')
    }
  })

  it('kosong tanpa joker, dan pasangan joker disebut apa adanya', () => {
    expect(jokerText([])).toBe('')
    expect(jokerText(['jk', 'jk'])).toBe('Joker jadi: pasangan joker')
  })
})
