import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { addDay, downloadCsv, rangePresets } from '~/utils/range'

const get = vi.fn()
vi.mock('~/composables/useApi', () => ({ useApi: () => ({ get }) }))
vi.mock('~/assets/logo.webp', () => ({ default: '/logo-bawaan.webp' }))

const { usePoll } = await import('~/composables/usePoll')

describe('range', () => {
  it('menggeser tanggal melewati batas bulan dan tahun', () => {
    expect(addDay('2026-03-01', -1)).toBe('2026-02-28')
    expect(addDay('2026-12-31', 1)).toBe('2027-01-01')
  })

  it('menyiapkan rentang laporan dari hari ini', () => {
    const p = Object.fromEntries(rangePresets('2026-03-10').map(([k, , a, b]) => [k, [a, b]]))
    expect(p.hari).toEqual(['2026-03-10', '2026-03-10'])
    expect(p.kemarin).toEqual(['2026-03-09', '2026-03-09'])
    expect(p['7']).toEqual(['2026-03-04', '2026-03-10'])
    expect(p.bulan).toEqual(['2026-03-01', '2026-03-10'])
    expect(p.lalu).toEqual(['2026-02-01', '2026-02-28'])
    expect(p['30']).toEqual(['2026-02-09', '2026-03-10'])
  })

  it('mengunduh CSV dengan BOM dan tanda kutip yang di-escape', async () => {
    let blob: Blob | undefined
    const click = vi.fn()
    vi.stubGlobal('URL', {
      createObjectURL: (b: Blob) => {
        blob = b
        return 'blob:x'
      },
    })
    const spy = vi.spyOn(document, 'createElement').mockReturnValue({ click, href: '', download: '' } as unknown as HTMLAnchorElement)
    downloadCsv('lap.csv', [['Nama', 'Nilai'], ['Teh "manis"', 5000], [null, undefined]])
    spy.mockRestore()
    vi.unstubAllGlobals()
    expect(click).toHaveBeenCalled()
    const bytes = new Uint8Array(await blob!.arrayBuffer())
    expect([...bytes.slice(0, 3)]).toEqual([0xEF, 0xBB, 0xBF])
    expect(new TextDecoder().decode(bytes.slice(3))).toBe('"Nama","Nilai"\n"Teh ""manis""","5000"\n"",""')
  })
})

describe('usePoll', () => {
  beforeEach(() => {
    get.mockReset()
    vi.useFakeTimers()
  })
  afterEach(() => vi.useRealTimers())

  function host(path: () => string, ms: number) {
    let api!: ReturnType<typeof usePoll<{ n: number }>>
    const w = mount(defineComponent({ setup() {
      api = usePoll<{ n: number }>(path, ms)
      return () => h('div')
    } }))
    return { w, api: () => api }
  }

  it('memuat saat dipasang, berkala, dan berhenti saat dilepas', async () => {
    get.mockResolvedValue({ n: 1 })
    const { w, api } = host(() => '/x', 1000)
    await flushPromises()
    expect(api().data.value).toEqual({ n: 1 })
    vi.advanceTimersByTime(1000)
    expect(get).toHaveBeenCalledTimes(2)
    w.unmount()
    vi.advanceTimersByTime(3000)
    expect(get).toHaveBeenCalledTimes(2)
  })

  it('tidak memanggil server selama alamat kosong, lalu memuat saat alamat diisi', async () => {
    get.mockResolvedValue({ n: 2 })
    const path = ref('')
    const { api } = host(() => path.value, 0)
    await flushPromises()
    expect(get).not.toHaveBeenCalled()
    path.value = '/y'
    await nextTick()
    await flushPromises()
    expect(get).toHaveBeenCalledWith('/y')
    expect(api().data.value).toEqual({ n: 2 })
  })

  it('menyimpan galat dari server', async () => {
    get.mockRejectedValue(new Error('putus'))
    const { api } = host(() => '/z', 0)
    await flushPromises()
    expect(api().error.value?.message).toBe('putus')
  })

  it('melewati polling yang bertumpuk dan mengambil data baru saat reload', async () => {
    let finish!: (value: { n: number }) => void
    get.mockReturnValueOnce(new Promise((resolve) => {
      finish = resolve
    }))
    get.mockResolvedValue({ n: 2 })
    const { w, api } = host(() => '/x', 1000)
    vi.advanceTimersByTime(3000)
    expect(get).toHaveBeenCalledTimes(1)

    const reload = api().reload()
    finish({ n: 1 })
    await reload
    expect(get).toHaveBeenCalledTimes(2)
    expect(api().data.value).toEqual({ n: 2 })
    w.unmount()
  })
})

describe('useVenue', () => {
  it('memakai logo bawaan sampai data venue datang, lalu memakai logo dan nama dari server', async () => {
    get.mockReset()
    let resolve!: (v: unknown) => void
    get.mockReturnValue(new Promise((r) => {
      resolve = r
    }))
    const { useVenue } = await import('~/composables/useVenue')
    const v = useVenue()
    expect(v.logo.value).toBe('/logo-bawaan.webp')
    expect(v.name.value).toBe('Huhuhaha Mahjong House')
    resolve({ name: 'Huhu Haha', logo: 'data:image/webp;base64,AA' })
    await flushPromises()
    expect(v.logo.value).toBe('data:image/webp;base64,AA')
    expect(useVenue().name.value).toBe('Huhu Haha')
    expect(get).toHaveBeenCalledTimes(1)
  })
})
