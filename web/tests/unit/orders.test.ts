import { describe, expect, it } from 'vitest'
import { addToCart, cartCount, cartItems, cartTotal, stepCart } from '~/utils/cart'
import { orderMessage, orderPlace, recapMessage, waLink, waNumber } from '~/utils/vendor'

const teh = { id: 1, name: 'Es teh', price: 8000 }

describe('keranjang', () => {
  it('menggabung menu yang sama dan memisahkan pilihan yang berbeda', () => {
    let c = addToCart([], teh)
    c = addToCart(c, teh)
    c = addToCart(c, teh, { options: { Gula: ['Tawar'] }, qty: 2, note: ' ', price: 9000 })
    expect(c).toHaveLength(2)
    expect(cartCount(c)).toBe(4)
    expect(cartTotal(c)).toBe(34000)
    expect(cartItems(c)[1]).toEqual({ product_id: 1, qty: 2, options: { Gula: ['Tawar'] }, note: undefined })
  })

  it('tidak melewati batas dan menghapus baris di angka nol', () => {
    const c = addToCart(addToCart([], teh, { options: {}, qty: 9, note: '', price: 8000 }, 10), teh, { options: {}, qty: 5, note: '', price: 8000 }, 10)
    expect(c[0]?.qty).toBe(10)
    expect(stepCart(c, c[0]!.key, 1, 10)[0]?.qty).toBe(10)
    expect(stepCart(addToCart([], teh), c[0]!.key, -1)).toEqual([])
  })
})

describe('pesan WA tetangga', () => {
  it('merapikan nomor dan menolak nomor yang belum lengkap', () => {
    expect(waNumber('0812-3456-7890')).toBe('6281234567890')
    expect(waNumber('+62 812 3456 7890')).toBe('6281234567890')
    expect(waNumber('81234567890')).toBe('6281234567890')
    expect(waNumber('')).toBe('')
    expect(waNumber('0812')).toBe('')
    expect(waLink('081234567890', 'a b\n&')).toBe('https://wa.me/6281234567890?text=a%20b%0A%26')
  })

  it('memuat nomor pesanan, pilihan, dan catatan', () => {
    const place = orderPlace({ order_no: 12, place: 'Andi' })
    expect(place).toBe('#12 Andi')
    expect(orderPlace({ place: 'Meja 3' })).toBe('Meja 3')
    const t = orderMessage({ venue: 'Huhu Haha', place, type: 'bawa', at: '2027-01-02 05:10:00', items: [{ qty: 2, name: 'Bakso', options: 'Pedas', note: 'tanpa mi' }] })
    expect(t).toContain('Untuk: #12 Andi (bawa pulang)')
    expect(t).toContain('Jam: 12.10')
    expect(t).toContain('2x Bakso (Pedas)\n   Catatan: tanpa mi')
  })

  it('rekap memuat total, komisi, dan bagian tetangga', () => {
    const t = recapMessage('Huhu Haha', '2027-01-02', {
      id: 1, name: 'Bakso Apit', phone: '', commission_pct: 10, counts: { belum: 0, dikirim: 0, diproses: 1, diantar: 2, dihapus: 1 },
      items: [{ name: 'Bakso', options: null, price: 20000, qty: 3, total: 60000 }], gross: 60000, commission: 6000, payable: 54000, unpaid: 0,
    })
    expect(t).toContain('Sabtu, 2 Januari 2027')
    expect(t).toContain('3x Bakso = Rp60.000')
    expect(t).toContain('Komisi 10%: -Rp6.000')
    expect(t).toContain('*Bagian Bakso Apit: Rp54.000*')
    expect(t).toContain('1 pesanan dibatalkan')
  })
})
