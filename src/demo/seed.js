import { jar } from './cookie.js'
import { handScores, scoreCombos } from '../../shared/mahjong.js'

// Data contoh untuk file demo. Operasional kasir 30 hari terakhir dijalankan lewat API asli dengan jam dimundurkan,
// supaya pembukuan, deposit, jam main, poin, stok, shift, dan tutup hari saling cocok seperti pemakaian sungguhan.
// Hand permainan riwayat ditulis langsung ke tabel (dengan mesin skor yang sama) supaya demo cepat dimuat.

const DAY = 86400e3
const H = 3600e3
const PEOPLE = [
  ['Lina Wijaya', 'Bu Lina', 'hatsu'], ['Ahong Tan', 'Koh Ahong', 'chun'], ['Rudi Hartono', 'Rudi', 'east'], ['Mei Ling', 'Mei', 'haku'],
  ['Edy Saputra', 'Edy', 'chun'], ['Betty Lim', 'Betty', 'south'], ['Yanti Gunawan', 'Ci Yanti', 'hatsu'], ['Hendra Kusuma', 'Hendra', 'north'],
  ['Felix Tanoto', 'Felix', 'west'], ['Sinta Dewi', 'Sinta', 'haku'], ['Anton Lie', 'Anton', 'east'], ['Maria Chandra', 'Maria', 'south'],
  ['Tommy Halim', 'Tommy', 'chun'], ['Vivi Santoso', 'Vivi', 'hatsu'], ['Dion Pratama', 'Dion', 'north'], ['Nadia Putri', 'Nadia', 'west'],
]
let x = 20261126
const rnd = (n) => { x = (x * 1664525 + 1013904223) % 4294967296; return Math.floor((x / 4294967296) * n) }
const pick = (list) => list[rnd(list.length)]
const CODES = ['LNW7K2', 'AHT4R9', 'RDH8M3', 'MEL2Q6', 'EDS5V8', 'BTL9C4', 'YNG3P7', 'HDK6T2', 'FLX4W8', 'SNT7D3', 'ATL2H9', 'MRC8K5', 'TMH3B6', 'VVS9N4', 'DPR5G7', 'NDP6J2']
// Pilihan wajib per produk, supaya pesanan contoh lolos validasi seperti dari kasir.
const OPT = { 1: { Gula: 'Normal' }, 2: { Suhu: 'Panas' }, 4: { Suhu: 'Hangat' }, 5: { Suhu: 'Es', Manis: 'Normal' }, 6: { Manis: 'Manis' }, 7: { 'Gula aren': 'Sedikit' }, 12: { Pedas: 'Pedas' }, 14: { Pedas: 'Sedang' } }
const RECIPES = [{ 2: 1, 20: 1 }, { 1: 1, 3: 1 }, { 1: 1, 4: 1 }, { 2: 1, 3: 1 }, { 1: 1, 20: 1, 21: 1 }, { 2: 1, 5: 1 }, { 1: 1, 6: 1 }, { 1: 1, 3: 1, 4: 1 }, { 3: 1, 6: 1 }, { 2: 1, 3: 1, 20: 1, 21: 1 }, { 1: 1, 3: 1, 4: 1, 24: 1 }]
const BIG = [{ 7: 1 }, { 7: 1 }, { 3: 1, 7: 1 }, { 8: 1 }, { 9: 1 }, { 3: 1, 9: 1 }, { 11: 1 }, { 2: 1, 10: 1 }, { 2: 1, 12: 1 }, { 13: 1 }, { 14: 1 }, { 15: 1 }]

export const DEMO_TAG = 'demo-bulina'
// Awal hari usaha (jam 04.00 WIB) untuk waktu t. Dipakai untuk menggeser data riwayat yang sudah jadi.
export const base0 = (t) => Date.parse(new Date(t + 3 * H).toISOString().slice(0, 10) + 'T00:00:00+07:00')

export async function seed(db, DB, app, progress, part = 'all') {
  const tick = async (n) => { if (progress) { progress(n); await new Promise((r) => setTimeout(r, 0)) } }
  const realNow = Date.now
  const t = realNow()
  let clock = t
  Date.now = () => clock
  const run = (sql, a = []) => db.run(sql, a)
  const val = (sql, a = []) => { const r = db.exec(sql, a); return r[0]?.values[0]?.[0] }
  const lastId = () => val('SELECT last_insert_rowid()')

  // ---------- data dasar ----------
  if (part !== 'today') {
  PEOPLE.forEach(([name, nick, avatar], i) => {
    const joined = t - (i < 10 ? 70 - i * 3 : 6) * DAY
    run('INSERT INTO members(name,nickname,phone,avatar,pin_hash,agreed_at,created_at,member_code) VALUES (?,?,?,?,?,?,?,?)',
      [name, nick, '62812000000' + String(i).padStart(2, '0'), avatar, 'demo.123456', joined, joined, CODES[i]])
  })
  run(`INSERT INTO staff(name,role,phone,supervisor,pin_hash,created_at) VALUES
    ('Pemilik','owner','6281200000001',1,'demo.123456',?),('Sari','kasir','6281200000002',0,'demo.123456',?),
    ('Dewi','kasir','6281200000003',1,'demo.123456',?),('Joko','floor','6281200000004',0,'demo.123456',?)`, [t, t, t, t])
  run(`INSERT INTO nfc_tags(code,member_id,created_at) VALUES (?,1,?)`, [DEMO_TAG, t])
  for (let i = 1; i <= 4; i++) run(`INSERT INTO auth_tokens(token_hash,kind,ref_id,expires_at) VALUES (?,'staff',?,?)`, ['s' + i, i, t + DAY])
  for (let i = 1; i <= PEOPLE.length; i++) run(`INSERT INTO auth_tokens(token_hash,kind,ref_id,expires_at) VALUES (?,'member',?,?)`, ['m' + i, i, t + DAY])
  run(`UPDATE settings SET value='45' WHERE key='beginner_max'`)
  run(`UPDATE settings SET value='Ruko Jl. Contoh No. 7, Pekanbaru' WHERE key='venue_address'`)
  run(`UPDATE settings SET value='Mahjong santai, skor rapi, tanpa taruhan.' WHERE key='venue_tagline'`)
  run(`UPDATE settings SET value='6281200000001' WHERE key='venue_whatsapp'`)
  run(`UPDATE partners SET phone='081277000' || id`)
  run(`INSERT INTO season_awards(season,rank,member_id,points,rounds,prize,awarded_at) VALUES ('2026-Q3',1,2,3960,52,'Trofi Juara Musim',?),('2026-Q3',2,7,3410,47,'Medali perak',?),('2026-Q3',3,3,2980,41,'Kaus Huhu Haha',?)`, [t - 55 * DAY, t - 55 * DAY, t - 55 * DAY])
  }

  // ---------- API ----------
  const call = async (token, path, body, kind = 'staff') => {
    jar.current = { [kind === 'staff' ? 'hh_staff' : 'hh_member']: token }
    const r = await app.fetch(new Request('http://demo/api' + path, body
      ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}), { DB })
    const text = await r.text()
    let j
    try { j = JSON.parse(text) } catch { throw new Error(`${path}: ${r.status} ${text.slice(0, 200)}`) }
    if (!r.ok) throw new Error(`${path}: ${j.error}`)
    return j
  }
  const safe = async (fn) => { try { return await fn() } catch (e) { console.error('Seed demo:', e.message) } }
  const K = (p, b) => call('s2', p, b), O = (p, b) => call('s1', p, b), F = (p, b) => call('s4', p, b)
  const M = (id, p, b) => call('m' + id, p, b, 'member')
  const cutoffDay = (ms) => new Date(ms + 7 * H - 4 * H).toISOString().slice(0, 10)
  const base = (d) => Date.parse(cutoffDay(t) + 'T00:00:00+07:00') - d * DAY
  const OWN = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], HOT = [1, 1, 2, 3, 4, 5], COLD = [6, 6, 6, 7, 7, 8, 9], SNACK = [10, 11]
  const FOOD = [12, 13, 14, 15, 16, 17, 18, 19]
  const balance = (id) => val('SELECT COALESCE(SUM(amount),0) FROM deposit_moves WHERE member_id=?', [id])
  const hours = (id) => val('SELECT COALESCE(SUM(minutes),0) FROM hour_moves WHERE member_id=?', [id])
  const points = (id) => val('SELECT COALESCE(SUM(points),0) FROM loyalty_moves WHERE member_id=?', [id])
  const cash = () => val(`SELECT COALESCE(SUM(debit-credit),0) FROM journal_lines WHERE account='1-100'`)
  const item = (bill, pid, qty = 1) => K(`/pos/bills/${bill}/items`, { product_id: pid, qty, options: OPT[pid] || {} })

  const restock = async (force) => {
    for (const id of OWN) {
      const [stock, low, cost] = db.exec('SELECT stock,low_stock,cost FROM products WHERE id=?', [id])[0].values[0]
      if (!force && stock > low + 8) continue
      const qty = id === 6 ? 80 : 40
      const unit = cost * (0.95 + rnd(15) / 100)
      await safe(() => K('/pos/purchases', { product_id: id, qty, total: Math.round((qty * unit) / 500) * 500, method: cash() > 600000 ? 'tunai' : 'bank', supplier: pick(['Pasar Pusat', 'Toko Sinar', 'Grosir Abadi']) }))
    }
  }

  // Game di meja: kursi dan hand ditulis langsung, hasil skor dari mesin yang sama dengan aplikasi.
  const pickFour = (pool, must) => { const p = pool.filter((m) => m !== must); const o = must ? [must] : []; while (o.length < 4 && p.length) o.push(p.splice(rnd(p.length), 1)[0]); return o }
  const game = (table, sid, ids, start, end) => {
    run('INSERT INTO games(table_id,session_id,ruleset,first_dealer,started_at) VALUES (?,?,?,?,?)', [table, sid, 'orama108', rnd(4), start])
    const gid = lastId()
    ids.forEach((m, i) => run('INSERT INTO game_seats(game_id,seat,member_id,joined_at) VALUES (?,?,?,?)', [gid, i, m, start + i * 60000]))
    run('INSERT INTO game_log(game_id,text,member_id,at) VALUES (?,?,?,?)', [gid, 'Game dimulai dari QR meja', ids[0], start])
    const n = Math.min(12, Math.floor((end - start) / (17 * 60000)))
    const first = val('SELECT first_dealer FROM games WHERE id=?', [gid])
    let no = 0
    for (let k = 1; k <= n; k++) {
      const at = start + (k * (end - start)) / (n + 1)
      if (at > t) break
      no++
      const dealer = (first + no - 1) % 4, wind = Math.floor((no - 1) / 8) % 4
      const edy = ids.indexOf(5)
      if (rnd(100) < 8) {
        run(`INSERT INTO hands(game_id,no,kind,round_wind,dealer,scores,recorded_by_member,at) VALUES (?,?,'seri',?,?,'[0,0,0,0]',?,?)`, [gid, no, wind, dealer, ids[0], at])
        const hid = lastId()
        ids.forEach((m, i) => run('INSERT INTO hand_scores(hand_id,member_id,seat,points,won) VALUES (?,?,?,0,0)', [hid, m, i]))
        continue
      }
      if (rnd(100) < 12) {
        const ks = rnd(ids.length), closed = rnd(3) === 0
        const sc = [0, 0, 0, 0]; sc[ks] = closed ? 6 : 3
        run(`INSERT INTO hands(game_id,no,kind,round_wind,dealer,winner,detail,scores,recorded_by_member,at) VALUES (?,?,'kong',?,?,?,?,?,?,?)`, [gid, no, wind, dealer, ks, JSON.stringify({ kong: closed ? 'tertutup' : 'terbuka' }), JSON.stringify(sc), ids[ks], at - 60000])
        const hid = lastId()
        ids.forEach((m, i) => run('INSERT INTO hand_scores(hand_id,member_id,seat,points,won) VALUES (?,?,?,?,0)', [hid, m, i, sc[i]]))
      }
      const winner = edy >= 0 && rnd(100) < 40 ? edy : rnd(ids.length)
      const self = rnd(100) < 38
      const from = self ? null : [0, 1, 2, 3].filter((s) => s !== winner && s < ids.length)[rnd(ids.length - 1)]
      const picks = { ...(rnd(100) < 4 ? pick(BIG) : pick(RECIPES)), ...(self ? { 17: 1 } : {}) }
      const r = scoreCombos(picks, { jokers: 0 })
      const scores = handScores('orama108', { winner, from, faan: r.faan })
      run(`INSERT INTO hands(game_id,no,kind,round_wind,dealer,winner,from_seat,faan,detail,scores,recorded_by_member,at) VALUES (?,?,'menang',?,?,?,?,?,?,?,?,?)`,
        [gid, no, wind, dealer, winner, from, r.faan, JSON.stringify({ lines: r.lines, picks, mode: 'combos' }), JSON.stringify(scores), ids[winner], at])
      const hid = lastId()
      ids.forEach((m, i) => run('INSERT INTO hand_scores(hand_id,member_id,seat,points,won) VALUES (?,?,?,?,?)', [hid, m, i, scores[i], i === winner ? 1 : 0]))
    }
    return gid
  }

  const session = async ({ table, start, minutes, host, pool, players, open = false, promo = false, mode = 'terbuka', guest = false }) => {
    clock = start
    const ids = players || pickFour(pool, host)
    const pkg = mode === 'paket' ? (table >= 6 ? 2 : 1) : undefined
    const { bill_id } = await K(`/pos/tables/${table}/start`, { member_id: host, mode, minutes: mode === 'jam' ? minutes : undefined, package_id: pkg })
    const sid = val('SELECT session_id FROM bills WHERE id=?', [bill_id])
    game(table, sid, ids, start, start + minutes * 60000)
    try { await extras(bill_id, table, ids, open, minutes, guest) } catch (e) { console.error('Seed demo:', e.message) }
    if (open) return bill_id
    clock = start + minutes * 60000
    await K(`/pos/sessions/${sid}/stop`, {})
    clock += 3 * 60000
    return pay(bill_id, host, ids, promo)
  }
  const extras = async (bill_id, table, ids, open, minutes, guest) => {
    clock += 20 * 60000
    const code = val('SELECT code FROM tables_ WHERE id=?', [table])
    if (guest) {
      await call('', '/play/order', { code, items: [{ product_id: 6, qty: 2, options: OPT[6] }, { product_id: 10, qty: 1 }], name: PEOPLE[ids[1] - 1][1] }, 'member')
      const ids2 = db.exec(`SELECT id FROM bill_items WHERE bill_id=? AND status='menunggu'`, [bill_id])[0]?.values.map((v) => v[0]) || []
      if (!open && ids2.length) { clock += 2 * 60000; await F('/pos/orders/confirm', { ids: ids2, accept: true }) }
    }
    for (const m of ids.slice(0, 3)) await item(bill_id, pick(clock % 3 ? COLD : HOT))
    if (rnd(100) < 40) await item(bill_id, pick(SNACK))
    if (rnd(100) < 55) await item(bill_id, pick(FOOD), 1 + rnd(2))
    if (minutes > 150 && rnd(100) < 50) await item(bill_id, pick(COLD), 2)
    const made = db.exec(`SELECT id FROM bill_items WHERE bill_id=? AND status='baru'`, [bill_id])[0]?.values.map((v) => v[0]) || []
    if (made.length && open && minutes > 40) await F('/pos/orders/status', { ids: made, status: 'diantar' })
    if (made.length && !open) {
      clock += (6 + rnd(14)) * 60000; await F('/pos/orders/status', { ids: made, status: 'siap' })
      clock += 2 * 60000; await F('/pos/orders/status', { ids: made, status: 'diantar' })
    }
  }
  const pay = async (bill_id, host, ids, promo) => {
    if (promo) await O(`/pos/bills/${bill_id}/discount`, { percent: 10, label: 'Promo minggu pembukaan' })
    if (points(host) >= 15 && rnd(100) < 30) await K(`/pos/bills/${bill_id}/reward`, { reward_id: points(host) >= 20 && rnd(2) ? 2 : 1 })
    const b = await K(`/pos/bills/${bill_id}`)
    const total = b.total, r = rnd(100)
    let payments
    if (r < 12 && hours(host) >= 60 && b.table_minutes) {
      const min = Math.min(hours(host), b.table_minutes)
      const v = Math.min(total, Math.round((b.table_amount * min) / b.table_minutes))
      payments = [{ method: 'jam', minutes: min, member_id: host, pin: '123456' }, ...(total - v > 0 ? [{ method: 'qris', amount: total - v, member_id: host }] : [])]
    } else if (r < 38 && balance(host) >= total) payments = [{ method: 'deposit', amount: total, member_id: host, pin: '123456' }]
    else if (r < 48 && balance(host) > 0) {
      const part = Math.min(balance(host), Math.floor(total / 2))
      payments = [{ method: 'deposit', amount: part, member_id: host, pin: '123456' }, { method: 'qris', amount: total - part, member_id: ids[1] }]
    } else if (r < 72) payments = [{ method: 'qris', amount: total, member_id: rnd(10) < 7 ? host : null }]
    else if (r < 78) payments = [{ method: 'transfer', amount: total, member_id: host }]
    else if (r < 83) payments = [{ method: 'edc', amount: total, member_id: host }]
    else payments = [{ method: 'tunai', amount: total, member_id: rnd(10) < 6 ? host : null, cash_received: Math.ceil(total / 50000) * 50000 }]
    await K(`/pos/bills/${bill_id}/pay`, { payments })
    const left = db.exec(`SELECT id FROM bill_items WHERE bill_id=? AND status IN ('baru','proses','siap')`, [bill_id])[0]?.values.map((v) => v[0]) || []
    if (left.length) await F('/pos/orders/status', { ids: left, status: 'diantar' })
    return bill_id
  }
  const takeaway = async (at) => {
    clock = at
    const { bill_id } = await K('/pos/bills', { label: 'Bawa pulang' })
    await item(bill_id, pick(COLD), 1 + rnd(3))
    const b = await K(`/pos/bills/${bill_id}`)
    await K(`/pos/bills/${bill_id}/pay`, { payments: [{ method: rnd(2) ? 'tunai' : 'qris', amount: b.total }] })
  }

  const regulars = PEOPLE.map((_, i) => i + 1).filter((i) => i <= 10)
  if (part !== 'today') {
  // Hari pertama kasir: modal awal dan belanja perdana.
  clock = base(30) + 10 * H
  await safe(() => O('/pos/finance/cash', { type: 'modal', amount: 15000000, method: 'bank', memo: 'Modal awal usaha' }))
  await safe(() => O('/pos/finance/cash', { type: 'modal', amount: 2000000, method: 'tunai', memo: 'Uang kembalian laci' }))
  await safe(() => O('/pos/finance/cash', { type: 'biaya', account: '6-200', amount: 3500000, method: 'bank', memo: 'Sewa ruko lantai 1 bulan ini' }))
  await restock(true)

  for (let d = 30; d >= 1; d--) {
    await tick(31 - d)
    const b0 = base(d)
    const dow = new Date(b0 + 7 * H).getUTCDay()
    const weekend = dow === 0 || dow === 5 || dow === 6
    clock = b0 + 12 * H
    if (d <= 14) { await safe(() => K('/pos/attendance/clock', {})); clock += 5 * 60000; await safe(() => F('/pos/attendance/clock', {})) }
    clock = b0 + 12.2 * H
    await safe(() => K('/pos/shifts/open', { opening_cash: 500000 }))
    await restock(false)
    // isi deposit dan paket jam
    for (let k = 0; k < (weekend ? 2 : 1); k++) {
      const m = pick(d % 2 ? [1, 1, 2, 5, 7] : regulars)
      const amount = pick([200000, 300000, 500000, 500000, 1000000])
      if (balance(m) + amount * 1.1 <= 2000000) { clock += 10 * 60000; await safe(() => K(`/pos/members/${m}/topup`, { amount, method: pick(['qris', 'qris', 'tunai', 'transfer']) })) }
    }
    if (d % 6 === 3) { const m = pick([2, 3, 7, 8]); if (hours(m) < 120) await safe(() => K(`/pos/members/${m}/hours`, { pack_id: 1, method: 'qris' })) }
    // meja
    const n = weekend ? 5 + rnd(2) : 3 + rnd(2)
    const pool = regulars.concat(d <= 6 ? [11, 12, 13, 14, 15, 16] : [])
    for (let k = 0; k < n; k++) {
      const start = b0 + (13 + k * 1.6 + rnd(40) / 60) * H
      const host = k === 0 && d % 2 ? 1 : pick(pool)
      const mode = rnd(100) < 22 ? 'paket' : rnd(100) < 30 ? 'jam' : 'terbuka'
      const minutes = mode === 'paket' ? 180 + rnd(3) * 10 : mode === 'jam' ? pick([120, 180]) : 120 + rnd(5) * 30
      await safe(() => session({ table: (k % 7) + 1, start, minutes, host, pool, mode, promo: d >= 25 && k === 1, guest: rnd(100) < 30 }))
    }
    if (rnd(100) < 40) await safe(() => takeaway(b0 + 16 * H))
    // biaya
    clock = b0 + 22 * H
    if (rnd(100) < 45) await safe(() => K('/pos/finance/cash', { type: 'biaya', account: '6-500', amount: pick([15000, 22000, 35000, 40000]), method: 'tunai', memo: pick(['Sabun dan tisu', 'Gas elpiji 3 kg', 'Galon air', 'Plastik dan sedotan']) }))
    if (d % 7 === 2) await safe(() => O('/pos/finance/cash', { type: 'biaya', account: '6-100', amount: 1800000, method: 'tunai', memo: 'Gaji mingguan Sari, Dewi, Joko' }))
    if (d === 20) await safe(() => O('/pos/finance/cash', { type: 'biaya', account: '6-300', amount: 850000, method: 'bank', memo: 'Token listrik' }))
    if (d === 18) await safe(() => O('/pos/finance/cash', { type: 'biaya', account: '6-400', amount: 350000, method: 'bank', memo: 'Internet bulanan' }))
    if (d === 11) await safe(() => O('/pos/finance/cash', { type: 'biaya', account: '6-600', amount: 150000, method: 'tunai', memo: 'Servis AC' }))
    if (d % 9 === 0) await safe(() => K('/pos/products/6/stock', { qty: -2, reason: 'Terbuang' }))
    if (d % 7 === 0) {
      const { partners } = await K('/pos/partners')
      for (const p of partners) if (p.gross) await safe(() => O(`/pos/partners/${p.id}/settle`, { method: 'tunai' }))
    }
    // tutup shift, setor ke bank, tutup hari
    clock = b0 + 25.8 * H
    await safe(async () => {
      const me = await K('/pos/shifts/me')
      const diff = rnd(100) < 85 ? 0 : pick([-2000, -5000, 1000])
      await K('/pos/shifts/close', { counted: me.expected + diff, note: diff ? 'Kembalian kurang, sudah dicek' : '' })
    })
    if (d <= 14) { clock += 5 * 60000; await safe(() => K('/pos/attendance/clock', {})); await safe(() => F('/pos/attendance/clock', {})) }
    if (cash() > 2500000) await safe(() => O('/pos/finance/cash', { type: 'pindah', direction: 'ke_bank', amount: Math.floor((cash() - 1500000) / 100000) * 100000, memo: 'Setor tunai ke bank' }))
    clock = b0 + 26.5 * H
    await safe(async () => {
      const p = await O('/pos/finance/close')
      await O('/pos/finance/close', { cash_counted: p.cash_system, qris_counted: p.qris_system, note: '' })
    })
  }

  }
  if (part === 'history') { Date.now = realNow; jar.current = {}; return { base0: base(0) } }

  // ---------- hari ini ----------
  await tick(31)
  const b0 = base(0)
  const early = (min) => Math.max(b0 + 4.5 * H, t - min * 60000)
  clock = early(420)
  await safe(() => K('/pos/attendance/clock', {})); await safe(() => F('/pos/attendance/clock', {}))
  clock = early(415)
  await safe(() => K('/pos/shifts/open', { opening_cash: 500000 }))
  await safe(() => O('/pos/shifts/open', { opening_cash: 0 }))
  await restock(false)
  if (balance(1) < 1400000) await safe(() => K('/pos/members/1/topup', { amount: 500000, method: 'qris' }))
  await safe(() => K('/pos/members/1/redeem', { reward_id: 2 }))
  for (const [k, ago] of [[2, 330], [4, 300], [6, 260]]) {
    const start = early(ago)
    if (start + 125 * 60000 < t - 20 * 60000) await safe(() => session({ table: k, start, minutes: 120, host: pick(regulars), pool: regulars, mode: k === 6 ? 'paket' : 'terbuka' }))
  }
  // Empat meja sedang jalan: jam terbuka, jam tetap hampir habis, paket, dan satu yang baru mulai.
  const a = await safe(() => session({ table: 1, start: t - 74 * 60000, minutes: 74, host: 5, players: [5, 6, 7, 8], open: true }))
  await safe(() => session({ table: 3, start: t - 20 * 60000, minutes: 20, host: 2, players: [2, 3, 4], open: true }))
  await safe(() => session({ table: 5, start: t - 112 * 60000, minutes: 112, host: 9, players: [9, 10, 11, 13], open: true, mode: 'jam', guest: true }))
  await safe(() => session({ table: 7, start: t - 50 * 60000, minutes: 50, host: 12, players: [12, 14, 15, 16], open: true, mode: 'paket' }))
  // jam tetap 2 jam di meja 5, supaya alarm hampir habis terlihat
  run(`UPDATE table_sessions SET planned_min=120 WHERE table_id=5 AND ended_at IS NULL`)
  clock = t - 6 * 60000
  if (a) await safe(() => item(a, 12))
  // Hand besar dicatat pemain dari HP, menunggu persetujuan staf.
  await safe(() => M(6, '/play/hand', { code: 'm1-k7q2', kind: 'menang', winner: 1, from: null, input: { mode: 'combos', picks: { 9: 1 } } }))
  clock = t - 3 * 60000
  await safe(() => call('', '/play/call', { code: 'm7-r6f5', kind: 'tagihan' }, 'member'))
  await safe(() => K('/pos/tables/4/clean', {}))
  await safe(() => K('/pos/tables/2/clean', {}))
  // Antrian datang langsung
  clock = t - 18 * 60000
  await safe(() => K('/pos/queue', { name: 'Ko Hendrik', phone: '081377889900', pax: 4, type_id: 2, note: '' }))
  clock = t - 9 * 60000
  await safe(() => K('/pos/queue', { name: 'Grup kantor Mira', phone: '081266554433', pax: 4 }))
  // Reservasi, salah satunya dengan DP
  clock = t - 2 * 60000
  const dt = (ms) => new Date(ms + 7 * H).toISOString()
  const r1 = dt(t < b0 + 17 * H ? b0 + 19 * H : b0 + DAY + 13 * H)
  await safe(() => K('/pos/reservations', { name: 'Pak Budi', phone: '081277001122', date: r1.slice(0, 10), time: r1.slice(11, 13) + ':00', duration_min: 180, pax: 4, table_id: 6, note: 'Ulang tahun, minta meja dekat AC' }))
  const rid = val(`SELECT MAX(id) FROM reservations`)
  if (rid) await safe(() => K(`/pos/reservations/${rid}/dp`, { amount: 50000, method: 'qris' }))
  const r2 = dt(b0 + DAY + 19 * H)
  await safe(() => K('/pos/reservations', { name: 'Yanti Gunawan', member_id: 7, phone: '6281200000006', date: r2.slice(0, 10), time: '19:00', duration_min: 240, pax: 4, table_id: 2 }))
  await safe(() => K('/pos/reservations', { name: 'Arisan Ibu-ibu', phone: '081366001234', date: r2.slice(0, 10), time: '14:00', duration_min: 180, pax: 8 }))
  // Acara: turnamen minggu depan dengan pendaftar, dan main bareng komunitas.
  const ev = dt(b0 + 9 * DAY + 19 * H)
  await safe(() => O('/pos/events', { kind: 'turnamen', name: 'Huhu Haha Cup Desember', date: ev.slice(0, 10), time: '19:00', ruleset: 'orama108', rounds: 3, hands_per_round: 8, max_players: 16, table_ids: [1, 2, 3, 4], prize: 'Trofi, medali, dan kaus juara', public_signup: true, note: 'Datang 30 menit lebih awal untuk daftar ulang.' }))
  const eid = val('SELECT MAX(id) FROM events')
  if (eid) {
    await safe(() => O(`/pos/events/${eid}/status`, { status: 'daftar' }))
    for (const m of [2, 3, 5, 6, 7, 8, 9, 10, 11]) await safe(() => M(m, `/public/events/${eid}/signup`, {}))
  }
  const ev2 = dt(b0 + 3 * DAY + 15 * H)
  await safe(() => O('/pos/events', { kind: 'komunitas', name: 'Main bareng pemula', date: ev2.slice(0, 10), time: '15:00', ruleset: 'orama108', rounds: 2, hands_per_round: 8, max_players: 8, table_ids: [6, 7], prize: 'Teh tarik gratis untuk semua peserta', public_signup: true, note: 'Ada staf yang menjelaskan cara hitung poin.' }))
  const eid2 = val('SELECT MAX(id) FROM events')
  if (eid2 && eid2 !== eid) await safe(() => O(`/pos/events/${eid2}/status`, { status: 'daftar' }))
  // Satu minuman dibuat menipis lewat koreksi stok, supaya peringatan stok kelihatan.
  const [st3, low3] = db.exec('SELECT stock,low_stock FROM products WHERE id=3')[0].values[0]
  if (st3 >= low3) await safe(() => K('/pos/products/3/stock', { qty: low3 - 1 - st3, reason: 'Hitung ulang' }))

  Date.now = realNow
  jar.current = {}
}
