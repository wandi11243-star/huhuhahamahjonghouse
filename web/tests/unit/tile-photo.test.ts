import { describe, expect, it } from 'vitest'
import { evaluateTiles } from '~/utils/mahjong'
import { flipHints, jokerChoices, makeJoker, settle, swapOne, undoJoker } from '~/utils/tile-photo'

// Tangan dari foto meja: 5 Karakter dan 4 Bambu jadi joker di hand itu.
const FIVE = 'm9 m9 p1 p2 p3 m8 m5 m6 m5 s4 s6 s5 s8 s9 f2'.split(' ')
const PAIRS = 'p3 s4 s7 s7 p8 p8 s6 s4 p7 p7 s2 s2 p6 p6'.split(' ')
const DRAGON = 'dr dr dr m9 m8 m7 m3 m3 m1 m2 m3 p6 p7 p8 f8 f2'.split(' ')

describe('ubin dari foto', () => {
  it('wins once the right tile is made the joker', () => {
    expect(evaluateTiles(FIVE).ok).toBe(false)
    expect(evaluateTiles(makeJoker(FIVE, 'm5')).ok).toBe(true)
    expect(evaluateTiles(PAIRS).ok).toBe(false)
    expect(evaluateTiles(makeJoker(PAIRS, 's4')).ok).toBe(true)
    expect(evaluateTiles(DRAGON).ok).toBe(true)
  })

  it('turns jokers back into the same tiles', () => {
    expect([...undoJoker(makeJoker(FIVE, 'm5'), 'm5', 2)].sort()).toEqual([...FIVE].sort())
    expect(jokerChoices(FIVE)).not.toContain('f2')
  })

  it('applies the answer to a tile the two readings disagree on', () => {
    expect(settle(['m6', 'm7'], { has: 'm6', maybe: 'm9' }, true)).toEqual(['m7', 'm9'])
    expect(settle(['m6', 'm7'], { has: 'm6', maybe: 'm9' }, false)).toEqual(['m6', 'm7'])
    expect(settle(['m6', 'm6'], { has: 'm6', maybe: null }, true)).toEqual(['m6'])
    expect(settle(['m6'], { has: null, maybe: 'f2' }, true)).toEqual(['m6', 'f2'])
  })

  it('offers a 6 and 9 swap only when it makes the hand win', () => {
    const read = 'm1 m2 m3 p1 p2 p3 s1 s2 s3 s4 s5 s9 dr dr'.split(' ')
    expect(flipHints(read)).toEqual([{ from: 's9', to: 's6' }])
    expect(flipHints(DRAGON)).toEqual([])
  })
})
