import type { OptionLine } from '~/components/OptionSheet.vue'

/** Keranjang pesanan sebelum dikirim, dipakai HP tamu dan form pesanan staf. */
export interface CartLine {
  key: string
  product_id: number
  name: string
  options: Record<string, string[]>
  note: string
  qty: number
  price: number
}

export const optionText = (o: Record<string, string[]>): string => Object.values(o).flat().join(', ')

/** Tambah ke keranjang. Menu dengan pilihan dan catatan yang sama digabung jadi satu baris. */
export function addToCart(cart: CartLine[], p: { id: number, name: string, price: number }, line?: OptionLine, max = 99): CartLine[] {
  const options = line?.options ?? {}
  const note = line?.note.trim() ?? ''
  const key = `${p.id}|${optionText(options)}|${note}`
  const qty = line?.qty ?? 1
  if (cart.some(x => x.key === key)) {
    return cart.map(x => (x.key === key ? { ...x, qty: Math.min(max, x.qty + qty) } : x))
  }
  return [...cart, { key, product_id: p.id, name: p.name, options, note, qty, price: line?.price ?? p.price }]
}

/** Ubah jumlah satu baris. Turun sampai nol berarti dihapus. */
export function stepCart(cart: CartLine[], key: string, delta: number, max = 99): CartLine[] {
  return cart.map(x => (x.key === key ? { ...x, qty: Math.min(max, x.qty + delta) } : x)).filter(x => x.qty > 0)
}

export const cartTotal = (cart: CartLine[]): number => cart.reduce((a, x) => a + x.price * x.qty, 0)
export const cartCount = (cart: CartLine[]): number => cart.reduce((a, x) => a + x.qty, 0)
/** Bentuk yang diterima server. */
export const cartItems = (cart: CartLine[]) => cart.map(x => ({ product_id: x.product_id, qty: x.qty, options: x.options, note: x.note || undefined }))
