import assert from 'node:assert/strict'
import { evaluateTiles, handScores, scoreCombos, instantHand } from '../shared/mahjong.js'
const x = (t, n) => Array(n).fill(t)
const cases = [
  ['4 Deret Urut', ['m1','m2','m3','p4','p5','p6','s6','s7','s8','s3','s4','s5','p5','p5'], { concealed: true }, 5],
  ['4 Trio', [...x('m2',3), ...x('p5',3), ...x('s7',3), ...x('m9',3), 'p3','p3'], {}, 5],
  ['Setengah Seragam', ['p1','p2','p3','p4','p5','p6', ...x('p7',3), ...x('dg',3), 'wn','wn'], {}, 6],
  ['Urutan Lengkap', ['m1','m2','m3','m4','m5','m6','m7','m8','m9', ...x('p5',3), 's3','s3'], {}, 5],
  ['Campuran Terminal', [...x('p1',3), ...x('s9',3), ...x('dg',3), ...x('wn',3), 'ws','ws'], {}, 9],
  ['Tiga Surat Kecil', [...x('dg',3), ...x('dr',3), 'm1','m2','m3','s3','s4','s5','dw','dw'], {}, 8],
  ['Tujuh Pasangan', ['p1','p1','p4','p4','s3','s3','s5','s5','s7','s7','dr','dr','we','we'], { concealed: true }, 20],
  ['Seragam Lengkap', ['s1','s2','s3','s2','s3','s4', ...x('s5',3), 's6','s7','s8','s9','s9'], {}, 27],
  ['Tiga Surat Besar', [...x('dg',3), ...x('dr',3), ...x('dw',3), 'm1','m2','m3','s5','s5'], {}, 32],
  ['Semua Angin', [...x('dg',3), ...x('dw',3), ...x('we',3), ...x('ws',3), 'ww','ww'], {}, 32],
  ['Semua Terminal', [...x('p1',3), ...x('s1',3), ...x('s9',3), ...x('m9',3), 'm1','m1'], {}, 35],
  ['Empat Angin Kecil', [...x('we',3), ...x('ws',3), ...x('wn',3), 'm1','m2','m3','ww','ww'], {}, 40],
  ['Empat Angin Besar', [...x('we',3), ...x('ws',3), ...x('ww',3), ...x('wn',3), 's5','s5'], {}, 45],
  ['13 Pusaka', ['p1','p9','s1','s9','m1','m1','m9','dg','dr','dw','we','ws','ww','wn'], { concealed: true }, 45],
  ['9 Pintu', [...x('m1',3),'m2','m3','m4','m5','m6','m7','m8', ...x('m9',3),'m1'], { concealed: true }, 45],
  ['Semua Kuartet', [...x('m2',4), ...x('p5',4), ...x('wn',4), ...x('dr',4), 's3','s3'], {}, 54],
  ['Menang dari dinding', ['m2','m3','m4','p5','p6','p7','s6','s7','s8', ...x('s1',3), 's9','s9'], { concealed: true, selfDrawn: true }, 5],
  ['Pasangan Joker', ['m1','m2','m3','p4','p5','p6','s7','s8','s9', ...x('we',3), 'jk','jk'], { seatWind: 1 }, 11],
  ['Joker isi deret', ['m1','jk','m3','p4','p5','p6','s7','s8','s9', ...x('dr',3), 'p2','p2'], {}, 4],
  ['Bunga merah sesuai kursi', ['m1','m2','m3','p4','p5','p6','s7','s8','s9', ...x('dr',3), 'p2','p2','f1','f2'], { seatWind: 0 }, 1+2+2+1+2],
]
for (const [name, tiles, ctx, want] of cases) {
  const r = evaluateTiles(tiles, ctx)
  assert.ok(r.ok, `${name}: ${r.reason}`)
  assert.equal(r.faan, want, `${name}: dapat ${r.faan} ${JSON.stringify(r.lines.map((l) => l.name + ' ' + l.points))}`)
}
assert.equal(evaluateTiles(['m1','m2','m3','p4','p5','p6','s7','s8','s9','dr','dr','dr','p2']).ok, false)
assert.equal(evaluateTiles(['m1','m2','m4','p4','p5','p6','s7','s8','s9','dr','dr','dr','p2','p3']).ok, false)
assert.deepEqual(handScores('orama108', { winner: 1, from: null, faan: 8 }), [0, 64, 0, 0])
assert.deepEqual(handScores('orama108', { winner: 1, from: 3, faan: 7 }), [7, 42, 7, 0])
assert.deepEqual(handScores('chicken', { winner: 0, from: null, faan: 0 }), [18, -6, -6, -6])
assert.deepEqual(handScores('chicken', { winner: 0, from: 2, faan: 0 }), [14, -4, -6, -4])
assert.equal(scoreCombos({ 9: 1, 20: 1, 21: 2, 26: 1 }).faan, 32)
assert.equal(scoreCombos({ 7: 1 }, { jokers: 1 }).faan, 10)
assert.equal(instantHand('4joker').faan, 10)
console.log('mahjong ok')
