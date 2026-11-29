// Uji aturan server lewat API. Jalankan setelah e2e.mjs pada database yang sama.
import assert from 'node:assert'
const BASE = process.env.BASE || 'http://127.0.0.1:8788'
const client = () => {
  let cookie = ''
  return async (path, body) => {
    const r = await fetch(BASE + '/api' + path, { method: body ? 'POST' : 'GET', redirect: 'manual',
      headers: { ...(body ? { 'content-type': 'application/json' } : {}), cookie }, body: body ? JSON.stringify(body) : undefined })
    const sc = r.headers.getSetCookie?.() || []
    if (sc.length) cookie = sc.map((c) => c.split(';')[0]).join('; ')
    return { status: r.status, data: await r.json().catch(() => null) }
  }
}
const anon = client()
assert.equal((await anon('/pos/tables')).status, 401)
assert.equal((await anon('/play/hand', { code: 'm1-k7q2', kind: 'seri' })).status, 401)
assert.equal((await anon('/staff/setup', { name: 'Penyusup', pin: '000000' })).status, 409)
const owner = client()
assert.equal((await owner('/staff/login', { id: 1, pin: '111111' })).status, 200)
assert.equal((await owner('/pos/staff', { name: 'Kasir Sari', phone: '081200000002', role: 'kasir', pin: '222222' })).status, 200)
const kasir = client()
assert.equal((await kasir('/staff/login', { phone: '081200000002', pin: '222222' })).status, 200)
assert.equal((await kasir('/pos/settings', { tax_pct: 1 })).status, 403)
assert.equal((await kasir('/pos/pricing', { types: [] })).status, 403)
// staf lantai: tidak bisa menerima uang, isi deposit, atau membuka laporan
const floor = client()
assert.equal((await floor('/staff/login', { phone: '0' + '81200000009', pin: '444444' })).status, 401)
assert.equal((await owner('/pos/staff', { name: 'Lantai Uji', phone: '081200000009', role: 'floor', pin: '444444' })).status, 200)
assert.equal((await floor('/staff/login', { phone: '081200000009', pin: '444444' })).status, 200)
for (const [path, body] of [['/pos/bills/1/pay', { payments: [] }], ['/pos/members/1/topup', { amount: 100000, method: 'tunai' }], ['/pos/shifts/open', { opening_cash: 0 }], ['/pos/report/sales?from=2026-01-01&to=2026-01-31'], ['/pos/bills/1/discount', { percent: 5 }]])
  assert.equal((await floor(path, body)).status, 403, 'lantai ' + path)
assert.equal((await kasir('/pos/bills/1/void', { reason: 'coba coba' })).status, 403)
assert.equal((await kasir('/pos/report/sales?from=2026-01-01&to=2026-01-31')).status, 403)
for (const path of ['/pos/finance/pl?from=2026-01-01&to=2026-01-31', '/pos/finance/balance', '/pos/finance/journals?from=2026-01-01&to=2026-01-31', '/pos/audit', '/pos/loyalty/summary'])
  assert.equal((await kasir(path)).status, 403, path)
assert.equal((await kasir('/pos/finance/cash', { type: 'prive', amount: 100000, method: 'tunai', memo: 'ambil uang' })).status, 403)
assert.equal((await kasir('/pos/finance/manual', { memo: 'curang', lines: [] })).status, 403)
assert.equal((await kasir('/pos/members/1/refund', { amount: 1000, method: 'tunai', reason: 'x' })).status, 403)
assert.equal((await kasir('/pos/members/1/points', { points: 1000, note: 'x' })).status, 403)
assert.equal((await kasir('/pos/rewards', { name: 'Saldo gratis', points: 1, kind: 'potongan', value: 1000 })).status, 403)
assert.equal((await owner('/pos/rewards', { name: 'Saldo deposit 50rb', points: 1, kind: 'potongan', value: 50000 })).status, 400)
assert.equal((await anon('/member/wallet')).status, 401)
// 6 pemain: 5 duduk, kursi ke-5 ditolak, poin pemain lain tersembunyi
const ps = []
for (let i = 0; i < 5; i++) {
  const c = client()
  const r = await c('/member/register', { name: 'Tes ' + i, nickname: 'Tes' + i, phone: '08555000' + (100 + i), pin: '999999', agreed: true })
  assert.equal(r.status, 200, JSON.stringify(r)); ps.push(c)
}
assert.equal((await client()('/member/register', { name: 'Tanpa setuju', nickname: 'Nosetuju', phone: '085550009999', pin: '999999', agreed: false })).status, 400)
assert.equal((await kasir('/pos/tables/2/start', {})).status, 200)
const code = 'm2-p4x9'
for (let i = 0; i < 4; i++) assert.equal((await ps[i]('/play/join', { code })).status, 200)
const full = await ps[4]('/play/join', { code }); assert.equal(full.status, 409); assert.match(full.data.error, /penuh/)
// hand: server menghitung ulang, nilai di luar aturan ditolak
assert.equal((await ps[0]('/play/hand', { code, kind: 'menang', winner: 0, from: null, input: { mode: 'combos', picks: { 1: 1 } } })).status, 400)
assert.equal((await ps[0]('/play/hand', { code, kind: 'menang', winner: 7, input: { mode: 'combos', picks: { 2: 1, 20: 1 } } })).status, 400)
assert.equal((await ps[0]('/play/hand', { code, kind: 'manual', scores: [100, -100, 0, 0] })).status, 409)
assert.equal((await ps[4]('/play/hand', { code, kind: 'menang', winner: 0, from: null, input: { mode: 'combos', picks: { 2: 1, 20: 1 } } })).status, 403)
const h = await ps[0]('/play/hand', { code, kind: 'menang', winner: 0, from: null, input: { mode: 'combos', picks: { 2: 1, 20: 1 }, scores: [9999, 0, 0, 0] } })
assert.equal(h.status, 200, JSON.stringify(h.data))
const hand = h.data.game.hands.find((x) => x.id === h.data.id)
assert.deepEqual(hand.scores, [48, 0, 0, 0])
// hand besar dari HP ditahan, tidak masuk peringkat sampai disetujui
const big = await ps[1]('/play/hand', { code, kind: 'menang', winner: 1, from: null, input: { mode: 'combos', picks: { 13: 1 } } })
assert.equal(big.data.game.hands.find((x) => x.id === big.data.id).status, 'tunda')
const lb = (await anon('/public/leaderboard?period=minggu')).data.rows
assert.equal(lb.find((r) => r.nickname === 'Tes0').points, 48)
assert.equal(lb.find((r) => r.nickname === 'Tes1')?.points || 0, 0)
// pemain lain tidak bisa membatalkan hand orang lain; staf bisa
assert.equal((await ps[2](`/play/hand/${h.data.id}/cancel`, {})).status, 403)
const gid = h.data.game.id
assert.equal((await kasir(`/pos/hands/${big.data.id}/approve`, {})).status, 200)
assert.equal((await kasir(`/pos/hands/${big.data.id}/approve`, {})).status, 409)
assert.equal((await owner(`/pos/hands/${h.data.id}/void`, { reason: 'uji pembatalan' })).status, 200)
const after = (await anon('/public/leaderboard?period=minggu')).data.rows
assert.equal(after.find((r) => r.nickname === 'Tes0')?.points || 0, 0)
assert.equal(after.find((r) => r.nickname === 'Tes1').points, 328)
assert.ok(gid)
// musim berjalan belum bisa ditetapkan; hadiah uang ditolak
assert.equal((await owner('/pos/seasons/2026-Q4/award', {})).status, 409)
assert.equal((await owner('/pos/settings', { prize_1: 'Uang tunai' })).status, 400)
// Gantungan NFC: kode saja tidak cukup untuk masuk, profil publik tanpa nomor HP
const members = (await owner('/pos/members?q=Tes1')).data
const tag = (await owner(`/pos/members/${members[0].id}/tag`, {})).data.code
const pub = await anon('/public/tag/' + tag)
assert.equal(pub.data.nickname, 'Tes1'); assert(!JSON.stringify(pub.data).includes('62855'))
assert.equal((await anon('/public/tag/kode-palsu')).data.linked, false)
const lain = client()
assert.equal((await lain('/member/login-tag', { code: tag, pin: '000000' })).status, 401)
assert.equal((await lain('/member/me')).status, 401)
assert.equal((await lain('/member/login-tag', { code: tag, pin: '999999' })).status, 200)
assert.equal((await lain('/member/me')).data.nickname, 'Tes1')
assert.equal((await lain('/member/avatar', { avatar: 'east' })).status, 200)
assert.equal((await lain('/member/avatar', { avatar: 'x' })).status, 400)
const tag2 = (await owner(`/pos/members/${members[0].id}/tag`, {})).data.code
assert.equal((await anon('/public/tag/' + tag)).data.linked, false); assert.notEqual(tag, tag2)
const tv = (await anon('/public/tv')).data
assert(Array.isArray(tv.beginner) && Array.isArray(tv.best_hand) && tv.minggu.length > 0 && 'playing' in tv.minggu[0])
// PIN salah 5 kali mengunci akun
const bad = client()
for (let i = 0; i < 5; i++) assert.equal((await bad('/member/login', { phone: '08555000100', pin: '000000' })).status, 401)
const locked = await bad('/member/login', { phone: '08555000100', pin: '999999' })
assert.equal(locked.status, 429)
console.log('security OK')
