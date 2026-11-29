// Uji pembukuan, deposit, loyalty, tutup hari lewat API pada database kosong.
import assert from 'node:assert'
const BASE = process.env.BASE || 'http://127.0.0.1:8788'
const client = () => {
  let cookie = ''
  return async (path, body) => {
    const r = await fetch(BASE + '/api' + path, { method: body ? 'POST' : 'GET',
      headers: { ...(body ? { 'content-type': 'application/json' } : {}), cookie }, body: body ? JSON.stringify(body) : undefined })
    const sc = r.headers.getSetCookie?.() || []
    if (sc.length) cookie = sc.map((c) => c.split(';')[0]).join('; ')
    const data = await r.json().catch(() => null)
    return { status: r.status, data }
  }
}
const ok = (r, msg) => { assert.equal(r.status, 200, `${msg}: ${JSON.stringify(r.data)}`); return r.data }
const O = client()
ok(await O('/staff/setup', { name: 'Pemilik', pin: '111111' }), 'setup')
ok(await O('/pos/staff', { name: 'Sari', pin: '222222' }), 'kasir')
const K = client(); ok(await K('/staff/login', { id: 2, pin: '222222' }), 'login kasir')
const day = (await O('/pos/finance/close')).data.day

// modal awal dan stok
ok(await O('/pos/finance/cash', { type: 'modal', amount: 5000000, method: 'bank', memo: 'Modal awal' }), 'modal')
ok(await O('/pos/finance/cash', { type: 'pindah', amount: 500000, direction: 'ke_kas', memo: 'Uang laci' }), 'pindah')
ok(await K('/pos/purchases', { product_id: 1, qty: 40, total: 160000, method: 'tunai', supplier: 'Pasar' }), 'beli jahe')
ok(await K('/pos/purchases', { product_id: 7, qty: 20, total: 120000, method: 'bank' }), 'beli kopi')
assert.equal((await K('/pos/purchases', { product_id: 12, qty: 1, total: 1 })).status, 404, 'tidak bisa beli produk tetangga')

// member dan deposit
const P = [client(), client(), client()]
for (const [i, c] of P.entries()) ok(await c('/member/register', { name: 'Pemain ' + i, nickname: 'P' + i, phone: '0811000000' + i, pin: '12345' + i, agreed: true }), 'daftar')
const mem = (await K('/pos/members')).data
const id = (n) => mem.find((m) => m.nickname === n).id
assert.match(mem[0].member_code, /^[A-Z2-9]{6}$/)
const top = ok(await K(`/pos/members/${id('P0')}/topup`, { amount: 500000, method: 'tunai' }), 'topup')
assert.equal(top.bonus, 50000); assert.equal(top.balance, 550000)
ok(await K(`/pos/members/${id('P1')}/topup`, { amount: 600000, method: 'qris' }), 'topup qris')
assert.equal((await K(`/pos/members/${id('P1')}/topup`, { amount: 2000000, method: 'tunai' })).status, 409, 'batas saldo')
assert.equal((await K(`/pos/members/${id('P1')}/topup`, { amount: 10000, method: 'tunai' })).status, 400, 'minimal')
assert.equal((await K(`/pos/members/${id('P0')}/refund`, { amount: 1000, method: 'tunai', reason: 'coba' })).status, 403, 'kasir tidak bisa refund')
const wallet = (await P[0]('/member/wallet')).data
assert.equal(wallet.balance, 550000); assert.equal(wallet.tier.name, 'Member')
assert(!JSON.stringify((await client()('/public/player/P0')).data).includes('550'), 'saldo tidak bocor ke profil publik')

// meja dengan member, minuman, makanan tetangga
const b1 = ok(await K('/pos/tables/1/start', { member_id: id('P0') }), 'mulai').bill_id
assert.equal((await K(`/pos/bills/${b1}/items`, { product_id: 1, qty: 4 })).status, 400, 'pilihan wajib')
ok(await K(`/pos/bills/${b1}/items`, { product_id: 1, qty: 4, options: { Gula: ['Normal'] } }), 'jahe')
ok(await K(`/pos/bills/${b1}/items`, { product_id: 12, qty: 2, options: { Pedas: ['Pedas'] } }), 'bakso')
ok(await K(`/pos/bills/${b1}/custom`, { name: 'Sewa kartu', price: 5000 }), 'custom')
const sess = (await K(`/pos/bills/${b1}`)).data.session_id
ok(await K(`/pos/sessions/${sess}/stop`, {}), 'stop')
let bill = (await K(`/pos/bills/${b1}`)).data
// minimal 1 jam: tarif hari kerja, akhir pekan, atau happy hour tergantung jam uji
assert([40000, 50000, 60000].includes(bill.table_amount), 'sewa ' + bill.table_amount)
assert.equal(bill.self_amount, 48000); assert.equal(bill.partner_amount, 40000); assert.equal(bill.other_amount, 5000)
const T = bill.total
// bayar tidak pas ditolak, PIN salah ditolak, saldo kurang ditolak
assert.equal((await K(`/pos/bills/${b1}/pay`, { payments: [{ method: 'tunai', amount: T - 1 }] })).status, 400)
assert.equal((await K(`/pos/bills/${b1}/pay`, { payments: [{ method: 'deposit', amount: T, member_id: id('P0'), pin: '000000' }] })).status, 401)
assert.equal((await K(`/pos/bills/${b1}/pay`, { payments: [{ method: 'deposit', amount: T, member_id: id('P2'), pin: '123452' }] })).status, 409)
const half = Math.floor(T / 2)
bill = ok(await K(`/pos/bills/${b1}/pay`, { payments: [
  { method: 'deposit', amount: half, member_id: id('P0'), pin: '123450' },
  { method: 'deposit', amount: 30000, member_id: id('P1'), pin: '123451' },
  { method: 'tunai', amount: T - half - 30000, cash_received: 200000 },
] }), 'bayar campur')
assert.equal(bill.status, 'paid'); assert.equal(bill.method, 'campur')
assert.equal((await K(`/pos/bills/${b1}/pay`, { payments: [{ method: 'tunai', amount: T }] })).status, 409, 'tidak bisa bayar dua kali')
const w0 = (await P[0]('/member/wallet')).data
assert.equal(w0.balance, 550000 - half)
assert(w0.points > 0, 'poin bertambah')
const w1 = (await P[1]('/member/wallet')).data
assert.equal(w1.points, Math.floor(30000 * ((T - 40000) / T) / 10000))

// hadiah loyalty
ok(await O(`/pos/members/${id('P0')}/points`, { points: 30, note: 'Bonus pembukaan' }), 'koreksi poin')
const b2 = ok(await K('/pos/bills', { label: 'Bawa pulang', member_id: id('P0') }), 'bill 2').bill_id
const ptsBefore = (await P[0]('/member/wallet')).data.points
bill = ok(await K(`/pos/bills/${b2}/reward`, { reward_id: 1 }), 'tukar')
assert.equal(bill.total, 0, 'jahe gratis')
assert.equal((await P[0]('/member/wallet')).data.points, ptsBefore - 15)
ok(await K(`/pos/bills/${b2}/adjustments/${bill.adjustment_id}/remove`, {}), 'batal tukar')
assert.equal((await P[0]('/member/wallet')).data.points, ptsBefore)
ok(await K(`/pos/bills/${b2}/reward`, { reward_id: 1 }), 'tukar lagi')
bill = ok(await K(`/pos/bills/${b2}/items`, { product_id: 7, qty: 1, options: { 'Gula aren': ['Normal'] } }), 'kopi')
bill = ok(await K(`/pos/bills/${b2}/pay`, { payments: [{ method: 'qris', amount: bill.total }] }), 'bayar qris')

// diskon pemilik, kasir ditolak
const b3 = ok(await K('/pos/bills', { label: 'Tamu' }), 'b3').bill_id
ok(await K(`/pos/bills/${b3}/items`, { product_id: 7, qty: 2, options: { 'Gula aren': ['Sedikit'] } }), 'kopi 2')
assert.equal((await K(`/pos/bills/${b3}/discount`, { amount: 5000 })).status, 403)
bill = ok(await O(`/pos/bills/${b3}/discount`, { amount: 5000 }), 'diskon')
assert.equal(bill.total, 27000)
bill = ok(await K(`/pos/bills/${b3}/pay`, { payments: [{ method: 'tunai', amount: 27000, cash_received: 50000 }] }), 'b3 bayar')

// batal tagihan lunas: deposit kembali, poin ditarik, stok kembali
const stockBefore = (await K('/pos/products')).data.find((p) => p.id === 7).stock
ok(await O(`/pos/bills/${b3}/void`, { reason: 'Salah input' }), 'void b3')
assert.equal((await K('/pos/products')).data.find((p) => p.id === 7).stock, stockBefore + 2)

// biaya, setor tetangga, refund
ok(await K('/pos/finance/cash', { type: 'biaya', account: '6-500', amount: 25000, method: 'tunai', memo: 'Beli es batu' }), 'biaya kasir')
assert.equal((await K('/pos/finance/cash', { type: 'prive', amount: 1, method: 'tunai', memo: 'coba' })).status, 403)
ok(await O('/pos/partners/1/settle', { method: 'tunai' }), 'setor tetangga')
ok(await O(`/pos/members/${id('P1')}/refund`, { amount: 100000, method: 'bank', reason: 'Pindah kota' }), 'refund')
ok(await K('/pos/products/1/stock', { qty: -2, reason: 'Terbuang' }), 'stok buang')

// neraca seimbang, deposit cocok
const bs = (await O(`/pos/finance/balance?to=${day}`)).data
assert(bs.balanced, `neraca ${bs.total_assets} vs ${bs.total_liabilities}+${bs.total_equity}`)
assert.equal(bs.deposit_check.ledger, bs.deposit_check.members, 'deposit buku besar = saldo member')
const js = (await O(`/pos/finance/journals?from=${day}&to=${day}`)).data
for (const j of js) assert.equal(j.lines.reduce((a, l) => a + l.debit - l.credit, 0), 0, 'jurnal ' + j.id)
const pl = (await O(`/pos/finance/pl?from=${day}&to=${day}`)).data
assert.equal(pl.net, pl.gross - pl.total_opex)
const sales = (await K(`/pos/report/sales?from=${day}&to=${day}`)).data
assert.equal(sales.totals.bills, 2); assert.equal(sales.voids.n, 1)
assert.equal((await K('/pos/report/sales?from=2026-01-01&to=2026-01-31')).status, 403)

// tutup hari: selisih kas dibukukan, hari terkunci, pemilik buka lagi
const pre = (await K('/pos/finance/close')).data
const closed = ok(await K('/pos/finance/close', { cash_counted: pre.cash_system - 2000, qris_counted: pre.qris_system, note: 'kurang 2rb' }), 'tutup')
assert.equal(closed.record.cash_counted - closed.record.cash_system, -2000)
assert.equal((await K(`/pos/members/${id('P2')}/topup`, { amount: 100000, method: 'tunai' })).status, 409, 'hari terkunci')
assert.equal((await K('/pos/finance/reopen', { day })).status, 403)
ok(await O('/pos/finance/reopen', { day }), 'buka lagi')
const after = (await O(`/pos/finance/balance?to=${day}`)).data
assert(after.balanced)
const kas = after.assets.find((a) => a.code === '1-100').balance
assert.equal(kas, pre.cash_system - 2000, 'kas setelah selisih')
console.log('ringkas', { total_kasir: sales.totals.total, laba: pl.net, aset: after.total_assets, kas })
console.log('finance OK')
