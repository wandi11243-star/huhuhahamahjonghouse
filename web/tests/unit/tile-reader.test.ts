import { describe, expect, it } from 'vitest'
import { applyRules, findSpots, KINDS, straighten, toHand, unpack } from '~/utils/tile-reader'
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

describe('aturan main ikut memeriksa', () => {
  const read = (g: Guess[]): (string | null)[] => applyRules(g).map(x => x.tile)
  const three = sure('m1 m2 m3 p1 p2 p3 s1 s2 s3 dr dr dw dw')
  it('ubin ragu diganti tebakan kedua kalau hanya itu yang membuat tangannya menang', () => {
    const g = applyRules([...three, { tile: 's5', p: 0.44, other: 'dw', q: 0.4 }])
    expect(g.at(-1)).toMatchObject({ tile: 'dw', other: 's5' })
    expect(toHand(g).doubts).toEqual([])
    const weak = applyRules([...three, { tile: 's5', p: 0.6, other: 'dw', q: 0.2 }])
    expect(toHand(weak).tiles.filter(t => t === 'dw')).toHaveLength(3)
    expect(toHand(weak).doubts).toEqual([{ has: 'dw', maybe: 's5' }])
  })
  it('dua ubin ragu bisa diganti sekaligus', () => {
    const g = [...sure('m1 m2 m3 p1 p2 p3 s1 s2 s3 dr dr dw'), ...[0.5, 0.45].map(p => ({ tile: 's5', p, other: 'dw', q: 0.3 }))]
    expect(read(g).slice(-2)).toEqual(['dw', 'dw'])
  })
  it('ubin yang yakin tidak pernah diganti, begitu juga tangan yang sudah menang atau memang belum menang', () => {
    expect(read([...three, { tile: 's5', p: 0.97, other: 'dw', q: 0.02 }]).at(-1)).toBe('s5')
    expect(read([...sure('m1 m2 m3 p1 p2 p3 s1 s2 s3 we we we dr'), { tile: 'dr', p: 0.5, other: 'dw', q: 0.4 }]).at(-1)).toBe('dr')
    expect(read([...sure('m1 m2 m5 p1 p2 p3 s1 s2 s3 we we we dr'), { tile: 'm6', p: 0.5, other: 'm9', q: 0.4 }]).at(-1)).toBe('m6')
  })
  it('bunga yang sama tidak mungkin dua', () => {
    const g = [...sure(`${WIN} f3`), { tile: 'f3', p: 0.6, other: 'f7', q: 0.3 }]
    expect(read(g).slice(-2)).toEqual(['f3', 'f7'])
  })
  it('ubin agak ragu tidak ditanyakan kalau tebakan keduanya merusak tangan menang', () => {
    expect(toHand([...sure('m1 m2 m3 p1 p2 p3 s1 s2 s3 we we we dr'), { tile: 'dr', p: 0.5, other: 'm5' }]).doubts).toEqual([])
    expect(toHand([...sure('m1 m2 m3 p1 p2 p3 m4 m5 we we we dr dr'), { tile: 'm6', p: 0.5, other: 'm3' }]).doubts).toHaveLength(1)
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
