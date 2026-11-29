// POS kasir: meja, tagihan, pesanan, pembayaran, deposit, paket jam, voucher, loyalty, stok, tetangga, reservasi, pengaturan.
import { normalizePhone, newToken, prizeIsMoney, dayRange, DAY, businessDay } from './lib.js'
import {
  Fail, fail, db, all, one, run, body, now, int, NUMERIC, TEXT_SETTINGS, settings, audit, owner, verifyPin, today, createMember, needSupervisor,
} from './core.js'
import { ACC, assertOpen, cashAccount, mdrFee, edcFee, postJournal, reverseJournals } from './finance.js'
import { balanceOf, pointsOf, tierOf, tierFor, rewardsList, hoursOf } from './wallet.js'
import { charge, snapshot, KIND_LABEL, dayKind } from './pricing.js'
import { liveGame, endGame } from './game.js'

const isOwner = (c) => c.get('staff').role === 'owner'
const J = (v, d) => { try { return JSON.parse(v) } catch { return d } }
export const METHODS = ['tunai', 'qris', 'transfer', 'edc', 'deposit', 'dp', 'jam']

// ---------- tagihan: hitung ulang ----------
export async function recalc(c, billId) {
  const s = await settings(c)
  const b = await one(c, 'SELECT * FROM bills WHERE id=?', billId)
  if (b.status !== 'open') return
  const sum = await one(c, `SELECT
      COALESCE(SUM(CASE WHEN product_id IS NOT NULL AND partner_id IS NULL THEN price*qty END),0) AS self,
      COALESCE(SUM(CASE WHEN product_id IS NULL THEN price*qty END),0) AS other,
      COALESCE(SUM(CASE WHEN partner_id IS NOT NULL THEN price*qty END),0) AS partner
    FROM bill_items WHERE bill_id=? AND voided=0 AND status NOT IN ('menunggu','ditolak')`, billId)
  // Diskon tier member berlaku untuk sewa meja dan minuman sendiri, tidak untuk makanan tetangga.
  await run(c, `DELETE FROM bill_adjustments WHERE bill_id=? AND kind='tier'`, billId)
  if (b.member_id) {
    const tier = await tierOf(c, b.member_id, s)
    const base = b.table_amount + sum.self
    if (tier.disc > 0 && base > 0) {
      await run(c, `INSERT INTO bill_adjustments(bill_id,kind,label,amount,member_id) VALUES (?,'tier',?,?,?)`,
        billId, `Diskon ${tier.name} ${tier.disc}%`, Math.round((base * tier.disc) / 100), b.member_id)
    }
  }
  const adj = (await one(c, 'SELECT COALESCE(SUM(amount),0) AS v FROM bill_adjustments WHERE bill_id=?', billId)).v
  const gross = b.table_amount + sum.self + sum.other + sum.partner
  const discount = Math.min(adj, gross)
  const tax = Math.round(((gross - discount) * s.tax_pct) / 100)
  await run(c, 'UPDATE bills SET self_amount=?,other_amount=?,partner_amount=?,discount=?,tax=?,total=? WHERE id=?',
    sum.self, sum.other, sum.partner, discount, tax, gross - discount + tax, billId)
}

export async function memberBrief(c, id, s) {
  if (!id) return null
  const m = await one(c, 'SELECT id,name,nickname,phone,member_code,avatar,blocked FROM members WHERE id=?', id)
  if (!m) return null
  const [balance, points, tier, hours] = await Promise.all([balanceOf(c, id), pointsOf(c, id), tierOf(c, id, s), hoursOf(c, id)])
  const vouchers = await all(c, `SELECT id,code,name,kind,value,minutes FROM vouchers WHERE member_id=? AND status='aktif' AND (expires_at IS NULL OR expires_at>?)`, id, now())
  return { ...m, balance, points, tier, hours: hours.minutes, vouchers }
}

export async function billView(c, id) {
  const s = await settings(c)
  const b = await one(c, `SELECT b.*, ts.started_at, ts.ended_at, ts.mode, ts.planned_min, ts.pricing, ts.table_id, t.name AS table_name,
      st.name AS staff_name
    FROM bills b LEFT JOIN table_sessions ts ON ts.id=b.session_id LEFT JOIN tables_ t ON t.id=ts.table_id
    LEFT JOIN staff st ON st.id=b.staff_id WHERE b.id=?`, id)
  if (!b) fail(404, 'Tagihan tidak ditemukan.')
  const [items, adjustments, payments] = await Promise.all([
    all(c, `SELECT i.*, p.name AS partner_name FROM bill_items i LEFT JOIN partners p ON p.id=i.partner_id
      WHERE i.bill_id=? AND i.voided=0 ORDER BY i.id`, id),
    all(c, `SELECT a.*, st.name AS approved_name FROM bill_adjustments a LEFT JOIN staff st ON st.id=a.approved_by WHERE a.bill_id=? ORDER BY a.id`, id),
    all(c, `SELECT p.*, m.nickname FROM payments p LEFT JOIN members m ON m.id=p.member_id WHERE p.bill_id=? ORDER BY p.id`, id),
  ])
  let live = null, seated = [], game = null
  if (b.session_id && !b.ended_at) live = charge(b, now())
  if (b.table_id) {
    const g = b.ended_at
      ? await one(c, 'SELECT * FROM games WHERE session_id=? ORDER BY id DESC', b.session_id)
      : await liveGame(c, b.table_id)
    if (g) {
      game = { id: g.id, status: g.status, hands: (await one(c, `SELECT COUNT(*) AS n FROM hands WHERE game_id=? AND status!='batal' AND kind IN ('menang','seri','manual')`, g.id)).n }
      seated = await all(c, `SELECT DISTINCT member_id AS id FROM game_seats WHERE game_id=? AND member_id IS NOT NULL`, g.id)
    }
  }
  const resv = b.table_id ? await all(c, `SELECT id,name,dp_amount FROM reservations WHERE table_id=? AND dp_status='dibayar'
    AND ((start_at>? AND start_at<?) OR (status='datang' AND start_at>? AND start_at<?))`, b.table_id, (b.started_at || now()) - 6 * 3600e3, (b.started_at || now()) + 6 * 3600e3,
  (b.started_at || now()) - 18 * 3600e3, (b.started_at || now()) + 18 * 3600e3) : []
  return {
    ...b, pricing: undefined, items, adjustments, payments, live, game, dp_available: resv,
    table_lines: J(b.table_lines, []),
    member: await memberBrief(c, b.member_id, s),
    seated: (await Promise.all(seated.map((x) => memberBrief(c, x.id, s)))).filter(Boolean),
    points_estimate: s.points_per_rp > 0 ? Math.floor((b.total - (s.points_on_partner ? 0 : b.partner_amount)) / s.points_per_rp) : 0,
  }
}
const openBill = async (c, id) => {
  const b = await one(c, 'SELECT * FROM bills WHERE id=?', id)
  if (!b) fail(404, 'Tagihan tidak ditemukan.')
  if (b.status !== 'open') fail(409, 'Tagihan ini sudah ditutup.')
  return b
}
const stockMove = (c, productId, qty, reason) =>
  db(c).prepare('INSERT INTO stock_moves(product_id,qty,reason,staff_id,at) VALUES (?,?,?,?,?)').bind(productId, qty, reason, c.get('staff')?.id ?? null, now())

// Pilihan produk (es/panas, gula, tambahan): divalidasi dan diberi harga di server.
export function resolveOptions(p, chosen = {}, auto = false) {
  const groups = J(p.options, [])
  const labels = []
  let extra = 0
  for (const g of groups) {
    let pick = [].concat(chosen?.[g.name] || []).filter((n) => g.choices.some((ch) => ch.name === n))
    if (auto && g.required && !pick.length) pick = [g.choices[0].name]
    if (g.required && !pick.length) fail(400, `Pilih ${g.name.toLowerCase()} untuk ${p.name}.`)
    if (!g.multi && pick.length > 1) fail(400, `${g.name} hanya boleh satu.`)
    for (const n of pick) { const ch = g.choices.find((x) => x.name === n); extra += ch.price || 0; labels.push(n) }
  }
  return { label: labels.join(', '), extra }
}

export async function addItem(c, billId, productId, qty, { note = '', options = {}, source = 'staf', status, auto = false } = {}) {
  const p = await one(c, `SELECT p.*, pa.commission_pct FROM products p LEFT JOIN partners pa ON pa.id=p.partner_id WHERE p.id=? AND p.active=1`, productId)
  if (!p) fail(404, 'Produk tidak ditemukan.')
  if (p.sold_out) fail(409, `${p.name} sedang habis.`)
  const opt = resolveOptions(p, options, auto)
  const price = p.price + opt.extra
  const st = status || (source === 'tamu' ? 'menunggu' : 'baru')
  const takesStock = st !== 'menunggu' && p.stock !== null
  if (takesStock && p.stock < qty) fail(409, `Stok ${p.name} tinggal ${p.stock}.`)
  // Produk sama yang belum diproses digabung ke satu baris, supaya kasir tinggal mengetuk berulang.
  const same = note ? null : await one(c, `SELECT id FROM bill_items WHERE bill_id=? AND product_id=? AND voided=0 AND status=? AND note='' AND options=? AND price=? AND source=?`,
    billId, p.id, st, opt.label, price, source)
  const stmts = [same
    ? db(c).prepare('UPDATE bill_items SET qty=qty+? WHERE id=?').bind(qty, same.id)
    : db(c).prepare(`INSERT INTO bill_items(bill_id,product_id,name,category,price,cost,qty,partner_id,commission_pct,note,options,station,source,status,added_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(billId, p.id, p.name, p.category, price, p.cost, qty, p.partner_id, p.commission_pct || 0,
      String(note || '').slice(0, 80), opt.label, p.partner_id ? 'tetangga' : p.station, source, st, now())]
  if (takesStock) {
    stmts.push(db(c).prepare('UPDATE products SET stock=stock-? WHERE id=?').bind(qty, p.id))
    stmts.push(stockMove(c, p.id, -qty, 'jual'))
  }
  await db(c).batch(stmts)
  return { ...p, price }
}

// Jurnal satu tagihan lunas.
async function billJournal(c, billId, day) {
  const b = await one(c, 'SELECT * FROM bills WHERE id=?', billId)
  const items = await all(c, `SELECT * FROM bill_items WHERE bill_id=? AND voided=0 AND status NOT IN ('menunggu','ditolak')`, billId)
  const pays = await all(c, 'SELECT * FROM payments WHERE bill_id=? AND voided=0', billId)
  const promo = (await one(c, `SELECT COALESCE(SUM(amount),0) AS v FROM bill_adjustments WHERE bill_id=? AND kind IN ('reward','voucher')`, billId)).v
  const partnerGross = items.filter((i) => i.partner_id).reduce((a, i) => a + i.price * i.qty, 0)
  const commission = Math.round(items.filter((i) => i.partner_id).reduce((a, i) => a + (i.price * i.qty * i.commission_pct) / 100, 0))
  const cogs = items.filter((i) => i.product_id && !i.partner_id).reduce((a, i) => a + i.cost * i.qty, 0)
  const by = (m) => pays.filter((p) => p.method === m).reduce((a, p) => a + p.amount, 0)
  const fees = pays.reduce((a, p) => a + p.fee, 0)
  const promoApplied = Math.min(promo, b.discount)
  // Paket jam: yang dipakai adalah nilai menit prabayar, selisihnya dengan tarif meja masuk diskon.
  const jamValue = (await one(c, `SELECT COALESCE(SUM(-value),0) AS v FROM hour_moves WHERE bill_id=? AND kind='pakai'`, billId)).v
  const jamAmount = by('jam')
  return postJournal(c, {
    day, ref_type: 'tagihan', ref_id: billId, memo: `Tagihan #${billId}${b.label ? ' ' + b.label : ''}`,
    lines: [
      [ACC.KAS, by('tunai'), 0], [ACC.BANK, by('qris') + by('transfer') + by('edc') - fees, 0], [ACC.MDR, fees, 0],
      [ACC.DEPOSIT, by('deposit'), 0], [ACC.DP, by('dp'), 0], [ACC.PREPAID, jamValue, 0],
      [ACC.DISKON, b.discount - promoApplied + (jamAmount - jamValue), 0], [ACC.PROMOSI, promoApplied, 0],
      [ACC.SEWA, 0, b.table_amount], [ACC.MINUMAN, 0, b.self_amount], [ACC.LAIN, 0, b.other_amount],
      [ACC.UTANG_TETANGGA, 0, partnerGross - commission], [ACC.KOMISI, 0, commission], [ACC.PAJAK, 0, b.tax],
      [ACC.HPP, cogs, 0], [ACC.PERSEDIAAN, 0, cogs],
    ],
  })
}

async function returnRedeemedPoints(c, billId, note) {
  const used = await all(c, `SELECT member_id, SUM(points) AS pts FROM loyalty_moves WHERE bill_id=? AND kind IN ('tukar','batal') GROUP BY member_id`, billId)
  for (const u of used) {
    if (u.pts < 0) await run(c, `INSERT INTO loyalty_moves(member_id,kind,points,bill_id,note,staff_id,at) VALUES (?,'batal',?,?,?,?,?)`,
      u.member_id, -u.pts, billId, note, c.get('staff').id, now())
  }
}

async function stopSession(c, id) {
  const ts = await one(c, 'SELECT ts.*, t.name FROM table_sessions ts JOIN tables_ t ON t.id=ts.table_id WHERE ts.id=?', id)
  if (!ts) fail(404, 'Sesi tidak ditemukan.')
  if (ts.ended_at) fail(409, 'Timer meja ini sudah berhenti.')
  const t = now()
  const ch = charge(ts, t)
  const p = J(ts.pricing, {})
  await db(c).batch([
    db(c).prepare('UPDATE table_sessions SET ended_at=? WHERE id=?').bind(t, id),
    db(c).prepare('UPDATE bills SET table_amount=?,table_minutes=?,table_mode=?,table_type=?,table_hh=?,table_lines=? WHERE session_id=?')
      .bind(ch.amount, ch.minutes, ts.mode, p.type_name || null, ch.hh_amount || 0, JSON.stringify(ch.lines), id),
    db(c).prepare('UPDATE tables_ SET needs_clean=1 WHERE id=?').bind(ts.table_id),
  ])
  const g = await liveGame(c, ts.table_id)
  if (g && !g.event_id) await endGame(c, g, { staff: c.get('staff').id })
  const b = await one(c, 'SELECT id FROM bills WHERE session_id=?', id)
  await recalc(c, b.id)
  return b.id
}

export function registerPos(pos) {
  // ---------- meja ----------
  pos.get('/tables', async (c) => {
    const s = await settings(c)
    const t = now()
    const rows = await all(c, `SELECT t.id,t.name,t.code,t.needs_clean,t.type_id,t.pos_x,t.pos_y,ty.name AS type_name,ty.color AS type_color,
        ts.id AS session_id, ts.started_at, ts.label, ts.mode, ts.planned_min, ts.pricing, ts.package_id,
        b.id AS bill_id, b.self_amount, b.other_amount, b.partner_amount, b.guest_name, m.nickname AS member
      FROM tables_ t JOIN table_types ty ON ty.id=t.type_id
      LEFT JOIN table_sessions ts ON ts.table_id=t.id AND ts.ended_at IS NULL
      LEFT JOIN bills b ON b.session_id=ts.id LEFT JOIN members m ON m.id=b.member_id
      WHERE t.active=1 ORDER BY t.sort, t.id`)
    const [from] = dayRange(new Date(t + 7 * 3600e3).toISOString().slice(0, 10))
    const [resv, games, calls, pending, late, unpaid, closed, types, packages, queue] = await Promise.all([
      all(c, `SELECT id,table_id,name,start_at,duration_min,pax,dp_amount,dp_status FROM reservations
        WHERE status='aktif' AND start_at>=? AND start_at<? ORDER BY start_at`, t - 3 * 3600e3, from + 1.5 * DAY),
      all(c, `SELECT g.id, g.table_id, g.ruleset, (SELECT COUNT(*) FROM hands h WHERE h.game_id=g.id AND h.status!='batal' AND h.kind IN ('menang','seri','manual')) AS hands,
        (SELECT GROUP_CONCAT(COALESCE(m.nickname,gs.guest_name),', ') FROM game_seats gs LEFT JOIN members m ON m.id=gs.member_id WHERE gs.game_id=g.id AND gs.left_at IS NULL) AS players,
        (SELECT COUNT(*) FROM game_seats gs WHERE gs.game_id=g.id AND gs.left_at IS NULL) AS seated
        FROM games g WHERE g.status='main' AND g.table_id IS NOT NULL`),
      all(c, 'SELECT id,table_id,kind,at FROM table_calls WHERE done_at IS NULL ORDER BY at'),
      all(c, `SELECT b.session_id, COUNT(*) AS n FROM bill_items i JOIN bills b ON b.id=i.bill_id WHERE i.status='menunggu' AND i.voided=0 AND b.status='open' GROUP BY b.id`),
      all(c, `SELECT b.session_id, COUNT(*) AS n FROM bill_items i JOIN bills b ON b.id=i.bill_id
        WHERE i.status IN ('baru','proses','siap') AND i.voided=0 AND b.status='open' AND i.added_at<? GROUP BY b.id`, t - s.kitchen_late_min * 60000),
      all(c, `SELECT b.id,b.label,b.total,b.session_id,t.name AS table_name
        FROM bills b LEFT JOIN table_sessions ts ON ts.id=b.session_id LEFT JOIN tables_ t ON t.id=ts.table_id
        WHERE b.status='open' AND (ts.ended_at IS NOT NULL OR b.session_id IS NULL) ORDER BY b.opened_at`),
      one(c, 'SELECT closed FROM day_closes WHERE day=?', await today(c)),
      all(c, 'SELECT * FROM table_types WHERE active=1 ORDER BY sort'),
      all(c, 'SELECT * FROM packages WHERE active=1 ORDER BY id'),
      one(c, `SELECT COUNT(*) AS n FROM queue_entries WHERE status IN ('menunggu','dipanggil') AND business_day=?`, await today(c)),
    ])
    const shift = await one(c, 'SELECT * FROM shifts WHERE staff_id=? AND closed_at IS NULL', c.get('staff').id)
    return c.json({
      now: t, day_closed: !!closed?.closed, unpaid, types, queue: queue.n, shift,
      packages: packages.map((p) => ({ ...p, type_ids: J(p.type_ids, []) })),
      settings: { alarm_min: s.alarm_min, min_rent_min: s.min_rent_min, block: s.bill_block, late_min: s.kitchen_late_min },
      calls,
      tables: rows.map((r) => {
        const ch = r.session_id ? charge(r, t) : null
        const p = r.pricing ? J(r.pricing, {}) : null
        return {
          ...r, pricing: undefined,
          rate_now: p?.rates ? p.rates[dayKind(t, p)] : null,
          charge: ch, alarm: ch && r.mode !== 'terbuka' && ch.remaining_min <= s.alarm_min,
          over: ch && r.mode !== 'terbuka' && ch.remaining_min < 0,
          game: games.find((g) => g.table_id === r.id) || null,
          calls: calls.filter((x) => x.table_id === r.id),
          pending: pending.find((x) => x.session_id === r.session_id)?.n || 0,
          late: late.find((x) => x.session_id === r.session_id)?.n || 0,
          reservation: resv.find((x) => x.table_id === r.id && x.start_at + x.duration_min * 60000 > t) || null,
        }
      }),
      unassigned_reservations: resv.filter((x) => !x.table_id && x.start_at > t - 3600e3),
    })
  })
  pos.post('/tables/:id/start', async (c) => {
    const id = int(c.req.param('id'))
    const { label, member_id, reservation_id, mode, minutes, package_id, guest_name } = await body(c)
    const t = await one(c, 'SELECT * FROM tables_ WHERE id=? AND active=1', id)
    if (!t) fail(404, 'Meja tidak ditemukan.')
    if (await one(c, 'SELECT 1 FROM table_sessions WHERE table_id=? AND ended_at IS NULL', id)) fail(409, `${t.name} sedang dipakai.`)
    const m = ['terbuka', 'jam', 'paket'].includes(mode) ? mode : 'terbuka'
    const pricing = await snapshot(c, id, m === 'paket' ? int(package_id) : null)
    if (pricing.error) fail(400, pricing.error)
    if (m === 'paket' && !pricing.package) fail(400, 'Pilih paket.')
    let planned = 0
    if (m === 'jam') { planned = int(minutes); if (planned < 30) fail(400, 'Pilih lama main.') }
    if (m === 'paket') planned = pricing.package.minutes
    const at = now()
    const ses = await run(c, 'INSERT INTO table_sessions(table_id,label,mode,planned_min,package_id,pricing,started_at,started_by) VALUES (?,?,?,?,?,?,?,?)',
      id, String(label || ''), m, planned, m === 'paket' ? pricing.package.id : null, JSON.stringify(pricing), at, c.get('staff').id)
    const b = await run(c, 'INSERT INTO bills(session_id,member_id,label,guest_name,opened_at,staff_id) VALUES (?,?,?,?,?,?)',
      ses.meta.last_row_id, member_id ? int(member_id) : null, String(label || ''), String(guest_name || '').slice(0, 40), at, c.get('staff').id)
    await run(c, 'UPDATE tables_ SET needs_clean=0 WHERE id=?', id)
    if (reservation_id) await run(c, `UPDATE reservations SET status='datang',table_id=COALESCE(table_id,?) WHERE id=?`, id, int(reservation_id))
    return c.json({ bill_id: b.meta.last_row_id })
  })
  pos.post('/sessions/:id/extend', async (c) => {
    const id = int(c.req.param('id'))
    const { minutes } = await body(c)
    const n = int(minutes)
    if (n <= 0 || n > 600) fail(400, 'Pilih tambahan waktu.')
    const ts = await one(c, 'SELECT * FROM table_sessions WHERE id=? AND ended_at IS NULL', id)
    if (!ts) fail(409, 'Meja tidak sedang jalan.')
    if (ts.mode === 'terbuka') fail(409, 'Meja jam terbuka tidak perlu diperpanjang.')
    // Kalau sudah lewat waktu, perpanjangan dihitung dari waktu habis, bukan dari sekarang.
    await run(c, 'UPDATE table_sessions SET planned_min=planned_min+? WHERE id=?', n, id)
    return c.json({ ok: true })
  })
  pos.post('/tables/:id/clean', async (c) => {
    await run(c, 'UPDATE tables_ SET needs_clean=0 WHERE id=?', int(c.req.param('id')))
    return c.json({ ok: true })
  })
  pos.post('/tables/:id/move', async (c) => {
    const from = int(c.req.param('id'))
    const { to } = await body(c)
    const ses = await one(c, 'SELECT id FROM table_sessions WHERE table_id=? AND ended_at IS NULL', from)
    if (!ses) fail(409, 'Meja asal tidak sedang jalan.')
    if (await one(c, 'SELECT 1 FROM table_sessions WHERE table_id=? AND ended_at IS NULL', int(to))) fail(409, 'Meja tujuan sedang dipakai.')
    await run(c, 'UPDATE table_sessions SET table_id=? WHERE id=?', int(to), ses.id)
    await run(c, `UPDATE games SET table_id=? WHERE table_id=? AND status='main'`, int(to), from)
    await audit(c, 'pindah_meja', `${from} ke ${to}`)
    return c.json({ ok: true })
  })
  pos.post('/sessions/:id/stop', async (c) => c.json({ bill_id: await stopSession(c, int(c.req.param('id'))) }))
  pos.get('/tables/admin', owner, async (c) => c.json({
    tables: await all(c, 'SELECT * FROM tables_ ORDER BY active DESC, sort, id'),
    types: await all(c, 'SELECT * FROM table_types ORDER BY sort, id'),
  }))
  pos.post('/tables/admin', owner, async (c) => {
    const { id, name, type_id, active, sort, pos_x, pos_y } = await body(c)
    if (String(name || '').trim().length < 2) fail(400, 'Isi nama meja.')
    if (!(await one(c, 'SELECT 1 FROM table_types WHERE id=?', int(type_id, 1)))) fail(400, 'Pilih jenis meja.')
    if (id) {
      if (active === false && (await one(c, 'SELECT 1 FROM table_sessions WHERE table_id=? AND ended_at IS NULL', int(id)))) fail(409, 'Meja sedang dipakai.')
      await run(c, 'UPDATE tables_ SET name=?,type_id=?,active=?,sort=?,pos_x=?,pos_y=? WHERE id=?',
        String(name).trim(), int(type_id, 1), active === false ? 0 : 1, int(sort), int(pos_x), int(pos_y), int(id))
    } else {
      const code = 'm' + newToken().replace(/[^a-z0-9]/gi, '').toLowerCase().slice(0, 7)
      const max = (await one(c, 'SELECT COALESCE(MAX(sort),0) AS v FROM tables_')).v
      await run(c, 'INSERT INTO tables_(name,code,type_id,sort,pos_x,pos_y) VALUES (?,?,?,?,?,?)', String(name).trim(), code, int(type_id, 1), max + 1, int(pos_x), int(pos_y))
    }
    await audit(c, 'ubah_meja', name)
    return c.json({ ok: true })
  })

  // ---------- tagihan ----------
  pos.post('/bills', async (c) => {
    const { label, member_id } = await body(c)
    const r = await run(c, 'INSERT INTO bills(label,member_id,opened_at,staff_id) VALUES (?,?,?,?)',
      String(label || 'Bawa pulang'), member_id ? int(member_id) : null, now(), c.get('staff').id)
    return c.json({ bill_id: r.meta.last_row_id })
  })
  pos.get('/bills/:id', async (c) => c.json(await billView(c, int(c.req.param('id')))))
  pos.post('/bills/:id/member', async (c) => {
    const id = int(c.req.param('id'))
    await openBill(c, id)
    const { member_id } = await body(c)
    if (await one(c, `SELECT 1 FROM bill_adjustments WHERE bill_id=? AND kind IN ('reward','voucher')`, id)) fail(409, 'Hapus hadiah atau voucher di tagihan ini dulu sebelum mengganti member.')
    if (member_id && !(await one(c, 'SELECT 1 FROM members WHERE id=? AND blocked=0', int(member_id)))) fail(404, 'Member tidak ditemukan atau diblokir.')
    await run(c, 'UPDATE bills SET member_id=? WHERE id=?', member_id ? int(member_id) : null, id)
    await recalc(c, id)
    return c.json(await billView(c, id))
  })
  pos.post('/bills/:id/label', async (c) => {
    const id = int(c.req.param('id'))
    await openBill(c, id)
    const { label, guest_name } = await body(c)
    if (label !== undefined) await run(c, 'UPDATE bills SET label=? WHERE id=?', String(label || '').slice(0, 40), id)
    if (guest_name !== undefined) await run(c, 'UPDATE bills SET guest_name=? WHERE id=?', String(guest_name || '').slice(0, 40), id)
    return c.json(await billView(c, id))
  })
  pos.post('/bills/:id/items', async (c) => {
    const id = int(c.req.param('id'))
    await openBill(c, id)
    const { product_id, qty, note, options } = await body(c)
    await addItem(c, id, int(product_id), Math.max(1, int(qty, 1)), { note, options })
    await recalc(c, id)
    return c.json(await billView(c, id))
  })
  pos.post('/bills/:id/custom', async (c) => {
    const id = int(c.req.param('id'))
    await openBill(c, id)
    const { name, price, qty } = await body(c)
    if (String(name || '').trim().length < 2) fail(400, 'Isi nama item.')
    if (int(price) <= 0) fail(400, 'Isi harga item.')
    const n = Math.max(1, int(qty, 1))
    await run(c, `INSERT INTO bill_items(bill_id,product_id,name,category,price,qty,status,added_at) VALUES (?,NULL,?,'Lain-lain',?,?,'diantar',?)`,
      id, String(name).trim(), int(price), n, now())
    await audit(c, 'item_manual', `tagihan #${id}: ${name} ${n}x ${price}`)
    await recalc(c, id)
    return c.json(await billView(c, id))
  })
  pos.post('/bills/:id/items/:item/qty', async (c) => {
    const id = int(c.req.param('id')), item = int(c.req.param('item'))
    await openBill(c, id)
    const { delta } = await body(c)
    const i = await one(c, `SELECT i.*, p.stock FROM bill_items i LEFT JOIN products p ON p.id=i.product_id WHERE i.id=? AND i.bill_id=? AND i.voided=0`, item, id)
    if (!i) fail(404, 'Item tidak ditemukan.')
    if (int(delta) > 0) {
      if (!i.product_id) await run(c, 'UPDATE bill_items SET qty=qty+1 WHERE id=?', item)
      else if (i.status === 'baru' && i.source === 'staf') {
        if (i.stock !== null && i.stock < 1) fail(409, `Stok ${i.name} habis.`)
        await db(c).batch([db(c).prepare('UPDATE bill_items SET qty=qty+1 WHERE id=?').bind(item),
          ...(i.stock !== null ? [db(c).prepare('UPDATE products SET stock=stock-1 WHERE id=?').bind(i.product_id), stockMove(c, i.product_id, -1, 'jual')] : [])])
      } else fail(409, 'Tambah lewat menu supaya masuk ke dapur sebagai pesanan baru.')
    } else {
      if (i.partner_id && i.status !== 'baru' && i.status !== 'menunggu') fail(409, 'Pesanan sudah dikirim ke tetangga. Hubungi tetangga sebelum mengurangi.')
      const stmts = [i.qty > 1 ? db(c).prepare('UPDATE bill_items SET qty=qty-1 WHERE id=?').bind(item) : db(c).prepare('UPDATE bill_items SET voided=1 WHERE id=?').bind(item)]
      if (i.stock !== null && i.product_id && !i.partner_id && i.status !== 'menunggu') {
        stmts.push(db(c).prepare('UPDATE products SET stock=stock+1 WHERE id=?').bind(i.product_id))
        stmts.push(stockMove(c, i.product_id, 1, 'batal'))
      }
      await db(c).batch(stmts)
      if (['siap', 'diantar'].includes(i.status)) await audit(c, 'kurangi_item_terantar', `${i.name} tagihan #${id}`)
      else await audit(c, 'kurangi_item', `${i.name} tagihan #${id}`)
    }
    await recalc(c, id)
    return c.json(await billView(c, id))
  })
  pos.post('/bills/:id/discount', async (c) => {
    const id = int(c.req.param('id'))
    await openBill(c, id)
    const s = await settings(c)
    const { amount, percent, label, approval } = await body(c)
    const b = await one(c, 'SELECT table_amount,self_amount,other_amount FROM bills WHERE id=?', id)
    const base = b.table_amount + b.self_amount + b.other_amount
    let value = Math.max(0, int(amount))
    if (percent) value = Math.round((base * Math.min(100, +percent)) / 100)
    const pct = base ? (value / base) * 100 : 0
    if (!isOwner(c) && pct > s.max_discount_pct) fail(403, `Diskon maksimal ${s.max_discount_pct}%. Lebih dari itu hanya pemilik.`)
    let approver = c.get('staff').id
    if (pct > s.kasir_discount_pct || !value) approver = await needSupervisor(c, approval, `Diskon di atas ${s.kasir_discount_pct}%`)
    await run(c, `DELETE FROM bill_adjustments WHERE bill_id=? AND kind='diskon'`, id)
    if (value > 0) await run(c, `INSERT INTO bill_adjustments(bill_id,kind,label,amount,approved_by) VALUES (?,'diskon',?,?,?)`, id, String(label || (percent ? `Diskon ${percent}%` : 'Diskon')), value, approver)
    await audit(c, 'diskon', `tagihan #${id} Rp${value} (${Math.round(pct)}%)`)
    await recalc(c, id)
    return c.json(await billView(c, id))
  })
  // Tukar poin di kasir: dibuat voucher dan langsung dipakai di tagihan ini.
  pos.post('/bills/:id/reward', async (c) => {
    const id = int(c.req.param('id'))
    const b = await openBill(c, id)
    if (!b.member_id) fail(409, 'Pilih member di tagihan ini dulu.')
    const { reward_id } = await body(c)
    const r = await one(c, 'SELECT * FROM rewards WHERE id=? AND active=1', int(reward_id))
    if (!r) fail(404, 'Hadiah tidak ditemukan.')
    if (r.kind === 'jam') fail(409, 'Hadiah jam main masuk ke saldo jam member. Tukar dari halaman member, lalu bayar sewa meja dengan jam.')
    const pts = await pointsOf(c, b.member_id)
    if (pts < r.points) fail(409, `Poin belum cukup: punya ${pts}, butuh ${r.points}.`)
    let value = r.value
    if (r.kind === 'produk') {
      const p = await addItem(c, id, r.product_id, 1, { auto: true })
      value = p.price
    }
    const v = await run(c, `INSERT INTO vouchers(code,member_id,name,kind,value,product_id,source,points,status,bill_id,staff_id,created_at,used_at)
      VALUES (?,?,?,?,?,?,'tukar',?,'dipakai',?,?,?,?)`, voucherCode(), b.member_id, r.name, r.kind, value, r.product_id, r.points, id, c.get('staff').id, now(), now())
    const adj = await run(c, `INSERT INTO bill_adjustments(bill_id,kind,label,amount,reward_id,voucher_id,points,member_id) VALUES (?,'reward',?,?,?,?,?,?)`,
      id, `Hadiah: ${r.name}`, value, r.id, v.meta.last_row_id, r.points, b.member_id)
    await run(c, `INSERT INTO loyalty_moves(member_id,kind,points,bill_id,note,staff_id,at) VALUES (?,'tukar',?,?,?,?,?)`,
      b.member_id, -r.points, id, `Tukar: ${r.name}`, c.get('staff').id, now())
    await recalc(c, id)
    return c.json({ ...(await billView(c, id)), adjustment_id: adj.meta.last_row_id })
  })
  pos.post('/bills/:id/voucher', async (c) => {
    const id = int(c.req.param('id'))
    const b = await openBill(c, id)
    const { code } = await body(c)
    const v = await one(c, `SELECT * FROM vouchers WHERE code=?`, String(code || '').trim().toUpperCase())
    if (!v) fail(404, 'Kode voucher tidak ditemukan.')
    if (v.status !== 'aktif') fail(409, `Voucher ini sudah ${v.status}.`)
    if (v.expires_at && v.expires_at < now()) fail(409, 'Voucher ini sudah kedaluwarsa.')
    if (v.member_id && b.member_id && v.member_id !== b.member_id) fail(409, 'Voucher ini milik member lain.')
    if (v.member_id && !b.member_id) await run(c, 'UPDATE bills SET member_id=? WHERE id=?', v.member_id, id)
    let value = v.value
    if (v.kind === 'produk') value = (await addItem(c, id, v.product_id, 1, { auto: true })).price
    if (v.kind === 'jam') fail(409, 'Voucher jam main dipakai lewat saldo jam member.')
    await run(c, `UPDATE vouchers SET status='dipakai',bill_id=?,used_at=? WHERE id=?`, id, now(), v.id)
    await run(c, `INSERT INTO bill_adjustments(bill_id,kind,label,amount,voucher_id,member_id) VALUES (?,'voucher',?,?,?,?)`, id, `Voucher: ${v.name}`, value, v.id, v.member_id)
    await recalc(c, id)
    return c.json(await billView(c, id))
  })
  pos.post('/bills/:id/adjustments/:adj/remove', async (c) => {
    const id = int(c.req.param('id')), adjId = int(c.req.param('adj'))
    await openBill(c, id)
    const { approval } = await body(c)
    const a = await one(c, 'SELECT * FROM bill_adjustments WHERE id=? AND bill_id=?', adjId, id)
    if (!a) fail(404, 'Potongan tidak ditemukan.')
    if (a.kind === 'tier') fail(409, 'Diskon tier otomatis dari status member.')
    if (a.kind === 'diskon') await needSupervisor(c, approval, 'Mengubah diskon')
    await run(c, 'DELETE FROM bill_adjustments WHERE id=?', adjId)
    if (a.kind === 'reward') {
      await run(c, `INSERT INTO loyalty_moves(member_id,kind,points,bill_id,note,staff_id,at) VALUES (?,'batal',?,?,?,?,?)`,
        a.member_id, a.points, id, `Batal tukar: ${a.label.replace('Hadiah: ', '')}`, c.get('staff').id, now())
      if (a.voucher_id) await run(c, `UPDATE vouchers SET status='batal' WHERE id=?`, a.voucher_id)
    }
    if (a.kind === 'voucher' && a.voucher_id) await run(c, `UPDATE vouchers SET status='aktif',bill_id=NULL,used_at=NULL WHERE id=?`, a.voucher_id)
    await recalc(c, id)
    return c.json(await billView(c, id))
  })

  pos.post('/bills/:id/pay', async (c) => {
    const id = int(c.req.param('id'))
    const day = await assertOpen(c)
    const b0 = await openBill(c, id)
    if (b0.session_id) {
      const ts = await one(c, 'SELECT ended_at FROM table_sessions WHERE id=?', b0.session_id)
      if (!ts.ended_at) fail(409, 'Akhiri waktu meja dulu sebelum bayar.')
    }
    if (await one(c, `SELECT 1 FROM bill_items WHERE bill_id=? AND status='menunggu' AND voided=0`, id)) fail(409, 'Ada pesanan dari HP tamu yang belum dikonfirmasi. Terima atau tolak dulu.')
    await recalc(c, id)
    const b = await one(c, 'SELECT * FROM bills WHERE id=?', id)
    const s = await settings(c)
    const input = await body(c)
    const list = (Array.isArray(input.payments) ? input.payments : []).map((p) => ({
      method: p.method, amount: int(p.amount), member_id: p.member_id ? int(p.member_id) : null, minutes: int(p.minutes),
      reservation_id: p.reservation_id ? int(p.reservation_id) : null,
      pin: p.pin, cash_received: p.cash_received === undefined || p.cash_received === '' || p.cash_received === null ? null : int(p.cash_received),
    }))
    for (const p of list) {
      if (!METHODS.includes(p.method)) fail(400, 'Pilih cara bayar.')
      if (p.method === 'jam') {
        if (!b.table_minutes) fail(409, 'Paket jam hanya untuk sewa meja.')
        if (p.minutes <= 0 || p.minutes > b.table_minutes) fail(400, `Menit paket jam 1 sampai ${b.table_minutes}.`)
        p.amount = Math.min(b.total, Math.round((b.table_amount * p.minutes) / b.table_minutes))
      }
      if (p.method === 'dp') {
        const r = await one(c, `SELECT * FROM reservations WHERE id=? AND dp_status='dibayar'`, p.reservation_id)
        if (!r) fail(409, 'DP reservasi tidak ditemukan atau sudah dipakai.')
        p.amount = Math.min(r.dp_amount, b.total)
      }
      if (p.amount <= 0) fail(400, 'Nominal pembayaran harus lebih dari 0.')
      if (p.method === 'tunai' && p.cash_received !== null && p.cash_received < p.amount) fail(400, 'Uang tunai diterima kurang dari nominal.')
    }
    const paid = list.reduce((a, p) => a + p.amount, 0)
    if (paid !== b.total) fail(400, `Total pembayaran ${paid.toLocaleString('id-ID')} harus sama dengan tagihan ${b.total.toLocaleString('id-ID')}.`)
    // Deposit dan paket jam: PIN pemilik saldo wajib, dan saldo harus cukup.
    const byMember = {}
    for (const p of list.filter((x) => x.method === 'deposit' || x.method === 'jam')) {
      if (!p.member_id) fail(400, 'Pilih member pemilik saldo.')
      const v = (byMember[p.member_id] ||= { rupiah: 0, minutes: 0, pin: p.pin })
      if (p.method === 'deposit') v.rupiah += p.amount
      else v.minutes += p.minutes
      if (p.pin) v.pin = p.pin
    }
    for (const [mid, v] of Object.entries(byMember)) {
      const m = await one(c, 'SELECT * FROM members WHERE id=?', int(mid))
      if (!m || m.blocked) fail(409, 'Member tidak ditemukan atau diblokir.')
      try { await verifyPin(c, 'members', m, v.pin) } catch (e) {
        if (e instanceof Fail && e.status === 401) fail(401, `PIN ${m.nickname} salah.`)
        throw e
      }
      if (v.rupiah) { const bal = await balanceOf(c, m.id); if (bal < v.rupiah) fail(409, `Saldo deposit ${m.nickname} tinggal ${bal.toLocaleString('id-ID')}.`) }
      if (v.minutes) { const h = await hoursOf(c, m.id); if (h.minutes < v.minutes) fail(409, `Saldo jam ${m.nickname} tinggal ${h.minutes} menit.`) }
    }
    // Kunci tagihan lebih dulu supaya tidak terbayar dua kali.
    const methods = [...new Set(list.map((p) => p.method))]
    const cash = list.filter((p) => p.method === 'tunai').reduce((a, p) => a + (p.cash_received ?? p.amount), 0)
    const lock = await run(c, `UPDATE bills SET status='paid',paid_at=?,business_day=?,staff_id=?,method=?,cash_received=? WHERE id=? AND status='open'`,
      now(), day, c.get('staff').id, methods.length === 1 ? methods[0] : methods.length ? 'campur' : 'gratis', cash || null, id)
    if (!lock.meta.changes) fail(409, 'Tagihan ini sudah dibayar.')
    const shift = await one(c, 'SELECT id FROM shifts WHERE staff_id=? AND closed_at IS NULL', c.get('staff').id)
    const t = now()
    const stmts = []
    for (const p of list) {
      const mid = p.member_id || b.member_id
      const fee = p.method === 'qris' ? mdrFee(p.amount, s) : p.method === 'edc' ? edcFee(p.amount, s) : 0
      stmts.push(db(c).prepare(`INSERT INTO payments(bill_id,method,amount,fee,member_id,cash_received,minutes,reservation_id,shift_id,business_day,staff_id,at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`)
        .bind(id, p.method, p.amount, fee, mid, p.method === 'tunai' ? p.cash_received ?? p.amount : null, p.minutes || 0, p.reservation_id, shift?.id || null, day, c.get('staff').id, t))
      if (p.method === 'deposit') {
        stmts.push(db(c).prepare(`INSERT INTO deposit_moves(member_id,kind,amount,bill_id,business_day,staff_id,at) VALUES (?,'bayar',?,?,?,?,?)`)
          .bind(p.member_id, -p.amount, id, day, c.get('staff').id, t))
      }
      if (p.method === 'dp') stmts.push(db(c).prepare(`UPDATE reservations SET dp_status='dipakai' WHERE id=?`).bind(p.reservation_id))
    }
    if (stmts.length) await db(c).batch(stmts)
    for (const p of list.filter((x) => x.method === 'jam')) {
      const h = await hoursOf(c, p.member_id)
      const value = h.minutes ? Math.round((h.value * p.minutes) / h.minutes) : 0
      await run(c, `INSERT INTO hour_moves(member_id,kind,minutes,value,bill_id,note,business_day,staff_id,at) VALUES (?,'pakai',?,?,?,?,?,?,?)`,
        p.member_id, -p.minutes, -value, id, `Main tagihan #${id}`, day, c.get('staff').id, t)
    }
    await billJournal(c, id, day)
    // Poin loyalty dari belanja, dibagi sesuai siapa yang membayar. Bayar pakai jam paket tidak dihitung dua kali.
    if (s.points_per_rp > 0 && b.total > 0) {
      const ratio = Math.max(0, (b.total - (s.points_on_partner ? 0 : b.partner_amount)) / b.total)
      const per = {}
      for (const p of list.filter((x) => x.method !== 'jam' && x.method !== 'dp')) { const mid = p.member_id || b.member_id; if (mid) per[mid] = (per[mid] || 0) + p.amount }
      for (const [mid, amt] of Object.entries(per)) {
        const pts = Math.floor((amt * ratio) / s.points_per_rp)
        if (pts > 0) await run(c, `INSERT INTO loyalty_moves(member_id,kind,points,bill_id,note,staff_id,at) VALUES (?,'belanja',?,?,?,?,?)`,
          int(mid), pts, id, `Belanja tagihan #${id}`, c.get('staff').id, t)
      }
    }
    await run(c, `UPDATE table_calls SET done_at=?,done_by=? WHERE kind='tagihan' AND done_at IS NULL AND table_id=(SELECT table_id FROM table_sessions WHERE id=?)`, t, c.get('staff').id, b.session_id)
    return c.json(await billView(c, id))
  })

  pos.post('/bills/:id/void', async (c) => {
    const id = int(c.req.param('id'))
    const { reason, approval } = await body(c)
    if (String(reason || '').trim().length < 3) fail(400, 'Isi alasan pembatalan.')
    const approver = await needSupervisor(c, approval, 'Membatalkan tagihan')
    const b = await one(c, 'SELECT * FROM bills WHERE id=?', id)
    if (!b) fail(404, 'Tagihan tidak ditemukan.')
    if (b.status === 'void') fail(409, 'Tagihan ini sudah dibatalkan.')
    if (b.session_id && !(await one(c, 'SELECT ended_at FROM table_sessions WHERE id=?', b.session_id)).ended_at) fail(409, 'Akhiri waktu meja dulu.')
    if (await one(c, 'SELECT 1 FROM bill_items WHERE bill_id=? AND voided=0 AND settlement_id IS NOT NULL', id)) {
      fail(409, 'Makanan tetangga di tagihan ini sudah disetor. Selesaikan dengan tetangga, lalu koreksi lewat jurnal manual.')
    }
    const t = now()
    const items = await all(c, `SELECT * FROM bill_items WHERE bill_id=? AND voided=0 AND product_id IS NOT NULL AND partner_id IS NULL AND status!='menunggu'`, id)
    const restock = []
    for (const i of items) {
      const p = await one(c, 'SELECT stock FROM products WHERE id=?', i.product_id)
      if (p?.stock !== null) {
        restock.push(db(c).prepare('UPDATE products SET stock=stock+? WHERE id=?').bind(i.qty, i.product_id))
        restock.push(stockMove(c, i.product_id, i.qty, 'batal tagihan'))
      }
    }
    if (b.status === 'paid') {
      const day = await assertOpen(c)
      await reverseJournals(c, { day, ref_type: 'tagihan', ref_id: id, new_type: 'batal_tagihan', memo: `Batal tagihan #${id}: ${reason}` })
      const deps = await all(c, `SELECT member_id, amount FROM payments WHERE bill_id=? AND method='deposit' AND voided=0`, id)
      for (const d of deps) {
        restock.push(db(c).prepare(`INSERT INTO deposit_moves(member_id,kind,amount,bill_id,note,business_day,staff_id,at) VALUES (?,'batal',?,?,?,?,?,?)`)
          .bind(d.member_id, d.amount, id, String(reason), day, c.get('staff').id, t))
      }
      const jams = await all(c, `SELECT member_id, minutes, value FROM hour_moves WHERE bill_id=? AND kind='pakai'`, id)
      for (const h of jams) {
        restock.push(db(c).prepare(`INSERT INTO hour_moves(member_id,kind,minutes,value,bill_id,note,business_day,staff_id,at) VALUES (?,'batal',?,?,?,?,?,?,?)`)
          .bind(h.member_id, -h.minutes, -h.value, id, String(reason), day, c.get('staff').id, t))
      }
      const dps = await all(c, `SELECT reservation_id FROM payments WHERE bill_id=? AND method='dp' AND voided=0`, id)
      for (const d of dps) restock.push(db(c).prepare(`UPDATE reservations SET dp_status='dibayar' WHERE id=?`).bind(d.reservation_id))
      restock.push(db(c).prepare('UPDATE payments SET voided=1 WHERE bill_id=?').bind(id))
      const earned = await all(c, `SELECT member_id, SUM(points) AS pts FROM loyalty_moves WHERE bill_id=? AND kind='belanja' GROUP BY member_id`, id)
      for (const e of earned) {
        restock.push(db(c).prepare(`INSERT INTO loyalty_moves(member_id,kind,points,bill_id,note,staff_id,at) VALUES (?,'batal',?,?,?,?,?)`)
          .bind(e.member_id, -e.pts, id, `Batal tagihan #${id}`, c.get('staff').id, t))
      }
    }
    if (restock.length) await db(c).batch(restock)
    await returnRedeemedPoints(c, id, `Batal tagihan #${id}`)
    await run(c, `UPDATE vouchers SET status='aktif',bill_id=NULL,used_at=NULL WHERE id IN (SELECT voucher_id FROM bill_adjustments WHERE bill_id=? AND kind='voucher')`, id)
    await run(c, `UPDATE vouchers SET status='batal' WHERE id IN (SELECT voucher_id FROM bill_adjustments WHERE bill_id=? AND kind='reward')`, id)
    await run(c, `UPDATE bills SET status='void',void_reason=?,business_day=COALESCE(business_day,?) WHERE id=?`, String(reason), await today(c), id)
    await audit(c, 'batal_tagihan', `#${id} Rp${b.total} (${b.status}): ${reason}${approver !== c.get('staff').id ? ' disetujui supervisor' : ''}`)
    return c.json({ ok: true })
  })

  // ---------- pesanan: dapur, bar, tetangga ----------
  pos.get('/orders', async (c) => {
    const s = await settings(c)
    const station = c.req.query('station')
    const scope = c.req.query('scope') || 'aktif'
    const where = scope === 'selesai' ? `i.status IN ('diantar','ditolak') AND i.added_at>?` : `i.status IN ('menunggu','baru','proses','siap') AND i.added_at>?`
    const rows = await all(c, `SELECT i.id,i.bill_id,i.name,i.qty,i.note,i.options,i.status,i.station,i.source,i.added_at,i.ready_at,i.served_at,i.price,
        i.partner_id,p.name AS partner_name,p.phone AS partner_phone,COALESCE(t.name,b.label) AS place, t.id AS table_id
      FROM bill_items i JOIN bills b ON b.id=i.bill_id LEFT JOIN partners p ON p.id=i.partner_id
      LEFT JOIN table_sessions ts ON ts.id=b.session_id LEFT JOIN tables_ t ON t.id=ts.table_id
      WHERE i.voided=0 AND i.product_id IS NOT NULL AND b.status!='void' AND ${where} ${station ? 'AND i.station=?' : ''}
      ORDER BY i.added_at`, now() - DAY, ...(station ? [station] : []))
    return c.json({ rows, late_min: s.kitchen_late_min, now: now() })
  })
  pos.post('/orders/status', async (c) => {
    const { ids, status } = await body(c)
    if (!['proses', 'siap', 'diantar'].includes(status) || !Array.isArray(ids) || !ids.length) fail(400, 'Permintaan tidak valid.')
    const t = now()
    const col = status === 'siap' ? ',ready_at=COALESCE(ready_at,?)' : status === 'diantar' ? ',served_at=?,ready_at=COALESCE(ready_at,?)' : ''
    await db(c).batch(ids.map((i) => {
      const st = db(c).prepare(`UPDATE bill_items SET status=?${col} WHERE id=? AND status IN ('baru','proses','siap')`)
      return status === 'siap' ? st.bind(status, t, int(i)) : status === 'diantar' ? st.bind(status, t, t, int(i)) : st.bind(status, int(i))
    }))
    return c.json({ ok: true })
  })
  // Pesanan tamu dari HP: diterima masuk dapur dan memotong stok; ditolak tidak ditagih.
  pos.post('/orders/confirm', async (c) => {
    const { ids, accept, reason } = await body(c)
    if (!Array.isArray(ids) || !ids.length) fail(400, 'Pilih pesanan.')
    const bills = new Set()
    for (const raw of ids) {
      const i = await one(c, `SELECT i.*, p.stock FROM bill_items i LEFT JOIN products p ON p.id=i.product_id WHERE i.id=? AND i.status='menunggu' AND i.voided=0`, int(raw))
      if (!i) continue
      bills.add(i.bill_id)
      if (!accept) { await run(c, `UPDATE bill_items SET status='ditolak',note=? WHERE id=?`, String(reason || 'Ditolak staf').slice(0, 80), i.id); continue }
      if (i.stock !== null && i.stock < i.qty) fail(409, `Stok ${i.name} tinggal ${i.stock}. Tolak atau ubah pesanannya.`)
      await db(c).batch([db(c).prepare(`UPDATE bill_items SET status='baru',added_at=? WHERE id=?`).bind(now(), i.id),
        ...(i.stock !== null ? [db(c).prepare('UPDATE products SET stock=stock-? WHERE id=?').bind(i.qty, i.product_id), stockMove(c, i.product_id, -i.qty, 'jual')] : [])])
    }
    for (const b of bills) await recalc(c, b)
    return c.json({ ok: true })
  })

  // ---------- setoran tetangga ----------
  const partnerBalance = (c) => all(c, `SELECT p.id,p.name,p.phone,p.commission_pct,p.active,
      COALESCE(SUM(i.price*i.qty),0) AS gross,
      COALESCE(ROUND(SUM(i.price*i.qty*i.commission_pct/100)),0) AS commission
    FROM partners p LEFT JOIN bill_items i ON i.partner_id=p.id AND i.voided=0 AND i.settlement_id IS NULL AND i.status NOT IN ('menunggu','ditolak')
      AND i.bill_id IN (SELECT id FROM bills WHERE status='paid')
    GROUP BY p.id ORDER BY p.id`)
  pos.get('/partners', async (c) => {
    const [rows, history] = await Promise.all([partnerBalance(c), all(c, `SELECT s.*,p.name FROM partner_settlements s JOIN partners p ON p.id=s.partner_id ORDER BY s.at DESC LIMIT 20`)])
    return c.json({ partners: rows.map((r) => ({ ...r, payable: r.gross - r.commission })), history })
  })
  pos.post('/partners', owner, async (c) => {
    const { id, name, phone, commission_pct, active } = await body(c)
    if (String(name || '').trim().length < 2) fail(400, 'Isi nama tetangga.')
    const pct = Math.min(100, Math.max(0, Number(commission_pct) || 0))
    const ph = phone ? normalizePhone(phone) : ''
    if (id) await run(c, 'UPDATE partners SET name=?,phone=?,commission_pct=?,active=? WHERE id=?', String(name).trim(), ph, pct, active === false ? 0 : 1, int(id))
    else await run(c, 'INSERT INTO partners(name,phone,commission_pct) VALUES (?,?,?)', String(name).trim(), ph, pct)
    return c.json({ ok: true })
  })
  pos.post('/partners/:id/settle', owner, async (c) => {
    const day = await assertOpen(c)
    const id = int(c.req.param('id'))
    const { method } = await body(c)
    const m = method === 'bank' ? 'bank' : 'tunai'
    const row = (await partnerBalance(c)).find((p) => p.id === id)
    if (!row) fail(404, 'Tetangga tidak ditemukan.')
    if (!row.gross) fail(409, 'Belum ada penjualan yang perlu disetor.')
    const paid = row.gross - row.commission
    const r = await run(c, 'INSERT INTO partner_settlements(partner_id,gross,commission,paid,method,business_day,staff_id,at) VALUES (?,?,?,?,?,?,?,?)',
      id, row.gross, row.commission, paid, m, day, c.get('staff').id, now())
    await run(c, `UPDATE bill_items SET settlement_id=? WHERE partner_id=? AND voided=0 AND settlement_id IS NULL AND status NOT IN ('menunggu','ditolak')
      AND bill_id IN (SELECT id FROM bills WHERE status='paid')`, r.meta.last_row_id, id)
    await postJournal(c, {
      day, ref_type: 'setor_tetangga', ref_id: r.meta.last_row_id, memo: `Setor ke ${row.name}`,
      lines: [[ACC.UTANG_TETANGGA, paid, 0], [cashAccount(m), 0, paid]],
    })
    await audit(c, 'setor_tetangga', `${row.name} Rp${paid}`)
    return c.json({ ok: true })
  })

  // ---------- menu, pembelian, stok ----------
  pos.get('/products', async (c) => {
    const [rows, cats] = await Promise.all([
      all(c, `SELECT p.*, pa.name AS partner_name FROM products p LEFT JOIN partners pa ON pa.id=p.partner_id
        WHERE p.active=1 ORDER BY p.partner_id IS NOT NULL, p.partner_id, p.category, p.sort, p.name`),
      all(c, 'SELECT * FROM menu_categories ORDER BY sort, name'),
    ])
    const order = Object.fromEntries(cats.map((x, i) => [x.name, i]))
    rows.sort((a, b) => (order[a.category] ?? 99) - (order[b.category] ?? 99) || a.sort - b.sort)
    if (c.req.query('full')) return c.json({ products: rows.map((p) => ({ ...p, options: J(p.options, []) })), categories: cats })
    return c.json(rows.map((p) => ({ ...p, options: J(p.options, []) })))
  })
  pos.post('/products', owner, async (c) => {
    const x = await body(c)
    if (String(x.name || '').trim().length < 2) fail(400, 'Isi nama produk.')
    if (int(x.price) <= 0) fail(400, 'Isi harga jual.')
    const pid = x.partner_id ? int(x.partner_id) : null
    const options = Array.isArray(x.options) ? x.options.filter((g) => g.name && Array.isArray(g.choices) && g.choices.length)
      .map((g) => ({ name: String(g.name).slice(0, 30), required: g.required ? 1 : 0, multi: g.multi ? 1 : 0,
        choices: g.choices.filter((ch) => ch.name).map((ch) => ({ name: String(ch.name).slice(0, 30), ...(int(ch.price) ? { price: int(ch.price) } : {}) })) })) : []
    const station = pid ? 'tetangga' : ['bar', 'dapur'].includes(x.station) ? x.station : 'bar'
    const cat = String(x.category || 'Lainnya').trim()
    await run(c, 'INSERT OR IGNORE INTO menu_categories(name,sort) VALUES (?,99)', cat)
    const args = [String(x.name).trim(), cat, int(x.price), int(x.cost), pid, int(x.low_stock), String(x.description || '').slice(0, 120),
      station, JSON.stringify(options), String(x.icon || ''), String(x.photo || ''), x.sold_out ? 1 : 0, int(x.sort)]
    if (x.id) {
      await run(c, 'UPDATE products SET name=?,category=?,price=?,cost=?,partner_id=?,low_stock=?,description=?,station=?,options=?,icon=?,photo=?,sold_out=?,sort=?,active=? WHERE id=?',
        ...args, x.active === false ? 0 : 1, int(x.id))
    } else {
      await run(c, 'INSERT INTO products(name,category,price,cost,partner_id,low_stock,description,station,options,icon,photo,sold_out,sort,stock) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        ...args, pid ? null : 0)
    }
    return c.json({ ok: true })
  })
  pos.post('/products/:id/soldout', async (c) => {
    const { sold_out } = await body(c)
    await run(c, 'UPDATE products SET sold_out=? WHERE id=?', sold_out ? 1 : 0, int(c.req.param('id')))
    return c.json({ ok: true })
  })
  pos.post('/categories', owner, async (c) => {
    const { list } = await body(c)
    if (!Array.isArray(list)) fail(400, 'Daftar kategori tidak valid.')
    await db(c).batch(list.map((x, i) => db(c).prepare('INSERT INTO menu_categories(name,sort,active) VALUES (?,?,?) ON CONFLICT(name) DO UPDATE SET sort=excluded.sort,active=excluded.active')
      .bind(String(x.name).trim(), i, x.active === false ? 0 : 1)))
    return c.json({ ok: true })
  })
  pos.post('/purchases', async (c) => {
    const day = await assertOpen(c)
    const { product_id, qty, total, method, supplier } = await body(c)
    const p = await one(c, 'SELECT * FROM products WHERE id=? AND partner_id IS NULL AND active=1', int(product_id))
    if (!p) fail(404, 'Pilih minuman atau bahan milik sendiri.')
    const n = int(qty), tot = int(total)
    if (n <= 0) fail(400, 'Isi jumlah porsi yang masuk.')
    if (tot <= 0) fail(400, 'Isi total harga beli.')
    const m = method === 'bank' ? 'bank' : 'tunai'
    const stock = Math.max(0, p.stock || 0)
    const cost = Math.round((stock * p.cost + tot) / (stock + n))
    const r = await run(c, 'INSERT INTO purchases(product_id,qty,unit_cost,total,method,supplier,business_day,staff_id,at) VALUES (?,?,?,?,?,?,?,?,?)',
      p.id, n, Math.round(tot / n), tot, m, String(supplier || ''), day, c.get('staff').id, now())
    await db(c).batch([
      db(c).prepare('UPDATE products SET stock=COALESCE(stock,0)+?, cost=?, sold_out=0 WHERE id=?').bind(n, cost, p.id),
      stockMove(c, p.id, n, 'beli'),
    ])
    await postJournal(c, { day, ref_type: 'pembelian', ref_id: r.meta.last_row_id, memo: `Beli ${p.name} ${n} porsi${supplier ? ' dari ' + supplier : ''}`,
      lines: [[ACC.PERSEDIAAN, tot, 0], [cashAccount(m), 0, tot]] })
    return c.json({ ok: true, cost })
  })
  pos.get('/purchases', async (c) => c.json(await all(c, `SELECT pu.*, p.name, st.name AS staff_name FROM purchases pu
    JOIN products p ON p.id=pu.product_id LEFT JOIN staff st ON st.id=pu.staff_id ORDER BY pu.id DESC LIMIT 50`)))
  pos.post('/products/:id/stock', async (c) => {
    const day = await assertOpen(c)
    const id = int(c.req.param('id'))
    const { qty, reason } = await body(c)
    const n = int(qty)
    if (!n) fail(400, 'Isi jumlah stok.')
    if (!String(reason || '').trim()) fail(400, 'Isi alasan perubahan stok.')
    const p = await one(c, 'SELECT * FROM products WHERE id=? AND stock IS NOT NULL', id)
    if (!p) fail(409, 'Produk ini tidak memakai stok.')
    await db(c).batch([db(c).prepare('UPDATE products SET stock=stock+? WHERE id=?').bind(n, id), stockMove(c, id, n, String(reason))])
    const value = Math.abs(n) * p.cost
    await postJournal(c, { day, ref_type: 'stok', ref_id: id, memo: `${reason}: ${p.name} ${n > 0 ? '+' : ''}${n}`,
      lines: n < 0 ? [[ACC.SELISIH_STOK, value, 0], [ACC.PERSEDIAAN, 0, value]] : [[ACC.PERSEDIAAN, value, 0], [ACC.SELISIH_STOK, 0, value]] })
    return c.json({ ok: true })
  })

  // ---------- member, deposit, paket jam, loyalty ----------
  pos.get('/members', async (c) => {
    const s = await settings(c)
    const q = String(c.req.query('q') || '').trim()
    const sort = c.req.query('sort') === 'main' ? 'play DESC' : 'm.created_at DESC'
    const like = `%${q}%`
    const rows = await all(c, `SELECT m.id,m.name,m.nickname,m.phone,m.member_code,m.avatar,m.blocked,m.created_at,
        (SELECT COUNT(DISTINCT gs.game_id) FROM game_seats gs WHERE gs.member_id=m.id) AS games,
        (SELECT COALESCE(SUM(COALESCE(gs.left_at,?)-gs.joined_at),0)/60000 FROM game_seats gs WHERE gs.member_id=m.id) AS play,
        (SELECT MAX(gs.joined_at) FROM game_seats gs WHERE gs.member_id=m.id) AS last_play,
        (SELECT code FROM nfc_tags t WHERE t.member_id=m.id) AS tag,
        (SELECT COALESCE(SUM(amount),0) FROM deposit_moves d WHERE d.member_id=m.id) AS balance,
        (SELECT COALESCE(SUM(points),0) FROM loyalty_moves l WHERE l.member_id=m.id) AS points,
        (SELECT COALESCE(SUM(minutes),0) FROM hour_moves h WHERE h.member_id=m.id) AS hours,
        (SELECT COALESCE(SUM(amount),0) FROM payments p WHERE p.member_id=m.id AND p.voided=0 AND p.at>=?) AS spend
      FROM members m WHERE m.name LIKE ? OR m.nickname LIKE ? OR m.phone LIKE ? OR m.member_code=?
      ORDER BY ${sort} LIMIT 300`, now(), now() - s.tier_window_days * DAY, like, like, like, q.toUpperCase())
    return c.json(rows.map((r) => ({ ...r, play: Math.round(r.play), tier: tierFor(r.spend, s) })))
  })
  pos.post('/members', async (c) => {
    const id = await createMember(c, await body(c))
    await audit(c, 'daftar_member_kasir', id)
    return c.json({ id })
  })
  pos.get('/members/lookup', async (c) => {
    let code = String(c.req.query('code') || '').trim()
    const m1 = /\/k\/([^/?#]+)/.exec(code)
    if (m1) code = m1[1]
    const row = await one(c, `SELECT m.id FROM members m LEFT JOIN nfc_tags t ON t.member_id=m.id
      WHERE m.member_code=? OR t.code=? OR m.phone=?`, code.toUpperCase(), code, normalizePhone(code))
    if (!row) fail(404, 'Member tidak ditemukan.')
    return c.json(await memberBrief(c, row.id, await settings(c)))
  })
  pos.get('/members/:id', async (c) => {
    const id = int(c.req.param('id'))
    const s = await settings(c)
    const m = await memberBrief(c, id, s)
    if (!m) fail(404, 'Member tidak ditemukan.')
    const [moves, points, bills, tag, hours, vouchers, packs] = await Promise.all([
      all(c, `SELECT d.*, st.name AS staff_name FROM deposit_moves d LEFT JOIN staff st ON st.id=d.staff_id WHERE d.member_id=? ORDER BY d.id DESC LIMIT 50`, id),
      all(c, 'SELECT * FROM loyalty_moves WHERE member_id=? ORDER BY id DESC LIMIT 50', id),
      all(c, `SELECT b.id,b.total,b.paid_at,b.status,COALESCE(t.name,b.label) AS place FROM bills b
        LEFT JOIN table_sessions ts ON ts.id=b.session_id LEFT JOIN tables_ t ON t.id=ts.table_id
        WHERE b.member_id=? OR b.id IN (SELECT bill_id FROM payments WHERE member_id=?) ORDER BY b.id DESC LIMIT 20`, id, id),
      one(c, 'SELECT code FROM nfc_tags WHERE member_id=?', id),
      all(c, 'SELECT * FROM hour_moves WHERE member_id=? ORDER BY id DESC LIMIT 30', id),
      all(c, 'SELECT * FROM vouchers WHERE member_id=? ORDER BY id DESC LIMIT 30', id),
      all(c, 'SELECT * FROM hour_packs WHERE active=1 ORDER BY minutes'),
    ])
    return c.json({ ...m, moves, point_moves: points, bills, tag: tag?.code || null, hour_moves: hours, all_vouchers: vouchers, packs,
      rules: { min: s.deposit_min_topup, max: s.deposit_max, bonus_from: s.deposit_bonus_from, bonus_pct: s.deposit_bonus_pct } })
  })
  pos.post('/members/:id/topup', async (c) => {
    const day = await assertOpen(c)
    const id = int(c.req.param('id'))
    const s = await settings(c)
    const { amount, method } = await body(c)
    const m = await one(c, 'SELECT * FROM members WHERE id=?', id)
    if (!m || m.blocked) fail(404, 'Member tidak ditemukan atau diblokir.')
    if (!['tunai', 'qris', 'transfer'].includes(method)) fail(400, 'Pilih tunai, QRIS, atau transfer.')
    const n = int(amount)
    if (n < s.deposit_min_topup) fail(400, `Isi deposit minimal ${s.deposit_min_topup.toLocaleString('id-ID')}.`)
    const bonus = n >= s.deposit_bonus_from ? Math.round((n * s.deposit_bonus_pct) / 100) : 0
    const bal = await balanceOf(c, id)
    if (bal + n + bonus > s.deposit_max) fail(409, `Saldo maksimal ${s.deposit_max.toLocaleString('id-ID')}. Saldo ${m.nickname} sekarang ${bal.toLocaleString('id-ID')}.`)
    const fee = method === 'qris' ? mdrFee(n, s) : 0
    const t = now()
    await db(c).batch([
      db(c).prepare(`INSERT INTO deposit_moves(member_id,kind,amount,method,fee,business_day,staff_id,at) VALUES (?,'topup',?,?,?,?,?,?)`).bind(id, n, method, fee, day, c.get('staff').id, t),
      ...(bonus ? [db(c).prepare(`INSERT INTO deposit_moves(member_id,kind,amount,business_day,staff_id,at) VALUES (?,'bonus',?,?,?,?)`).bind(id, bonus, day, c.get('staff').id, t)] : []),
    ])
    await postJournal(c, { day, ref_type: 'topup', ref_id: id, memo: `Isi deposit ${m.nickname}`,
      lines: [[cashAccount(method), n - fee, 0], [ACC.MDR, fee, 0], [ACC.PROMOSI, bonus, 0], [ACC.DEPOSIT, 0, n + bonus]] })
    await audit(c, 'isi_deposit', `${m.nickname} Rp${n} bonus ${bonus} ${method}`)
    return c.json({ amount: n, bonus, balance: bal + n + bonus, nickname: m.nickname, method, at: t })
  })
  // Beli paket jam main: uang diterima di depan, dicatat sebagai kewajiban sampai jamnya dipakai.
  pos.post('/members/:id/hours', async (c) => {
    const day = await assertOpen(c)
    const id = int(c.req.param('id'))
    const { pack_id, method } = await body(c)
    const m = await one(c, 'SELECT * FROM members WHERE id=? AND blocked=0', id)
    if (!m) fail(404, 'Member tidak ditemukan atau diblokir.')
    const p = await one(c, 'SELECT * FROM hour_packs WHERE id=? AND active=1', int(pack_id))
    if (!p) fail(404, 'Pilih paket jam.')
    if (!['tunai', 'qris', 'transfer'].includes(method)) fail(400, 'Pilih cara bayar.')
    const s = await settings(c)
    const fee = method === 'qris' ? mdrFee(p.price, s) : 0
    const t = now()
    await run(c, `INSERT INTO hour_moves(member_id,kind,minutes,value,pack_id,note,business_day,staff_id,at) VALUES (?,'beli',?,?,?,?,?,?,?)`,
      id, p.minutes, p.price, p.id, `Beli ${p.name} (${method})`, day, c.get('staff').id, t)
    if (p.bonus_points) await run(c, `INSERT INTO loyalty_moves(member_id,kind,points,note,staff_id,at) VALUES (?,'belanja',?,?,?,?)`, id, p.bonus_points, `Bonus ${p.name}`, c.get('staff').id, t)
    await postJournal(c, { day, ref_type: 'paket_jam', ref_id: id, memo: `${p.name} untuk ${m.nickname}`,
      lines: [[cashAccount(method), p.price - fee, 0], [ACC.MDR, fee, 0], [ACC.PREPAID, 0, p.price]] })
    await audit(c, 'beli_paket_jam', `${m.nickname} ${p.name} Rp${p.price}`)
    return c.json({ ok: true, ...(await hoursOf(c, id)), name: p.name, price: p.price, minutes: p.minutes, nickname: m.nickname, at: t, method })
  })
  pos.post('/members/:id/refund', owner, async (c) => {
    const day = await assertOpen(c)
    const id = int(c.req.param('id'))
    const { amount, method, reason } = await body(c)
    if (String(reason || '').trim().length < 3) fail(400, 'Isi alasan pengembalian dana.')
    const m = await one(c, 'SELECT * FROM members WHERE id=?', id)
    if (!m) fail(404, 'Member tidak ditemukan.')
    const n = int(amount), bal = await balanceOf(c, id)
    if (n <= 0 || n > bal) fail(400, `Nominal pengembalian 1 sampai ${bal.toLocaleString('id-ID')}.`)
    const mm = method === 'bank' ? 'bank' : 'tunai'
    await run(c, `INSERT INTO deposit_moves(member_id,kind,amount,method,note,business_day,staff_id,at) VALUES (?,'refund',?,?,?,?,?,?)`,
      id, -n, mm, String(reason), day, c.get('staff').id, now())
    await postJournal(c, { day, ref_type: 'refund', ref_id: id, memo: `Pengembalian deposit ${m.nickname}: ${reason}`,
      lines: [[ACC.DEPOSIT, n, 0], [cashAccount(mm), 0, n]] })
    await audit(c, 'refund_deposit', `${m.nickname} Rp${n}: ${reason}`)
    return c.json({ ok: true })
  })
  pos.post('/members/:id/points', owner, async (c) => {
    const id = int(c.req.param('id'))
    const { points, note } = await body(c)
    const n = int(points)
    if (!n) fail(400, 'Isi jumlah poin.')
    if (String(note || '').trim().length < 3) fail(400, 'Isi alasan koreksi.')
    if ((await pointsOf(c, id)) + n < 0) fail(409, 'Poin tidak boleh minus.')
    await run(c, `INSERT INTO loyalty_moves(member_id,kind,points,note,staff_id,at) VALUES (?,'koreksi',?,?,?,?)`, id, n, String(note), c.get('staff').id, now())
    await audit(c, 'koreksi_poin', `${id} ${n}: ${note}`)
    return c.json({ ok: true })
  })
  // Tukar poin dari halaman member (staf): jadi voucher atau menit jam main.
  pos.post('/members/:id/redeem', async (c) => {
    const id = int(c.req.param('id'))
    const { reward_id } = await body(c)
    return c.json(await redeemReward(c, id, int(reward_id), { staff: c.get('staff').id }))
  })
  pos.post('/members/:id/voucher', owner, async (c) => {
    const id = int(c.req.param('id'))
    const { name, kind, value, product_id, minutes, days } = await body(c)
    if (String(name || '').trim().length < 3) fail(400, 'Isi nama voucher.')
    if (/\b(uang|tunai|cash|saldo|deposit)\b/i.test(name)) fail(400, 'Voucher tidak boleh berupa uang atau saldo.')
    const k = ['potongan', 'produk', 'jam'].includes(kind) ? kind : 'potongan'
    if (k === 'jam') {
      const day = await today(c)
      await run(c, `INSERT INTO hour_moves(member_id,kind,minutes,value,note,business_day,staff_id,at) VALUES (?,'voucher',?,0,?,?,?,?)`, id, Math.max(15, int(minutes)), String(name), day, c.get('staff').id, now())
    } else {
      await run(c, `INSERT INTO vouchers(code,member_id,name,kind,value,product_id,source,expires_at,staff_id,created_at) VALUES (?,?,?,?,?,?,'staf',?,?,?)`,
        voucherCode(), id, String(name).trim(), k, k === 'potongan' ? int(value) : 0, k === 'produk' ? int(product_id) : null,
        int(days) > 0 ? now() + int(days) * DAY : null, c.get('staff').id, now())
    }
    await audit(c, 'beri_voucher', `${id}: ${name}`)
    return c.json({ ok: true })
  })

  // ---------- hadiah loyalty ----------
  pos.get('/rewards', async (c) => c.json(await rewardsList(c)))
  pos.post('/rewards', owner, async (c) => {
    const { id, name, points, kind, value, product_id, minutes, active } = await body(c)
    if (String(name || '').trim().length < 3) fail(400, 'Isi nama hadiah.')
    if (int(points) <= 0) fail(400, 'Isi jumlah poin.')
    if (!['potongan', 'produk', 'jam'].includes(kind)) fail(400, 'Pilih jenis hadiah.')
    if (kind === 'potongan' && int(value) <= 0) fail(400, 'Isi nilai potongan.')
    if (kind === 'jam' && int(minutes) < 15) fail(400, 'Isi menit jam main.')
    if (kind === 'produk' && !(await one(c, 'SELECT 1 FROM products WHERE id=? AND active=1', int(product_id)))) fail(400, 'Pilih produk hadiah.')
    if (/\b(uang|tunai|cash|saldo|deposit)\b/i.test(name)) fail(400, 'Hadiah tidak boleh berupa uang atau saldo.')
    const args = [String(name).trim(), int(points), kind, kind === 'potongan' ? int(value) : 0, kind === 'produk' ? int(product_id) : null, kind === 'jam' ? int(minutes) : 0]
    if (id) await run(c, 'UPDATE rewards SET name=?,points=?,kind=?,value=?,product_id=?,minutes=?,active=? WHERE id=?', ...args, active === false ? 0 : 1, int(id))
    else await run(c, 'INSERT INTO rewards(name,points,kind,value,product_id,minutes) VALUES (?,?,?,?,?,?)', ...args)
    return c.json({ ok: true })
  })
  pos.get('/loyalty/summary', owner, async (c) => {
    const s = await settings(c)
    const rows = await all(c, `SELECT m.id,
        (SELECT COALESCE(SUM(amount),0) FROM payments p WHERE p.member_id=m.id AND p.voided=0 AND p.at>=?) AS spend
      FROM members m WHERE m.blocked=0`, now() - s.tier_window_days * DAY)
    const tiers = { member: 0, silver: 0, gold: 0 }
    for (const r of rows) tiers[tierFor(r.spend, s).key]++
    const pts = await one(c, `SELECT COALESCE(SUM(points),0) AS outstanding,
        COALESCE(SUM(CASE WHEN points>0 AND kind!='batal' THEN points END),0) AS earned,
        COALESCE(SUM(CASE WHEN kind='tukar' THEN -points END),0) AS redeemed FROM loyalty_moves`)
    const bySource = await all(c, `SELECT kind, SUM(points) AS points FROM loyalty_moves WHERE points>0 AND kind IN ('belanja','datang','jam','game') GROUP BY kind`)
    const top = await all(c, `SELECT name, COUNT(*) AS n FROM vouchers WHERE source='tukar' AND status!='batal' GROUP BY name ORDER BY n DESC`)
    const vouchers = await one(c, `SELECT COUNT(*) AS n, COALESCE(SUM(value),0) AS value FROM vouchers WHERE status='aktif'`)
    const hours = await one(c, `SELECT COALESCE(SUM(minutes),0) AS minutes, COALESCE(SUM(value),0) AS value FROM hour_moves`)
    return c.json({ tiers, points: pts, by_source: bySource, top_rewards: top, vouchers, hours })
  })

  // ---------- reservasi ----------
  pos.get('/reservations', async (c) => {
    const day = c.req.query('day') || new Date(now() + 7 * 3600e3).toISOString().slice(0, 10)
    const days = Math.min(14, Math.max(1, int(c.req.query('days'), 1)))
    const [from] = dayRange(day)
    return c.json(await all(c, `SELECT r.*, t.name AS table_name, m.nickname FROM reservations r
      LEFT JOIN tables_ t ON t.id=r.table_id LEFT JOIN members m ON m.id=r.member_id
      WHERE r.start_at>=? AND r.start_at<? ORDER BY r.start_at`, from, from + days * DAY))
  })
  pos.post('/reservations', async (c) => {
    const { id, table_id, member_id, name, phone, date, time, duration_min, pax, note } = await body(c)
    if (String(name || '').trim().length < 2) fail(400, 'Isi nama pemesan.')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || !/^\d{2}:\d{2}$/.test(time || '')) fail(400, 'Isi tanggal dan jam.')
    const start = Date.parse(`${date}T${time}:00+07:00`)
    const dur = Math.max(30, int(duration_min, 120))
    const tid = table_id ? int(table_id) : null
    if (tid) {
      const clash = await one(c, `SELECT name FROM reservations WHERE table_id=? AND status='aktif' AND id!=?
        AND start_at < ? AND start_at + duration_min*60000 > ?`, tid, int(id), start + dur * 60000, start)
      if (clash) fail(409, `Meja itu sudah dipesan ${clash.name} di jam yang bertabrakan.`)
    }
    const args = [tid, member_id ? int(member_id) : null, String(name).trim(), phone ? normalizePhone(phone) : '', start, dur, Math.max(1, int(pax, 4)), String(note || '')]
    if (id) await run(c, 'UPDATE reservations SET table_id=?,member_id=?,name=?,phone=?,start_at=?,duration_min=?,pax=?,note=? WHERE id=?', ...args, int(id))
    else await run(c, 'INSERT INTO reservations(table_id,member_id,name,phone,start_at,duration_min,pax,note,staff_id,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)', ...args, c.get('staff').id, now())
    return c.json({ ok: true })
  })
  pos.post('/reservations/:id/status', async (c) => {
    const { status } = await body(c)
    if (!['aktif', 'datang', 'batal', 'tidak_datang'].includes(status)) fail(400, 'Status tidak dikenal.')
    await run(c, 'UPDATE reservations SET status=? WHERE id=?', status, int(c.req.param('id')))
    return c.json({ ok: true })
  })
  // DP reservasi: uang muka dicatat sebagai kewajiban sampai dipakai bayar, hangus, atau dikembalikan.
  pos.post('/reservations/:id/dp', async (c) => {
    const day = await assertOpen(c)
    const id = int(c.req.param('id'))
    const { amount, method, action } = await body(c)
    const r = await one(c, 'SELECT * FROM reservations WHERE id=?', id)
    if (!r) fail(404, 'Reservasi tidak ditemukan.')
    if (!action) {
      if (r.dp_status !== 'tidak') fail(409, 'DP reservasi ini sudah dicatat.')
      const n = int(amount)
      if (n <= 0) fail(400, 'Isi nominal DP.')
      const m = ['tunai', 'qris', 'transfer'].includes(method) ? method : 'tunai'
      await run(c, `UPDATE reservations SET dp_amount=?,dp_method=?,dp_status='dibayar',dp_day=? WHERE id=?`, n, m, day, id)
      await postJournal(c, { day, ref_type: 'dp', ref_id: id, memo: `DP reservasi ${r.name}`, lines: [[cashAccount(m), n, 0], [ACC.DP, 0, n]] })
      await audit(c, 'dp_reservasi', `${r.name} Rp${n} ${m}`)
    } else {
      if (r.dp_status !== 'dibayar') fail(409, 'Tidak ada DP yang bisa diproses.')
      if (action === 'hangus') {
        await run(c, `UPDATE reservations SET dp_status='hangus',status=CASE WHEN status='aktif' THEN 'tidak_datang' ELSE status END WHERE id=?`, id)
        await postJournal(c, { day, ref_type: 'dp_hangus', ref_id: id, memo: `DP hangus ${r.name}`, lines: [[ACC.DP, r.dp_amount, 0], [ACC.LAIN, 0, r.dp_amount]] })
      } else if (action === 'kembalikan') {
        const m = method === 'bank' ? 'bank' : 'tunai'
        await run(c, `UPDATE reservations SET dp_status='dikembalikan' WHERE id=?`, id)
        await postJournal(c, { day, ref_type: 'dp_kembali', ref_id: id, memo: `DP dikembalikan ${r.name}`, lines: [[ACC.DP, r.dp_amount, 0], [cashAccount(m), 0, r.dp_amount]] })
      } else fail(400, 'Tindakan tidak dikenal.')
      await audit(c, `dp_${action}`, `${r.name} Rp${r.dp_amount}`)
    }
    return c.json({ ok: true })
  })

  // ---------- pengaturan ----------
  pos.get('/settings', async (c) => c.json(await settings(c)))
  pos.post('/settings', owner, async (c) => {
    const input = await body(c)
    for (const k of ['prize_1', 'prize_2', 'prize_3']) {
      if (prizeIsMoney(input[k])) fail(400, 'Hadiah tidak boleh berupa uang, voucher, saldo, atau nilai rupiah.')
    }
    const stmts = []
    for (const k of [...NUMERIC, ...TEXT_SETTINGS]) {
      if (input[k] === undefined) continue
      if (NUMERIC.includes(k) && (input[k] === '' || !Number.isFinite(+input[k]))) fail(400, `Nilai ${k} harus angka.`)
      stmts.push(db(c).prepare('INSERT INTO settings(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').bind(k, String(input[k])))
    }
    if (stmts.length) await db(c).batch(stmts)
    await audit(c, 'ubah_pengaturan', Object.keys(input).filter((k) => !['qris_image', 'venue_logo'].includes(k)).join(','))
    return c.json(await settings(c))
  })
  pos.get('/audit', owner, async (c) => c.json(await all(c, `SELECT a.*, st.name AS staff_name FROM audit_log a
    LEFT JOIN staff st ON st.id=a.staff_id ORDER BY a.id DESC LIMIT 200`)))
}

const VCHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const voucherCode = () => 'V' + Array.from(crypto.getRandomValues(new Uint8Array(7)), (b) => VCHARS[b % VCHARS.length]).join('')

// Tukar poin jadi voucher (potongan/produk) atau menit jam main. Dipakai staf dan member sendiri dari HP.
export async function redeemReward(c, memberId, rewardId, by = {}) {
  const r = await one(c, 'SELECT * FROM rewards WHERE id=? AND active=1', rewardId)
  if (!r) fail(404, 'Hadiah tidak ditemukan.')
  const pts = await pointsOf(c, memberId)
  if (pts < r.points) fail(409, `Poin belum cukup: punya ${pts}, butuh ${r.points}.`)
  const t = now()
  let code = null
  if (r.kind === 'jam') {
    const s = await settings(c)
    await run(c, `INSERT INTO hour_moves(member_id,kind,minutes,value,note,business_day,staff_id,at) VALUES (?,'voucher',?,0,?,?,?,?)`,
      memberId, r.minutes, `Tukar poin: ${r.name}`, businessDay(t, s.day_cutoff), by.staff || null, t)
  } else {
    code = voucherCode()
    await run(c, `INSERT INTO vouchers(code,member_id,name,kind,value,product_id,source,points,expires_at,staff_id,created_at) VALUES (?,?,?,?,?,?,'tukar',?,?,?,?)`,
      code, memberId, r.name, r.kind, r.value, r.product_id, r.points, t + 30 * DAY, by.staff || null, t)
  }
  await run(c, `INSERT INTO loyalty_moves(member_id,kind,points,note,staff_id,at) VALUES (?,'tukar',?,?,?,?)`, memberId, -r.points, `Tukar: ${r.name}`, by.staff || null, t)
  return { ok: true, code, kind: r.kind, name: r.name, minutes: r.minutes }
}
