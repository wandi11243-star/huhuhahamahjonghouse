import { describe, expect, it } from 'vitest'
import { evaluateTiles, questionsFor, tileFace } from '~/utils/mahjong'
import { ApiError } from '~/utils/api-error'
import { useSupervisor } from '~/composables/useSupervisor'
import type { Approval } from '~/composables/useSupervisor'

describe('tileFace', () => {
  it('memberi wajah untuk tiap jenis ubin', () => {
    expect(tileFace('jk')).toMatchObject({ top: 'J', tone: 'red' })
    expect(tileFace('m3')).toMatchObject({ top: '三', bottom: '萬', tone: 'red' })
    expect(tileFace('we')).toMatchObject({ top: '東', bottom: 'E' })
    expect(tileFace('dr')).toMatchObject({ top: '中', tone: 'red' })
    expect(tileFace('dg')).toMatchObject({ top: '發', tone: 'green' })
    expect(tileFace('dw')).toMatchObject({ frame: true })
    expect(tileFace('p5')).toMatchObject({ top: '5', suit: 'p', tone: 'blue' })
    expect(tileFace('s7')).toMatchObject({ top: '7', suit: 's', tone: 'green' })
  })
})

describe('questionsFor', () => {
  const hand = ['m1', 'm2', 'm3', 'p4', 'p5', 'p6', 's6', 's7', 's8', 's3', 's4', 's5', 'p5', 'p5']

  it('hanya menanyakan hal yang mengubah skor', () => {
    const qs = questionsFor(hand, {})
    for (const q of qs) {
      expect(q.yes).not.toBe(q.no)
      expect(q.yes).toBe(evaluateTiles(hand, { noFlowers: true, [q.key]: true }).faan)
      expect(q.no).toBe(evaluateTiles(hand, { noFlowers: true, [q.key]: false }).faan)
    }
  })

  it('tidak pernah menanyakan bunga: dibaca dari ubin yang diketuk', () => {
    expect(questionsFor(hand, {}).map(q => q.key)).not.toContain('noFlowers')
    const withFlower = [...hand.slice(0, 13), 'f1']
    expect(questionsFor(withFlower, {}).some(q => q.key === 'noFlowers')).toBe(false)
  })
})

describe('useSupervisor', () => {
  const need = new ApiError('Diskon perlu persetujuan supervisor. Minta supervisor memasukkan PIN.', 403, 'dilarang')

  it('langsung jalan kalau tidak perlu persetujuan', async () => {
    const { withSup, prompt } = useSupervisor()
    await expect(withSup(a => Promise.resolve(a ?? 'tanpa'))).resolves.toBe('tanpa')
    expect(prompt.value).toBeNull()
  })

  it('meminta supervisor lalu mengulang dengan PIN', async () => {
    const { withSup, prompt } = useSupervisor()
    const calls: (Approval | undefined)[] = []
    const run = withSup((a) => {
      calls.push(a)
      return a ? Promise.resolve('ok') : Promise.reject(need)
    })
    await new Promise(r => setTimeout(r, 0))
    expect(prompt.value?.message).toContain('supervisor')
    prompt.value?.ok({ staff_id: 2, pin: '1234' })
    await expect(run).resolves.toBe('ok')
    expect(calls).toEqual([undefined, { staff_id: 2, pin: '1234' }])
    expect(prompt.value).toBeNull()
  })

  it('batal bila supervisor menutup dialog', async () => {
    const { withSup, prompt } = useSupervisor()
    const run = withSup(() => Promise.reject(need))
    await new Promise(r => setTimeout(r, 0))
    prompt.value?.cancel()
    await expect(run).rejects.toThrow('Dibatalkan.')
  })

  it('meneruskan error lain apa adanya', async () => {
    const { withSup, prompt } = useSupervisor()
    await expect(withSup(() => Promise.reject(new ApiError('PIN salah', 422, 'validasi')))).rejects.toThrow('PIN salah')
    expect(prompt.value).toBeNull()
  })
})
