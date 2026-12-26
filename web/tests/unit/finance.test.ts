import { describe, expect, it } from 'vitest'
import { codeProblem, suggestCode } from '~/utils/finance'

const used = ['1-100', '1-110', '1-200', ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `6-${n}00`)]

describe('kode akun', () => {
  it('suggests the first unused code of the type', () => {
    expect(suggestCode('aset', used)).toBe('1-300')
    expect(suggestCode('beban', used)).toBe('6-110')
  })

  it('explains what is wrong with a code', () => {
    expect(codeProblem('1-1300', 'aset', 'Aset', used)).toBe('Kode harus 1 angka, tanda strip, lalu 3 angka. Contoh: 1-300.')
    expect(codeProblem('6-120', 'aset', 'Aset', used)).toBe('Kode untuk jenis Aset diawali angka 1. Contoh: 1-300.')
    expect(codeProblem('1-120', 'beban', 'Beban', used)).toContain('diawali angka 5 atau 6')
    expect(codeProblem('1-200', 'aset', 'Aset', used)).toBe('Kode 1-200 sudah dipakai. Coba 1-300.')
    expect(codeProblem('1-300', 'aset', 'Aset', used)).toBe('')
    expect(codeProblem('5-300', 'beban', 'Beban', used)).toBe('')
  })
})
