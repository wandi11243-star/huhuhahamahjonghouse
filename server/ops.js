// Operasional: shift kasir, absen, panggilan meja, pesan dari HP tamu, antrian, harga, paket jam, beranda, perlu dicek.
import { businessRange, businessDay, addDays, DAY, normalizePhone } from './lib.js'
import { fail, db, all, one, run, body, now, int, settings, audit, owner, member, today } from './core.js'
import { accountBalance, ACC, salesReport } from './finance.js'
import { charge } from './pricing.js'
import { addItem, recalc, redeemReward } from './pos.js'
import { boards } from './game.js'

const J = (v, d) => { try { return JSON.parse(v) } catch { return d } }

async function cashDuring(c, from, to) {
  return (await one(c, `SELECT COALESCE(SUM(l.debit-l.credit),0) AS v FROM journal_lines l JOIN journals j ON j.id=l.journal_id
    WHERE l.account=? AND j.at>=? AND j.at<?`, ACC.KAS, from, to)).v
}

export function registerOps(app, pos) {
  // ---------- shift kasir ----------
  pos.get('/shifts/me', async (c) => {
    const sh = await one(c, 'SELECT * FROM shifts WHERE staff_id=? AND closed_at IS NULL', c.get('staff').id)
    if (!sh) return c.json({ open: false })
    const moves = await cashDuring(c, sh.opened_at, now() + 1)
    const pays = await all(c, 'SELECT method, COUNT(*) AS n, SUM(amount) AS amount FROM payments WHERE shift_id=? AND voided=0 GROUP BY method', sh.id)
    return c.json({ open: true, shift: sh, expected: sh.opening_cash + moves, cash_moves: moves, payments: pays })
  })
  pos.post('/shifts/open', async (c) => {
    const { opening_cash } = await body(c)
    if (await one(c, 'SELECT 1 FROM shifts WHERE staff_id=? AND closed_at IS NULL', c.get('staff').id)) fail(409, 'Shift kamu masih terbuka.')
    const n = Math.max(0, int(opening_cash))
    await run(c, 'INSERT INTO shifts(staff_id,opened_at,opening_cash) VALUES (?,?,?)', c.get('staff').id, now(), n)
    await audit(c, 'buka_shift', `modal laci Rp${n}`)
    return c.json({ ok: true })
  })
  pos.post('/shifts/close', async (c) => {
    const { counted, note } = await body(c)
    const sh = await one(c, 'SELECT * FROM shifts WHERE staff_id=? AND closed_at IS NULL', c.get('staff').id)
    if (!sh) fail(409, 'Tidak ada shift yang terbuka.')
    const t = now()
    const expected = sh.opening_cash + (await cashDuring(c, sh.opened_at, t + 1))
    const n = int(counted)
    if (n !== expected && String(note || '').trim().length < 3) fail(400, 'Ada selisih. Isi catatan dulu.')
    await run(c, 'UPDATE shifts SET closed_at=?,expected_cash=?,counted_cash=?,closed_by=?,note=? WHERE id=?', t, expected, n, c.get('staff').id, String(note || ''), sh.id)
    await audit(c, 'tutup_shift', `seharusnya Rp${expected}, dihitung Rp${n}`)
    return c.json({ ok: true, expected, counted: n, diff: n - expected })
  })
  pos.get('/shifts', owner, async (c) => c.json(await all(c, `SELECT sh.*, st.name AS staff_name FROM shifts sh JOIN staff st ON st.id=sh.staff_id ORDER BY sh.id DESC LIMIT 60`)))

  // ---------- absen staf ----------
  pos.get('/attendance', async (c) => {
    const s = await settings(c)
    const day = c.req.query('day') || businessDay(now(), s.day_cutoff)
    const rows = await all(c, `SELECT a.*, st.name, st.role FROM attendance a JOIN staff st ON st.id=a.staff_id WHERE a.business_day=? ORDER BY a.clock_in`, day)
    const mine = await one(c, 'SELECT * FROM attendance WHERE staff_id=? AND clock_out IS NULL ORDER BY id DESC', c.get('staff').id)
    return c.json({ day, rows, mine })
  })
  pos.post('/attendance/clock', async (c) => {
    const s = await settings(c)
    const mine = await one(c, 'SELECT * FROM attendance WHERE staff_id=? AND clock_out IS NULL ORDER BY id DESC', c.get('staff').id)
    if (mine) await run(c, 'UPDATE attendance SET clock_out=? WHERE id=?', now(), mine.id)
    else await run(c, 'INSERT INTO attendance(staff_id,business_day,clock_in) VALUES (?,?,?)', c.get('staff').id, businessDay(now(), s.day_cutoff), now())
    return c.json({ ok: true, in: !mine })
  })
  pos.get('/attendance/summary', owner, async (c) => {
    const from = c.req.query('from'), to = c.req.query('to')
    return c.json(await all(c, `SELECT st.name, COUNT(DISTINCT a.business_day) AS days, COALESCE(SUM(COALESCE(a.clock_out,?)-a.clock_in),0)/60000 AS minutes
      FROM attendance a JOIN staff st ON st.id=a.staff_id WHERE a.business_day>=? AND a.business_day<=? GROUP BY st.id ORDER BY st.name`, now(), from, to))
  })

  // ---------- panggilan dan pesanan dari HP tamu ----------
  const tableByCode = async (c, code) => {
    const t = await one(c, 'SELECT * FROM tables_ WHERE code=? AND active=1', String(code || ''))
    if (!t) fail(404, 'Kode meja tidak dikenal. Scan ulang QR di meja.')
    return t
  }
  const runningBill = async (c, tableId) => one(c, `SELECT b.*, ts.started_at, ts.mode, ts.planned_min, ts.pricing FROM table_sessions ts
    JOIN bills b ON b.session_id=ts.id WHERE ts.table_id=? AND ts.ended_at IS NULL`, tableId)
  app.post('/play/call', async (c) => {
    const { code, kind, note } = await body(c)
    const t = await tableByCode(c, code)
    if (!['staf', 'tagihan'].includes(kind)) fail(400, 'Pilih jenis panggilan.')
    if (!(await runningBill(c, t.id))) fail(409, 'Meja ini belum dibuka.')
    if (await one(c, 'SELECT 1 FROM table_calls WHERE table_id=? AND kind=? AND done_at IS NULL', t.id, kind)) return c.json({ ok: true, already: true })
    await run(c, 'INSERT INTO table_calls(table_id,kind,note,at) VALUES (?,?,?,?)', t.id, kind, String(note || '').slice(0, 80), now())
    return c.json({ ok: true })
  })
  pos.post('/calls/:id/done', async (c) => {
    await run(c, 'UPDATE table_calls SET done_at=?,done_by=? WHERE id=?', now(), c.get('staff').id, int(c.req.param('id')))
    return c.json({ ok: true })
  })
  app.get('/play/menu', async (c) => {
    const [products, cats, s] = await Promise.all([
      all(c, `SELECT p.id,p.name,p.category,p.price,p.description,p.icon,p.photo,p.options,p.sold_out,p.partner_id,p.station,p.sort,pa.name AS partner_name
        FROM products p LEFT JOIN partners pa ON pa.id=p.partner_id WHERE p.active=1 AND (pa.active IS NULL OR pa.active=1)`),
      all(c, 'SELECT name FROM menu_categories WHERE active=1 ORDER BY sort'),
      settings(c),
    ])
    const order = Object.fromEntries(cats.map((x, i) => [x.name, i]))
    products.sort((a, b) => (order[a.category] ?? 99) - (order[b.category] ?? 99) || a.sort - b.sort)
    return c.json({ categories: cats.map((x) => x.name).filter((n) => products.some((p) => p.category === n)), products: products.map((p) => ({ ...p, options: J(p.options, []) })), guest_order: !!s.guest_order })
  })
  app.post('/play/order', async (c) => {
    const s = await settings(c)
    if (!s.guest_order) fail(403, 'Pesan dari HP sedang dimatikan. Panggil staf untuk memesan.')
    const { code, items, name } = await body(c)
    const t = await tableByCode(c, code)
    const b = await runningBill(c, t.id)
    if (!b) fail(409, 'Meja ini belum dibuka. Minta kasir membuka meja dulu.')
    if (!Array.isArray(items) || !items.length) fail(400, 'Pilih menu dulu.')
    if (items.length > 20) fail(400, 'Maksimal 20 jenis menu sekali pesan.')
    const waiting = (await one(c, `SELECT COUNT(*) AS n FROM bill_items WHERE bill_id=? AND status='menunggu'`, b.id)).n
    if (waiting > 30) fail(429, 'Masih banyak pesanan menunggu konfirmasi staf.')
    for (const it of items) {
      await addItem(c, b.id, int(it.product_id), Math.max(1, Math.min(10, int(it.qty, 1))), { note: [name, it.note].filter(Boolean).join(': '), options: it.options, source: 'tamu' })
    }
    return c.json({ ok: true })
  })
  app.get('/play/bill/:code', async (c) => {
    const t = await tableByCode(c, c.req.param('code'))
    const b = await runningBill(c, t.id)
    if (!b) return c.json({ running: false })
    const items = await all(c, `SELECT name,qty,price,options,status,source FROM bill_items WHERE bill_id=? AND voided=0 AND status!='ditolak' ORDER BY id`, b.id)
    const ch = charge(b, now())
    const fnb = items.filter((i) => i.status !== 'menunggu').reduce((a, i) => a + i.price * i.qty, 0)
    const adj = (await one(c, 'SELECT COALESCE(SUM(amount),0) AS v FROM bill_adjustments WHERE bill_id=?', b.id)).v
    return c.json({ running: true, started_at: b.started_at, mode: b.mode, table: ch, items, fnb, discount: adj, estimate: Math.max(0, ch.amount + fnb - adj), at: now() })
  })

  // ---------- antrian tamu datang langsung ----------
  pos.get('/queue', async (c) => {
    const day = await today(c)
    const rows = await all(c, `SELECT q.*, ty.name AS type_name, t.name AS table_name FROM queue_entries q LEFT JOIN table_types ty ON ty.id=q.type_id
      LEFT JOIN tables_ t ON t.id=q.table_id WHERE q.business_day=? ORDER BY q.created_at`, day)
    const running = await all(c, `SELECT ts.*, t.type_id FROM table_sessions ts JOIN tables_ t ON t.id=ts.table_id WHERE ts.ended_at IS NULL`)
    const free = (await one(c, `SELECT COUNT(*) AS n FROM tables_ t WHERE active=1 AND NOT EXISTS (SELECT 1 FROM table_sessions ts WHERE ts.table_id=t.id AND ts.ended_at IS NULL)`)).n
    // Perkiraan: meja jam tetap dan paket punya jam selesai; meja terbuka diasumsikan 3 jam.
    const ends = running.map((r) => (r.mode === 'terbuka' ? r.started_at + 180 * 60000 : r.started_at + r.planned_min * 60000)).sort((a, b) => a - b)
    return c.json({ rows, free, next_free: free ? now() : ends[0] || null, ends: ends.slice(0, 6) })
  })
  pos.post('/queue', async (c) => {
    const { name, phone, pax, type_id, note } = await body(c)
    if (String(name || '').trim().length < 2) fail(400, 'Isi nama tamu.')
    await run(c, 'INSERT INTO queue_entries(name,phone,pax,type_id,note,business_day,created_at) VALUES (?,?,?,?,?,?,?)',
      String(name).trim(), phone ? normalizePhone(phone) : '', Math.max(1, int(pax, 4)), type_id ? int(type_id) : null, String(note || ''), await today(c), now())
    return c.json({ ok: true })
  })
  pos.post('/queue/:id/status', async (c) => {
    const { status, table_id } = await body(c)
    if (!['menunggu', 'dipanggil', 'duduk', 'batal'].includes(status)) fail(400, 'Status tidak dikenal.')
    const col = status === 'dipanggil' ? ',called_at=?' : status === 'duduk' || status === 'batal' ? ',done_at=?' : ''
    await run(c, `UPDATE queue_entries SET status=?,table_id=COALESCE(?,table_id)${col} WHERE id=?`, status, table_id ? int(table_id) : null, ...(col ? [now()] : []), int(c.req.param('id')))
    return c.json({ ok: true })
  })
  app.get('/public/queue', async (c) => {
    const s = await settings(c)
    if (!s.queue_public) fail(404, 'Layar antrian tidak aktif.')
    const rows = await all(c, `SELECT id, name, pax, status FROM queue_entries WHERE business_day=? AND status IN ('menunggu','dipanggil') ORDER BY created_at`, businessDay(now(), s.day_cutoff))
    return c.json({ venue: s.venue_name, rows: rows.map((r, i) => ({ no: i + 1, name: r.name.split(' ')[0], pax: r.pax, status: r.status })) })
  })

  // ---------- harga: jenis meja, paket, happy hour, hari libur, diskon ----------
  pos.get('/pricing', async (c) => {
    const s = await settings(c)
    const [types, packages, happy, holidays, discounts, packs] = await Promise.all([
      all(c, 'SELECT * FROM table_types ORDER BY sort, id'), all(c, 'SELECT * FROM packages ORDER BY id'),
      all(c, 'SELECT * FROM happy_hours ORDER BY id'), all(c, 'SELECT * FROM holidays ORDER BY day'),
      all(c, 'SELECT * FROM discount_presets ORDER BY id'), all(c, 'SELECT * FROM hour_packs ORDER BY minutes'),
    ])
    return c.json({
      types, packages: packages.map((p) => ({ ...p, type_ids: J(p.type_ids, []) })),
      happy: happy.map((h) => ({ ...h, days: J(h.days, []), rates: J(h.rates, {}) })), holidays, discounts, packs,
      billing: { bill_block: s.bill_block, min_rent_min: s.min_rent_min, grace_min: s.grace_min, alarm_min: s.alarm_min, max_discount_pct: s.max_discount_pct, kasir_discount_pct: s.kasir_discount_pct },
    })
  })
  pos.post('/pricing', owner, async (c) => {
    const x = await body(c)
    const stmts = []
    if (Array.isArray(x.types)) {
      for (const [i, t] of x.types.entries()) {
        if (String(t.name || '').trim().length < 2) fail(400, 'Isi nama jenis meja.')
        if (int(t.rate_weekday) <= 0) fail(400, `Isi tarif ${t.name}.`)
        const args = [String(t.name).trim(), t.color || 'felt', int(t.rate_weekday), int(t.rate_weekend) || int(t.rate_weekday), int(t.rate_holiday) || int(t.rate_weekend) || int(t.rate_weekday), i, t.active === false ? 0 : 1]
        stmts.push(t.id ? db(c).prepare('UPDATE table_types SET name=?,color=?,rate_weekday=?,rate_weekend=?,rate_holiday=?,sort=?,active=? WHERE id=?').bind(...args, int(t.id))
          : db(c).prepare('INSERT INTO table_types(name,color,rate_weekday,rate_weekend,rate_holiday,sort,active) VALUES (?,?,?,?,?,?,?)').bind(...args))
      }
    }
    if (Array.isArray(x.packages)) {
      for (const p of x.packages) {
        if (String(p.name || '').trim().length < 2 || int(p.minutes) < 30) fail(400, 'Isi nama dan durasi paket.')
        const args = [String(p.name).trim(), int(p.minutes), int(p.price_weekday), int(p.price_weekend) || int(p.price_weekday), int(p.price_holiday) || int(p.price_weekend) || int(p.price_weekday), JSON.stringify((p.type_ids || []).map(Number)), p.active === false ? 0 : 1]
        stmts.push(p.id ? db(c).prepare('UPDATE packages SET name=?,minutes=?,price_weekday=?,price_weekend=?,price_holiday=?,type_ids=?,active=? WHERE id=?').bind(...args, int(p.id))
          : db(c).prepare('INSERT INTO packages(name,minutes,price_weekday,price_weekend,price_holiday,type_ids,active) VALUES (?,?,?,?,?,?,?)').bind(...args))
      }
    }
    if (Array.isArray(x.happy)) {
      for (const h of x.happy) {
        if (String(h.name || '').trim().length < 2) fail(400, 'Isi nama happy hour.')
        if (int(h.end_min) <= int(h.start_min)) fail(400, 'Jam selesai happy hour harus setelah jam mulai.')
        const rates = Object.fromEntries(Object.entries(h.rates || {}).filter(([, v]) => int(v) > 0).map(([k, v]) => [k, int(v)]))
        const args = [String(h.name).trim(), JSON.stringify((h.days || []).map(Number)), int(h.start_min), int(h.end_min), JSON.stringify(rates), h.active === false ? 0 : 1]
        stmts.push(h.id ? db(c).prepare('UPDATE happy_hours SET name=?,days=?,start_min=?,end_min=?,rates=?,active=? WHERE id=?').bind(...args, int(h.id))
          : db(c).prepare('INSERT INTO happy_hours(name,days,start_min,end_min,rates,active) VALUES (?,?,?,?,?,?)').bind(...args))
      }
    }
    if (Array.isArray(x.holidays)) {
      stmts.push(db(c).prepare('DELETE FROM holidays'))
      for (const h of x.holidays) if (/^\d{4}-\d{2}-\d{2}$/.test(h.day || '')) stmts.push(db(c).prepare('INSERT OR REPLACE INTO holidays(day,name) VALUES (?,?)').bind(h.day, String(h.name || '')))
    }
    if (Array.isArray(x.discounts)) {
      for (const d of x.discounts) {
        const args = [String(d.name || 'Diskon').trim(), Math.max(0, Math.min(100, +d.pct || 0)), d.stackable ? 1 : 0, d.active === false ? 0 : 1]
        stmts.push(d.id ? db(c).prepare('UPDATE discount_presets SET name=?,pct=?,stackable=?,active=? WHERE id=?').bind(...args, int(d.id))
          : db(c).prepare('INSERT INTO discount_presets(name,pct,stackable,active) VALUES (?,?,?,?)').bind(...args))
      }
    }
    if (Array.isArray(x.packs)) {
      for (const p of x.packs) {
        if (String(p.name || '').trim().length < 2 || int(p.minutes) < 60 || int(p.price) <= 0) fail(400, 'Isi nama, jam, dan harga paket jam member.')
        const args = [String(p.name).trim(), int(p.minutes), int(p.price), Math.max(0, int(p.bonus_points)), p.active === false ? 0 : 1]
        stmts.push(p.id ? db(c).prepare('UPDATE hour_packs SET name=?,minutes=?,price=?,bonus_points=?,active=? WHERE id=?').bind(...args, int(p.id))
          : db(c).prepare('INSERT INTO hour_packs(name,minutes,price,bonus_points,active) VALUES (?,?,?,?,?)').bind(...args))
      }
    }
    if (x.billing) {
      for (const k of ['bill_block', 'min_rent_min', 'grace_min', 'alarm_min', 'max_discount_pct', 'kasir_discount_pct']) {
        if (x.billing[k] === undefined) continue
        stmts.push(db(c).prepare('INSERT INTO settings(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').bind(k, String(int(x.billing[k]))))
      }
    }
    if (stmts.length) await db(c).batch(stmts)
    await audit(c, 'ubah_harga', Object.keys(x).join(','))
    return c.json({ ok: true })
  })

  // ---------- member menukar poin sendiri dari HP ----------
  app.post('/member/redeem', member, async (c) => {
    const { reward_id } = await body(c)
    return c.json(await redeemReward(c, c.get('member').id, int(reward_id)))
  })

  // ---------- beranda pemilik ----------
  pos.get('/dashboard', async (c) => {
    const s = await settings(c)
    const t = now()
    const d0 = businessDay(t, s.day_cutoff)
    const period = c.req.query('period') || 'hari'
    const ranges = { hari: [d0, d0], kemarin: [addDays(d0, -1), addDays(d0, -1)], '7': [addDays(d0, -6), d0], bulan: [d0.slice(0, 7) + '-01', d0] }
    const [from, to] = ranges[period] || ranges.hari
    const isOwner = c.get('staff').role === 'owner'
    const sales = isOwner || (from === d0 && to === d0) ? await salesReport(c, from, to) : null
    const weekAgo = period === 'hari' ? (await salesReport(c, addDays(d0, -7), addDays(d0, -7), false)).totals : null
    const [rs] = businessRange(from, s.day_cutoff)
    const [, re] = businessRange(to, s.day_cutoff)
    const running = await all(c, `SELECT ts.*, t.name FROM table_sessions ts JOIN tables_ t ON t.id=ts.table_id WHERE ts.ended_at IS NULL`)
    const tables = (await one(c, 'SELECT COUNT(*) AS n FROM tables_ WHERE active=1')).n
    const soon = running.filter((r) => r.mode !== 'terbuka' && charge(r, t).remaining_min <= s.alarm_min).length
    const resvLeft = (await one(c, `SELECT COUNT(*) AS n FROM reservations WHERE status='aktif' AND start_at>=? AND start_at<?`, t - 3600e3, businessRange(d0, s.day_cutoff)[1])).n
    const late = (await one(c, `SELECT COUNT(*) AS n FROM bill_items i JOIN bills b ON b.id=i.bill_id WHERE i.status IN ('baru','proses','siap') AND i.voided=0 AND b.status='open' AND i.added_at<?`, t - s.kitchen_late_min * 60000)).n
    const pendingOrders = (await one(c, `SELECT COUNT(*) AS n FROM bill_items WHERE status='menunggu' AND voided=0`)).n
    const vouchers = (await one(c, `SELECT COUNT(*) AS n FROM vouchers WHERE status='aktif'`)).n
    const nextEvent = await one(c, `SELECT e.id,e.name,e.starts_at,e.kind,(SELECT COUNT(*) FROM event_players p WHERE p.event_id=e.id AND p.status!='batal') AS players FROM events e
      WHERE e.status IN ('daftar','main') ORDER BY e.starts_at LIMIT 1`)
    const games = await one(c, `SELECT COUNT(*) AS games, (SELECT COUNT(DISTINCT gs.member_id) FROM game_seats gs JOIN games g2 ON g2.id=gs.game_id WHERE g2.started_at>=? AND g2.started_at<?) AS players
      FROM games WHERE status='selesai' AND ended_at>=? AND ended_at<?`, rs, re, rs, re)
    const board = await boards(c)
    const staffToday = await all(c, `SELECT st.name, a.clock_in, a.clock_out FROM attendance a JOIN staff st ON st.id=a.staff_id WHERE a.business_day=? ORDER BY a.clock_in`, d0)
    const pending = (await one(c, `SELECT COUNT(*) AS n FROM hands WHERE status='tunda'`)).n
    const lowStock = (await one(c, `SELECT COUNT(*) AS n FROM products WHERE active=1 AND stock IS NOT NULL AND stock<=low_stock`)).n
    const occupancy = sales?.heat?.length ? Math.round(sales.heat.reduce((a, d) => a + d.hours.slice(10, 24).reduce((x, y) => x + y, 0), 0) / (sales.heat.length * 14)) : 0
    const busiest = sales?.heat ? Array.from({ length: 24 }, (_, h) => ({ hour: (h + s.day_cutoff) % 24, v: Math.round(sales.heat.reduce((a, d) => a + d.hours[h], 0) / sales.heat.length) }))
      .sort((a, b) => b.v - a.v).slice(0, 3).filter((x) => x.v > 0) : []
    // Siap buka: langkah wajib sebelum malam pertama, dan yang bisa menyusul.
    const checks = [
      { key: 'tarif', label: 'Tarif meja diisi', done: !!(await one(c, 'SELECT 1 FROM table_types WHERE rate_weekday>0')), to: '/pos/harga', must: true },
      { key: 'kasir', label: 'Akun kasir dibuat', done: !!(await one(c, `SELECT 1 FROM staff WHERE role!='owner' AND active=1`)), to: '/pos/staf', must: true },
      { key: 'stok', label: 'Stok minuman dicatat', done: !!(await one(c, 'SELECT 1 FROM products WHERE stock>0')), to: '/pos/menu', must: true },
      { key: 'qris', label: 'Gambar QRIS dipasang', done: !!s.qris_image, to: '/pos/pengaturan', must: true },
      { key: 'modal', label: 'Modal awal dicatat di pembukuan', done: !!(await one(c, `SELECT 1 FROM journals WHERE ref_type='modal'`)), to: '/pos/pembukuan', must: true },
      { key: 'venue', label: 'Alamat dan WhatsApp venue', done: !!(s.venue_address && s.venue_whatsapp), to: '/pos/tampilan' },
      { key: 'hadiah', label: 'Hadiah tukar poin', done: !!(await one(c, 'SELECT 1 FROM rewards WHERE active=1')), to: '/pos/loyalty' },
      { key: 'paket', label: 'Paket jam member', done: !!(await one(c, 'SELECT 1 FROM hour_packs WHERE active=1')), to: '/pos/harga' },
      { key: 'acara', label: 'Acara pertama', done: !!(await one(c, 'SELECT 1 FROM events')), to: '/pos/acara' },
      { key: 'member', label: 'Member pertama', done: !!(await one(c, 'SELECT 1 FROM members')), to: '/pos/member' },
      { key: 'nfc', label: 'Gantungan NFC pertama', done: !!(await one(c, 'SELECT 1 FROM nfc_tags')), to: '/pos/member' },
    ]
    return c.json({
      period, from, to, sales, week_ago: weekAgo,
      now: { running: running.length, tables, soon, reservations: resvLeft, late, pending_orders: pendingOrders, queue: (await one(c, `SELECT COUNT(*) AS n FROM queue_entries WHERE business_day=? AND status IN ('menunggu','dipanggil')`, d0)).n },
      occupancy, busiest, vouchers, next_event: nextEvent, games, board: board.malam.slice(0, 3), staff: staffToday,
      alerts: { pending_hands: pending, low_stock: lowStock }, checklist: checks,
    })
  })

  // Angka kecil di menu samping. Ringan supaya bisa dipanggil tiap beberapa detik.
  pos.get('/badges', async (c) => {
    const s = await settings(c)
    const t = now()
    const [calls, pending, late, hands, queue, shift] = await Promise.all([
      one(c, 'SELECT COUNT(*) AS n FROM table_calls WHERE done_at IS NULL'),
      one(c, `SELECT COUNT(*) AS n FROM bill_items i JOIN bills b ON b.id=i.bill_id WHERE i.status='menunggu' AND i.voided=0 AND b.status='open'`),
      one(c, `SELECT COUNT(*) AS n FROM bill_items i JOIN bills b ON b.id=i.bill_id WHERE i.status IN ('baru','proses') AND i.voided=0 AND b.status='open' AND i.added_at<?`, t - s.kitchen_late_min * 60000),
      one(c, `SELECT COUNT(*) AS n FROM hands WHERE status='tunda'`),
      one(c, `SELECT COUNT(*) AS n FROM queue_entries WHERE business_day=? AND status IN ('menunggu','dipanggil')`, businessDay(t, s.day_cutoff)),
      one(c, 'SELECT id, opened_at FROM shifts WHERE staff_id=? AND closed_at IS NULL', c.get('staff').id),
    ])
    const running = await all(c, `SELECT ts.* FROM table_sessions ts WHERE ts.ended_at IS NULL AND ts.mode!='terbuka'`)
    const alarm = running.filter((r) => charge(r, t).remaining_min <= s.alarm_min).length
    return c.json({ calls: calls.n, pending: pending.n, late: late.n, hands: hands.n, queue: queue.n, alarm, shift: shift || null })
  })

  // ---------- perlu dicek: uang dan operasional ----------
  pos.get('/checks/money', owner, async (c) => {
    const s = await settings(c)
    const d0 = businessDay(now(), s.day_cutoff)
    const days = Math.min(31, Math.max(1, int(c.req.query('days'), 1)))
    const from = addDays(d0, -(days - 1))
    const [rs] = businessRange(from, s.day_cutoff)
    const discounts = await all(c, `SELECT a.*, b.id AS bill_id, b.table_amount+b.self_amount+b.other_amount AS base, st.name AS approved_name, b.business_day
      FROM bill_adjustments a JOIN bills b ON b.id=a.bill_id LEFT JOIN staff st ON st.id=a.approved_by
      WHERE a.kind='diskon' AND b.status='paid' AND b.business_day>=? ORDER BY a.id DESC`, from)
    const big = discounts.filter((d) => d.base && (d.amount / d.base) * 100 >= s.kasir_discount_pct)
    const voids = await all(c, `SELECT b.id,b.total,b.void_reason,b.business_day,COALESCE(t.name,b.label) AS place FROM bills b
      LEFT JOIN table_sessions ts ON ts.id=b.session_id LEFT JOIN tables_ t ON t.id=ts.table_id WHERE b.status='void' AND b.business_day>=? ORDER BY b.id DESC`, from)
    const refunds = await all(c, `SELECT d.*, m.nickname FROM deposit_moves d JOIN members m ON m.id=d.member_id WHERE d.kind='refund' AND d.business_day>=? ORDER BY d.id DESC`, from)
    const reduced = await all(c, `SELECT a.*, st.name AS staff_name FROM audit_log a LEFT JOIN staff st ON st.id=a.staff_id WHERE a.action='kurangi_item_terantar' AND a.at>=? ORDER BY a.id DESC`, rs)
    const cashDiff = await all(c, `SELECT day, cash_counted-cash_system AS diff, note FROM day_closes WHERE day>=? AND closed=1 AND cash_counted!=cash_system ORDER BY day DESC`, from)
    const shiftDiff = await all(c, `SELECT sh.id, st.name, sh.counted_cash-sh.expected_cash AS diff, sh.note, sh.closed_at FROM shifts sh JOIN staff st ON st.id=sh.staff_id
      WHERE sh.closed_at>=? AND sh.counted_cash!=sh.expected_cash ORDER BY sh.id DESC`, rs)
    const stock = await all(c, `SELECT name, stock, low_stock FROM products WHERE active=1 AND stock IS NOT NULL AND stock<=low_stock ORDER BY stock`)
    const dp = await all(c, `SELECT id,name,dp_amount,start_at FROM reservations WHERE dp_status='dibayar' AND start_at<? ORDER BY start_at`, now() - 2 * 3600e3)
    const open = await all(c, `SELECT b.id, b.total, COALESCE(t.name,b.label) AS place, b.opened_at FROM bills b LEFT JOIN table_sessions ts ON ts.id=b.session_id
      LEFT JOIN tables_ t ON t.id=ts.table_id WHERE b.status='open' AND b.opened_at<?`, now() - DAY)
    return c.json({ from, to: d0, discounts: big, voids, refunds, reduced, cash_diff: cashDiff, shift_diff: shiftDiff, stock, dp, stale_bills: open, rule: { pct: s.kasir_discount_pct } })
  })
}
