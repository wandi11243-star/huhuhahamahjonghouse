import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { activeRules, capFaan, combosFor, effectivePicks, evaluateTiles, handScores, instantHand, jokerText, kongScores, penaltyScores, ruleDef, scoreCombos } from '~/utils/mahjong'
import type { HandContext, Picks, RuleDef } from '~/utils/mahjong'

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

describe('aturan buatan pemilik', () => {
  const house: RuleDef = {
    ...ruleDef('orama108'), key: 'c1', name: 'Rumah', minFaan: 3, kong: { terbuka: 4, tertutup: 8 }, penalty: 3,
    mult: { self: 10, win: 5, other: 2 }, values: { 20: { v: 5 }, 7: { v: 30, vj: 12 } }, off: [24], custom: true,
  }

  it('memakai nilai combo ubahan dan membuang combo yang dimatikan', () => {
    const c = combosFor(house)
    expect(c[20]!.v).toBe(5)
    expect(c[7]).toMatchObject({ v: 30, vj: 12 })
    expect(c[24]).toBeUndefined()
    expect(scoreCombos({ 1: 1, 3: 1, 20: 1, 24: 1 }, { rule: house }).faan).toBe(10)
  })

  it('membayar dengan pengali, kong, dan penalti aturan itu', () => {
    expect(handScores(house, { winner: 0, from: 1, faan: 10 })).toEqual([50, 0, 20, 20])
    expect(handScores(house, { winner: 2, from: null, faan: 3 })).toEqual([0, 0, 30, 0])
    expect(kongScores(house, 1, 'tertutup')).toEqual([0, 8, 0, 0])
    expect(penaltyScores(house, 3)).toEqual([3, 3, 3, 0])
  })

  it('menggabungkan daftar Poin 108 dengan tabel HK dan berhenti di 13', () => {
    const mix: RuleDef = { ...house, pay: 'hk', mult: { from: 3, dealer: 1 }, maxFaan: 0 }
    expect(capFaan(mix, 20)).toBe(13)
    expect(handScores(mix, { winner: 0, from: 1, faan: 20, dealer: 2 })).toEqual([384 * 5, -384 * 3, -384, -384])
  })

  it('membaca ubin dengan nilai aturan itu', () => {
    const r = evaluateTiles(['dr', 'dr', 'dr', 'm2', 'm3', 'm4', 'p5', 'p6', 'p7', 's3', 's4', 's5', 's9', 's9'], { rule: house })
    expect(r.ok && r.lines.find(l => l.id === 20)?.points).toBe(5)
  })
})

describe('HK New tables and Tarkam Letra balance', () => {
  it('pays HK by the biasa, half spicy and full spicy tables, the same as Scoring::handScores', () => {
    // Kursi 0 makan buangan kursi 1 (bayar 2×); kursi 2 dealer (bayar 2×); kursi 3 bayar 1×.
    const pay = (key: string, faan: number) => handScores(key, { winner: 0, from: 1, faan: capFaan(key, faan), dealer: 2 })
    expect(pay('hk18_biasa', 5)).toEqual([25, -10, -10, -5])
    expect(pay('hk18', 5)).toEqual([120, -48, -48, -24])
    expect(pay('hk18_full', 5)).toEqual([160, -64, -64, -32])
    expect(pay('hk18_full', 20)).toEqual([8192 * 5, -8192 * 2, -8192 * 2, -8192])
  })

  it('makes the loser pay in Tarkam Letra, kong and penalty included, so the table total stays the same', () => {
    expect(handScores('tarkam_letra', { winner: 0, from: 1, faan: 10 })).toEqual([40, -20, -10, -10])
    expect(handScores('tarkam_letra', { winner: 2, from: null, faan: 5 })).toEqual([-5, -5, 15, -5])
    expect(kongScores('tarkam_letra', 3, 'tertutup')).toEqual([-2, -2, -2, 6])
    expect(penaltyScores('tarkam_letra', 1)).toEqual([5, -15, 5, 5])
    expect(kongScores('orama108', 3, 'tertutup')).toEqual([0, 0, 0, 6])
  })

  it('no longer offers the retired rules', () => {
    expect(activeRules().map(r => r.key)).toEqual(['orama108', 'hk18', 'hk18_biasa', 'hk18_full', 'tarkam_letra', 'chicken'])
  })
})

it('counts the selected honor pair once and respects the chosen joker', () => {
  const rule = { ...ruleDef('orama108'), patterns: [{ id: 1000, name: 'Pasangan honor', en: 'Honor Pair', v: 4, tiles: ['we', 'dr'], honorPair: true }] }
  const tiles = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'p2', 'p3', 'p4', 's7', 's7', 's7', 'dr', 'jk']
  const result = evaluateTiles(tiles, { rule })
  expect(result.ok && result.lines.find(l => l.id === 1000)?.points).toBe(4)
  const other = evaluateTiles([...tiles.slice(0, -2), 'dw', 'jk'], { rule, jokerAs: ['dw'] })
  expect(other.ok && other.lines.some(l => l.id === 1000)).toBe(false)
})
