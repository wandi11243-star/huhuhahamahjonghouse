import { evaluateTiles, isFlower, sortTiles } from '~/utils/mahjong'

/** Semua ubin satu jenis dijadikan joker, misalnya 5 Karakter yang jadi joker di hand ini. */
export const makeJoker = (tiles: string[], type: string): string[] => sortTiles(tiles.map(t => (t === type ? 'jk' : t)))

/** Kebalikannya: n joker pertama dikembalikan jadi ubin aslinya. */
export function undoJoker(tiles: string[], type: string, n: number): string[] {
  let left = n
  return sortTiles(tiles.map(t => (t === 'jk' && left-- > 0 ? type : t)))
}

/** Jenis ubin yang ada di tangan, untuk pilihan joker. */
export const jokerChoices = (tiles: string[]): string[] => [...new Set(tiles.filter(t => t !== 'jk' && !isFlower(t)))]

/**
 * Angka 6 dan 9 di ubin terbalik mudah tertukar saat dibaca dari foto. Kalau tangannya belum menang dan menukar
 * satu ubin 6 atau 9 membuatnya menang, tukaran itu ditawarkan. Tidak pernah ditukar sendiri.
 */
export function flipHints(tiles: string[]): { from: string, to: string }[] {
  if (tiles.filter(t => !isFlower(t)).length < 14 || evaluateTiles(tiles).ok) {
    return []
  }
  return jokerChoices(tiles).filter(t => /^[mps][69]$/.test(t))
    .map(from => ({ from, to: from.charAt(0) + (from.endsWith('6') ? '9' : '6') }))
    .filter(h => evaluateTiles(swapOne(tiles, h.from, h.to)).ok)
}

/** Ubin yang hasilnya berbeda saat foto dibaca dua arah. Kosong di satu sisi berarti hanya satu bacaan yang melihatnya. */
export interface Doubt { has: string | null, maybe: string | null }

/** Jawaban pemain: ubin yang salah diganti, dibuang, atau ditambahkan. */
export function settle(tiles: string[], d: Doubt, useMaybe: boolean): string[] {
  if (!useMaybe) {
    return tiles
  }
  if (d.has && d.maybe) {
    return swapOne(tiles, d.has, d.maybe)
  }
  if (d.maybe) {
    return sortTiles([...tiles, d.maybe])
  }
  const i = tiles.indexOf(d.has ?? '')
  return tiles.filter((_, k) => k !== i)
}

export function swapOne(tiles: string[], from: string, to: string): string[] {
  const i = tiles.indexOf(from)
  return i < 0 ? tiles : sortTiles(tiles.map((t, k) => (k === i ? to : t)))
}
