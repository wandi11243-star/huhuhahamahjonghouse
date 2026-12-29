import { describe, expect, it } from 'vitest'
import { findSpots, KINDS, straighten, toHand, unpack } from '~/utils/tile-reader'
import type { Guess } from '~/utils/tile-reader'

const sure = (codes: string, p = 0.95): Guess[] => codes.split(' ').map(tile => ({ tile, p, other: 'm1' }))
const WIN = 'm1 m2 m3 p1 p2 p3 s1 s2 s3 we we we dr dr'

describe('tangan dari tebakan', () => {
  it('tangan lengkap yang yakin langsung dipakai, bunga ikut', () => {
    const r = toHand(sure(`${WIN} f2`))
    expect(r.sure).toBe(true)
    expect(r.doubts).toEqual([])
    expect(r.tiles).toHaveLength(15)
  })
  it('ubin yang kurang yakin ditanyakan', () => {
    const r = toHand([...sure('m1 m2 m3 p1 p2 p3 s1 s2 s3 we we we dr'), { tile: 'm6', p: 0.5, other: 'm9' }])
    expect(r.sure).toBe(true)
    expect(r.doubts).toEqual([{ has: 'm6', maybe: 'm9' }])
  })
  it('kuartet boleh menambah satu ubin, selebihnya ditanyakan', () => {
    const quad = toHand(sure(`${WIN} we`))
    expect(quad.tiles).toHaveLength(15)
    expect(quad.doubts).toEqual([])
    const extra = toHand([...sure(WIN), { tile: 'ws', p: 0.7, other: 'ww' }])
    expect(extra.tiles).toHaveLength(14)
    expect(extra.doubts).toEqual([{ has: null, maybe: 'ws' }])
  })
  it('bacaan yang kurang atau terlalu meragukan tidak dianggap yakin', () => {
    expect(toHand(sure('m1 m2 m3')).sure).toBe(false)
    expect(toHand(sure(WIN, 0.5)).sure).toBe(false)
    expect(toHand(sure(`${WIN} f1 f1`)).sure).toBe(false)
    expect(toHand([]).sure).toBe(false)
  })
  it('ubin yang hampir tidak terlihat hanya ditanyakan', () => {
    const r = toHand([...sure(WIN), { tile: 'f3', p: 0.1, other: null }])
    expect(r).toMatchObject({ sure: true, doubts: [{ has: null, maybe: 'f3' }] })
    expect(r.tiles).toHaveLength(14)
  })
  it('benda yang bukan ubin dibuang', () => {
    const r = toHand([...sure(WIN), { tile: null, p: 0.9, other: 'm1' }])
    expect(r.sure).toBe(true)
    expect(r.tiles).toHaveLength(14)
  })
})

describe('letak ubin', () => {
  const grid = (cells: [number, number, number[]][]): Float32Array => {
    const o = new Float32Array(10 * 10 * 6).fill(-9)
    cells.forEach(([x, y, v]) => o.set(v, (y * 10 + x) * 6))
    return o
  }
  it('puncak yang berdekatan dihitung satu ubin, dan koordinatnya kembali ke foto', () => {
    const s = findSpots(grid([[2, 3, [3, 0, 0, -0.7, 1, 0]], [3, 3, [2, 0, 0, -0.7, 1, 0]], [8, 3, [1, 0.5, 0, -0.7, -1, 0]]]), 10, 10, 0.5, 100, 200)
    expect(s).toHaveLength(2)
    expect(s[0]).toMatchObject({ x: 140, y: 256, a: 0 })
    expect(s[0]!.w).toBeCloseTo(63.6, 1)
    expect(Math.abs(s[1]!.a)).toBeCloseTo(Math.PI / 2)
  })
  it('ubin yang miring sendiri diluruskan mengikuti tetangganya', () => {
    const row = [0, 0, 0.3, 0, Math.PI / 2].map((a, i) => ({ x: i * 50, y: 0, w: 50, a }))
    const r = straighten(row)
    expect(Math.abs(r[2]!.a)).toBeLessThan(0.12)
    expect(r[4]!.a).toBeCloseTo(Math.PI / 2, 0)
  })
})

it('berkas model dibuka: bobot 8 bit dikali skala tiap kanal', () => {
  const head = new TextEncoder().encode(JSON.stringify({ x: { at: 0, shape: [2, 2] } }))
  const buf = new Uint8Array(4 + head.length + 8 + 4)
  new DataView(buf.buffer).setUint32(0, head.length, true)
  buf.set(head, 4)
  buf.set(new Uint8Array(new Float32Array([0.5, 2]).buffer), 4 + head.length)
  buf.set(new Uint8Array(new Int8Array([1, -1, 4, 3]).buffer), 12 + head.length)
  expect([...unpack(buf.buffer).x!.data]).toEqual([0.5, -2, 2, 6])
  expect(KINDS).toHaveLength(42)
})
