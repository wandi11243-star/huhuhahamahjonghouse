import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { evaluateTiles, handScores, instantHand, kongScores, penaltyScores, scoreCombos } from '~/utils/mahjong'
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
  it.each(fixture.handScores)('handScores $rule', (c: { rule: string, args: { winner: number, from: number | null, faan: number, players?: number }, scores: number[] }) => {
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

  it.each(fixture.combos)('scoreCombos', (c: { picks: Picks, jokers: number, faan: number, ids: number[], dropped: number[] }) => {
    const r = scoreCombos(c.picks, { jokers: c.jokers })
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
