// Uji fitur v4 lewat API: game dan skor, harga meja, pesanan HP, voucher, paket jam, DP, shift, supervisor.
// Pakai: node tests/mem.mjs tests/v4.mjs
import assert from 'node:assert'
const BASE = process.env.BASE || 'http://127.0.0.1:8788'
const client = () => {
  let cookie = ''
  return async (path, body) => {
    const r = await fetch(BASE + '/api' + path, { method: body ? 'POST' : 'GET',
      headers: { ...(body ? { 'content-type': 'application/json' } : {}), cookie }, body: body ? JSON.stringify(body) : undefined })
    const sc = r.headers.getSetCookie?.() || []
    if (sc.length) cookie = sc.map((c) => c.split(';')[0]).join('; ')
    return { status: r.status, data: await r.json().catch(() => null) }
  }
}
const ok = (r, msg) => { assert.equal(r.status, 200, `${msg}: ${JSON.stringify(r.data)}`); return r.data }
const no = (r, status, msg) => { assert.equal(r.status, status, `${msg}: ${r.status} ${JSON.stringify(r.data)}`); return r.data }

const O = client()
ok(await O('/staff/setup', { name: 'Pemilik', pin: '111111', phone: '081200000001' }), 'setup')
ok(await O('/pos/staff', { name: 'Sari', pin: '222222', role: 'kasir', phone: '081200000002' }), 'kasir')
ok(await O('/pos/staff', { name: 'Dewi', pin: '333333', role: 'kasir', supervisor: true }), 'supervisor')
ok(await O('/pos/staff', { name: 'Joko', pin: '444444', role: 'floor' }), 'floor')
const K = client(); ok(await K('/staff/login', { phone: '081200000002', pin: '222222' }), 'login HP kasir')
const F = client(); ok(await F('/staff/login', { id: 4, pin: '444444' }), 'login floor')
ok(await O('/pos/finance/cash', { type: 'modal', amount: 3000000, method: 'tunai', memo: 'Modal' }), 'modal')
for (const id of [1, 6, 7]) ok(await O('/pos/purchases', { product_id: id, qty: 30, total: 120000, method: 'tunai' }), 'stok')

// member
const P = [client(), client(), client(), client()]
const ids = []
for (let i = 0; i < 4; i++) {
  ok(await P[i]('/member/register', { name: `Pemain ${i}`, nickname: `Main${i}`, phone: `08130000000${i}`, pin: `55555${i}`, agreed: true }), 'daftar')
  ids.push((await P[i]('/member/me')).data.id)
}

// staf lantai tidak memegang uang
no(await F('/pos/finance/close'), 403, 'floor tutup hari')
no(await F('/pos/members/1/topup', { amount: 100000, method: 'tunai' }), 403, 'floor topup')

// ---------- meja paket dan perpanjang ----------
const pk = ok(await K('/pos/tables'), 'meja').packages
const b1 = ok(await K('/pos/tables/1/start', { mode: 'paket', package_id: pk[0].id, member_id: ids[0] }), 'mulai paket').bill_id
let tables = ok(await K('/pos/tables'), 'meja')
const m1 = tables.tables.find((t) => t.id === 1)
assert.equal(m1.mode, 'paket'); assert.equal(m1.charge.remaining_min, 180)
ok(await K(`/pos/sessions/${m1.session_id}/extend`, { minutes: 30 }), 'perpanjang')
assert.equal(ok(await K('/pos/tables'), 'meja').tables.find((t) => t.id === 1).charge.remaining_min, 210)
no(await K('/pos/tables/6/start', { mode: 'paket', package_id: pk[0].id }), 400, 'paket regular di meja VIP')
const b2 = ok(await K('/pos/tables/2/start', { mode: 'jam', minutes: 120 }), 'mulai jam').bill_id

// ---------- game: duduk, catat hand, kong, penalti ----------
for (let i = 0; i < 4; i++) ok(await P[i]('/play/join', { code: 'm1-k7q2', seat: i }), 'duduk')
let view = ok(await P[0]('/play/table/m1-k7q2'), 'lihat meja')
assert.equal(view.game.seats.filter((s) => !s.empty).length, 4)
assert.equal(view.game.rule.key, 'orama108')
assert(view.seated)
ok(await P[0]('/play/setup', { code: 'm1-k7q2', first_dealer: 1 }), 'dealer pertama')
// hand 1: kursi 2 menang tarik sendiri dari ubin
const tiles = ['m1','m2','m3','p4','p5','p6','s6','s7','s8','s3','s4','s5','p5','p5']
const pv = ok(await P[2]('/play/preview', { code: 'm1-k7q2', kind: 'menang', winner: 2, from: null, input: { mode: 'tiles', tiles, concealed: true } }), 'pratinjau')
assert.equal(pv.faan, 7) // 4 deret 2, menang dari dinding 3, tanpa joker 2
let r = ok(await P[2]('/play/hand', { code: 'm1-k7q2', kind: 'menang', winner: 2, from: null, input: { mode: 'tiles', tiles, concealed: true } }), 'hand 1')
assert.deepEqual(r.game.hands[0].scores, [0, 0, 8 * pv.faan, 0])
// hand 2: kursi 0 makan buangan kursi 3, dari daftar kombinasi
r = ok(await P[0]('/play/hand', { code: 'm1-k7q2', kind: 'menang', winner: 0, from: 3, input: { mode: 'combos', picks: { 3: 1, 21: 1, 26: 1 } } }), 'hand 2')
assert.deepEqual(r.game.hands[0].scores, [36, 6, 6, 0])
no(await P[0]('/play/hand', { code: 'm1-k7q2', kind: 'menang', winner: 0, from: 3, input: { mode: 'combos', picks: { 1: 1 } } }), 400, 'kurang dari 5 poin')
ok(await P[1]('/play/hand', { code: 'm1-k7q2', kind: 'kong', seat: 1, kong: 'tertutup' }), 'kong')
ok(await P[1]('/play/hand', { code: 'm1-k7q2', kind: 'penalti', seat: 3, note: 'Salah hu' }), 'penalti')
ok(await P[1]('/play/hand', { code: 'm1-k7q2', kind: 'seri' }), 'seri')
view = ok(await P[0]('/play/table/m1-k7q2'), 'lihat')
assert.equal(view.game.position.no, 4, 'hand ke-4 setelah 2 menang dan 1 seri')
assert.equal(view.game.position.dealer, (1 + 3) % 4)
const tot = view.game.seats.map((s) => s.total)
assert.deepEqual(tot, [36 + 5, 6 + 6 + 5, 8 * pv.faan + 6 + 5, 0])
// batal hand terakhir oleh pencatat
const last = view.game.hands[0]
ok(await P[1](`/play/hand/${last.id}/cancel`, {}), 'batal seri')
no(await P[0](`/play/hand/${view.game.hands[1].id}/cancel`, {}), 403, 'bukan pencatat')
// hand besar menunggu cek staf
r = ok(await P[3]('/play/hand', { code: 'm1-k7q2', kind: 'menang', winner: 3, from: null, input: { mode: 'tiles', tiles: ['dg','dg','dg','dr','dr','dr','dw','dw','dw','m1','m2','m3','s5','s5'], concealed: false } }), 'hand besar')
assert.equal(r.game.hands[0].status, 'tunda')
let lb = ok(await P[0]('/public/leaderboard?period=malam'), 'peringkat')
assert.equal(lb.rows.find((x) => x.member_id === ids[3])?.points || 0, 0, 'hand tunda belum masuk peringkat')
const checks = ok(await O('/pos/checks/game'), 'cek game')
assert.equal(checks.pending.length, 1)
ok(await K(`/pos/hands/${checks.pending[0].id}/approve`, {}), 'setujui')
lb = ok(await P[0]('/public/leaderboard?period=malam'), 'peringkat')
assert.equal(lb.rows[0].member_id, ids[3])
// staf memperbaiki hand
const g = ok(await K(`/pos/games/${view.game.id}`), 'game staf')
const h2 = g.hands.find((h) => h.no === 2 && h.kind === 'menang')
ok(await K(`/pos/hands/${h2.id}/edit`, { kind: 'menang', winner: 0, from: 3, input: { mode: 'combos', picks: { 8: 1, 26: 1 } } }), 'perbaiki')
assert(ok(await K(`/pos/games/${view.game.id}`), 'game').log.some((l) => l.text.includes('memperbaiki')))
// tamu
ok(await O('/pos/tables/3/start', {}), 'meja 3')
ok(await P[0]('/play/leave', {}), 'pindah')
ok(await P[0]('/play/join', { code: 'm3-t8d3' }), 'duduk meja 3')
ok(await P[0]('/play/guest', { code: 'm3-t8d3', seat: 1, name: 'Om Budi' }), 'tamu')
view = ok(await P[0]('/play/table/m3-t8d3'), 'meja 3')
assert.equal(view.game.seats[1].guest, 'Om Budi')

// ---------- pesanan dari HP tamu ----------
const menu = ok(await client()('/play/menu'), 'menu')
assert(menu.products.length > 10)
const anon = client()
no(await anon('/play/order', { code: 'm4-h2v6', items: [{ product_id: 6, qty: 1 }] }), 409, 'meja belum dibuka')
no(await anon('/play/order', { code: 'm1-k7q2', items: [{ product_id: 6, qty: 1 }] }), 400, 'pilihan wajib')
ok(await anon('/play/order', { code: 'm1-k7q2', items: [{ product_id: 6, qty: 2, options: { Manis: ['Tawar'] } }, { product_id: 12, qty: 1, options: { Pedas: ['Pedas'] } }], name: 'Meja 1' }), 'pesan HP')
let orders = ok(await F('/pos/orders'), 'pesanan').rows
const waiting = orders.filter((o) => o.status === 'menunggu')
assert.equal(waiting.length, 2)
let bill = ok(await K(`/pos/bills/${b1}`), 'tagihan')
assert.equal(bill.self_amount, 0, 'pesanan menunggu belum ditagih')
ok(await F('/pos/orders/confirm', { ids: waiting.map((w) => w.id), accept: true }), 'konfirmasi')
orders = ok(await F('/pos/orders?station=bar'), 'bar').rows
assert.equal(orders[0].status, 'baru')
ok(await F('/pos/orders/status', { ids: [orders[0].id], status: 'siap' }), 'siap')
ok(await F('/pos/orders/status', { ids: [orders[0].id], status: 'diantar' }), 'antar')
ok(await anon('/play/call', { code: 'm1-k7q2', kind: 'tagihan' }), 'minta tagihan')
assert.equal(ok(await K('/pos/tables'), 't').tables.find((t) => t.id === 1).calls.length, 1)
const est = ok(await anon('/play/bill/m1-k7q2'), 'perkiraan')
assert(est.estimate >= est.table.amount)

// ---------- voucher dan paket jam ----------
ok(await O(`/pos/members/${ids[0]}/points`, { points: 200, note: 'Uji' }), 'poin')
const red = ok(await P[0]('/member/redeem', { reward_id: 4 }), 'tukar potongan')
assert(red.code)
ok(await P[0]('/member/redeem', { reward_id: 3 }), 'tukar jam')
let w = ok(await P[0]('/member/wallet'), 'dompet')
assert.equal(w.hours, 60); assert(w.vouchers.some((v) => v.code === red.code && v.usable))
ok(await K(`/pos/members/${ids[0]}/hours`, { pack_id: 1, method: 'qris' }), 'beli paket jam')
w = ok(await P[0]('/member/wallet'), 'dompet')
assert.equal(w.hours, 660)

// meja 2 (jam tetap) dibayar dengan jam paket + voucher potongan
bill = ok(await K(`/pos/bills/${b2}/member`, { member_id: ids[0] }), 'pasang member')
ok(await K(`/pos/bills/${b2}/items`, { product_id: 7, qty: 1, options: { 'Gula aren': ['Normal'] } }), 'kopi')
const s2 = bill.session_id
ok(await K(`/pos/sessions/${s2}/stop`, {}), 'akhiri')
bill = ok(await K(`/pos/bills/${b2}/voucher`, { code: red.code }), 'pakai voucher')
assert(bill.adjustments.some((a) => a.kind === 'voucher'))
no(await K(`/pos/bills/${b2}/voucher`, { code: red.code }), 409, 'voucher sekali pakai')
bill = ok(await K(`/pos/bills/${b2}`), 'tagihan')
const jamAmount = Math.min(bill.total, Math.round(bill.table_amount * 120 / bill.table_minutes))
const rest = bill.total - jamAmount
assert(rest >= 0, `sisa ${rest}`)
const pays = [{ method: 'jam', minutes: 120, member_id: ids[0], pin: '555550' }]
if (rest > 0) pays.push({ method: 'edc', amount: rest })
bill = ok(await K(`/pos/bills/${b2}/pay`, { payments: pays }), 'bayar jam')
w = ok(await P[0]('/member/wallet'), 'dompet')
assert.equal(w.hours, 540)

// ---------- diskon dan pembatalan butuh supervisor ----------
const b3 = ok(await K('/pos/bills', { label: 'Tamu' }), 'b3').bill_id
ok(await K(`/pos/bills/${b3}/items`, { product_id: 6, qty: 5, options: { Manis: ['Manis'] } }), 'es teh')
ok(await K(`/pos/bills/${b3}/discount`, { percent: 10 }), 'diskon 10% boleh kasir')
no(await K(`/pos/bills/${b3}/discount`, { percent: 20 }), 403, 'diskon 20% perlu supervisor')
no(await K(`/pos/bills/${b3}/discount`, { percent: 20, approval: { staff_id: 3, pin: '000000' } }), 401, 'PIN supervisor salah')
bill = ok(await K(`/pos/bills/${b3}/discount`, { percent: 20, approval: { staff_id: 3, pin: '333333' } }), 'disetujui supervisor')
assert.equal(bill.discount, 8000)
no(await K(`/pos/bills/${b3}/discount`, { percent: 80, approval: { staff_id: 3, pin: '333333' } }), 403, 'melebihi batas maksimal')
ok(await K(`/pos/bills/${b3}/pay`, { payments: [{ method: 'transfer', amount: bill.total }] }), 'bayar transfer')
no(await K(`/pos/bills/${b3}/void`, { reason: 'Salah meja' }), 403, 'batal perlu supervisor')
ok(await K(`/pos/bills/${b3}/void`, { reason: 'Salah meja', approval: { staff_id: 3, pin: '333333' } }), 'batal disetujui')

// ---------- reservasi dengan DP ----------
const today = (await K('/pos/finance/close')).data.day
ok(await K('/pos/reservations', { name: 'Pak Budi', phone: '0812555', date: today, time: '23:00', duration_min: 180, pax: 4, table_id: 5 }), 'reservasi')
const rv = ok(await K(`/pos/reservations?day=${today}`), 'daftar')[0]
ok(await K(`/pos/reservations/${rv.id}/dp`, { amount: 50000, method: 'tunai' }), 'DP')
no(await K(`/pos/reservations/${rv.id}/dp`, { amount: 50000, method: 'tunai' }), 409, 'DP dua kali')
const b5 = ok(await K('/pos/tables/5/start', { reservation_id: rv.id }), 'datang').bill_id
const s5 = ok(await K(`/pos/bills/${b5}`), 'b5')
assert.equal(s5.dp_available.length, 1)
ok(await K(`/pos/sessions/${s5.session_id}/stop`, {}), 'akhiri 5')
bill = ok(await K(`/pos/bills/${b5}`), 'b5')
ok(await K(`/pos/bills/${b5}/pay`, { payments: [{ method: 'dp', reservation_id: rv.id, amount: 50000 }, ...(bill.total > 50000 ? [{ method: 'tunai', amount: bill.total - 50000 }] : [])] }), 'bayar dengan DP')

// ---------- shift kasir ----------
ok(await K('/pos/shifts/open', { opening_cash: 500000 }), 'buka shift')
const b6 = ok(await K('/pos/bills', { label: 'Bawa pulang' }), 'b6').bill_id
bill = ok(await K(`/pos/bills/${b6}/items`, { product_id: 6, qty: 2, options: { Manis: ['Manis'] } }), 'teh')
ok(await K(`/pos/bills/${b6}/pay`, { payments: [{ method: 'tunai', amount: bill.total, cash_received: 20000 }] }), 'tunai')
const sh = ok(await K('/pos/shifts/me'), 'shift')
assert.equal(sh.expected, 500000 + bill.total)
no(await K('/pos/shifts/close', { counted: sh.expected - 1000 }), 400, 'selisih tanpa catatan')
ok(await K('/pos/shifts/close', { counted: sh.expected }), 'tutup shift')

// ---------- akhir game: poin datang dan jam main, bukan dari menang ----------
ok(await K(`/pos/sessions/${m1.session_id}/stop`, {}), 'akhiri meja 1')
const pts = ok(await P[3]('/member/wallet'), 'dompet 3').point_moves
assert(pts.every((p) => !/menang/i.test(p.label)))
assert(pts.some((p) => p.label.startsWith('Datang')))

// ---------- beranda, perlu dicek, laporan ----------
const dash = ok(await O('/pos/dashboard'), 'beranda')
assert(dash.sales.totals.total > 0)
assert(dash.checklist.length > 5)
const money = ok(await O('/pos/checks/money'), 'cek uang')
assert(money.voids.length >= 1, 'pembatalan muncul di perlu dicek')
const rep = ok(await O(`/pos/report/sales?from=${today}&to=${today}`), 'laporan')
assert(rep.modes.length >= 1 && rep.heat.length === 1)

// ---------- acara ----------
const d2 = new Date(Date.now() + 7 * 3600e3 + 86400e3).toISOString().slice(0, 10)
no(await O('/pos/events', { name: 'Cup Desember', date: d2, time: '19:00', prize: 'Voucher Rp500.000' }), 400, 'hadiah uang ditolak')
ok(await O('/pos/events', { name: 'Cup Desember', date: d2, time: '19:00', prize: 'Trofi', rounds: 2, table_ids: [6, 7], max_players: 8 }), 'acara')
const ev = ok(await O('/pos/events'), 'acara')[0]
for (let i = 0; i < 4; i++) ok(await P[i](`/public/events/${ev.id}/signup`, {}), 'daftar acara')
for (const mid of ids) ok(await O(`/pos/events/${ev.id}/players`, { member_id: mid, status: 'hadir' }), 'hadir')
let evv = ok(await O(`/pos/events/${ev.id}/round`, {}), 'undi ronde 1')
assert.equal(evv.rounds[0].tables.length, 1)
const eg = evv.rounds[0].tables[0]
ok(await O(`/pos/games/${eg.id}/hand`, { kind: 'menang', winner: 0, from: null, input: { mode: 'combos', picks: { 2: 1, 26: 1 } } }), 'hand turnamen')
ok(await O(`/pos/events/${ev.id}/round/finish`, {}), 'selesai ronde')
evv = ok(await client()(`/public/events/${ev.id}`), 'halaman acara')
assert.equal(evv.standing[0].points, 48) // 4 trio 3, tanpa joker 2, menang sendiri 1, dikali 8

// neraca tetap seimbang setelah semua jenis transaksi baru
const bs = ok(await O(`/pos/finance/balance?to=${today}`), 'neraca')
assert(bs.balanced, 'neraca seimbang')
assert.equal(bs.deposit_check.ledger, bs.deposit_check.members)
const js = ok(await O(`/pos/finance/journals?from=${today}&to=${today}`), 'jurnal')
for (const j of js) assert.equal(j.lines.reduce((a, l) => a + l.debit - l.credit, 0), 0, 'jurnal ' + j.id)
const prepaid = bs.liabilities.find((a) => a.code === '2-500').balance
assert.equal(prepaid, 450000 - Math.round(450000 * 120 / 660), 'nilai paket jam tersisa')
console.log('v4 OK')
