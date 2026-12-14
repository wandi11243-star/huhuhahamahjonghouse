import { describe, expect, it } from 'vitest'
import { currentPeople, dueShares, fromClock, groupSitters, leftAt, minutesOf, splitBill, toClock, undoLeave } from '~/utils/split'
import type { SplitPerson } from '~/utils/split'

const H = 3600e3
const start = Date.parse('2026-12-14T12:00:00Z') // 19:00 WIB
const person = (name: string, from: number, to: number | null): SplitPerson => ({ name, memberId: null, spans: [[start + from * H, to === null ? null : start + to * H]] })
const bill = (hours: number, table: number, total = table, items: { amount: number, owner: number | null }[] = []) => ({ start, end: start + hours * H, total, table, items })

describe('splitBill', () => {
  it('membagi rata kalau semua duduk penuh', () => {
    expect(splitBill([0, 1, 2, 3].map(i => person(`P${i}`, 0, null)), bill(3, 120000))).toEqual([30000, 30000, 30000, 30000])
  })

  it('bagian yang pulang duluan tetap walau yang lain lanjut main', () => {
    const people = [person('A', 0, 1), person('B', 0, null), person('C', 0, null), person('D', 0, null)]
    // Jam pertama Rp40.000 dibagi 4, jam berikutnya dibagi 3.
    expect(splitBill(people, bill(1, 40000))[0]).toBe(10000)
    expect(splitBill(people, bill(4, 160000))).toEqual([10000, 50000, 50000, 50000])
  })

  it('menaruh pesanan ke pemiliknya dan sisanya dibagi rata', () => {
    const people = [person('A', 0, null), person('B', 0, null)]
    expect(splitBill(people, bill(1, 40000, 70000, [{ amount: 20000, owner: 1 }, { amount: 10000, owner: null }]))).toEqual([25000, 45000])
  })

  it('jumlahnya selalu pas dengan total setelah diskon dan pajak', () => {
    const people = [person('A', 0, 0.7), person('B', 0.3, null), person('C', 0, null)]
    for (const total of [1, 99, 33333, 100001, 123457]) {
      const out = splitBill(people, bill(2.3, 92000, total, [{ amount: 7000, owner: 0 }]))
      expect(out.reduce((a, b) => a + b, 0)).toBe(total)
      expect(out.every(v => v >= 0 && Number.isInteger(v))).toBe(true)
    }
  })

  it('tetap punya hasil kalau tagihan kosong, tanpa orang, atau tanpa waktu', () => {
    expect(splitBill([], bill(1, 1000))).toEqual([])
    expect(splitBill([person('A', 0, null)], bill(0, 0))).toEqual([0])
    expect(splitBill([person('A', 0, 0), person('B', 0, 0)], bill(1, 1000))).toEqual([500, 500])
  })
})

describe('dueShares', () => {
  const pay = (name: string, amount: number, hour: number) => ({ id: 1, name, amount, at: start + hour * H })
  const sum = (l: { due: number }[]) => l.reduce((a, x) => a + x.due, 0)

  it('yang sudah bayar lalu pulang tidak ditagih lagi walau tarif berikutnya naik', () => {
    const people = [person('A', 0, 1), person('B', 0, null), person('C', 0, null), person('D', 0, null)]
    const out = dueShares(people, bill(4, 250000), [pay('a ', 10000, 1)])
    expect(out[0]).toEqual({ share: 10000, paid: 10000, due: 0 })
    expect(out.slice(1).map(x => x.due)).toEqual([80000, 80000, 80000])
  })

  it('yang bayar tapi lanjut main hanya menambah kekurangannya', () => {
    const out = dueShares([person('A', 0, null), person('B', 0, null)], bill(2, 80000), [pay('A', 10000, 1)])
    expect(out).toEqual([{ share: 40000, paid: 10000, due: 30000 }, { share: 40000, paid: 0, due: 40000 }])
  })

  it('kelebihan bayar satu orang mengurangi bagian yang lain', () => {
    const out = dueShares([person('A', 0, null), person('B', 0, null), person('C', 0, null)], bill(2, 90000), [pay('A', 50000, 1)])
    expect(out.map(x => x.due)).toEqual([0, 20000, 20000])
  })

  it('tagihan yang bertambah setelah semua bayar dibagi lagi, dan yang lebih tidak ditagih', () => {
    const people = [person('A', 0, null), person('B', 0, null)]
    const paid = [pay('A', 20000, 1), pay('B', 20000, 1)]
    expect(dueShares(people, bill(1, 40000), paid).map(x => x.due)).toEqual([0, 0])
    expect(sum(dueShares(people, bill(1, 40000, 48000, [{ amount: 8000, owner: 0 }]), paid))).toBe(8000)
    expect(sum(dueShares(people, bill(1, 30000), paid))).toBe(0)
  })
})

describe('undoLeave', () => {
  it('hanya menghapus jam pulang yang terisi karena pembayarannya', () => {
    const state = { people: [person('A', 0, 1), person('B', 0, 1)], owners: {}, seen: [] }
    const back = (name: string, hour: number) => undoLeave(state, { id: 1, name, amount: 1, at: start + hour * H }).people.map(leftAt)
    expect(back('A', 1)).toEqual([null, start + H])
    expect(back('A', 2)).toEqual([start + H, start + H])
  })
})

describe('currentPeople', () => {
  const at = (h: number): string => new Date(start + h * H).toISOString()
  const ani = { member_id: 1, name: 'Ani', joined_at: at(0), left_at: at(1) }
  const first = { name: '', memberId: null }

  it('mengikuti catatan kursi terbaru, kecuali jam yang sudah diubah kasir', () => {
    const state = (edited: boolean) => ({ people: [{ name: 'Ani', memberId: 1, key: 'm1', edited, spans: [[start, null]] as [number, number | null][] }], owners: {}, seen: ['m1'] })
    expect(currentPeople(state(false), [ani], start, [], first)[0]!.spans[0]![1]).toBe(start + H)
    expect(currentPeople(state(true), [ani], start, [], first)[0]!.spans[0]![1]).toBeNull()
  })

  it('menambah yang baru scan, dan yang dihapus kasir tidak muncul lagi', () => {
    const budi = { member_id: 2, name: 'Budi', joined_at: at(1), left_at: null }
    expect(currentPeople({ people: [], owners: {}, seen: ['m1'] }, [ani, budi], start, [], first).map(p => p.name)).toEqual(['Budi'])
  })

  it('orang yang sudah bayar selalu tampil', () => {
    const people = currentPeople(null, [ani], start, [{ id: 1, name: 'Pak Tamu', amount: 5000, at: start + H }], first)
    expect(people.map(p => p.name)).toEqual(['Ani', 'Pak Tamu'])
  })
})

describe('groupSitters', () => {
  const row = (name: string, member_id: number | null, joined_at: string, left_at: string | null) => ({ name, member_id, joined_at, left_at })

  it('menggabungkan orang yang pindah kursi atau ikut game berikutnya', () => {
    const now = start + 3 * H
    const people = groupSitters([
      row('Ani', 1, '2026-12-14 12:00:00.000', '2026-12-14 13:00:00.000'),
      row('Budi', null, '2026-12-14 12:00:00.000', '2026-12-14 12:00:20.000'),
      row('Ani', 1, '2026-12-14 14:00:00.000', null),
    ], start)
    expect(people).toHaveLength(1)
    expect(minutesOf(people[0]!, start, now)).toBe(120)
  })
})

describe('scan di awal', () => {
  it('selisih scan beberapa menit dihitung sejak meja mulai, yang lebih telat tidak', () => {
    const at = (min: number): string => new Date(start + min * 60e3).toISOString()
    const people = groupSitters([1, 4, 10, 60].map((m, i) => ({ name: `P${i}`, member_id: i + 1, joined_at: at(m), left_at: null })), start)
    expect(people.map(p => minutesOf(p, start, start + 2 * H))).toEqual([120, 120, 120, 60])
  })
})

describe('jam WIB', () => {
  it('membaca jam lewat tengah malam sebagai hari berikutnya', () => {
    expect(toClock(start)).toBe('19:00')
    expect(fromClock('21:30', start)).toBe(start + 2.5 * H)
    expect(fromClock('01:00', start)).toBe(start + 6 * H)
  })

  it('jam mulai di menit yang sama tidak mundur sebelum meja mulai', () => {
    expect(fromClock('19:00', start + 40e3)).toBe(start + 40e3)
  })
})
