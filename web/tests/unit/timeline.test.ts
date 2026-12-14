import { describe, expect, it } from 'vitest'
import { businessDay, dayWindow, HOUR, placeSlots, queueForecast, snapTime } from '~/utils/timeline'
import type { Slot } from '~/utils/timeline'

const { from, to } = dayWindow('2026-12-14', 4)
const slot = (key: string, start: number, end: number): Slot => ({ key, kind: 'reservasi', table: 1, start: from + start * HOUR, end: from + end * HOUR, title: key, sub: '' })

describe('dayWindow', () => {
  it('mulai jam pergantian hari WIB dan panjangnya 24 jam', () => {
    expect(new Date(from).toISOString()).toBe('2026-12-13T21:00:00.000Z')
    expect(to - from).toBe(24 * HOUR)
  })

  it('jam 01.00 masih milik malam sebelumnya', () => {
    expect(businessDay(Date.parse('2026-12-15T01:00:00+07:00'), 4)).toBe('2026-12-14')
    expect(businessDay(Date.parse('2026-12-15T04:00:00+07:00'), 4)).toBe('2026-12-15')
  })
})

describe('placeSlots', () => {
  it('menumpuk hanya yang bertabrakan', () => {
    const { slots, lanes } = placeSlots([slot('c', 4, 6), slot('a', 1, 3), slot('b', 2, 4)])
    expect(slots.map(s => [s.key, s.lane])).toEqual([['a', 0], ['b', 1], ['c', 0]])
    expect(lanes).toBe(2)
    expect(placeSlots([]).lanes).toBe(1)
  })
})

describe('snapTime', () => {
  it('membulatkan ke bawah per 30 menit dan tetap di hari itu', () => {
    expect(snapTime(0, 2.9)).toBe(2.5 * HOUR)
    expect(snapTime(0, -1)).toBe(0)
    expect(snapTime(0, 99)).toBe(23.5 * HOUR)
  })
})

describe('queueForecast', () => {
  const guest = (id: number, type_id: number | null = null) => ({ id, name: `T${id}`, pax: 4, type_id })
  const now = from + 10 * HOUR

  it('memakai meja yang paling cepat kosong, urut antrian', () => {
    const tables = [{ id: 1, type_id: 1, busyUntil: now + HOUR }, { id: 2, type_id: 1, busyUntil: 0 }]
    expect(queueForecast([guest(1), guest(2), guest(3)], tables, [], now).map(x => [x.table, (x.start - now) / HOUR])).toEqual([[2, 0], [1, 1], [2, 2]])
  })

  it('melewati meja yang sudah direservasi', () => {
    const booked = [{ table: 1, start: now + HOUR, end: now + 3 * HOUR }]
    expect(queueForecast([guest(1)], [{ id: 1, type_id: 1, busyUntil: 0 }], booked, now)[0]!.start).toBe(now + 3 * HOUR)
  })

  it('tidak menebak meja jam terbuka atau jenis yang tidak cocok', () => {
    expect(queueForecast([guest(1)], [{ id: 1, type_id: 1, busyUntil: null }], [], now)).toEqual([])
    expect(queueForecast([guest(1, 2)], [{ id: 1, type_id: 1, busyUntil: 0 }], [], now)).toEqual([])
  })
})
